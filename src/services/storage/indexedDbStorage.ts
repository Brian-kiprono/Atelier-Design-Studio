import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AtelierDocument, ProjectFolder, ProjectSummary } from '@/src/types/document';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '@/src/types/settings';
import type {
  AssetRepository,
  ProjectRepository,
  SettingsRepository,
  StorageCapabilities,
} from './storageInterface';

const DB_NAME = 'atelier_design_studio_db';
const DB_VERSION = 1;

interface AtelierDBSchema extends DBSchema {
  projects: {
    key: string;
    value: AtelierDocument;
    indexes: { 'by-updated': string };
  };
  assets: {
    key: string;
    value: { id: string; buffer?: ArrayBuffer; mimeType?: string; blob?: Blob; updatedAt: string };
  };
  folders: {
    key: string;
    value: ProjectFolder;
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<AtelierDBSchema>> | null = null;
const memoryFallbackProjects = new Map<string, AtelierDocument>();
const memoryFallbackAssets = new Map<string, Blob>();
const memoryFallbackFolders = new Map<string, ProjectFolder>();
let memoryFallbackSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };

export class StorageError extends Error {
  constructor(
    message: string,
    public readonly code: 'QUOTA_EXCEEDED' | 'IDB_UNAVAILABLE' | 'CORRUPTED_DATA' | 'UNKNOWN',
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

async function getDb(): Promise<IDBPDatabase<AtelierDBSchema> | null> {
  if (typeof indexedDB === 'undefined') {
    return null;
  }
  if (!dbPromise) {
    dbPromise = openDB<AtelierDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
          projectStore.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('assets')) {
          db.createObjectStore('assets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    }).catch(() => {
      dbPromise = null;
      return null as unknown as IDBPDatabase<AtelierDBSchema>;
    });
  }
  try {
    return await dbPromise;
  } catch {
    return null;
  }
}

export function resetDbCacheForTests(): void {
  dbPromise = null;
  memoryFallbackProjects.clear();
  memoryFallbackAssets.clear();
  memoryFallbackFolders.clear();
  memoryFallbackSettings = { ...DEFAULT_APP_SETTINGS };
}

export function toProjectSummary(doc: AtelierDocument): ProjectSummary {
  const nodeCount = doc.pages.reduce((acc, p) => acc + Object.keys(p.nodes).length, 0);
  return {
    id: doc.id,
    name: doc.name,
    updatedAt: doc.updatedAt,
    createdAt: doc.createdAt,
    starred: doc.starred,
    trashedAt: doc.trashedAt,
    folderId: doc.folderId,
    workspaceCategory: doc.workspaceCategory,
    pageCount: doc.pages.length,
    nodeCount,
    thumbnailSvg: doc.thumbnailSvg,
    storageMode: 'local',
  };
}

export async function getStorageCapabilities(): Promise<StorageCapabilities> {
  const db = await getDb();
  let quotaEstimateBytes: number | undefined;
  let usageBytes: number | undefined;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      quotaEstimateBytes = estimate.quota;
      usageBytes = estimate.usage;
    } catch {
      // Ignore storage estimate failures in restricted frames
    }
  }
  return {
    mode: 'local',
    indexedDbAvailable: Boolean(db),
    quotaEstimateBytes,
    usageBytes,
  };
}

export const localProjectRepository: ProjectRepository = {
  async listProjects(): Promise<ProjectSummary[]> {
    const db = await getDb();
    if (!db) {
      return Array.from(memoryFallbackProjects.values())
        .map(toProjectSummary)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    const all = await db.getAll('projects');
    return all.map(toProjectSummary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getProject(id: string): Promise<AtelierDocument | null> {
    const db = await getDb();
    if (!db) {
      return memoryFallbackProjects.get(id) ?? null;
    }
    const doc = await db.get('projects', id);
    return doc ?? null;
  },

  async saveProject(doc: AtelierDocument): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackProjects.set(doc.id, doc);
      return;
    }
    try {
      await db.put('projects', doc);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        throw new StorageError(
          'Browser storage quota exceeded. Export projects and clear deleted items to free space.',
          'QUOTA_EXCEEDED',
        );
      }
      throw new StorageError('Failed to persist project locally.', 'UNKNOWN');
    }
  },

  async deleteProjectPermanently(id: string): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackProjects.delete(id);
      return;
    }
    await db.delete('projects', id);
  },

  async listFolders(): Promise<ProjectFolder[]> {
    const db = await getDb();
    if (!db) {
      return Array.from(memoryFallbackFolders.values());
    }
    return db.getAll('folders');
  },

  async saveFolder(folder: ProjectFolder): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackFolders.set(folder.id, folder);
      return;
    }
    await db.put('folders', folder);
  },

  async deleteFolder(id: string): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackFolders.delete(id);
      return;
    }
    await db.delete('folders', id);
  },
};

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob buffer.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read blob buffer.'));
    reader.readAsArrayBuffer(blob);
  });
}

export const localAssetRepository: AssetRepository = {
  async saveAssetBlob(id: string, blob: Blob): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackAssets.set(id, blob);
      return;
    }
    try {
      const buffer = await blobToArrayBuffer(blob);
      await db.put('assets', {
        id,
        buffer,
        mimeType: blob.type || 'application/octet-stream',
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        throw new StorageError(
          'Storage quota exceeded while saving image asset.',
          'QUOTA_EXCEEDED',
        );
      }
      throw new StorageError('Failed to save asset to IndexedDB.', 'UNKNOWN');
    }
  },

  async getAssetBlob(id: string): Promise<Blob | null> {
    const db = await getDb();
    if (!db) {
      return memoryFallbackAssets.get(id) ?? null;
    }
    const record = await db.get('assets', id);
    if (!record) return null;
    if (record.buffer) {
      return new Blob([record.buffer], {
        type: record.mimeType || 'application/octet-stream',
      });
    }
    return record.blob ?? null;
  },

  async deleteAssetBlob(id: string): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackAssets.delete(id);
      return;
    }
    await db.delete('assets', id);
  },
};

export const localSettingsRepository: SettingsRepository = {
  async getSettings(): Promise<AppSettings> {
    const db = await getDb();
    if (!db) {
      return memoryFallbackSettings;
    }
    const saved = await db.get('settings', 'app_settings');
    return saved ? { ...DEFAULT_APP_SETTINGS, ...saved } : { ...DEFAULT_APP_SETTINGS };
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    const db = await getDb();
    if (!db) {
      memoryFallbackSettings = { ...settings };
      return;
    }
    await db.put('settings', settings, 'app_settings');
  },
};
