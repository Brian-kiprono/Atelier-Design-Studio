import { create } from 'zustand';
import {
  getStorageCapabilities,
  localProjectRepository,
  localSettingsRepository,
} from '@/src/services/storage/indexedDbStorage';
import type { StorageCapabilities } from '@/src/services/storage/storageInterface';
import type { AtelierDocument, ProjectFolder, ProjectSummary } from '@/src/types/document';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '@/src/types/settings';
import { generateId } from '@/src/utils/id';

export type WorkspaceSection =
  | 'recent'
  | 'all'
  | 'starred'
  | 'drafts'
  | 'shared'
  | 'team'
  | 'templates'
  | 'trash'
  | 'settings';

export type ActiveRoute = 'workspace' | 'editor' | 'prototype';

interface AppState {
  initialized: boolean;
  route: ActiveRoute;
  activeSection: WorkspaceSection;
  activeFolderId: string | null;
  activeDocumentId: string | null;
  projects: ProjectSummary[];
  folders: ProjectFolder[];
  settings: AppSettings;
  storageCapabilities: StorageCapabilities;
  storageError: string | null;

  initializeApp: () => Promise<void>;
  refreshProjects: () => Promise<void>;
  setRoute: (route: ActiveRoute) => void;
  setActiveSection: (section: WorkspaceSection) => void;
  setActiveFolderId: (folderId: string | null) => void;
  openProjectInEditor: (id: string) => void;
  openPrototypePlayer: (id: string) => void;
  createProjectFromDoc: (doc: AtelierDocument, openImmediately?: boolean) => Promise<void>;
  renameProject: (id: string, newName: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  toggleStarProject: (id: string) => Promise<void>;
  moveProjectToTrash: (id: string) => Promise<void>;
  restoreProjectFromTrash: (id: string) => Promise<void>;
  deleteProjectPermanently: (id: string) => Promise<void>;
  moveProjectToFolder: (id: string, folderId: string | null) => Promise<void>;
  createFolder: (name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  clearStorageError: () => void;
}

function applyThemeToDom(theme: 'light' | 'dark') {
  if (typeof document !== 'undefined') {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  route: 'workspace',
  activeSection: 'recent',
  activeFolderId: null,
  activeDocumentId: null,
  projects: [],
  folders: [],
  settings: { ...DEFAULT_APP_SETTINGS },
  storageCapabilities: { mode: 'local', indexedDbAvailable: true },
  storageError: null,

  async initializeApp() {
    try {
      const [settings, projects, folders, caps] = await Promise.all([
        localSettingsRepository.getSettings(),
        localProjectRepository.listProjects(),
        localProjectRepository.listFolders(),
        getStorageCapabilities(),
      ]);
      applyThemeToDom(settings.theme);
      set({
        initialized: true,
        settings,
        projects,
        folders,
        storageCapabilities: caps,
      });
    } catch (err) {
      set({
        initialized: true,
        storageError: err instanceof Error ? err.message : 'Failed to initialize local storage.',
      });
    }
  },

  async refreshProjects() {
    const [projects, folders] = await Promise.all([
      localProjectRepository.listProjects(),
      localProjectRepository.listFolders(),
    ]);
    set({ projects, folders });
  },

  setRoute(route) {
    set({ route });
  },

  setActiveSection(section) {
    set({ activeSection: section, activeFolderId: null });
  },

  setActiveFolderId(folderId) {
    set({ activeFolderId: folderId, activeSection: 'all' });
  },

  openProjectInEditor(id) {
    set({ activeDocumentId: id, route: 'editor' });
  },

  openPrototypePlayer(id) {
    set({ activeDocumentId: id, route: 'prototype' });
  },

  async createProjectFromDoc(doc, openImmediately = true) {
    try {
      await localProjectRepository.saveProject(doc);
      await get().refreshProjects();
      if (openImmediately) {
        set({ activeDocumentId: doc.id, route: 'editor' });
      }
    } catch (err) {
      set({
        storageError: err instanceof Error ? err.message : 'Unable to save new project.',
      });
    }
  },

  async renameProject(id, newName) {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    doc.name = trimmed;
    doc.updatedAt = new Date().toISOString();
    await localProjectRepository.saveProject(doc);
    await get().refreshProjects();
  },

  async duplicateProject(id) {
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    const now = new Date().toISOString();
    const copy: AtelierDocument = {
      ...structuredClone(doc),
      id: generateId('doc'),
      name: `${doc.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      trashedAt: null,
    };
    await localProjectRepository.saveProject(copy);
    await get().refreshProjects();
  },

  async toggleStarProject(id) {
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    doc.starred = !doc.starred;
    await localProjectRepository.saveProject(doc);
    await get().refreshProjects();
  },

  async moveProjectToTrash(id) {
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    doc.trashedAt = new Date().toISOString();
    await localProjectRepository.saveProject(doc);
    await get().refreshProjects();
  },

  async restoreProjectFromTrash(id) {
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    doc.trashedAt = null;
    doc.updatedAt = new Date().toISOString();
    await localProjectRepository.saveProject(doc);
    await get().refreshProjects();
  },

  async deleteProjectPermanently(id) {
    await localProjectRepository.deleteProjectPermanently(id);
    await get().refreshProjects();
  },

  async moveProjectToFolder(id, folderId) {
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return;
    doc.folderId = folderId;
    doc.updatedAt = new Date().toISOString();
    await localProjectRepository.saveProject(doc);
    await get().refreshProjects();
  },

  async createFolder(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const folder: ProjectFolder = {
      id: generateId('fld'),
      name: trimmed,
      createdAt: new Date().toISOString(),
    };
    await localProjectRepository.saveFolder(folder);
    await get().refreshProjects();
  },

  async deleteFolder(id) {
    // Unassign projects in deleted folder first
    const all = await localProjectRepository.listProjects();
    for (const p of all) {
      if (p.folderId === id) {
        const doc = await localProjectRepository.getProject(p.id);
        if (doc) {
          doc.folderId = null;
          await localProjectRepository.saveProject(doc);
        }
      }
    }
    await localProjectRepository.deleteFolder(id);
    await get().refreshProjects();
  },

  async updateSettings(partial) {
    const next = { ...get().settings, ...partial };
    applyThemeToDom(next.theme);
    set({ settings: next });
    await localSettingsRepository.saveSettings(next);
  },

  clearStorageError() {
    set({ storageError: null });
  },
}));
