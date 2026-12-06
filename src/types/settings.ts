export type ThemeMode = 'light' | 'dark';

export type InterfaceDensity = 'compact' | 'comfortable';

export interface AppSettings {
  theme: ThemeMode;
  canvasBackgroundLight: string;
  canvasBackgroundDark: string;
  showGrid: boolean;
  gridSize: number;
  showRulers: boolean;
  snapToGrid: boolean;
  snapToObjects: boolean;
  defaultZoomBehavior: 'fit' | '100';
  density: InterfaceDensity;
  autosaveEnabled: boolean;
  autosaveIntervalMs: number;
  onboardingDismissed: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  canvasBackgroundLight: '#EEF0F3',
  canvasBackgroundDark: '#141518',
  showGrid: true,
  gridSize: 16,
  showRulers: true,
  snapToGrid: false,
  snapToObjects: true,
  defaultZoomBehavior: 'fit',
  density: 'comfortable',
  autosaveEnabled: true,
  autosaveIntervalMs: 1200,
  onboardingDismissed: false,
};

export type EditorTool =
  | 'select'
  | 'hand'
  | 'frame'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'pen'
  | 'text'
  | 'comment';

export type SaveStatus =
  | 'saved-local'
  | 'saving'
  | 'unsaved'
  | 'saved-remote'
  | 'save-failed';
