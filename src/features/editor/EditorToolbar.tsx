import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Circle,
  Download,
  Frame,
  Hand,
  Hexagon,
  ImagePlus,
  Keyboard,
  MessageSquare,
  Minus,
  Moon,
  MousePointer2,
  PenTool,
  Play,
  Redo2,
  Save,
  Share2,
  Square,
  Star,
  Sun,
  Type,
  Undo2,
} from 'lucide-react';
import { createImageNode } from '@/src/editor/document/nodeFactory';
import { storeAssetBlob } from '@/src/services/assets/assetManager';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';
import type { EditorTool } from '@/src/types/settings';
import { generateId } from '@/src/utils/id';
import { validateAndPrepareImageUpload } from '@/src/utils/security';

interface EditorToolbarProps {
  containerSize: { width: number; height: number };
  onBackToWorkspace: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenShare: () => void;
  onLaunchPrototype: () => void;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  containerSize,
  onBackToWorkspace,
  onOpenExport,
  onOpenShortcuts,
  onOpenShare,
  onLaunchPrototype,
}) => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const document = useEditorStore((s) => s.document);
  const activeTool = useEditorStore((s) => s.activeTool);
  const mode = useEditorStore((s) => s.mode);
  const viewport = useEditorStore((s) => s.viewport);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const saveError = useEditorStore((s) => s.saveError);
  const pastLen = useEditorStore((s) => s.past.length);
  const futureLen = useEditorStore((s) => s.future.length);

  const setDocumentName = useEditorStore((s) => s.setDocumentName);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setMode = useEditorStore((s) => s.setMode);
  const setViewport = useEditorStore((s) => s.setViewport);
  const zoomToFit = useEditorStore((s) => s.zoomToFit);
  const zoomToSelection = useEditorStore((s) => s.zoomToSelection);
  const zoomTo100 = useEditorStore((s) => s.zoomTo100);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const saveNow = useEditorStore((s) => s.saveNow);
  const addNode = useEditorStore((s) => s.addNode);
  const registerAsset = useEditorStore((s) => s.registerAsset);
  const scheduleAutosave = useEditorStore((s) => s.scheduleAutosave);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  if (!document) return null;

  const tools: Array<{ id: EditorTool; label: string; shortcut: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Select', shortcut: 'V', icon: <MousePointer2 className="h-4 w-4" /> },
    { id: 'frame', label: 'Frame', shortcut: 'F', icon: <Frame className="h-4 w-4" /> },
    { id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: <Square className="h-4 w-4" /> },
    { id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: <Circle className="h-4 w-4" /> },
    { id: 'line', label: 'Line', shortcut: 'L', icon: <Minus className="h-4 w-4 -rotate-45" /> },
    { id: 'arrow', label: 'Arrow', shortcut: 'A', icon: <ArrowUpRight className="h-4 w-4" /> },
    { id: 'polygon', label: 'Polygon', shortcut: '', icon: <Hexagon className="h-4 w-4" /> },
    { id: 'star', label: 'Star', shortcut: '', icon: <Star className="h-4 w-4" /> },
    { id: 'pen', label: 'Pen', shortcut: 'P', icon: <PenTool className="h-4 w-4" /> },
    { id: 'text', label: 'Text', shortcut: 'T', icon: <Type className="h-4 w-4" /> },
    { id: 'hand', label: 'Hand', shortcut: 'H', icon: <Hand className="h-4 w-4" /> },
    { id: 'comment', label: 'Comment', shortcut: 'C', icon: <MessageSquare className="h-4 w-4" /> },
  ];

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const prepared = await validateAndPrepareImageUpload(file);
      const assetId = generateId('ast');
      await storeAssetBlob(assetId, prepared.blob);
      registerAsset({
        id: assetId,
        name: file.name,
        mimeType: prepared.mimeType,
        width: prepared.width,
        height: prepared.height,
        size: prepared.blob.size,
        createdAt: new Date().toISOString(),
      });
      const ratio = prepared.width > 400 ? 400 / prepared.width : 1;
      const centerCanvasX = (containerSize.width / 2 - viewport.panX) / viewport.zoom;
      const centerCanvasY = (containerSize.height / 2 - viewport.panY) / viewport.zoom;
      const w = Math.round(prepared.width * ratio);
      const h = Math.round(prepared.height * ratio);
      addNode(
        createImageNode({
          x: centerCanvasX - w / 2,
          y: centerCanvasY - h / 2,
          width: w,
          height: h,
          assetId,
          name: file.name.replace(/\.[^.]+$/, '') || 'Image',
        }),
        true,
      );
      scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
    } catch (err) {
      // Handled via save/upload feedback
      console.error(err);
    } finally {
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'unsaved'
        ? 'Unsaved changes'
        : saveStatus === 'save-failed'
          ? saveError || 'Save failed'
          : saveStatus === 'saved-remote'
            ? 'Saved to cloud'
            : 'Saved locally';

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 text-xs">
      {/* Left: Workspace Nav, Filename, Save Status, History */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => {
            void saveNow().then(() => onBackToWorkspace());
          }}
          title="Back to Workspace"
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden lg:inline font-medium">Files</span>
        </button>

        <div className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

        {editingName ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              setDocumentName(nameDraft);
              setEditingName(false);
              scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setDocumentName(nameDraft);
                setEditingName(false);
                scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
              }
              if (e.key === 'Escape') setEditingName(false);
            }}
            className="w-36 rounded border border-blue-500 bg-transparent px-1.5 py-0.5 text-xs font-semibold outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameDraft(document.name);
              setEditingName(true);
            }}
            className="max-w-40 truncate rounded px-1.5 py-1 font-display text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            {document.name}
          </button>
        )}

        <span
          className={`hidden xl:inline text-[11px] whitespace-nowrap ${
            saveStatus === 'save-failed'
              ? 'text-red-600 dark:text-red-400 font-medium'
              : saveStatus === 'unsaved'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-neutral-400 dark:text-neutral-500'
          }`}
        >
          {saveLabel}
        </span>

        <button
          type="button"
          onClick={() => void saveNow()}
          title="Save locally (Ctrl/Cmd+S)"
          aria-label="Save project"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <Save className="h-3.5 w-3.5" />
        </button>

        <div className="hidden sm:flex items-center gap-0.5">
          <button
            type="button"
            disabled={pastLen === 0}
            onClick={undo}
            title="Undo (Ctrl/Cmd+Z)"
            aria-label="Undo"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={futureLen === 0}
            onClick={redo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
            aria-label="Redo"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Design Tools Strip */}
      <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-0.5">
        {tools.map((tool) => {
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              disabled={mode === 'prototype' && tool.id !== 'select' && tool.id !== 'hand'}
              onClick={() => setActiveTool(tool.id)}
              title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`}
              aria-label={tool.label}
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-35 ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
              }`}
            >
              {tool.icon}
            </button>
          );
        })}

        <div className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-800" />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleImagePick}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          title="Import Image (PNG, JPEG, WebP, SVG)"
          aria-label="Import Image"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
        >
          <ImagePlus className="h-4 w-4" />
        </button>
      </div>

      {/* Right: Mode Toggle, Zoom, Preview, Share, Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Design / Prototype Mode */}
        <div className="hidden md:flex items-center rounded-lg bg-neutral-100 dark:bg-neutral-800 p-0.5">
          <button
            type="button"
            onClick={() => setMode('design')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              mode === 'design'
                ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            Design
          </button>
          <button
            type="button"
            onClick={() => setMode('prototype')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              mode === 'prototype'
                ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            Prototype
          </button>
        </div>

        {/* Zoom Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowZoomMenu((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-800 px-2 font-mono text-[11px] tabular-nums hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span>{Math.round(viewport.zoom * 100)}%</span>
            <ChevronDown className="h-3 w-3 text-neutral-400" />
          </button>
          {showZoomMenu && (
            <div
              onMouseLeave={() => setShowZoomMenu(false)}
              className="absolute right-0 top-8 z-50 w-40 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 py-1 shadow-xl text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setViewport({ zoom: viewport.zoom * 1.25 });
                  setShowZoomMenu(false);
                }}
                className="flex w-full justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span>Zoom In</span>
                <kbd className="text-[10px] text-neutral-400">+</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewport({ zoom: viewport.zoom * 0.8 });
                  setShowZoomMenu(false);
                }}
                className="flex w-full justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span>Zoom Out</span>
                <kbd className="text-[10px] text-neutral-400">-</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomTo100(containerSize.width, containerSize.height);
                  setShowZoomMenu(false);
                }}
                className="flex w-full justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span>Zoom to 100%</span>
                <kbd className="text-[10px] text-neutral-400">0</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomToFit(containerSize.width, containerSize.height);
                  setShowZoomMenu(false);
                }}
                className="flex w-full justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span>Zoom to Fit</span>
                <kbd className="text-[10px] text-neutral-400">1</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomToSelection(containerSize.width, containerSize.height);
                  setShowZoomMenu(false);
                }}
                className="flex w-full justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span>Zoom to Selection</span>
                <kbd className="text-[10px] text-neutral-400">2</kbd>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onLaunchPrototype}
          title="Preview Interactive Prototype"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-800 px-2.5 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
        >
          <Play className="h-3 w-3 fill-current" />
          <span className="hidden sm:inline">Preview</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-600 px-2.5 font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Download className="h-3 w-3" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={onOpenShare}
          title="Share & Collaboration Status"
          aria-label="Share"
          className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts"
          aria-label="Keyboard Shortcuts"
          className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <Keyboard className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() =>
            void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          title="Toggle Theme"
          aria-label="Toggle Theme"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
};
