import React, { useMemo, useRef, useState } from 'react';
import {
  Clock,
  Copy,
  FileText,
  Folder,
  FolderPlus,
  LayoutGrid,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { AtelierLogo } from '@/src/components/ui/AtelierLogo';
import {
  createBlankDocument,
  createInteractiveDemoProject,
  PROJECT_TEMPLATES,
} from '@/src/data/templates';
import { parseAndRestorePortablePackage } from '@/src/editor/export/exporters';
import { authService } from '@/src/services/auth/authService';
import { collaborationService } from '@/src/services/collaboration/collaborationService';
import { useAppStore, type WorkspaceSection } from '@/src/stores/appStore';
import type { ProjectSummary } from '@/src/types/document';

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

export const WorkspaceDashboard: React.FC = () => {
  const {
    activeSection,
    activeFolderId,
    projects,
    folders,
    settings,
    storageCapabilities,
    storageError,
    setActiveSection,
    setActiveFolderId,
    openProjectInEditor,
    createProjectFromDoc,
    renameProject,
    duplicateProject,
    toggleStarProject,
    moveProjectToTrash,
    restoreProjectFromTrash,
    deleteProjectPermanently,
    moveProjectToFolder,
    createFolder,
    deleteFolder,
    updateSettings,
    clearStorageError,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'name'>('updated');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const authStatus = authService.getStatus();
  const collabStatus = collaborationService.getStatus();
  const currentUser = authService.getCurrentUser();

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (activeSection === 'trash') return Boolean(p.trashedAt);
      if (p.trashedAt) return false;
      if (activeFolderId) return p.folderId === activeFolderId;
      if (activeSection === 'starred') return p.starred;
      if (activeSection === 'drafts') return p.workspaceCategory === 'drafts';
      if (activeSection === 'shared') return p.workspaceCategory === 'shared';
      if (activeSection === 'team') return p.workspaceCategory === 'team';
      return true;
    });

    if (q) {
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }

    list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return list;
  }, [projects, activeSection, activeFolderId, searchQuery, sortBy]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const doc = await parseAndRestorePortablePackage(text);
      await createProjectFromDoc(doc, true);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import project.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const navItems: Array<{ id: WorkspaceSection; label: string; icon: React.ReactNode }> = [
    { id: 'recent', label: 'Recent', icon: <Clock className="h-4 w-4" /> },
    { id: 'all', label: 'All Projects', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'starred', label: 'Starred', icon: <Star className="h-4 w-4" /> },
    { id: 'drafts', label: 'Drafts', icon: <FileText className="h-4 w-4" /> },
    { id: 'shared', label: 'Shared', icon: <Share2 className="h-4 w-4" /> },
    { id: 'team', label: 'Team Workspaces', icon: <Users className="h-4 w-4" /> },
    { id: 'templates', label: 'Templates', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'trash', label: 'Trash', icon: <Trash2 className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const sectionHeading: Record<WorkspaceSection, string> = {
    recent: 'Recent Projects',
    all: activeFolderId
      ? folders.find((f) => f.id === activeFolderId)?.name ?? 'Folder'
      : 'All Projects',
    starred: 'Starred Projects',
    drafts: 'Drafts',
    shared: 'Shared Files',
    team: 'Team Workspaces',
    templates: 'Starter Templates',
    trash: 'Trash',
    settings: 'Studio Settings',
  };

  const renderProjectCard = (proj: ProjectSummary) => {
    const isRenaming = renamingId === proj.id;
    return (
      <div
        key={proj.id}
        className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 transition-colors hover:border-neutral-300 dark:hover:border-neutral-700"
      >
        <button
          type="button"
          onClick={() => !proj.trashedAt && openProjectInEditor(proj.id)}
          className="relative aspect-[16/10] w-full overflow-hidden border-b border-neutral-100 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {proj.thumbnailSvg ? (
            <img
              alt={`${proj.name} preview`}
              src={`data:image/svg+xml;utf8,${encodeURIComponent(proj.thumbnailSvg)}`}
              className="h-full w-full object-contain p-3"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-neutral-300 dark:text-neutral-700">
              <LayoutGrid className="h-8 w-8" />
            </div>
          )}
        </button>

        <div className="flex flex-1 flex-col justify-between p-3.5">
          <div className="flex items-start justify-between gap-2">
            {isRenaming ? (
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => {
                  void renameProject(proj.id, renameValue);
                  setRenamingId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void renameProject(proj.id, renameValue);
                    setRenamingId(null);
                  }
                  if (e.key === 'Escape') setRenamingId(null);
                }}
                className="w-full rounded border border-blue-500 bg-transparent px-1.5 py-0.5 text-sm font-medium outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => !proj.trashedAt && openProjectInEditor(proj.id)}
                className="truncate text-left text-sm font-semibold text-neutral-900 dark:text-neutral-100 hover:text-blue-600 dark:hover:text-blue-400"
              >
                {proj.name}
              </button>
            )}

            {!proj.trashedAt && (
              <button
                type="button"
                aria-label={proj.starred ? 'Unstar project' : 'Star project'}
                onClick={() => void toggleStarProject(proj.id)}
                className={`shrink-0 rounded p-1 transition-colors ${
                  proj.starred
                    ? 'text-amber-500'
                    : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${proj.starred ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            <span>Edited {formatRelativeDate(proj.updatedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {proj.pageCount} {proj.pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-800 pt-2.5 text-xs">
            {proj.trashedAt ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void restoreProjectFromTrash(proj.id)}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => void deleteProjectPermanently(proj.id)}
                  className="font-medium text-red-600 dark:text-red-400 hover:underline"
                >
                  Delete Forever
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(proj.id);
                      setRenameValue(proj.name);
                    }}
                    className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => void duplicateProject(proj.id)}
                    className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    <Copy className="h-3 w-3" />
                    Duplicate
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {folders.length > 0 && (
                    <select
                      aria-label="Assign folder"
                      value={proj.folderId ?? ''}
                      onChange={(e) =>
                        void moveProjectToFolder(proj.id, e.target.value || null)
                      }
                      className="max-w-24 truncate rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 text-[11px] text-neutral-600 dark:text-neutral-300"
                    >
                      <option value="">No Folder</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    aria-label="Move to trash"
                    onClick={() => void moveProjectToTrash(proj.id)}
                    className="text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      {/* Left Navigation Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <div className="flex h-14 items-center gap-2.5 px-5 border-b border-neutral-100 dark:border-neutral-800">
          <AtelierLogo className="h-6 w-6 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight">Atelier</span>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="flex w-full items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-left text-xs transition-colors hover:border-neutral-300 dark:hover:border-neutral-700"
          >
            <div className="min-w-0">
              <div className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                {currentUser.displayName}
              </div>
              <div className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                {authStatus.configured ? 'Cloud Account Ready' : 'Local-First Storage'}
              </div>
            </div>
          </button>
        </div>

        <nav aria-label="Workspace Navigation" className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5">
          {navItems.map((item) => {
            const active = activeSection === item.id && !activeFolderId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Folders Section */}
          <div className="pt-4 mt-4 border-t border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center justify-between px-3 py-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              <span>Folders</span>
              <button
                type="button"
                aria-label="New folder"
                onClick={() => setShowFolderInput((v) => !v)}
                className="rounded p-0.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            {showFolderInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void createFolder(newFolderName);
                  setNewFolderName('');
                  setShowFolderInput(false);
                }}
                className="px-2 py-1.5"
              >
                <input
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  className="w-full rounded border border-neutral-300 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs outline-none focus:border-blue-500"
                />
              </form>
            )}
            <div className="mt-1 space-y-0.5">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className={`group flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ${
                    activeFolderId === folder.id
                      ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white font-medium'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className="flex flex-1 items-center gap-2 truncate text-left"
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete folder ${folder.name}`}
                    onClick={() => void deleteFolder(folder.id)}
                    className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Clean 3-Zone Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="md:hidden flex items-center gap-2">
              <AtelierLogo className="h-5 w-5" />
            </div>
            <h1 className="font-display text-base font-semibold truncate">
              {sectionHeading[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label="Toggle theme"
              onClick={() =>
                void updateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.atelier.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import File</span>
            </button>

            <button
              type="button"
              onClick={() => void createProjectFromDoc(createBlankDocument(), true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Project</span>
            </button>
          </div>
        </header>

        {/* Mobile Section Switcher */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                activeSection === item.id
                  ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 overflow-y-auto p-6">
          {(storageError || importError) && (
            <div className="mb-5 flex items-center justify-between rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              <span>{storageError || importError}</span>
              <button
                type="button"
                onClick={() => {
                  clearStorageError();
                  setImportError(null);
                }}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Settings View */}
          {activeSection === 'settings' && (
            <div className="max-w-2xl space-y-6">
              <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
                <h2 className="font-display text-sm font-semibold">Appearance &amp; Workspace</h2>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">Interface Theme</div>
                    <div className="text-xs text-neutral-500">Choose light or dark studio chrome</div>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
                    {(['light', 'dark'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => void updateSettings({ theme: mode })}
                        className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
                          settings.theme === mode
                            ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-sm'
                            : 'text-neutral-500'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">Default Zoom Behavior</div>
                    <div className="text-xs text-neutral-500">Initial viewport framing when opening a file</div>
                  </div>
                  <select
                    value={settings.defaultZoomBehavior}
                    onChange={(e) =>
                      void updateSettings({
                        defaultZoomBehavior: e.target.value as 'fit' | '100',
                      })
                    }
                    className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent px-2.5 py-1.5 text-xs"
                  >
                    <option value="fit">Zoom to Fit</option>
                    <option value="100">Zoom to 100%</option>
                  </select>
                </div>
              </section>

              <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
                <h2 className="font-display text-sm font-semibold">Canvas &amp; Persistence</h2>
                {[
                  {
                    key: 'showGrid' as const,
                    label: 'Show Canvas Grid',
                    desc: 'Display dot grid across the infinite workspace',
                  },
                  {
                    key: 'showRulers' as const,
                    label: 'Show Pixel Rulers',
                    desc: 'Display top and left measurement rulers',
                  },
                  {
                    key: 'snapToObjects' as const,
                    label: 'Smart Object Snapping',
                    desc: 'Snap edges and centers to sibling objects with alignment guides',
                  },
                  {
                    key: 'snapToGrid' as const,
                    label: 'Snap to Grid',
                    desc: `Snap positions to ${settings.gridSize}px increments`,
                  },
                  {
                    key: 'autosaveEnabled' as const,
                    label: 'Automatic Local Saving',
                    desc: 'Persist edits to IndexedDB automatically after changes settle',
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-medium">{opt.label}</div>
                      <div className="text-xs text-neutral-500">{opt.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings[opt.key]}
                      onChange={(e) => void updateSettings({ [opt.key]: e.target.checked })}
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>
                ))}
              </section>

              <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-2">
                <h2 className="font-display text-sm font-semibold">Storage &amp; Cloud Readiness</h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  IndexedDB Active: {storageCapabilities.indexedDbAvailable ? 'Yes' : 'Fallback Memory'}
                  {storageCapabilities.usageBytes !== undefined &&
                    ` · Used ${(storageCapabilities.usageBytes / (1024 * 1024)).toFixed(2)} MB`}
                </p>
                <p className="text-xs text-neutral-500">{authStatus.message}</p>
                <p className="text-xs text-neutral-500">{collabStatus.message}</p>
              </section>
            </div>
          )}

          {/* Templates View */}
          {activeSection === 'templates' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {PROJECT_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex flex-col justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                        <span>{tpl.category}</span>
                        <span className="font-mono tabular-nums">{tpl.dimensionsLabel}</span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold">{tpl.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {tpl.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void createProjectFromDoc(tpl.createDocument(tpl.name), true)}
                      className="mt-4 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 py-2 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      Use Template
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Shared / Team Informational Banner when Cloud is Unconfigured */}
          {(activeSection === 'shared' || activeSection === 'team') &&
            !authStatus.configured && (
              <div className="mb-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
                <h2 className="font-display text-sm font-semibold">
                  Cloud Collaboration Not Configured
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 max-w-2xl">
                  Atelier is currently operating in Local-First Mode. All documents, components,
                  tokens, and assets are saved locally in your browser&apos;s IndexedDB. To enable
                  shared workspaces, team permissions, and multi-user sync, configure{' '}
                  <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and{' '}
                  <code>VITE_COLLAB_WS_URL</code>.
                </p>
              </div>
            )}

          {/* Projects Grid View */}
          {activeSection !== 'settings' && activeSection !== 'templates' && (
            <div className="space-y-5">
              {/* Filter & Search Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-60 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search projects..."
                    className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-neutral-500" htmlFor="sort-projects">
                    Sort
                  </label>
                  <select
                    id="sort-projects"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'updated' | 'created' | 'name')
                    }
                    className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="updated">Last Modified</option>
                    <option value="created">Date Created</option>
                    <option value="name">Name (A–Z)</option>
                  </select>
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40 px-6 py-16 text-center">
                  <h2 className="font-display text-base font-semibold">
                    {activeSection === 'trash'
                      ? 'Trash is empty'
                      : searchQuery
                        ? 'No matching projects'
                        : 'Start your first design'}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {activeSection === 'trash'
                      ? 'Deleted projects remain here until permanently removed.'
                      : 'Create a blank canvas, pick a starter template, or open the interactive demo project to explore frames, components, tokens, and prototyping.'}
                  </p>
                  {activeSection !== 'trash' && !searchQuery && (
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void createProjectFromDoc(createBlankDocument(), true)
                        }
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Create Blank Project
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void createProjectFromDoc(createInteractiveDemoProject(), true)
                        }
                        className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
                      >
                        Open Interactive Demo
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredProjects.map(renderProjectCard)}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Account & Cloud Config Dialog */}
      {showAuthModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Account & Sync Configuration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-2xl">
            <h2 className="font-display text-base font-semibold">
              Workspace Account &amp; Cloud Sync
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {authStatus.message}
            </p>
            <div className="mt-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3 text-xs space-y-1.5">
              <div className="font-semibold text-neutral-800 dark:text-neutral-200">
                Required Environment Variables for Cloud Mode:
              </div>
              <div className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                VITE_SUPABASE_URL
                <br />
                VITE_SUPABASE_ANON_KEY
                <br />
                VITE_COLLAB_WS_URL
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg bg-neutral-900 dark:bg-neutral-100 px-4 py-2 text-xs font-semibold text-white dark:text-neutral-900"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
