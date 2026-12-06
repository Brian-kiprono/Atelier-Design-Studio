import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Circle,
  Component as ComponentIcon,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  Frame,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  Palette,
  PenTool,
  Plus,
  Square,
  Star,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import { createImageNode } from '@/src/editor/document/nodeFactory';
import { getAssetObjectUrl, storeAssetBlob } from '@/src/services/assets/assetManager';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';
import type { DesignToken, SceneNode, TokenCategory } from '@/src/types/document';
import { generateId } from '@/src/utils/id';
import { validateAndPrepareImageUpload } from '@/src/utils/security';

function nodeTypeIcon(type: SceneNode['type']): React.ReactNode {
  switch (type) {
    case 'frame':
      return <Frame className="h-3.5 w-3.5 text-blue-500" />;
    case 'group':
      return <FolderOpen className="h-3.5 w-3.5 text-neutral-400" />;
    case 'instance':
      return <ComponentIcon className="h-3.5 w-3.5 text-violet-500" />;
    case 'text':
      return <Type className="h-3.5 w-3.5 text-emerald-600" />;
    case 'ellipse':
      return <Circle className="h-3.5 w-3.5 text-neutral-500" />;
    case 'line':
    case 'arrow':
      return <Minus className="h-3.5 w-3.5 text-neutral-500" />;
    case 'star':
      return <Star className="h-3.5 w-3.5 text-amber-500" />;
    case 'path':
      return <PenTool className="h-3.5 w-3.5 text-neutral-500" />;
    case 'image':
      return <ImageIcon className="h-3.5 w-3.5 text-sky-500" />;
    default:
      return <Square className="h-3.5 w-3.5 text-neutral-500" />;
  }
}

export const LeftSidebar: React.FC<{
  onRequestCreateComponent: () => void;
}> = ({ onRequestCreateComponent }) => {
  const settings = useAppStore((s) => s.settings);
  const document = useEditorStore((s) => s.document);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const setSelectedIds = useEditorStore((s) => s.setSelectedIds);
  const toggleSelectId = useEditorStore((s) => s.toggleSelectId);
  const updateNode = useEditorStore((s) => s.updateNode);
  const reorderLayer = useEditorStore((s) => s.reorderLayer);
  const addPage = useEditorStore((s) => s.addPage);
  const renamePage = useEditorStore((s) => s.renamePage);
  const duplicatePage = useEditorStore((s) => s.duplicatePage);
  const deletePage = useEditorStore((s) => s.deletePage);
  const setActivePage = useEditorStore((s) => s.setActivePage);
  const insertComponentInstance = useEditorStore((s) => s.insertComponentInstance);
  const updateComponentNode = useEditorStore((s) => s.updateComponentNode);
  const addToken = useEditorStore((s) => s.addToken);
  const updateToken = useEditorStore((s) => s.updateToken);
  const deleteToken = useEditorStore((s) => s.deleteToken);
  const bindTokenToSelection = useEditorStore((s) => s.bindTokenToSelection);
  const addNode = useEditorStore((s) => s.addNode);
  const registerAsset = useEditorStore((s) => s.registerAsset);
  const scheduleAutosave = useEditorStore((s) => s.scheduleAutosave);

  const [activeTab, setActiveTab] = useState<'layers' | 'components' | 'tokens' | 'assets'>(
    'layers',
  );
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [renamingNodeId, setRenamingNodeId] = useState<string | null>(null);
  const [renameNodeVal, setRenameNodeVal] = useState('');
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renamePageVal, setRenamePageVal] = useState('');
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [editingComponentId, setEditingComponentId] = useState<string | null>(null);
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenCategory, setNewTokenCategory] = useState<TokenCategory>('color');
  const [newTokenColor, setNewTokenColor] = useState('#2563EB');
  const [newTokenNum, setNewTokenNum] = useState(12);
  const assetUploadRef = useRef<HTMLInputElement>(null);

  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];
  }, [document]);

  if (!document || !activePage) return null;

  const renderLayerTree = (ids: string[], depth: number): React.ReactNode => {
    // Render top-to-bottom visually (reverse of SVG bottom-to-top order)
    return [...ids].reverse().map((id) => {
      const node = activePage.nodes[id];
      if (!node) return null;
      const hasChildren = 'children' in node && node.children.length > 0;
      const isCollapsed = Boolean(collapsedIds[id]);
      const isSelected = selectedIds.includes(id);

      return (
        <div key={id}>
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              setDraggedLayerId(id);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (draggedLayerId && draggedLayerId !== id) {
                const isContainer = node.type === 'frame' || node.type === 'group';
                reorderLayer(draggedLayerId, id, isContainer ? 'inside' : 'before');
                scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
              }
              setDraggedLayerId(null);
            }}
            onClick={(e) => {
              if (e.shiftKey) toggleSelectId(id);
              else setSelectedIds([id]);
            }}
            onDoubleClick={() => {
              setRenamingNodeId(id);
              setRenameNodeVal(node.name);
            }}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex h-7 cursor-pointer items-center justify-between pr-2 text-xs transition-colors ${
              isSelected
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
            } ${!node.visible ? 'opacity-50' : ''}`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
                  }}
                  className="p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}

              <span className="shrink-0">{nodeTypeIcon(node.type)}</span>

              {renamingNodeId === id ? (
                <input
                  autoFocus
                  value={renameNodeVal}
                  onChange={(e) => setRenameNodeVal(e.target.value)}
                  onBlur={() => {
                    if (renameNodeVal.trim()) {
                      updateNode(id, { name: renameNodeVal.trim() });
                      scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                    }
                    setRenamingNodeId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (renameNodeVal.trim()) {
                        updateNode(id, { name: renameNodeVal.trim() });
                        scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                      }
                      setRenamingNodeId(null);
                    }
                    if (e.key === 'Escape') setRenamingNodeId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full rounded border border-blue-500 bg-white dark:bg-neutral-900 px-1 text-xs outline-none"
                />
              ) : (
                <span className="truncate">{node.name}</span>
              )}
            </div>

            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
              <button
                type="button"
                aria-label={node.locked ? 'Unlock layer' : 'Lock layer'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateNode(id, { locked: !node.locked });
                  scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                }}
                className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
              >
                {node.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              </button>
              <button
                type="button"
                aria-label={node.visible ? 'Hide layer' : 'Show layer'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateNode(id, { visible: !node.visible });
                  scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                }}
                className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
              >
                {node.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              </button>
            </div>
          </div>

          {hasChildren &&
            !isCollapsed &&
            renderLayerTree((node as { children: string[] }).children, depth + 1)}
        </div>
      );
    });
  };

  const handleAssetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
    } finally {
      if (assetUploadRef.current) assetUploadRef.current.value = '';
    }
  };

  const componentList = Object.values(document.components);

  return (
    <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs overflow-hidden">
      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60">
        {[
          { id: 'layers' as const, label: 'Layers', icon: <Layers className="h-3.5 w-3.5" /> },
          {
            id: 'components' as const,
            label: 'Parts',
            icon: <ComponentIcon className="h-3.5 w-3.5" />,
          },
          { id: 'tokens' as const, label: 'Tokens', icon: <Palette className="h-3.5 w-3.5" /> },
          { id: 'assets' as const, label: 'Assets', icon: <ImageIcon className="h-3.5 w-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Layers & Pages Tab */}
      {activeTab === 'layers' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Pages List */}
          <div className="border-b border-neutral-200 dark:border-neutral-800 p-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-semibold text-[11px] text-neutral-500 dark:text-neutral-400">
                Pages
              </span>
              <button
                type="button"
                aria-label="Add Page"
                onClick={() => {
                  addPage();
                  scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                }}
                className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-32 overflow-y-auto space-y-0.5">
              {document.pages.map((pg) => (
                <div
                  key={pg.id}
                  className={`group flex items-center justify-between rounded px-2 py-1 ${
                    pg.id === activePage.id
                      ? 'bg-neutral-100 dark:bg-neutral-800 font-semibold text-neutral-900 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                  }`}
                >
                  {renamingPageId === pg.id ? (
                    <input
                      autoFocus
                      value={renamePageVal}
                      onChange={(e) => setRenamePageVal(e.target.value)}
                      onBlur={() => {
                        renamePage(pg.id, renamePageVal);
                        setRenamingPageId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renamePage(pg.id, renamePageVal);
                          setRenamingPageId(null);
                        }
                        if (e.key === 'Escape') setRenamingPageId(null);
                      }}
                      className="w-full rounded border border-blue-500 bg-transparent px-1 outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActivePage(pg.id)}
                      onDoubleClick={() => {
                        setRenamingPageId(pg.id);
                        setRenamePageVal(pg.name);
                      }}
                      className="flex-1 truncate text-left"
                    >
                      {pg.name}
                    </button>
                  )}

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                    <button
                      type="button"
                      title="Duplicate Page"
                      onClick={() => {
                        duplicatePage(pg.id);
                        scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                      }}
                      className="text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    {document.pages.length > 1 && (
                      <button
                        type="button"
                        title="Delete Page"
                        onClick={() => {
                          deletePage(pg.id);
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="text-neutral-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Layers Hierarchy */}
          <div className="flex-1 overflow-y-auto py-1.5">
            {activePage.rootIds.length === 0 ? (
              <div className="px-4 py-8 text-center text-[11px] text-neutral-400">
                No layers on this page. Select a tool above to draw shapes, frames, or text.
              </div>
            ) : (
              renderLayerTree(activePage.rootIds, 0)
            )}
          </div>
        </div>
      )}

      {/* Components Library Tab */}
      {activeTab === 'components' && (
        <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onRequestCreateComponent}
            className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            Create Component from Selection
          </button>

          {componentList.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-neutral-400">
              Select any object or group and turn it into a reusable component.
            </p>
          ) : (
            <div className="space-y-2.5">
              {componentList.map((comp) => {
                const root = comp.nodes[comp.rootNodeId];
                const isEditing = editingComponentId === comp.id;
                const childNodes = Object.values(comp.nodes);
                return (
                  <div
                    key={comp.id}
                    className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {comp.name}
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {comp.category} · {Math.round(root?.width ?? 0)}×
                          {Math.round(root?.height ?? 0)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            insertComponentInstance(comp.id, 140, 140);
                            scheduleAutosave(
                              settings.autosaveEnabled,
                              settings.autosaveIntervalMs,
                            );
                          }}
                          className="rounded bg-neutral-100 dark:bg-neutral-800 px-2 py-1 text-[11px] font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700"
                        >
                          Insert
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingComponentId(isEditing ? null : comp.id)
                          }
                          className="rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-[11px]"
                        >
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2 space-y-2">
                        <div className="text-[10px] font-medium text-neutral-500">
                          Edit Main Component (syncs all instances)
                        </div>
                        {childNodes.map((cn) => (
                          <div key={cn.id} className="space-y-1">
                            {cn.type === 'text' && (
                              <label className="block">
                                <span className="text-[10px] text-neutral-400">
                                  {cn.name} Text
                                </span>
                                <input
                                  value={cn.text}
                                  onChange={(e) => {
                                    updateComponentNode(comp.id, cn.id, {
                                      text: e.target.value,
                                    });
                                    scheduleAutosave(
                                      settings.autosaveEnabled,
                                      settings.autosaveIntervalMs,
                                    );
                                  }}
                                  className="mt-0.5 w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs"
                                />
                              </label>
                            )}
                            {cn.fills.length > 0 && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] text-neutral-400 truncate">
                                  {cn.name} Fill
                                </span>
                                <input
                                  type="color"
                                  value={cn.fills[0].color.startsWith('#') ? cn.fills[0].color : '#2563EB'}
                                  onChange={(e) => {
                                    const nextFills = cn.fills.map((f, i) =>
                                      i === 0 ? { ...f, color: e.target.value } : f,
                                    );
                                    updateComponentNode(comp.id, cn.id, {
                                      fills: nextFills,
                                    });
                                    scheduleAutosave(
                                      settings.autosaveEnabled,
                                      settings.autosaveIntervalMs,
                                    );
                                  }}
                                  className="h-5 w-8 cursor-pointer rounded border-0 bg-transparent"
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Design System Tokens Tab */}
      {activeTab === 'tokens' && (
        <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTokenName.trim()) return;
              const token: DesignToken = {
                id: generateId('tok'),
                name: newTokenName.trim(),
                category: newTokenCategory,
                value:
                  newTokenCategory === 'color'
                    ? newTokenColor
                    : newTokenCategory === 'typography'
                      ? {
                          fontFamily: 'DM Sans',
                          fontSize: 16,
                          fontWeight: 500,
                          lineHeight: 1.5,
                          letterSpacing: 0,
                        }
                      : newTokenCategory === 'shadow'
                        ? { color: 'rgba(15,23,42,0.14)', offsetX: 0, offsetY: 6, blur: 16 }
                        : newTokenNum,
              };
              addToken(token);
              setNewTokenName('');
              scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
            }}
            className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2.5 space-y-2"
          >
            <div className="font-semibold text-[11px]">New Design Token</div>
            <input
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
              placeholder="e.g. Brand / Accent"
              className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs"
            />
            <div className="flex items-center gap-2">
              <select
                value={newTokenCategory}
                onChange={(e) => setNewTokenCategory(e.target.value as TokenCategory)}
                className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs"
              >
                <option value="color">Color</option>
                <option value="radius">Radius</option>
                <option value="spacing">Spacing</option>
                <option value="typography">Typography</option>
                <option value="shadow">Shadow</option>
              </select>
              {newTokenCategory === 'color' && (
                <input
                  type="color"
                  value={newTokenColor}
                  onChange={(e) => setNewTokenColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                />
              )}
              {(newTokenCategory === 'radius' || newTokenCategory === 'spacing') && (
                <input
                  type="number"
                  value={newTokenNum}
                  onChange={(e) => setNewTokenNum(Number(e.target.value))}
                  className="w-16 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs font-mono"
                />
              )}
            </div>
            <button
              type="submit"
              className="w-full rounded bg-neutral-900 dark:bg-neutral-100 py-1.5 text-[11px] font-semibold text-white dark:text-neutral-900"
            >
              Add Token
            </button>
          </form>

          <div className="space-y-2">
            {document.tokens.map((tok) => (
              <div
                key={tok.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{tok.name}</div>
                    <div className="text-[10px] text-neutral-400 capitalize">{tok.category}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete token ${tok.name}`}
                    onClick={() => {
                      deleteToken(tok.id);
                      scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                    }}
                    className="text-neutral-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {tok.category === 'color' && typeof tok.value === 'string' && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={tok.value}
                        onChange={(e) => {
                          updateToken(tok.id, { value: e.target.value });
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
                      />
                      <span className="font-mono text-[11px]">{tok.value}</span>
                    </div>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          bindTokenToSelection('fillTokenId', tok.id);
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="rounded bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                      >
                        Apply Fill
                      </button>
                    )}
                  </div>
                )}

                {tok.category === 'radius' && typeof tok.value === 'number' && (
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="number"
                      value={tok.value}
                      onChange={(e) => {
                        updateToken(tok.id, { value: Math.max(0, Number(e.target.value)) });
                        scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                      }}
                      className="w-16 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1.5 py-0.5 font-mono text-[11px]"
                    />
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          bindTokenToSelection('radiusTokenId', tok.id);
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="rounded bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                      >
                        Apply Radius
                      </button>
                    )}
                  </div>
                )}

                {tok.category === 'typography' && typeof tok.value === 'object' && 'fontSize' in tok.value && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-neutral-500">
                      {tok.value.fontFamily} · {tok.value.fontSize}px
                    </span>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          bindTokenToSelection('typographyTokenId', tok.id);
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="rounded bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                      >
                        Apply Type
                      </button>
                    )}
                  </div>
                )}

                {tok.category === 'shadow' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-neutral-500">Drop Shadow</span>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          bindTokenToSelection('shadowTokenId', tok.id);
                          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                        }}
                        className="rounded bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                      >
                        Apply Shadow
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assets Panel */}
      {activeTab === 'assets' && (
        <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3">
          <input
            ref={assetUploadRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleAssetUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => assetUploadRef.current?.click()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 py-2 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Image Asset</span>
          </button>

          {Object.keys(document.assets).length === 0 ? (
            <p className="py-6 text-center text-[11px] text-neutral-400">
              Drag and drop PNG, JPEG, WebP, or SVG files onto the canvas or upload here.
            </p>
          ) : (
            <div className="space-y-2">
              {Object.values(document.assets).map((asset) => (
                <AssetItemCard
                  key={asset.id}
                  asset={asset}
                  onInsert={() => {
                    const ratio = asset.width > 360 ? 360 / asset.width : 1;
                    addNode(
                      createImageNode({
                        x: 120,
                        y: 120,
                        width: Math.round(asset.width * ratio),
                        height: Math.round(asset.height * ratio),
                        assetId: asset.id,
                        name: asset.name,
                      }),
                      true,
                    );
                    scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

const AssetItemCard: React.FC<{
  asset: { id: string; name: string; width: number; height: number; mimeType: string };
  onInsert: () => void;
}> = ({ asset, onInsert }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  React.useEffect(() => {
    let active = true;
    void getAssetObjectUrl(asset.id).then((url) => {
      if (active) setThumbUrl(url);
    });
    return () => {
      active = false;
    };
  }, [asset.id]);

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 p-2">
      <div className="flex items-center gap-2 min-w-0">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={asset.name}
            className="h-9 w-9 shrink-0 rounded object-cover border border-neutral-200 dark:border-neutral-700"
          />
        ) : (
          <div className="h-9 w-9 shrink-0 rounded bg-neutral-100 dark:bg-neutral-800" />
        )}
        <div className="min-w-0">
          <div className="truncate font-medium text-[11px]">{asset.name}</div>
          <div className="text-[10px] font-mono text-neutral-400">
            {asset.width}×{asset.height}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={onInsert}
        className="shrink-0 rounded bg-neutral-100 dark:bg-neutral-800 px-2 py-1 text-[11px] font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700"
      >
        Place
      </button>
    </div>
  );
};
