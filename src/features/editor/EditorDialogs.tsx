import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  exportPortablePackage,
  generateSvgString,
  renderSvgToPdfBlob,
  renderSvgToPngBlob,
  triggerFileDownload,
} from '@/src/editor/export/exporters';
import { collaborationService } from '@/src/services/collaboration/collaborationService';
import { useEditorStore } from '@/src/stores/editorStore';

export const ExportDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const document = useEditorStore((s) => s.document);
  const selectedIds = useEditorStore((s) => s.selectedIds);

  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];
  }, [document]);

  const [scope, setScope] = useState<'page' | 'selection'>(
    selectedIds.length > 0 ? 'selection' : 'page',
  );
  const [format, setFormat] = useState<'png' | 'svg' | 'pdf' | 'json'>('png');
  const [scale, setScale] = useState<1 | 2 | 3>(2);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!document || !activePage) return null;

  const safeSlug = document.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'atelier-design';

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      if (format === 'json') {
        const pkg = await exportPortablePackage(document);
        const blob = new Blob([JSON.stringify(pkg, null, 2)], {
          type: 'application/json',
        });
        triggerFileDownload(blob, `${safeSlug}.atelier.json`);
        onClose();
        return;
      }

      const targetIds =
        scope === 'selection' && selectedIds.length > 0 ? selectedIds : undefined;
      const { svg, width, height } = await generateSvgString({
        page: activePage,
        tokens: document.tokens,
        targetNodeIds: targetIds,
        padding: targetIds ? 0 : 16,
      });

      if (format === 'svg') {
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        triggerFileDownload(blob, `${safeSlug}.svg`);
      } else if (format === 'png') {
        const blob = await renderSvgToPngBlob(svg, width, height, scale);
        triggerFileDownload(blob, `${safeSlug}@${scale}x.png`);
      } else if (format === 'pdf') {
        const blob = await renderSvgToPdfBlob(svg, width, height, 2);
        triggerFileDownload(blob, `${safeSlug}.pdf`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export Design"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-2xl text-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-sm font-semibold">Export Design</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block font-medium text-neutral-500 mb-1.5">Format</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'png', label: 'PNG' },
                  { id: 'svg', label: 'SVG' },
                  { id: 'pdf', label: 'PDF' },
                  { id: 'json', label: 'Project' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`rounded-lg border py-2 font-semibold ${
                    format === opt.id
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {format !== 'json' && (
            <div>
              <label className="block font-medium text-neutral-500 mb-1.5">Export Scope</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope('page')}
                  className={`rounded-lg border py-2 font-medium ${
                    scope === 'page'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  Entire Page
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => setScope('selection')}
                  className={`rounded-lg border py-2 font-medium disabled:opacity-40 ${
                    scope === 'selection'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  Selection ({selectedIds.length})
                </button>
              </div>
            </div>
          )}

          {format === 'png' && (
            <div>
              <label className="block font-medium text-neutral-500 mb-1.5">Resolution Scale</label>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScale(s)}
                    className={`rounded-lg border py-1.5 font-mono ${
                      scale === s
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                        : 'border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {format === 'json' && (
            <p className="rounded-lg bg-neutral-50 dark:bg-neutral-950 p-3 text-[11px] text-neutral-600 dark:text-neutral-400">
              Exports a portable <code>.atelier.json</code> package containing all pages, layers,
              design tokens, components, prototype links, comments, and embedded assets.
            </p>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/50 p-2.5 text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-4 py-2 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExport()}
              className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {exporting ? 'Exporting...' : `Export ${format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CreateComponentDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const createComponentFromSelection = useEditorStore((s) => s.createComponentFromSelection);
  const saveNow = useEditorStore((s) => s.saveNow);
  const [name, setName] = useState('Button');
  const [category, setCategory] = useState('UI Controls');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Component"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createComponentFromSelection(name, category);
          void saveNow();
          onClose();
        }}
        className="w-full max-w-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-2xl text-xs space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">Create Reusable Component</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-neutral-500">Component Name</span>
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent px-3 py-2 outline-none focus:border-blue-500"
          />
        </label>

        <label className="block space-y-1">
          <span className="font-medium text-neutral-500">Category</span>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent px-3 py-2 outline-none focus:border-blue-500"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3.5 py-2 font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-3.5 py-2 font-semibold text-white hover:bg-blue-700"
          >
            Create Component
          </button>
        </div>
      </form>
    </div>
  );
};

export const ShareDialog: React.FC<{ onClose: () => void; onOpenExport: () => void }> = ({
  onClose,
  onOpenExport,
}) => {
  const collab = collaborationService.getStatus();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share and Collaboration"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-2xl text-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">Share &amp; Collaboration</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="leading-relaxed text-neutral-600 dark:text-neutral-400">
          {collab.message}
        </p>

        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3 space-y-1.5">
          <div className="font-semibold">Portable File Sharing</div>
          <p className="text-[11px] text-neutral-500">
            Export this document as a portable <code>.atelier.json</code> package to share with
            teammates or transfer between browsers.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenExport();
            }}
            className="mt-1 rounded-md bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700"
          >
            Export Portable Document
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-4 py-1.5 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

const SHORTCUTS = [
  { key: 'V', desc: 'Select tool' },
  { key: 'H', desc: 'Hand / Pan tool' },
  { key: 'F', desc: 'Frame tool' },
  { key: 'R', desc: 'Rectangle tool' },
  { key: 'O', desc: 'Ellipse tool' },
  { key: 'L', desc: 'Line tool' },
  { key: 'A', desc: 'Arrow tool' },
  { key: 'P', desc: 'Pen path tool' },
  { key: 'T', desc: 'Text tool' },
  { key: 'C', desc: 'Comment tool' },
  { key: 'Space + Drag', desc: 'Temporary pan' },
  { key: 'Ctrl/Cmd + Z', desc: 'Undo' },
  { key: 'Ctrl/Cmd + Shift + Z', desc: 'Redo' },
  { key: 'Ctrl/Cmd + C', desc: 'Copy selection' },
  { key: 'Ctrl/Cmd + V', desc: 'Paste' },
  { key: 'Ctrl/Cmd + D', desc: 'Duplicate selection' },
  { key: 'Ctrl/Cmd + G', desc: 'Group selection' },
  { key: 'Ctrl/Cmd + Shift + G', desc: 'Ungroup' },
  { key: 'Ctrl/Cmd + S', desc: 'Save locally' },
  { key: 'Ctrl/Cmd + A', desc: 'Select all on page' },
  { key: 'Delete / Backspace', desc: 'Delete selection' },
  { key: '0 / 1 / 2', desc: 'Zoom 100% / Fit / Selection' },
  { key: 'Escape', desc: 'Cancel tool or clear selection' },
];

export const ShortcutsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [query, setQuery] = useState('');
  const filtered = SHORTCUTS.filter(
    (s) =>
      s.key.toLowerCase().includes(query.toLowerCase()) ||
      s.desc.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-2xl text-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold">Keyboard Shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter shortcuts..."
          className="mb-3 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent px-3 py-1.5 outline-none focus:border-blue-500"
        />

        <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
          {filtered.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2">
              <span className="text-neutral-700 dark:text-neutral-300">{item.desc}</span>
              <kbd className="rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-2 py-0.5 font-mono text-[10px]">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
