import React, { useEffect, useState } from 'react';
import { DesignCanvas } from '@/src/editor/canvas/DesignCanvas';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';
import {
  CreateComponentDialog,
  ExportDialog,
  ShareDialog,
  ShortcutsDialog,
} from './EditorDialogs';
import { EditorToolbar } from './EditorToolbar';
import { LeftSidebar } from './LeftSidebar';
import { RightInspector } from './RightInspector';

export const DesignEditor: React.FC<{
  onBackToWorkspace: () => void;
  onLaunchPrototype: () => void;
}> = ({ onBackToWorkspace, onLaunchPrototype }) => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const document = useEditorStore((s) => s.document);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const viewport = useEditorStore((s) => s.viewport);

  const [containerSize, setContainerSize] = useState({ width: 1000, height: 700 });
  const [showExport, setShowExport] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showCreateComp, setShowCreateComp] = useState(false);
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isInput) return;

      const store = useEditorStore.getState();
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void store.saveNow();
        return;
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        return;
      }

      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        store.copySelection();
        return;
      }

      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        store.pasteClipboard();
        store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        return;
      }

      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateSelection();
        store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        return;
      }

      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) store.ungroupSelection();
        else store.groupSelection();
        store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        return;
      }

      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        store.selectAllOnPage();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedIds.length > 0) {
          e.preventDefault();
          store.deleteSelection();
          store.scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        }
        return;
      }

      if (e.key === 'Escape') {
        store.setActiveTool('select');
        store.setSelectedIds([]);
        store.setEditingTextId(null);
        return;
      }

      if (mod) return;

      switch (e.key.toLowerCase()) {
        case 'v':
          store.setActiveTool('select');
          break;
        case 'h':
          store.setActiveTool('hand');
          break;
        case 'f':
          store.setActiveTool('frame');
          break;
        case 'r':
          store.setActiveTool('rectangle');
          break;
        case 'o':
          store.setActiveTool('ellipse');
          break;
        case 'l':
          store.setActiveTool('line');
          break;
        case 'a':
          store.setActiveTool('arrow');
          break;
        case 'p':
          store.setActiveTool('pen');
          break;
        case 't':
          store.setActiveTool('text');
          break;
        case 'c':
          store.setActiveTool('comment');
          break;
        case '0':
          store.zoomTo100(containerSize.width, containerSize.height);
          break;
        case '1':
          store.zoomToFit(containerSize.width, containerSize.height);
          break;
        case '2':
          store.zoomToSelection(containerSize.width, containerSize.height);
          break;
        case ']':
          store.bringForward();
          break;
        case '[':
          store.sendBackward();
          break;
        case '?':
          setShowShortcuts(true);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [containerSize, settings.autosaveEnabled, settings.autosaveIntervalMs]);

  if (!document) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-500">
        Loading document...
      </div>
    );
  }

  const activePage =
    document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <EditorToolbar
        containerSize={containerSize}
        onBackToWorkspace={onBackToWorkspace}
        onOpenExport={() => setShowExport(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onOpenShare={() => setShowShare(true)}
        onLaunchPrototype={onLaunchPrototype}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <LeftSidebar onRequestCreateComponent={() => setShowCreateComp(true)} />

        <DesignCanvas
          onContainerSizeChange={setContainerSize}
          onSelectCommentThread={(id) => setSelectedCommentId(id)}
          onRequestCreateComponent={() => setShowCreateComp(true)}
        />

        <RightInspector
          selectedCommentId={selectedCommentId}
          onClearSelectedComment={() => setSelectedCommentId(null)}
        />
      </div>

      {/* Bottom Contextual Status Bar */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
        <div className="flex items-center gap-3">
          <span>{activePage.name}</span>
          <span aria-hidden="true">·</span>
          <span>
            {selectedIds.length === 0
              ? `${Object.keys(activePage.nodes).length} objects`
              : `${selectedIds.length} selected`}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {!settings.onboardingDismissed && (
            <button
              type="button"
              onClick={() => void updateSettings({ onboardingDismissed: true })}
              className="hidden sm:inline text-blue-600 dark:text-blue-400 hover:underline"
            >
              Tip: Space+Drag to pan · Ctrl/Cmd+Wheel to zoom · Double-click text to edit (Dismiss)
            </button>
          )}
          <span className="font-mono">{Math.round(viewport.zoom * 100)}%</span>
        </div>
      </footer>

      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
      {showShortcuts && <ShortcutsDialog onClose={() => setShowShortcuts(false)} />}
      {showShare && (
        <ShareDialog
          onClose={() => setShowShare(false)}
          onOpenExport={() => setShowExport(true)}
        />
      )}
      {showCreateComp && (
        <CreateComponentDialog onClose={() => setShowCreateComp(false)} />
      )}
    </div>
  );
};
