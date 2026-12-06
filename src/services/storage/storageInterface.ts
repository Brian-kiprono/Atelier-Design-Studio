import type { AtelierDocument, ProjectFolder, ProjectSummary } from '@/src/types/document';
import type { AppSettings } from '@/src/types/settings';

export interface ProjectRepository {
  listProjects(): Promise<ProjectSummary[]>;
  getProject(id: string): Promise<AtelierDocument | null>;
  saveProject(doc: AtelierDocument): Promise<void>;
  deleteProjectPermanently(id: string): Promise<void>;
  listFolders(): Promise<ProjectFolder[]>;
  saveFolder(folder: ProjectFolder): Promise<void>;
  deleteFolder(id: string): Promise<void>;
}

export interface AssetRepository {
  saveAssetBlob(id: string, blob: Blob): Promise<void>;
  getAssetBlob(id: string): Promise<Blob | null>;
  deleteAssetBlob(id: string): Promise<void>;
}

export interface SettingsRepository {
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
}

export interface StorageCapabilities {
  mode: 'local' | 'cloud';
  indexedDbAvailable: boolean;
  quotaEstimateBytes?: number;
  usageBytes?: number;
}
