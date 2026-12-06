import { create } from 'zustand';
import {
  buildComponentFromSelection,
  instantiateComponent,
  syncComponentToPages,
} from '@/src/editor/document/componentEngine';
import {
  getNodeWorldOrigin,
  getNodeWorldRect,
  getSelectionWorldBounds,
  type ViewportState,
} from '@/src/editor/transforms/coordinates';
import { localProjectRepository } from '@/src/services/storage/indexedDbStorage';
import type {
  AssetReference,
  AtelierDocument,
  CommentThread,
  DesignToken,
  GroupNode,
  InstanceNode,
  Page,
  PrototypeConnection,
  SceneNode,
} from '@/src/types/document';
import type { EditorTool, SaveStatus } from '@/src/types/settings';
import { generateId } from '@/src/utils/id';

const MAX_HISTORY = 80;

interface HistorySnapshot {
  pages: Page[];
  activePageId: string;
  tokens: DesignToken[];
  components: AtelierDocument['components'];
  prototype: AtelierDocument['prototype'];
}

function captureSnapshot(doc: AtelierDocument): HistorySnapshot {
  return structuredClone({
    pages: doc.pages,
    activePageId: doc.activePageId,
    tokens: doc.tokens,
    components: doc.components,
    prototype: doc.prototype,
  });
}

function collectSubtreeIds(
  rootId: string,
  nodes: Record<string, SceneNode>,
  acc: string[] = [],
): string[] {
  const n = nodes[rootId];
  if (!n) return acc;
  acc.push(rootId);
  if ('children' in n && Array.isArray(n.children)) {
    for (const cid of n.children) {
      collectSubtreeIds(cid, nodes, acc);
    }
  }
  return acc;
}

function isDescendant(
  potentialChildId: string,
  potentialAncestorId: string,
  nodes: Record<string, SceneNode>,
): boolean {
  let curr: SceneNode | undefined = nodes[potentialChildId];
  const visited = new Set<string>();
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.id === potentialAncestorId) return true;
    curr = curr.parentId ? nodes[curr.parentId] : undefined;
  }
  return false;
}

function buildThumbnailSvg(doc: AtelierDocument): string {
  const page = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
  if (!page) return '';
  const bounds = getSelectionWorldBounds(page.rootIds, page.nodes);
  if (!bounds || bounds.width === 0 || bounds.height === 0) return '';

  const rects: string[] = [];
  const walk = (ids: string[], ox: number, oy: number) => {
    for (const id of ids) {
      const n = page.nodes[id];
      if (!n || !n.visible) continue;
      const x = ox + n.x;
      const y = oy + n.y;
      const fill =
        n.type === 'frame'
          ? n.fills[0]?.color ?? n.backgroundColor
          : n.fills[0]?.color ?? (n.type === 'text' ? '#334155' : '#94A3B8');
      if (n.type === 'ellipse') {
        rects.push(
          `<ellipse cx="${(x + n.width / 2).toFixed(1)}" cy="${(y + n.height / 2).toFixed(1)}" rx="${(n.width / 2).toFixed(1)}" ry="${(n.height / 2).toFixed(1)}" fill="${fill}" opacity="${n.opacity}" />`,
        );
      } else if (n.type !== 'group' && n.type !== 'instance') {
        const rx = 'cornerRadius' in n ? n.cornerRadius : 0;
        rects.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${n.width.toFixed(1)}" height="${n.height.toFixed(1)}" rx="${rx}" fill="${fill}" opacity="${n.opacity}" />`,
        );
      }
      if ('children' in n && Array.isArray(n.children)) {
        walk(n.children, x, y);
      }
    }
  };
  walk(page.rootIds, 0, 0);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" preserveAspectRatio="xMidYMid meet">${rects.slice(0, 120).join('')}</svg>`;
}

interface EditorState {
  document: AtelierDocument | null;
  viewport: ViewportState;
  selectedIds: string[];
  activeTool: EditorTool;
  mode: 'design' | 'prototype';
  editingTextId: string | null;
  editingComponentId: string | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: string | null;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  pendingTransactionSnapshot: HistorySnapshot | null;
  clipboard: { rootIds: string[]; nodes: Record<string, SceneNode> } | null;

  loadDocument: (id: string, defaultZoom?: 'fit' | '100', containerSize?: { width: number; height: number }) => Promise<boolean>;
  unloadDocument: () => void;
  setDocumentName: (name: string) => void;
  setViewport: (partial: Partial<ViewportState>) => void;
  zoomToFit: (containerWidth: number, containerHeight: number) => void;
  zoomToSelection: (containerWidth: number, containerHeight: number) => void;
  zoomTo100: (containerWidth: number, containerHeight: number) => void;
  setActiveTool: (tool: EditorTool) => void;
  setMode: (mode: 'design' | 'prototype') => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectId: (id: string) => void;
  setEditingTextId: (id: string | null) => void;
  setEditingComponentId: (id: string | null) => void;

  beginTransaction: () => void;
  commitTransaction: () => void;
  undo: () => void;
  redo: () => void;

  addNode: (node: SceneNode, selectAfter?: boolean) => void;
  updateNode: (nodeId: string, updater: Partial<SceneNode> | ((n: SceneNode) => SceneNode), recordHistory?: boolean) => void;
  updateNodesBatch: (updates: Array<{ id: string; patch: Partial<SceneNode> }>, recordHistory?: boolean) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  selectAllOnPage: () => void;

  groupSelection: () => void;
  ungroupSelection: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  bringToFront: () => void;
  sendToBack: () => void;
  reorderLayer: (draggedId: string, targetId: string, position: 'before' | 'after' | 'inside') => void;
  alignSelection: (alignment: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => void;
  distributeSelection: (axis: 'horizontal' | 'vertical') => void;

  addPage: (name?: string) => void;
  renamePage: (pageId: string, name: string) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  setActivePage: (pageId: string) => void;

  addToken: (token: DesignToken) => void;
  updateToken: (tokenId: string, patch: Partial<DesignToken>) => void;
  deleteToken: (tokenId: string) => void;
  bindTokenToSelection: (bindingKey: keyof NonNullable<SceneNode['tokenBindings']>, tokenId: string | undefined) => void;

  createComponentFromSelection: (name: string, category: string) => void;
  insertComponentInstance: (componentId: string, x: number, y: number) => void;
  updateComponentNode: (componentId: string, nodeId: string, patch: Partial<SceneNode>) => void;
  detachSelectedInstance: () => void;

  setStartFrame: (frameId: string) => void;
  addPrototypeConnection: (conn: Omit<PrototypeConnection, 'id' | 'pageId'>) => void;
  updatePrototypeConnection: (id: string, patch: Partial<PrototypeConnection>) => void;
  removePrototypeConnection: (id: string) => void;

  addCommentThread: (thread: Omit<CommentThread, 'id' | 'createdAt' | 'replies' | 'resolved'>) => void;
  addCommentReply: (threadId: string, author: string, text: string) => void;
  toggleResolveComment: (threadId: string) => void;
  deleteCommentThread: (threadId: string) => void;

  registerAsset: (asset: AssetReference) => void;

  saveNow: () => Promise<boolean>;
  scheduleAutosave: (autosaveEnabled: boolean, delayMs: number) => void;
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function getActivePage(doc: AtelierDocument): Page {
  return doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
}

function replaceActivePage(doc: AtelierDocument, nextPage: Page): AtelierDocument {
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) => (p.id === nextPage.id ? nextPage : p)),
  };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  document: null,
  viewport: { panX: 120, panY: 80, zoom: 1 },
  selectedIds: [],
  activeTool: 'select',
  mode: 'design',
  editingTextId: null,
  editingComponentId: null,
  saveStatus: 'saved-local',
  saveError: null,
  lastSavedAt: null,
  past: [],
  future: [],
  pendingTransactionSnapshot: null,
  clipboard: null,

  async loadDocument(id, defaultZoom = 'fit', containerSize = { width: 960, height: 680 }) {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    const doc = await localProjectRepository.getProject(id);
    if (!doc) return false;

    set({
      document: doc,
      selectedIds: [],
      activeTool: 'select',
      mode: 'design',
      editingTextId: null,
      editingComponentId: null,
      saveStatus: 'saved-local',
      saveError: null,
      lastSavedAt: doc.updatedAt,
      past: [],
      future: [],
      pendingTransactionSnapshot: null,
    });

    if (defaultZoom === 'fit') {
      get().zoomToFit(containerSize.width, containerSize.height);
    } else {
      get().zoomTo100(containerSize.width, containerSize.height);
    }
    return true;
  },

  unloadDocument() {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    set({
      document: null,
      selectedIds: [],
      editingTextId: null,
      editingComponentId: null,
      past: [],
      future: [],
      pendingTransactionSnapshot: null,
    });
  },

  setDocumentName(name) {
    const doc = get().document;
    const trimmed = name.trim();
    if (!doc || !trimmed) return;
    set({
      document: { ...doc, name: trimmed, updatedAt: new Date().toISOString() },
      saveStatus: 'unsaved',
    });
  },

  setViewport(partial) {
    const curr = get().viewport;
    const zoom =
      partial.zoom !== undefined
        ? Math.max(0.08, Math.min(8, partial.zoom))
        : curr.zoom;
    set({
      viewport: {
        panX: partial.panX ?? curr.panX,
        panY: partial.panY ?? curr.panY,
        zoom,
      },
    });
  },

  zoomToFit(containerWidth, containerHeight) {
    const doc = get().document;
    if (!doc) return;
    const page = getActivePage(doc);
    const bounds = getSelectionWorldBounds(page.rootIds, page.nodes);
    if (!bounds || bounds.width === 0 || bounds.height === 0) {
      set({
        viewport: {
          panX: containerWidth / 2 - 200,
          panY: containerHeight / 2 - 150,
          zoom: 1,
        },
      });
      return;
    }
    const pad = 72;
    const availW = Math.max(200, containerWidth - pad * 2);
    const availH = Math.max(200, containerHeight - pad * 2);
    const zoom = Math.max(0.1, Math.min(1.5, Math.min(availW / bounds.width, availH / bounds.height)));
    const panX = (containerWidth - bounds.width * zoom) / 2 - bounds.x * zoom;
    const panY = (containerHeight - bounds.height * zoom) / 2 - bounds.y * zoom;
    set({ viewport: { panX, panY, zoom } });
  },

  zoomToSelection(containerWidth, containerHeight) {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) {
      get().zoomToFit(containerWidth, containerHeight);
      return;
    }
    const page = getActivePage(doc);
    const bounds = getSelectionWorldBounds(selectedIds, page.nodes);
    if (!bounds || bounds.width === 0 || bounds.height === 0) return;
    const pad = 96;
    const availW = Math.max(200, containerWidth - pad * 2);
    const availH = Math.max(200, containerHeight - pad * 2);
    const zoom = Math.max(0.15, Math.min(4, Math.min(availW / bounds.width, availH / bounds.height)));
    const panX = (containerWidth - bounds.width * zoom) / 2 - bounds.x * zoom;
    const panY = (containerHeight - bounds.height * zoom) / 2 - bounds.y * zoom;
    set({ viewport: { panX, panY, zoom } });
  },

  zoomTo100(containerWidth, containerHeight) {
    const doc = get().document;
    if (!doc) {
      set({ viewport: { panX: 120, panY: 80, zoom: 1 } });
      return;
    }
    const page = getActivePage(doc);
    const bounds = getSelectionWorldBounds(page.rootIds, page.nodes);
    if (!bounds) {
      set({ viewport: { panX: 120, panY: 80, zoom: 1 } });
      return;
    }
    const panX = (containerWidth - bounds.width) / 2 - bounds.x;
    const panY = Math.max(48, (containerHeight - bounds.height) / 2 - bounds.y);
    set({ viewport: { panX, panY, zoom: 1 } });
  },

  setActiveTool(tool) {
    set({ activeTool: tool, editingTextId: null });
  },

  setMode(mode) {
    set({ mode, editingTextId: null, activeTool: 'select' });
  },

  setSelectedIds(ids) {
    set({ selectedIds: ids });
  },

  toggleSelectId(id) {
    const curr = get().selectedIds;
    if (curr.includes(id)) {
      set({ selectedIds: curr.filter((x) => x !== id) });
    } else {
      set({ selectedIds: [...curr, id] });
    }
  },

  setEditingTextId(id) {
    set({ editingTextId: id });
  },

  setEditingComponentId(id) {
    set({ editingComponentId: id });
  },

  beginTransaction() {
    const doc = get().document;
    if (!doc) return;
    if (!get().pendingTransactionSnapshot) {
      set({ pendingTransactionSnapshot: captureSnapshot(doc) });
    }
  },

  commitTransaction() {
    const pending = get().pendingTransactionSnapshot;
    const doc = get().document;
    if (!pending || !doc) {
      set({ pendingTransactionSnapshot: null });
      return;
    }
    const past = [...get().past, pending].slice(-MAX_HISTORY);
    set({
      past,
      future: [],
      pendingTransactionSnapshot: null,
      saveStatus: 'unsaved',
    });
  },

  undo() {
    const { past, future, document: doc } = get();
    if (!doc || past.length === 0) return;
    const previous = past[past.length - 1];
    const currentSnapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        pages: previous.pages,
        activePageId: previous.activePageId,
        tokens: previous.tokens,
        components: previous.components,
        prototype: previous.prototype,
        updatedAt: new Date().toISOString(),
      },
      past: past.slice(0, -1),
      future: [currentSnapshot, ...future].slice(0, MAX_HISTORY),
      selectedIds: [],
      editingTextId: null,
      saveStatus: 'unsaved',
    });
  },

  redo() {
    const { past, future, document: doc } = get();
    if (!doc || future.length === 0) return;
    const next = future[0];
    const currentSnapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        pages: next.pages,
        activePageId: next.activePageId,
        tokens: next.tokens,
        components: next.components,
        prototype: next.prototype,
        updatedAt: new Date().toISOString(),
      },
      past: [...past, currentSnapshot].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedIds: [],
      editingTextId: null,
      saveStatus: 'unsaved',
    });
  },

  addNode(node, selectAfter = true) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    const page = getActivePage(doc);

    const nextNodes = { ...page.nodes, [node.id]: node };
    let nextRootIds = [...page.rootIds];

    if (node.parentId && nextNodes[node.parentId]) {
      const parent = nextNodes[node.parentId];
      if ('children' in parent && Array.isArray(parent.children)) {
        nextNodes[node.parentId] = {
          ...parent,
          children: [...parent.children, node.id],
        } as SceneNode;
      } else {
        node.parentId = null;
        nextRootIds.push(node.id);
      }
    } else {
      nextRootIds.push(node.id);
    }

    const nextPage: Page = { ...page, rootIds: nextRootIds, nodes: nextNodes };
    set({
      document: replaceActivePage(doc, nextPage),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      selectedIds: selectAfter ? [node.id] : get().selectedIds,
      saveStatus: 'unsaved',
    });
  },

  updateNode(nodeId, updater, recordHistory = true) {
    const doc = get().document;
    if (!doc) return;
    const page = getActivePage(doc);
    const existing = page.nodes[nodeId];
    if (!existing) return;

    const snapshot = recordHistory ? captureSnapshot(doc) : null;
    const updated =
      typeof updater === 'function'
        ? updater(existing)
        : ({ ...existing, ...updater } as SceneNode);

    // Track instance child overrides automatically if inside an instance
    if (existing.componentChildRefId) {
      const changedKeys = Object.keys(updated).filter((k) => {
        if (k === 'overriddenFields' || k === 'x' || k === 'y') return false;
        return (
          JSON.stringify((existing as unknown as Record<string, unknown>)[k]) !==
          JSON.stringify((updated as unknown as Record<string, unknown>)[k])
        );
      });
      if (changedKeys.length > 0) {
        const merged = new Set([...(existing.overriddenFields ?? []), ...changedKeys]);
        updated.overriddenFields = Array.from(merged);
      }
    }

    const nextPage: Page = {
      ...page,
      nodes: { ...page.nodes, [nodeId]: updated },
    };

    set({
      document: replaceActivePage(doc, nextPage),
      past: snapshot ? [...get().past, snapshot].slice(-MAX_HISTORY) : get().past,
      future: snapshot ? [] : get().future,
      saveStatus: 'unsaved',
    });
  },

  updateNodesBatch(updates, recordHistory = true) {
    const doc = get().document;
    if (!doc || updates.length === 0) return;
    const page = getActivePage(doc);
    const snapshot = recordHistory ? captureSnapshot(doc) : null;
    const nextNodes = { ...page.nodes };

    for (const { id, patch } of updates) {
      const existing = nextNodes[id];
      if (!existing) continue;
      nextNodes[id] = { ...existing, ...patch } as SceneNode;
    }

    const nextPage: Page = { ...page, nodes: nextNodes };
    set({
      document: replaceActivePage(doc, nextPage),
      past: snapshot ? [...get().past, snapshot].slice(-MAX_HISTORY) : get().past,
      future: snapshot ? [] : get().future,
      saveStatus: 'unsaved',
    });
  },

  deleteSelection() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;

    const page = getActivePage(doc);
    const snapshot = captureSnapshot(doc);
    const toRemove = new Set<string>();
    for (const id of selectedIds) {
      if (page.nodes[id]) {
        for (const subId of collectSubtreeIds(id, page.nodes, [])) {
          toRemove.add(subId);
        }
      }
    }

    const nextNodes: Record<string, SceneNode> = {};
    for (const [id, node] of Object.entries(page.nodes)) {
      if (toRemove.has(id)) continue;
      if ('children' in node && Array.isArray(node.children)) {
        nextNodes[id] = {
          ...node,
          children: node.children.filter((cid) => !toRemove.has(cid)),
        } as SceneNode;
      } else {
        nextNodes[id] = node;
      }
    }

    const nextRootIds = page.rootIds.filter((id) => !toRemove.has(id));
    const nextConnections = doc.prototype.connections.filter(
      (c) => !toRemove.has(c.sourceNodeId) && !toRemove.has(c.targetFrameId),
    );

    const nextDoc = replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes });
    nextDoc.prototype = { ...doc.prototype, connections: nextConnections };

    set({
      document: nextDoc,
      selectedIds: [],
      editingTextId: null,
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  duplicateSelection() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    get().copySelection();
    const clipboard = get().clipboard;
    if (!clipboard) return;
    get().pasteClipboard();
  },

  copySelection() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    const page = getActivePage(doc);

    // Filter out descendants if their ancestor is already selected
    const topSelected = selectedIds.filter((id) => {
      let curr = page.nodes[id]?.parentId;
      while (curr) {
        if (selectedIds.includes(curr)) return false;
        curr = page.nodes[curr]?.parentId ?? null;
      }
      return Boolean(page.nodes[id]);
    });

    const nodes: Record<string, SceneNode> = {};
    for (const rootId of topSelected) {
      for (const subId of collectSubtreeIds(rootId, page.nodes, [])) {
        nodes[subId] = structuredClone(page.nodes[subId]);
      }
    }
    set({ clipboard: { rootIds: topSelected, nodes } });
  },

  pasteClipboard() {
    const doc = get().document;
    const clipboard = get().clipboard;
    if (!doc || !clipboard || clipboard.rootIds.length === 0) return;

    const page = getActivePage(doc);
    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };
    const nextRootIds = [...page.rootIds];
    const newlySelected: string[] = [];

    const cloneRecursive = (srcId: string, parentId: string | null, isTop: boolean): string => {
      const src = clipboard.nodes[srcId];
      const newId = generateId(src.type.slice(0, 3));
      const copy = structuredClone(src) as SceneNode;
      copy.id = newId;
      copy.parentId = parentId;
      if (isTop) {
        copy.x += 24;
        copy.y += 24;
      }
      if ('children' in copy && Array.isArray(copy.children)) {
        copy.children = copy.children
          .filter((cid) => Boolean(clipboard.nodes[cid]))
          .map((cid) => cloneRecursive(cid, newId, false));
      }
      nextNodes[newId] = copy;
      return newId;
    };

    for (const rootId of clipboard.rootIds) {
      const src = clipboard.nodes[rootId];
      if (!src) continue;
      const targetParentId = src.parentId && nextNodes[src.parentId] ? src.parentId : null;
      const newId = cloneRecursive(rootId, targetParentId, true);
      newlySelected.push(newId);

      if (targetParentId && 'children' in nextNodes[targetParentId]) {
        const parent = nextNodes[targetParentId] as { children: string[] };
        nextNodes[targetParentId] = {
          ...parent,
          children: [...parent.children, newId],
        } as SceneNode;
      } else {
        nextRootIds.push(newId);
      }
    }

    set({
      document: replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes }),
      selectedIds: newlySelected,
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  selectAllOnPage() {
    const doc = get().document;
    if (!doc) return;
    const page = getActivePage(doc);
    const selectable = page.rootIds.filter((id) => {
      const n = page.nodes[id];
      return n && n.visible && !n.locked;
    });
    set({ selectedIds: selectable });
  },

  groupSelection() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length < 2) return;
    const page = getActivePage(doc);

    const validIds = selectedIds.filter((id) => Boolean(page.nodes[id]));
    if (validIds.length < 2) return;

    const snapshot = captureSnapshot(doc);
    const firstParentId = page.nodes[validIds[0]].parentId;
    const sameParent = validIds.every((id) => page.nodes[id].parentId === firstParentId);
    const targetParentId = sameParent ? firstParentId : null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const id of validIds) {
      const rect = getNodeWorldRect(id, page.nodes);
      minX = Math.min(minX, rect.x);
      minY = Math.min(minY, rect.y);
      maxX = Math.max(maxX, rect.x + rect.width);
      maxY = Math.max(maxY, rect.y + rect.height);
    }

    const parentWorldOrigin = targetParentId
      ? getNodeWorldOrigin(targetParentId, page.nodes)
      : { x: 0, y: 0 };

    const groupId = generateId('grp');
    const nextNodes = { ...page.nodes };
    let nextRootIds = [...page.rootIds];

    for (const id of validIds) {
      const oldParentId = nextNodes[id].parentId;
      if (oldParentId && nextNodes[oldParentId] && 'children' in nextNodes[oldParentId]) {
        const p = nextNodes[oldParentId] as { children: string[] };
        nextNodes[oldParentId] = {
          ...p,
          children: p.children.filter((c) => c !== id),
        } as SceneNode;
      } else {
        nextRootIds = nextRootIds.filter((r) => r !== id);
      }

      const world = getNodeWorldRect(id, page.nodes);
      nextNodes[id] = {
        ...nextNodes[id],
        parentId: groupId,
        x: world.x - minX,
        y: world.y - minY,
      };
    }

    const groupNode: GroupNode = {
      id: groupId,
      parentId: targetParentId,
      type: 'group',
      name: 'Group',
      x: minX - parentWorldOrigin.x,
      y: minY - parentWorldOrigin.y,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [],
      strokes: [],
      effects: [],
      constraints: { horizontal: 'left', vertical: 'top' },
      children: validIds,
    };

    nextNodes[groupId] = groupNode;
    if (targetParentId && nextNodes[targetParentId] && 'children' in nextNodes[targetParentId]) {
      const p = nextNodes[targetParentId] as { children: string[] };
      nextNodes[targetParentId] = {
        ...p,
        children: [...p.children, groupId],
      } as SceneNode;
    } else {
      nextRootIds.push(groupId);
    }

    set({
      document: replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes }),
      selectedIds: [groupId],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  ungroupSelection() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    const page = getActivePage(doc);

    const groupIds = selectedIds.filter((id) => page.nodes[id]?.type === 'group');
    if (groupIds.length === 0) return;

    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };
    let nextRootIds = [...page.rootIds];
    const nextSelected: string[] = [];

    for (const groupId of groupIds) {
      const group = nextNodes[groupId];
      if (!group || group.type !== 'group') continue;
      const parentId = group.parentId;

      for (const childId of group.children) {
        const child = nextNodes[childId];
        if (!child) continue;
        nextNodes[childId] = {
          ...child,
          parentId,
          x: child.x + group.x,
          y: child.y + group.y,
        };
        nextSelected.push(childId);
      }

      if (parentId && nextNodes[parentId] && 'children' in nextNodes[parentId]) {
        const p = nextNodes[parentId] as { children: string[] };
        const idx = p.children.indexOf(groupId);
        const updatedChildren = [...p.children];
        updatedChildren.splice(idx >= 0 ? idx : updatedChildren.length, 1, ...group.children);
        nextNodes[parentId] = { ...p, children: updatedChildren } as SceneNode;
      } else {
        const idx = nextRootIds.indexOf(groupId);
        nextRootIds.splice(idx >= 0 ? idx : nextRootIds.length, 1, ...group.children);
      }

      delete nextNodes[groupId];
    }

    set({
      document: replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes }),
      selectedIds: nextSelected,
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  bringForward() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length !== 1) return;
    const page = getActivePage(doc);
    const node = page.nodes[selectedIds[0]];
    if (!node) return;
    const snapshot = captureSnapshot(doc);
    const list =
      node.parentId && page.nodes[node.parentId] && 'children' in page.nodes[node.parentId]
        ? [...(page.nodes[node.parentId] as { children: string[] }).children]
        : [...page.rootIds];
    const idx = list.indexOf(node.id);
    if (idx < 0 || idx === list.length - 1) return;
    [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];

    if (node.parentId) {
      const nextNodes = {
        ...page.nodes,
        [node.parentId]: { ...page.nodes[node.parentId], children: list } as SceneNode,
      };
      set({
        document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    } else {
      set({
        document: replaceActivePage(doc, { ...page, rootIds: list }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    }
  },

  sendBackward() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length !== 1) return;
    const page = getActivePage(doc);
    const node = page.nodes[selectedIds[0]];
    if (!node) return;
    const snapshot = captureSnapshot(doc);
    const list =
      node.parentId && page.nodes[node.parentId] && 'children' in page.nodes[node.parentId]
        ? [...(page.nodes[node.parentId] as { children: string[] }).children]
        : [...page.rootIds];
    const idx = list.indexOf(node.id);
    if (idx <= 0) return;
    [list[idx], list[idx - 1]] = [list[idx - 1], list[idx]];

    if (node.parentId) {
      const nextNodes = {
        ...page.nodes,
        [node.parentId]: { ...page.nodes[node.parentId], children: list } as SceneNode,
      };
      set({
        document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    } else {
      set({
        document: replaceActivePage(doc, { ...page, rootIds: list }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    }
  },

  bringToFront() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length !== 1) return;
    const page = getActivePage(doc);
    const node = page.nodes[selectedIds[0]];
    if (!node) return;
    const snapshot = captureSnapshot(doc);
    const list =
      node.parentId && page.nodes[node.parentId] && 'children' in page.nodes[node.parentId]
        ? [...(page.nodes[node.parentId] as { children: string[] }).children]
        : [...page.rootIds];
    const filtered = list.filter((id) => id !== node.id);
    filtered.push(node.id);
    if (node.parentId) {
      const nextNodes = {
        ...page.nodes,
        [node.parentId]: { ...page.nodes[node.parentId], children: filtered } as SceneNode,
      };
      set({
        document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    } else {
      set({
        document: replaceActivePage(doc, { ...page, rootIds: filtered }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    }
  },

  sendToBack() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length !== 1) return;
    const page = getActivePage(doc);
    const node = page.nodes[selectedIds[0]];
    if (!node) return;
    const snapshot = captureSnapshot(doc);
    const list =
      node.parentId && page.nodes[node.parentId] && 'children' in page.nodes[node.parentId]
        ? [...(page.nodes[node.parentId] as { children: string[] }).children]
        : [...page.rootIds];
    const filtered = list.filter((id) => id !== node.id);
    filtered.unshift(node.id);
    if (node.parentId) {
      const nextNodes = {
        ...page.nodes,
        [node.parentId]: { ...page.nodes[node.parentId], children: filtered } as SceneNode,
      };
      set({
        document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    } else {
      set({
        document: replaceActivePage(doc, { ...page, rootIds: filtered }),
        past: [...get().past, snapshot].slice(-MAX_HISTORY),
        future: [],
        saveStatus: 'unsaved',
      });
    }
  },

  reorderLayer(draggedId, targetId, position) {
    const doc = get().document;
    if (!doc || draggedId === targetId) return;
    const page = getActivePage(doc);
    const dragged = page.nodes[draggedId];
    const target = page.nodes[targetId];
    if (!dragged || !target) return;

    // Prevent invalid parent-child cycles
    if (isDescendant(targetId, draggedId, page.nodes)) return;

    const snapshot = captureSnapshot(doc);
    const draggedWorld = getNodeWorldRect(draggedId, page.nodes);
    const nextNodes = { ...page.nodes };
    let nextRootIds = [...page.rootIds];

    // Remove from old parent
    if (dragged.parentId && nextNodes[dragged.parentId] && 'children' in nextNodes[dragged.parentId]) {
      const oldP = nextNodes[dragged.parentId] as { children: string[] };
      nextNodes[dragged.parentId] = {
        ...oldP,
        children: oldP.children.filter((c) => c !== draggedId),
      } as SceneNode;
    } else {
      nextRootIds = nextRootIds.filter((id) => id !== draggedId);
    }

    let newParentId: string | null = target.parentId;
    if (position === 'inside' && (target.type === 'frame' || target.type === 'group')) {
      newParentId = target.id;
    }

    const newParentOrigin = newParentId
      ? getNodeWorldOrigin(newParentId, nextNodes)
      : { x: 0, y: 0 };

    nextNodes[draggedId] = {
      ...dragged,
      parentId: newParentId,
      x: Math.round(draggedWorld.x - newParentOrigin.x),
      y: Math.round(draggedWorld.y - newParentOrigin.y),
    };

    if (position === 'inside' && (target.type === 'frame' || target.type === 'group')) {
      const container = nextNodes[target.id] as { children: string[] };
      nextNodes[target.id] = {
        ...container,
        children: [...container.children, draggedId],
      } as SceneNode;
    } else if (newParentId && nextNodes[newParentId] && 'children' in nextNodes[newParentId]) {
      const p = nextNodes[newParentId] as { children: string[] };
      const list = [...p.children];
      const targetIdx = list.indexOf(targetId);
      const insertAt = position === 'after' ? targetIdx : targetIdx + 1;
      list.splice(Math.max(0, insertAt), 0, draggedId);
      nextNodes[newParentId] = { ...p, children: list } as SceneNode;
    } else {
      const targetIdx = nextRootIds.indexOf(targetId);
      const insertAt = position === 'after' ? targetIdx : targetIdx + 1;
      nextRootIds.splice(Math.max(0, insertAt), 0, draggedId);
    }

    set({
      document: replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes }),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  alignSelection(alignment) {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    const page = getActivePage(doc);
    const valid = selectedIds.filter((id) => Boolean(page.nodes[id]));
    if (valid.length === 0) return;

    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };

    // If 1 object inside a frame, align relative to its parent frame; if 2+, align to selection bounds
    let refBounds = getSelectionWorldBounds(valid, page.nodes);
    if (valid.length === 1 && page.nodes[valid[0]].parentId) {
      const pid = page.nodes[valid[0]].parentId!;
      refBounds = getNodeWorldRect(pid, page.nodes);
    }
    if (!refBounds) return;

    for (const id of valid) {
      const n = nextNodes[id];
      const world = getNodeWorldRect(id, page.nodes);
      const parentOrigin = n.parentId ? getNodeWorldOrigin(n.parentId, page.nodes) : { x: 0, y: 0 };
      let targetWorldX = world.x;
      let targetWorldY = world.y;

      switch (alignment) {
        case 'left':
          targetWorldX = refBounds.x;
          break;
        case 'center-h':
          targetWorldX = refBounds.x + (refBounds.width - world.width) / 2;
          break;
        case 'right':
          targetWorldX = refBounds.x + refBounds.width - world.width;
          break;
        case 'top':
          targetWorldY = refBounds.y;
          break;
        case 'center-v':
          targetWorldY = refBounds.y + (refBounds.height - world.height) / 2;
          break;
        case 'bottom':
          targetWorldY = refBounds.y + refBounds.height - world.height;
          break;
      }

      nextNodes[id] = {
        ...n,
        x: Math.round(targetWorldX - parentOrigin.x),
        y: Math.round(targetWorldY - parentOrigin.y),
      };
    }

    set({
      document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  distributeSelection(axis) {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length < 3) return;
    const page = getActivePage(doc);
    const valid = selectedIds.filter((id) => Boolean(page.nodes[id]));
    if (valid.length < 3) return;

    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };
    const items = valid.map((id) => ({ id, rect: getNodeWorldRect(id, page.nodes) }));

    if (axis === 'horizontal') {
      items.sort((a, b) => a.rect.x - b.rect.x);
      const minX = items[0].rect.x;
      const maxX = items[items.length - 1].rect.x + items[items.length - 1].rect.width;
      const totalWidth = items.reduce((s, it) => s + it.rect.width, 0);
      const gap = (maxX - minX - totalWidth) / (items.length - 1);
      let cursor = minX;
      for (const item of items) {
        const n = nextNodes[item.id];
        const po = n.parentId ? getNodeWorldOrigin(n.parentId, page.nodes) : { x: 0, y: 0 };
        nextNodes[item.id] = { ...n, x: Math.round(cursor - po.x) };
        cursor += item.rect.width + gap;
      }
    } else {
      items.sort((a, b) => a.rect.y - b.rect.y);
      const minY = items[0].rect.y;
      const maxY = items[items.length - 1].rect.y + items[items.length - 1].rect.height;
      const totalHeight = items.reduce((s, it) => s + it.rect.height, 0);
      const gap = (maxY - minY - totalHeight) / (items.length - 1);
      let cursor = minY;
      for (const item of items) {
        const n = nextNodes[item.id];
        const po = n.parentId ? getNodeWorldOrigin(n.parentId, page.nodes) : { x: 0, y: 0 };
        nextNodes[item.id] = { ...n, y: Math.round(cursor - po.y) };
        cursor += item.rect.height + gap;
      }
    }

    set({
      document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  addPage(name) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    const newPage: Page = {
      id: generateId('pg'),
      name: name?.trim() || `Page ${doc.pages.length + 1}`,
      rootIds: [],
      nodes: {},
    };
    set({
      document: {
        ...doc,
        pages: [...doc.pages, newPage],
        activePageId: newPage.id,
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  renamePage(pageId, name) {
    const doc = get().document;
    const trimmed = name.trim();
    if (!doc || !trimmed) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        pages: doc.pages.map((p) => (p.id === pageId ? { ...p, name: trimmed } : p)),
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  duplicatePage(pageId) {
    const doc = get().document;
    if (!doc) return;
    const src = doc.pages.find((p) => p.id === pageId);
    if (!src) return;
    const snapshot = captureSnapshot(doc);
    const copy: Page = {
      ...structuredClone(src),
      id: generateId('pg'),
      name: `${src.name} (Copy)`,
    };
    set({
      document: {
        ...doc,
        pages: [...doc.pages, copy],
        activePageId: copy.id,
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  deletePage(pageId) {
    const doc = get().document;
    if (!doc || doc.pages.length <= 1) return;
    const snapshot = captureSnapshot(doc);
    const nextPages = doc.pages.filter((p) => p.id !== pageId);
    const nextActiveId =
      doc.activePageId === pageId ? nextPages[0].id : doc.activePageId;
    set({
      document: {
        ...doc,
        pages: nextPages,
        activePageId: nextActiveId,
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  setActivePage(pageId) {
    const doc = get().document;
    if (!doc || doc.activePageId === pageId) return;
    if (!doc.pages.some((p) => p.id === pageId)) return;
    set({
      document: { ...doc, activePageId: pageId },
      selectedIds: [],
      editingTextId: null,
    });
  },

  addToken(token) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        tokens: [...doc.tokens, token],
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  updateToken(tokenId, patch) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        tokens: doc.tokens.map((t) => (t.id === tokenId ? { ...t, ...patch } : t)),
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  deleteToken(tokenId) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        tokens: doc.tokens.filter((t) => t.id !== tokenId),
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  bindTokenToSelection(bindingKey, tokenId) {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    const page = getActivePage(doc);
    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };

    for (const id of selectedIds) {
      const node = nextNodes[id];
      if (!node) continue;
      const nextBindings = { ...(node.tokenBindings ?? {}) };
      if (tokenId) {
        nextBindings[bindingKey] = tokenId;
      } else {
        delete nextBindings[bindingKey];
      }
      nextNodes[id] = { ...node, tokenBindings: nextBindings };
    }

    set({
      document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  createComponentFromSelection(name, category) {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length === 0) return;
    const page = getActivePage(doc);

    const built = buildComponentFromSelection({
      page,
      selectedIds,
      name: name.trim() || 'Component',
      category: category.trim() || 'General',
    });
    if (!built) return;

    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };
    for (const rmId of built.removedNodeIds) {
      delete nextNodes[rmId];
    }
    Object.assign(nextNodes, built.instanceNodes);

    let nextRootIds = [...page.rootIds];
    if (built.parentId && nextNodes[built.parentId] && 'children' in nextNodes[built.parentId]) {
      const parent = nextNodes[built.parentId] as { children: string[] };
      const cleaned = parent.children.filter((c) => !built.removedNodeIds.includes(c));
      cleaned.splice(Math.min(built.insertIndex, cleaned.length), 0, built.instance.id);
      nextNodes[built.parentId] = { ...parent, children: cleaned } as SceneNode;
    } else {
      nextRootIds = nextRootIds.filter((c) => !built.removedNodeIds.includes(c));
      nextRootIds.splice(Math.min(built.insertIndex, nextRootIds.length), 0, built.instance.id);
    }

    const nextDoc = replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes });
    nextDoc.components = {
      ...doc.components,
      [built.component.id]: built.component,
    };

    set({
      document: nextDoc,
      selectedIds: [built.instance.id],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  insertComponentInstance(componentId, x, y) {
    const doc = get().document;
    if (!doc) return;
    const comp = doc.components[componentId];
    if (!comp) return;
    const page = getActivePage(doc);
    const snapshot = captureSnapshot(doc);

    const { instance, nodes } = instantiateComponent(comp, x, y, null);
    const nextNodes = { ...page.nodes, ...nodes };
    const nextRootIds = [...page.rootIds, instance.id];

    set({
      document: replaceActivePage(doc, { ...page, rootIds: nextRootIds, nodes: nextNodes }),
      selectedIds: [instance.id],
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  updateComponentNode(componentId, nodeId, patch) {
    const doc = get().document;
    if (!doc) return;
    const comp = doc.components[componentId];
    if (!comp || !comp.nodes[nodeId]) return;

    const snapshot = captureSnapshot(doc);
    const updatedComp = {
      ...comp,
      updatedAt: new Date().toISOString(),
      nodes: {
        ...comp.nodes,
        [nodeId]: { ...comp.nodes[nodeId], ...patch } as SceneNode,
      },
    };

    const syncedPages = syncComponentToPages(doc.pages, updatedComp);
    set({
      document: {
        ...doc,
        pages: syncedPages,
        components: {
          ...doc.components,
          [componentId]: updatedComp,
        },
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  detachSelectedInstance() {
    const doc = get().document;
    const selectedIds = get().selectedIds;
    if (!doc || selectedIds.length !== 1) return;
    const page = getActivePage(doc);
    const node = page.nodes[selectedIds[0]];
    if (!node || node.type !== 'instance') return;

    const snapshot = captureSnapshot(doc);
    const nextNodes = { ...page.nodes };
    const inst = node as InstanceNode;

    const clearRefs = (id: string) => {
      const curr = nextNodes[id];
      if (!curr) return;
      const copy = { ...curr };
      delete copy.componentChildRefId;
      delete copy.overriddenFields;
      nextNodes[id] = copy;
      if ('children' in copy && Array.isArray(copy.children)) {
        for (const cid of copy.children) clearRefs(cid);
      }
    };
    for (const cid of inst.children) clearRefs(cid);

    const detachedGroup: GroupNode = {
      id: inst.id,
      parentId: inst.parentId,
      type: 'group',
      name: `${inst.name} (Detached)`,
      x: inst.x,
      y: inst.y,
      width: inst.width,
      height: inst.height,
      rotation: inst.rotation,
      opacity: inst.opacity,
      visible: inst.visible,
      locked: inst.locked,
      fills: inst.fills,
      strokes: inst.strokes,
      effects: inst.effects,
      constraints: inst.constraints,
      children: inst.children,
    };
    nextNodes[inst.id] = detachedGroup;

    set({
      document: replaceActivePage(doc, { ...page, nodes: nextNodes }),
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  setStartFrame(frameId) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        prototype: {
          ...doc.prototype,
          startFrameIdByPage: {
            ...doc.prototype.startFrameIdByPage,
            [doc.activePageId]: frameId,
          },
        },
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  addPrototypeConnection(conn) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    const newConn: PrototypeConnection = {
      ...conn,
      id: generateId('proto'),
      pageId: doc.activePageId,
    };
    // Replace existing connection from same sourceNodeId
    const filtered = doc.prototype.connections.filter(
      (c) => !(c.pageId === doc.activePageId && c.sourceNodeId === conn.sourceNodeId),
    );
    set({
      document: {
        ...doc,
        prototype: {
          ...doc.prototype,
          connections: [...filtered, newConn],
        },
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  updatePrototypeConnection(id, patch) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        prototype: {
          ...doc.prototype,
          connections: doc.prototype.connections.map((c) =>
            c.id === id ? { ...c, ...patch } : c,
          ),
        },
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  removePrototypeConnection(id) {
    const doc = get().document;
    if (!doc) return;
    const snapshot = captureSnapshot(doc);
    set({
      document: {
        ...doc,
        prototype: {
          ...doc.prototype,
          connections: doc.prototype.connections.filter((c) => c.id !== id),
        },
        updatedAt: new Date().toISOString(),
      },
      past: [...get().past, snapshot].slice(-MAX_HISTORY),
      future: [],
      saveStatus: 'unsaved',
    });
  },

  addCommentThread(thread) {
    const doc = get().document;
    if (!doc) return;
    const newThread: CommentThread = {
      ...thread,
      id: generateId('cmt'),
      createdAt: new Date().toISOString(),
      resolved: false,
      replies: [],
    };
    set({
      document: {
        ...doc,
        comments: [newThread, ...doc.comments],
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'unsaved',
    });
  },

  addCommentReply(threadId, author, text) {
    const doc = get().document;
    const trimmed = text.trim();
    if (!doc || !trimmed) return;
    set({
      document: {
        ...doc,
        comments: doc.comments.map((t) =>
          t.id === threadId
            ? {
                ...t,
                replies: [
                  ...t.replies,
                  {
                    id: generateId('rep'),
                    author,
                    text: trimmed,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : t,
        ),
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'unsaved',
    });
  },

  toggleResolveComment(threadId) {
    const doc = get().document;
    if (!doc) return;
    set({
      document: {
        ...doc,
        comments: doc.comments.map((t) =>
          t.id === threadId ? { ...t, resolved: !t.resolved } : t,
        ),
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'unsaved',
    });
  },

  deleteCommentThread(threadId) {
    const doc = get().document;
    if (!doc) return;
    set({
      document: {
        ...doc,
        comments: doc.comments.filter((t) => t.id !== threadId),
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'unsaved',
    });
  },

  registerAsset(asset) {
    const doc = get().document;
    if (!doc) return;
    set({
      document: {
        ...doc,
        assets: { ...doc.assets, [asset.id]: asset },
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'unsaved',
    });
  },

  async saveNow() {
    const doc = get().document;
    if (!doc) return false;

    set({ saveStatus: 'saving', saveError: null });
    try {
      const now = new Date().toISOString();
      const thumbnailSvg = buildThumbnailSvg(doc);
      const updatedDoc: AtelierDocument = {
        ...doc,
        updatedAt: now,
        thumbnailSvg: thumbnailSvg || doc.thumbnailSvg,
      };
      await localProjectRepository.saveProject(updatedDoc);
      set({
        document: updatedDoc,
        saveStatus: 'saved-local',
        lastSavedAt: now,
        saveError: null,
      });
      return true;
    } catch (err) {
      set({
        saveStatus: 'save-failed',
        saveError: err instanceof Error ? err.message : 'Failed to save document locally.',
      });
      return false;
    }
  },

  scheduleAutosave(autosaveEnabled, delayMs) {
    if (!autosaveEnabled) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      void get().saveNow();
    }, delayMs);
  },
}));
