import React, { useMemo, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  CheckCircle2,
  MessageSquare,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { FRAME_PRESETS } from '@/src/editor/document/nodeFactory';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';
import type {
  EffectStyle,
  FillStyle,
  FrameNode,
  ImageNode,
  PolygonNode,
  SceneNode,
  StarNode,
  StrokeStyle,
  TextNode,
} from '@/src/types/document';
import { generateId } from '@/src/utils/id';

interface RightInspectorProps {
  selectedCommentId: string | null;
  onClearSelectedComment: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  selectedCommentId,
  onClearSelectedComment,
}) => {
  const settings = useAppStore((s) => s.settings);
  const document = useEditorStore((s) => s.document);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const mode = useEditorStore((s) => s.mode);

  const updateNode = useEditorStore((s) => s.updateNode);
  const updateNodesBatch = useEditorStore((s) => s.updateNodesBatch);
  const alignSelection = useEditorStore((s) => s.alignSelection);
  const distributeSelection = useEditorStore((s) => s.distributeSelection);
  const detachSelectedInstance = useEditorStore((s) => s.detachSelectedInstance);
  const bindTokenToSelection = useEditorStore((s) => s.bindTokenToSelection);
  const setStartFrame = useEditorStore((s) => s.setStartFrame);
  const addPrototypeConnection = useEditorStore((s) => s.addPrototypeConnection);
  const updatePrototypeConnection = useEditorStore((s) => s.updatePrototypeConnection);
  const removePrototypeConnection = useEditorStore((s) => s.removePrototypeConnection);
  const addCommentReply = useEditorStore((s) => s.addCommentReply);
  const toggleResolveComment = useEditorStore((s) => s.toggleResolveComment);
  const deleteCommentThread = useEditorStore((s) => s.deleteCommentThread);
  const scheduleAutosave = useEditorStore((s) => s.scheduleAutosave);

  const [panelTab, setPanelTab] = useState<'inspector' | 'comments'>('inspector');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  React.useEffect(() => {
    if (selectedCommentId) setPanelTab('comments');
  }, [selectedCommentId]);

  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];
  }, [document]);

  if (!document || !activePage) return null;

  const selectedNodes = selectedIds
    .map((id) => activePage.nodes[id])
    .filter((n): n is SceneNode => Boolean(n));
  const primary = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const pageFrames = Object.values(activePage.nodes).filter(
    (n): n is FrameNode => n.type === 'frame',
  );
  const pageComments = document.comments.filter((c) => c.pageId === activePage.id);

  const saveAfter = () =>
    scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);

  const updateShared = (patch: Partial<SceneNode>) => {
    updateNodesBatch(
      selectedNodes.map((n) => ({ id: n.id, patch })),
      true,
    );
    saveAfter();
  };

  const colorTokens = document.tokens.filter((t) => t.category === 'color');
  const typeTokens = document.tokens.filter((t) => t.category === 'typography');

  const existingConnection = primary
    ? document.prototype.connections.find(
        (c) => c.pageId === activePage.id && c.sourceNodeId === primary.id,
      )
    : undefined;

  return (
    <aside className="hidden lg:flex w-72 shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs overflow-hidden">
      {/* Top Tabs: Properties vs Comments */}
      <div className="grid grid-cols-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60">
        <button
          type="button"
          onClick={() => setPanelTab('inspector')}
          className={`py-2.5 text-[11px] font-semibold border-b-2 transition-colors ${
            panelTab === 'inspector'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-neutral-900'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          {mode === 'prototype' ? 'Interactions' : 'Design'}
        </button>
        <button
          type="button"
          onClick={() => setPanelTab('comments')}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-semibold border-b-2 transition-colors ${
            panelTab === 'comments'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-neutral-900'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Comments ({pageComments.length})</span>
        </button>
      </div>

      {/* Comments Panel */}
      {panelTab === 'comments' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {pageComments.length === 0 ? (
            <div className="py-10 text-center text-[11px] text-neutral-400">
              Select the Comment tool (C) and click anywhere on the canvas to leave feedback.
            </div>
          ) : (
            pageComments.map((thread) => (
              <div
                key={thread.id}
                onClick={() => {
                  if (selectedCommentId === thread.id) onClearSelectedComment();
                }}
                className={`rounded-lg border p-3 space-y-2 ${
                  selectedCommentId === thread.id
                    ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[11px]">{thread.author}</div>
                    <div className="text-[10px] text-neutral-400 tabular-nums">
                      ({thread.x}, {thread.y}) · {thread.resolved ? 'Resolved' : 'Open'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={thread.resolved ? 'Reopen comment' : 'Resolve comment'}
                      onClick={() => {
                        toggleResolveComment(thread.id);
                        saveAfter();
                      }}
                      className={`p-1 rounded ${
                        thread.resolved
                          ? 'text-emerald-600'
                          : 'text-neutral-400 hover:text-emerald-600'
                      }`}
                    >
                      {thread.resolved ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      title="Delete thread"
                      onClick={() => {
                        deleteCommentThread(thread.id);
                        saveAfter();
                      }}
                      className="p-1 text-neutral-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                  {thread.text}
                </p>

                {thread.replies.length > 0 && (
                  <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2 space-y-1.5">
                    {thread.replies.map((rep) => (
                      <div key={rep.id} className="text-[11px]">
                        <span className="font-semibold">{rep.author}: </span>
                        <span className="text-neutral-600 dark:text-neutral-300">
                          {rep.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const txt = replyDrafts[thread.id] ?? '';
                    if (!txt.trim()) return;
                    addCommentReply(thread.id, 'Local Workspace', txt);
                    setReplyDrafts((prev) => ({ ...prev, [thread.id]: '' }));
                    saveAfter();
                  }}
                  className="flex gap-1.5 pt-1"
                >
                  <input
                    value={replyDrafts[thread.id] ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                    }
                    placeholder="Reply..."
                    className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-[11px] outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    className="rounded bg-neutral-900 dark:bg-neutral-100 px-2 py-1 text-[10px] font-semibold text-white dark:text-neutral-900"
                  >
                    Send
                  </button>
                </form>
              </div>
            ))
          )}
        </div>
      )}

      {/* Inspector Panel */}
      {panelTab === 'inspector' && (
        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
          {/* Empty Selection: Page & Frame Summary */}
          {selectedNodes.length === 0 && (
            <div className="p-4 space-y-4">
              <div>
                <div className="font-semibold text-[11px] text-neutral-500 mb-1">
                  Page: {activePage.name}
                </div>
                <p className="text-[11px] text-neutral-400">
                  Select an object on the canvas or in the Layers panel to inspect and edit its
                  properties.
                </p>
              </div>
              {mode === 'prototype' && pageFrames.length > 0 && (
                <div className="space-y-2">
                  <label className="block font-semibold text-[11px]">Starting Frame</label>
                  <select
                    value={document.prototype.startFrameIdByPage[activePage.id] ?? ''}
                    onChange={(e) => {
                      setStartFrame(e.target.value);
                      saveAfter();
                    }}
                    className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                  >
                    <option value="">First Frame on Page</option>
                    {pageFrames.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Prototype Mode Inspector for Selected Node */}
          {mode === 'prototype' && primary && (
            <div className="p-4 space-y-4">
              <div>
                <div className="font-semibold text-xs mb-1">{primary.name}</div>
                <div className="text-[11px] text-neutral-400">
                  Drag the blue circle on the right edge of the selection onto a target frame, or
                  configure navigation below.
                </div>
              </div>

              {primary.type === 'frame' && (
                <button
                  type="button"
                  onClick={() => {
                    setStartFrame(primary.id);
                    saveAfter();
                  }}
                  className={`w-full rounded-lg border py-1.5 text-xs font-medium ${
                    document.prototype.startFrameIdByPage[activePage.id] === primary.id
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {document.prototype.startFrameIdByPage[activePage.id] === primary.id
                    ? 'Starting Frame Active'
                    : 'Set as Starting Frame'}
                </button>
              )}

              <div className="space-y-2">
                <label className="block text-[11px] font-semibold">
                  On Click → Navigate To
                </label>
                <select
                  value={existingConnection?.targetFrameId ?? ''}
                  onChange={(e) => {
                    const targetId = e.target.value;
                    if (!targetId) {
                      if (existingConnection) removePrototypeConnection(existingConnection.id);
                    } else {
                      addPrototypeConnection({
                        sourceNodeId: primary.id,
                        targetFrameId: targetId,
                        trigger: 'click',
                        transition: existingConnection?.transition ?? 'dissolve',
                        isOverlay: existingConnection?.isOverlay ?? false,
                      });
                    }
                    saveAfter();
                  }}
                  className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                >
                  <option value="">None</option>
                  {pageFrames
                    .filter((f) => f.id !== primary.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </div>

              {existingConnection && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold">Transition</label>
                    <select
                      value={existingConnection.transition}
                      onChange={(e) => {
                        updatePrototypeConnection(existingConnection.id, {
                          transition: e.target.value as
                            | 'instant'
                            | 'dissolve'
                            | 'slide-left'
                            | 'slide-right',
                        });
                        saveAfter();
                      }}
                      className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                    >
                      <option value="instant">Instant</option>
                      <option value="dissolve">Dissolve</option>
                      <option value="slide-left">Slide Left</option>
                      <option value="slide-right">Slide Right</option>
                    </select>
                  </div>

                  <label className="flex items-center justify-between text-xs">
                    <span>Open as Overlay</span>
                    <input
                      type="checkbox"
                      checked={Boolean(existingConnection.isOverlay)}
                      onChange={(e) => {
                        updatePrototypeConnection(existingConnection.id, {
                          isOverlay: e.target.checked,
                        });
                        saveAfter();
                      }}
                      className="accent-blue-600"
                    />
                  </label>
                </>
              )}
            </div>
          )}

          {/* Design Mode Inspector */}
          {mode === 'design' && selectedNodes.length > 0 && (
            <>
              {/* Alignment Bar */}
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    title="Align Left"
                    onClick={() => {
                      alignSelection('left');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignStartVertical className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Horizontal Center"
                    onClick={() => {
                      alignSelection('center-h');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignCenterVertical className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Right"
                    onClick={() => {
                      alignSelection('right');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignEndVertical className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Top"
                    onClick={() => {
                      alignSelection('top');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignStartHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Vertical Center"
                    onClick={() => {
                      alignSelection('center-v');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignCenterHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Bottom"
                    onClick={() => {
                      alignSelection('bottom');
                      saveAfter();
                    }}
                    className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <AlignEndHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedNodes.length >= 3 && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        distributeSelection('horizontal');
                        saveAfter();
                      }}
                      className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 py-1 text-[11px] hover:bg-neutral-50 dark:hover:bg-neutral-800"
                    >
                      Distribute H
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        distributeSelection('vertical');
                        saveAfter();
                      }}
                      className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 py-1 text-[11px] hover:bg-neutral-50 dark:hover:bg-neutral-800"
                    >
                      Distribute V
                    </button>
                  </div>
                )}
              </div>

              {/* Multi-Selection Summary */}
              {!primary && (
                <div className="p-3 space-y-2">
                  <div className="font-semibold text-[11px]">
                    {selectedNodes.length} Objects Selected
                  </div>
                  <label className="flex items-center justify-between">
                    <span className="text-neutral-500">Opacity</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={Math.round(selectedNodes[0].opacity * 100)}
                      onChange={(e) =>
                        updateShared({
                          opacity: Math.max(0, Math.min(1, Number(e.target.value) / 100)),
                        })
                      }
                      className="w-20 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 font-mono tabular-nums"
                    />
                  </label>
                </div>
              )}

              {/* Single Selection Properties */}
              {primary && (
                <>
                  {/* Component Instance Header */}
                  {primary.type === 'instance' && (
                    <div className="p-3 bg-violet-50/50 dark:bg-violet-950/20 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-violet-700 dark:text-violet-300">
                          Component Instance
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            detachSelectedInstance();
                            saveAfter();
                          }}
                          className="rounded border border-violet-300 dark:border-violet-700 px-2 py-0.5 text-[11px] text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/40"
                        >
                          Detach
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Frame Presets & Clipping */}
                  {primary.type === 'frame' && (
                    <div className="p-3 space-y-2.5">
                      <div className="font-semibold text-[11px]">Frame</div>
                      <select
                        value=""
                        onChange={(e) => {
                          const preset = FRAME_PRESETS.find((p) => p.id === e.target.value);
                          if (preset) {
                            updateNode(primary.id, {
                              width: preset.width,
                              height: preset.height,
                              name: preset.label,
                            });
                            saveAfter();
                          }
                        }}
                        className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs"
                      >
                        <option value="">Apply Frame Preset...</option>
                        {FRAME_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} ({p.width}×{p.height})
                          </option>
                        ))}
                      </select>
                      <label className="flex items-center justify-between text-xs">
                        <span className="text-neutral-600 dark:text-neutral-400">
                          Clip content
                        </span>
                        <input
                          type="checkbox"
                          checked={primary.clipContent}
                          onChange={(e) => {
                            updateNode(primary.id, { clipContent: e.target.checked });
                            saveAfter();
                          }}
                          className="accent-blue-600"
                        />
                      </label>
                    </div>
                  )}

                  {/* Transform (X, Y, W, H, Rotation, Radius, Opacity) */}
                  <div className="p-3 space-y-2.5">
                    <div className="font-semibold text-[11px]">Layout &amp; Transform</div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'X', val: primary.x, key: 'x' as const },
                        { label: 'Y', val: primary.y, key: 'y' as const },
                        { label: 'W', val: primary.width, key: 'width' as const },
                        { label: 'H', val: primary.height, key: 'height' as const },
                      ].map((f) => (
                        <label
                          key={f.key}
                          className="flex items-center gap-1.5 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1"
                        >
                          <span className="text-[10px] font-medium text-neutral-400">
                            {f.label}
                          </span>
                          <input
                            type="number"
                            value={Math.round(f.val)}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              const safeVal =
                                f.key === 'width' || f.key === 'height'
                                  ? Math.max(4, n)
                                  : n;
                              updateNode(primary.id, { [f.key]: safeVal });
                              saveAfter();
                            }}
                            className="w-full bg-transparent font-mono text-[11px] tabular-nums outline-none"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center gap-1.5 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1">
                        <span className="text-[10px] text-neutral-400">Rot°</span>
                        <input
                          type="number"
                          value={Math.round(primary.rotation)}
                          onChange={(e) => {
                            updateNode(primary.id, { rotation: Number(e.target.value) });
                            saveAfter();
                          }}
                          className="w-full bg-transparent font-mono text-[11px] tabular-nums outline-none"
                        />
                      </label>

                      <label className="flex items-center gap-1.5 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1">
                        <span className="text-[10px] text-neutral-400">Op%</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={Math.round(primary.opacity * 100)}
                          onChange={(e) => {
                            updateNode(primary.id, {
                              opacity: Math.max(0, Math.min(1, Number(e.target.value) / 100)),
                            });
                            saveAfter();
                          }}
                          className="w-full bg-transparent font-mono text-[11px] tabular-nums outline-none"
                        />
                      </label>
                    </div>

                    {'cornerRadius' in primary && (
                      <label className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-neutral-500">Corner Radius</span>
                        <input
                          type="number"
                          min={0}
                          value={primary.cornerRadius ?? 0}
                          onChange={(e) => {
                            updateNode(primary.id, {
                              cornerRadius: Math.max(0, Number(e.target.value)),
                            });
                            saveAfter();
                          }}
                          className="w-20 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 font-mono text-[11px] tabular-nums"
                        />
                      </label>
                    )}

                    {primary.type === 'polygon' && (
                      <label className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-neutral-500">Polygon Sides</span>
                        <input
                          type="number"
                          min={3}
                          max={24}
                          value={(primary as PolygonNode).sides}
                          onChange={(e) => {
                            updateNode(primary.id, {
                              sides: Math.max(3, Math.min(24, Number(e.target.value))),
                            } as Partial<PolygonNode>);
                            saveAfter();
                          }}
                          className="w-20 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 font-mono text-[11px]"
                        />
                      </label>
                    )}

                    {primary.type === 'star' && (
                      <div className="space-y-1.5">
                        <label className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-neutral-500">Star Points</span>
                          <input
                            type="number"
                            min={3}
                            max={24}
                            value={(primary as StarNode).pointsCount}
                            onChange={(e) => {
                              updateNode(primary.id, {
                                pointsCount: Math.max(3, Math.min(24, Number(e.target.value))),
                              } as Partial<StarNode>);
                              saveAfter();
                            }}
                            className="w-20 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 font-mono text-[11px]"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Image Properties */}
                  {primary.type === 'image' && (
                    <div className="p-3 space-y-2">
                      <div className="font-semibold text-[11px]">Image Fit</div>
                      <select
                        value={(primary as ImageNode).fitMode}
                        onChange={(e) => {
                          updateNode(primary.id, {
                            fitMode: e.target.value as 'cover' | 'contain' | 'fill',
                          } as Partial<ImageNode>);
                          saveAfter();
                        }}
                        className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-xs"
                      >
                        <option value="cover">Cover (Crop to Fill)</option>
                        <option value="contain">Contain (Fit Inside)</option>
                        <option value="fill">Stretch</option>
                      </select>
                    </div>
                  )}

                  {/* Typography Properties */}
                  {primary.type === 'text' && (
                    <div className="p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[11px]">Typography</span>
                        {typeTokens.length > 0 && (
                          <select
                            aria-label="Bind Typography Token"
                            value={primary.tokenBindings?.typographyTokenId ?? ''}
                            onChange={(e) => {
                              bindTokenToSelection(
                                'typographyTokenId',
                                e.target.value || undefined,
                              );
                              saveAfter();
                            }}
                            className="max-w-28 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 text-[10px]"
                          >
                            <option value="">Custom</option>
                            {typeTokens.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <select
                        value={(primary as TextNode).fontFamily}
                        onChange={(e) => {
                          updateNode(primary.id, { fontFamily: e.target.value } as Partial<TextNode>);
                          saveAfter();
                        }}
                        className="w-full rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                      >
                        <option value="DM Sans">DM Sans</option>
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                        <option value="JetBrains Mono">JetBrains Mono</option>
                        <option value="Georgia">Georgia</option>
                        <option value="system-ui">System Sans</option>
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1">
                          <span className="text-[10px] text-neutral-400">Size</span>
                          <input
                            type="number"
                            min={8}
                            max={240}
                            value={(primary as TextNode).fontSize}
                            onChange={(e) => {
                              updateNode(primary.id, {
                                fontSize: Math.max(8, Number(e.target.value)),
                              } as Partial<TextNode>);
                              saveAfter();
                            }}
                            className="w-full bg-transparent font-mono text-[11px] outline-none"
                          />
                        </label>
                        <select
                          value={(primary as TextNode).fontWeight}
                          onChange={(e) => {
                            updateNode(primary.id, {
                              fontWeight: Number(e.target.value),
                            } as Partial<TextNode>);
                            saveAfter();
                          }}
                          className="rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1.5 py-1 text-[11px]"
                        >
                          <option value={400}>Regular 400</option>
                          <option value={500}>Medium 500</option>
                          <option value={600}>SemiBold 600</option>
                          <option value={700}>Bold 700</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1">
                          <span className="text-[10px] text-neutral-400">LH</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0.8}
                            max={3}
                            value={(primary as TextNode).lineHeight}
                            onChange={(e) => {
                              updateNode(primary.id, {
                                lineHeight: Math.max(0.8, Number(e.target.value)),
                              } as Partial<TextNode>);
                              saveAfter();
                            }}
                            className="w-full bg-transparent font-mono text-[11px] outline-none"
                          />
                        </label>
                        <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-2 py-1">
                          <span className="text-[10px] text-neutral-400">LS</span>
                          <input
                            type="number"
                            step={0.5}
                            value={(primary as TextNode).letterSpacing}
                            onChange={(e) => {
                              updateNode(primary.id, {
                                letterSpacing: Number(e.target.value),
                              } as Partial<TextNode>);
                              saveAfter();
                            }}
                            className="w-full bg-transparent font-mono text-[11px] outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {(['left', 'center', 'right'] as const).map((al) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() => {
                              updateNode(primary.id, { textAlign: al } as Partial<TextNode>);
                              saveAfter();
                            }}
                            className={`rounded border py-1 text-[11px] capitalize ${
                              (primary as TextNode).textAlign === al
                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600'
                                : 'border-neutral-200 dark:border-neutral-700'
                            }`}
                          >
                            {al}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Fill Section */}
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[11px]">Fill</span>
                      <div className="flex items-center gap-1">
                        {colorTokens.length > 0 && (
                          <select
                            aria-label="Fill Token"
                            value={primary.tokenBindings?.fillTokenId ?? ''}
                            onChange={(e) => {
                              bindTokenToSelection('fillTokenId', e.target.value || undefined);
                              saveAfter();
                            }}
                            className="max-w-24 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 text-[10px]"
                          >
                            <option value="">Token</option>
                            {colorTokens.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          aria-label="Add Fill"
                          onClick={() => {
                            const newFill: FillStyle = {
                              id: generateId('fill'),
                              type: 'solid',
                              color: '#3B82F6',
                              opacity: 1,
                              visible: true,
                            };
                            updateNode(primary.id, { fills: [...primary.fills, newFill] });
                            saveAfter();
                          }}
                          className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {primary.fills.map((fill, idx) => (
                      <div key={fill.id} className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={fill.color.startsWith('#') ? fill.color : '#CBD5E1'}
                            onChange={(e) => {
                              const nextFills = primary.fills.map((f, i) =>
                                i === idx ? { ...f, color: e.target.value } : f,
                              );
                              updateNode(primary.id, { fills: nextFills });
                              saveAfter();
                            }}
                            className="h-6 w-8 cursor-pointer rounded border border-neutral-200 bg-transparent"
                          />
                          <input
                            value={fill.color}
                            onChange={(e) => {
                              const nextFills = primary.fills.map((f, i) =>
                                i === idx ? { ...f, color: e.target.value } : f,
                              );
                              updateNode(primary.id, { fills: nextFills });
                              saveAfter();
                            }}
                            className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1.5 py-1 font-mono text-[11px]"
                          />
                          <select
                            value={fill.type}
                            onChange={(e) => {
                              const typeVal = e.target.value as FillStyle['type'];
                              const nextFills = primary.fills.map((f, i) =>
                                i === idx
                                  ? {
                                      ...f,
                                      type: typeVal,
                                      gradientStops: f.gradientStops ?? [
                                        { offset: 0, color: f.color },
                                        { offset: 1, color: '#1E293B' },
                                      ],
                                      gradientAngle: f.gradientAngle ?? 135,
                                    }
                                  : f,
                              );
                              updateNode(primary.id, { fills: nextFills });
                              saveAfter();
                            }}
                            className="rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-1 text-[10px]"
                          >
                            <option value="solid">Solid</option>
                            <option value="linear-gradient">Linear</option>
                            <option value="radial-gradient">Radial</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              updateNode(primary.id, {
                                fills: primary.fills.filter((_, i) => i !== idx),
                              });
                              saveAfter();
                            }}
                            className="text-neutral-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        {fill.type !== 'solid' && fill.gradientStops && (
                          <div className="flex items-center gap-2 pl-2">
                            <span className="text-[10px] text-neutral-400">End</span>
                            <input
                              type="color"
                              value={fill.gradientStops[1]?.color ?? '#1E293B'}
                              onChange={(e) => {
                                const nextFills = primary.fills.map((f, i) =>
                                  i === idx
                                    ? {
                                        ...f,
                                        gradientStops: [
                                          { offset: 0, color: f.color },
                                          { offset: 1, color: e.target.value },
                                        ],
                                      }
                                    : f,
                                );
                                updateNode(primary.id, { fills: nextFills });
                                saveAfter();
                              }}
                              className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
                            />
                            {fill.type === 'linear-gradient' && (
                              <input
                                type="number"
                                value={fill.gradientAngle ?? 135}
                                onChange={(e) => {
                                  const nextFills = primary.fills.map((f, i) =>
                                    i === idx
                                      ? { ...f, gradientAngle: Number(e.target.value) }
                                      : f,
                                  );
                                  updateNode(primary.id, { fills: nextFills });
                                  saveAfter();
                                }}
                                className="w-14 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 font-mono text-[10px]"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Stroke Section */}
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[11px]">Stroke</span>
                      <button
                        type="button"
                        aria-label="Add Stroke"
                        onClick={() => {
                          const newStroke: StrokeStyle = {
                            id: generateId('stk'),
                            color: '#0F172A',
                            width: 1.5,
                            opacity: 1,
                            visible: true,
                          };
                          updateNode(primary.id, {
                            strokes: [...primary.strokes, newStroke],
                          });
                          saveAfter();
                        }}
                        className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {primary.strokes.map((stk, idx) => (
                      <div key={stk.id} className="flex items-center gap-2">
                        <input
                          type="color"
                          value={stk.color.startsWith('#') ? stk.color : '#0F172A'}
                          onChange={(e) => {
                            const nextStrokes = primary.strokes.map((s, i) =>
                              i === idx ? { ...s, color: e.target.value } : s,
                            );
                            updateNode(primary.id, { strokes: nextStrokes });
                            saveAfter();
                          }}
                          className="h-6 w-8 cursor-pointer rounded border border-neutral-200 bg-transparent"
                        />
                        <input
                          type="number"
                          min={0}
                          max={64}
                          step={0.5}
                          value={stk.width}
                          onChange={(e) => {
                            const nextStrokes = primary.strokes.map((s, i) =>
                              i === idx
                                ? { ...s, width: Math.max(0, Number(e.target.value)) }
                                : s,
                            );
                            updateNode(primary.id, { strokes: nextStrokes });
                            saveAfter();
                          }}
                          className="w-16 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1.5 py-1 font-mono text-[11px]"
                        />
                        <select
                          value={stk.dashArray?.length ? 'dashed' : 'solid'}
                          onChange={(e) => {
                            const dash = e.target.value === 'dashed' ? [6, 4] : undefined;
                            const nextStrokes = primary.strokes.map((s, i) =>
                              i === idx ? { ...s, dashArray: dash } : s,
                            );
                            updateNode(primary.id, { strokes: nextStrokes });
                            saveAfter();
                          }}
                          className="flex-1 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-1 text-[10px]"
                        >
                          <option value="solid">Solid</option>
                          <option value="dashed">Dashed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            updateNode(primary.id, {
                              strokes: primary.strokes.filter((_, i) => i !== idx),
                            });
                            saveAfter();
                          }}
                          className="text-neutral-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Effects Section */}
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[11px]">Effects</span>
                      <button
                        type="button"
                        aria-label="Add Effect"
                        onClick={() => {
                          const fx: EffectStyle = {
                            id: generateId('fx'),
                            type: 'drop-shadow',
                            color: 'rgba(15, 23, 42, 0.16)',
                            offsetX: 0,
                            offsetY: 6,
                            blur: 16,
                            visible: true,
                          };
                          updateNode(primary.id, { effects: [...primary.effects, fx] });
                          saveAfter();
                        }}
                        className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {primary.effects.map((fx, idx) => (
                      <div key={fx.id} className="space-y-1.5 rounded border border-neutral-100 dark:border-neutral-800 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={fx.type}
                            onChange={(e) => {
                              const next = primary.effects.map((item, i) =>
                                i === idx
                                  ? { ...item, type: e.target.value as EffectStyle['type'] }
                                  : item,
                              );
                              updateNode(primary.id, { effects: next });
                              saveAfter();
                            }}
                            className="rounded border border-neutral-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 text-[11px]"
                          >
                            <option value="drop-shadow">Drop Shadow</option>
                            <option value="layer-blur">Layer Blur</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              updateNode(primary.id, {
                                effects: primary.effects.filter((_, i) => i !== idx),
                              });
                              saveAfter();
                            }}
                            className="text-neutral-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-1.5 py-0.5">
                            <span className="text-[10px] text-neutral-400">X</span>
                            <input
                              type="number"
                              value={fx.offsetX}
                              onChange={(e) => {
                                const next = primary.effects.map((item, i) =>
                                  i === idx ? { ...item, offsetX: Number(e.target.value) } : item,
                                );
                                updateNode(primary.id, { effects: next });
                                saveAfter();
                              }}
                              className="w-full bg-transparent font-mono text-[10px] outline-none"
                            />
                          </label>
                          <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-1.5 py-0.5">
                            <span className="text-[10px] text-neutral-400">Y</span>
                            <input
                              type="number"
                              value={fx.offsetY}
                              onChange={(e) => {
                                const next = primary.effects.map((item, i) =>
                                  i === idx ? { ...item, offsetY: Number(e.target.value) } : item,
                                );
                                updateNode(primary.id, { effects: next });
                                saveAfter();
                              }}
                              className="w-full bg-transparent font-mono text-[10px] outline-none"
                            />
                          </label>
                          <label className="flex items-center gap-1 rounded border border-neutral-200 dark:border-neutral-700 px-1.5 py-0.5">
                            <span className="text-[10px] text-neutral-400">B</span>
                            <input
                              type="number"
                              min={0}
                              value={fx.blur}
                              onChange={(e) => {
                                const next = primary.effects.map((item, i) =>
                                  i === idx
                                    ? { ...item, blur: Math.max(0, Number(e.target.value)) }
                                    : item,
                                );
                                updateNode(primary.id, { effects: next });
                                saveAfter();
                              }}
                              className="w-full bg-transparent font-mono text-[10px] outline-none"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
};
