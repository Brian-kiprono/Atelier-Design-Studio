import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import {
  createArrowNode,
  createEllipseNode,
  createFrameNode,
  createImageNode,
  createLineNode,
  createPathNode,
  createPolygonNode,
  createRectangleNode,
  createStarNode,
  createTextNode,
} from '@/src/editor/document/nodeFactory';
import {
  computeSnapDelta,
  getNodeWorldOrigin,
  getNodeWorldRect,
  getSelectionWorldBounds,
  isNodeHiddenOrLockedInHierarchy,
  pointInNode,
  rectsIntersect,
  screenToCanvas,
  type Rect,
  type SnapGuide,
} from '@/src/editor/transforms/coordinates';
import { storeAssetBlob } from '@/src/services/assets/assetManager';
import { useAppStore } from '@/src/stores/appStore';
import { useEditorStore } from '@/src/stores/editorStore';
import type { FrameNode, PathAnchor, SceneNode, TextNode } from '@/src/types/document';
import { generateId } from '@/src/utils/id';
import { validateAndPrepareImageUpload } from '@/src/utils/security';
import { NodeRenderer } from './NodeRenderer';
import { Rulers } from './Rulers';
import { SelectionOverlay, type ResizeHandle } from './SelectionOverlay';

interface DesignCanvasProps {
  onContainerSizeChange?: (size: { width: number; height: number }) => void;
  onSelectCommentThread?: (threadId: string) => void;
  onRequestCreateComponent?: () => void;
}

type InteractionState =
  | { type: 'idle' }
  | { type: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | {
      type: 'move';
      startCanvasX: number;
      startCanvasY: number;
      initialPositions: Record<string, { x: number; y: number; worldX: number; worldY: number }>;
    }
  | {
      type: 'resize';
      handle: ResizeHandle;
      startCanvasX: number;
      startCanvasY: number;
      initialBounds: Rect;
      initialNodes: Record<
        string,
        {
          x: number;
          y: number;
          width: number;
          height: number;
          worldX: number;
          worldY: number;
          points?: [{ x: number; y: number }, { x: number; y: number }];
        }
      >;
    }
  | {
      type: 'rotate';
      centerX: number;
      centerY: number;
      startAngle: number;
      initialRotations: Record<string, number>;
    }
  | { type: 'marquee'; startCanvasX: number; startCanvasY: number; currentCanvasX: number; currentCanvasY: number }
  | {
      type: 'draw';
      tool: string;
      startCanvasX: number;
      startCanvasY: number;
      currentCanvasX: number;
      currentCanvasY: number;
      parentId: string | null;
    }
  | {
      type: 'proto-drag';
      sourceNodeId: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    };

export const DesignCanvas: React.FC<DesignCanvasProps> = ({
  onContainerSizeChange,
  onSelectCommentThread,
  onRequestCreateComponent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 1000, height: 700 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [penAnchors, setPenAnchors] = useState<PathAnchor[]>([]);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);
  const [commentComposer, setCommentComposer] = useState<{
    canvasX: number;
    canvasY: number;
    text: string;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const interactionRef = useRef<InteractionState>({ type: 'idle' });
  const [, forceOverlayTick] = useState(0);

  const settings = useAppStore((s) => s.settings);
  const document = useEditorStore((s) => s.document);
  const viewport = useEditorStore((s) => s.viewport);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const activeTool = useEditorStore((s) => s.activeTool);
  const mode = useEditorStore((s) => s.mode);
  const editingTextId = useEditorStore((s) => s.editingTextId);

  const setViewport = useEditorStore((s) => s.setViewport);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setSelectedIds = useEditorStore((s) => s.setSelectedIds);
  const toggleSelectId = useEditorStore((s) => s.toggleSelectId);
  const setEditingTextId = useEditorStore((s) => s.setEditingTextId);
  const beginTransaction = useEditorStore((s) => s.beginTransaction);
  const commitTransaction = useEditorStore((s) => s.commitTransaction);
  const addNode = useEditorStore((s) => s.addNode);
  const updateNode = useEditorStore((s) => s.updateNode);
  const updateNodesBatch = useEditorStore((s) => s.updateNodesBatch);
  const addPrototypeConnection = useEditorStore((s) => s.addPrototypeConnection);
  const addCommentThread = useEditorStore((s) => s.addCommentThread);
  const registerAsset = useEditorStore((s) => s.registerAsset);
  const scheduleAutosave = useEditorStore((s) => s.scheduleAutosave);

  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((p) => p.id === document.activePageId) ?? document.pages[0];
  }, [document]);

  // Observe canvas container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const next = {
          width: Math.round(entry.contentRect.width),
          height: Math.round(entry.contentRect.height),
        };
        setContainerSize(next);
        onContainerSizeChange?.(next);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [onContainerSizeChange]);

  // Track Spacebar for panning & Enter/Escape for Pen tool
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isInput) return;

      if (e.code === 'Space' && !e.repeat) {
        setSpacePressed(true);
      }
      if ((e.key === 'Enter' || e.key === 'Escape') && penAnchors.length > 0) {
        if (e.key === 'Enter' && penAnchors.length >= 2) {
          finishPenPath(false);
        } else {
          setPenAnchors([]);
          setPenCursor(null);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  });

  const finishPenPath = useCallback(
    (closed: boolean) => {
      if (penAnchors.length < 2) {
        setPenAnchors([]);
        setPenCursor(null);
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const a of penAnchors) {
        minX = Math.min(minX, a.x);
        minY = Math.min(minY, a.y);
        maxX = Math.max(maxX, a.x);
        maxY = Math.max(maxY, a.y);
      }
      const normalized = penAnchors.map((a) => ({
        ...a,
        x: a.x - minX,
        y: a.y - minY,
      }));
      const pathNode = createPathNode({
        x: minX,
        y: minY,
        width: Math.max(4, maxX - minX),
        height: Math.max(4, maxY - minY),
        anchors: normalized,
        closed,
      });
      addNode(pathNode, true);
      setPenAnchors([]);
      setPenCursor(null);
      setActiveTool('select');
      scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
    },
    [penAnchors, addNode, setActiveTool, scheduleAutosave, settings],
  );

  // Hit-testing in reverse render order (topmost visual node first)
  const hitTest = useCallback(
    (canvasX: number, canvasY: number, deepSelect = false): string | null => {
      if (!activePage) return null;

      const testList = (ids: string[]): string | null => {
        for (let i = ids.length - 1; i >= 0; i--) {
          const id = ids[i];
          const node = activePage.nodes[id];
          if (!node) continue;
          const status = isNodeHiddenOrLockedInHierarchy(id, activePage.nodes);
          if (!status.visible || status.locked) continue;

          if (node.type === 'frame') {
            // Check children inside frame first
            const childHit = testList(node.children);
            if (childHit) return childHit;
            // Also check frame title bar slightly above top-left
            const world = getNodeWorldRect(id, activePage.nodes);
            const titleHit =
              !node.parentId &&
              canvasX >= world.x &&
              canvasX <= world.x + Math.max(80, node.name.length * 7) / viewport.zoom &&
              canvasY >= world.y - 20 / viewport.zoom &&
              canvasY <= world.y;
            if (titleHit || pointInNode(canvasX, canvasY, id, activePage.nodes, 2 / viewport.zoom)) {
              return id;
            }
          } else if (node.type === 'group' || node.type === 'instance') {
            if (deepSelect) {
              const childHit = testList(node.children);
              if (childHit) return childHit;
            }
            if (pointInNode(canvasX, canvasY, id, activePage.nodes, 4 / viewport.zoom)) {
              return id;
            }
          } else if (pointInNode(canvasX, canvasY, id, activePage.nodes, 4 / viewport.zoom)) {
            return id;
          }
        }
        return null;
      };

      return testList(activePage.rootIds);
    },
    [activePage, viewport.zoom],
  );

  const findEnclosingFrame = useCallback(
    (canvasX: number, canvasY: number): string | null => {
      if (!activePage) return null;
      for (let i = activePage.rootIds.length - 1; i >= 0; i--) {
        const id = activePage.rootIds[i];
        const node = activePage.nodes[id];
        if (node && node.type === 'frame' && node.visible && !node.locked) {
          if (pointInNode(canvasX, canvasY, id, activePage.nodes, 0)) {
            return id;
          }
        }
      }
      return null;
    },
    [activePage],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!containerRef.current) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = containerRef.current.getBoundingClientRect();
        const cursorCanvasBefore = screenToCanvas(e.clientX, e.clientY, rect, viewport);
        const factor = e.deltaY < 0 ? 1.09 : 0.92;
        const nextZoom = Math.max(0.08, Math.min(8, viewport.zoom * factor));
        const viewX = e.clientX - rect.left;
        const viewY = e.clientY - rect.top;
        setViewport({
          zoom: nextZoom,
          panX: viewX - cursorCanvasBefore.x * nextZoom,
          panY: viewY - cursorCanvasBefore.y * nextZoom,
        });
      } else {
        setViewport({
          panX: viewport.panX - e.deltaX,
          panY: viewport.panY - e.deltaY,
        });
      }
    },
    [viewport, setViewport],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      setContextMenu(null);
      if (!containerRef.current || !activePage) return;

      // Middle click, Spacebar, or Hand tool -> Pan
      if (e.button === 1 || spacePressed || activeTool === 'hand') {
        interactionRef.current = {
          type: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPanX: viewport.panX,
          startPanY: viewport.panY,
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }

      if (e.button !== 0) return;

      const rect = containerRef.current.getBoundingClientRect();
      const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);

      // Comment tool
      if (activeTool === 'comment') {
        setCommentComposer({ canvasX: Math.round(pt.x), canvasY: Math.round(pt.y), text: '' });
        return;
      }

      // Pen tool
      if (activeTool === 'pen') {
        if (penAnchors.length >= 3) {
          const first = penAnchors[0];
          const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
          if (dist < 10 / viewport.zoom) {
            finishPenPath(true);
            return;
          }
        }
        setPenAnchors((prev) => [...prev, { x: pt.x, y: pt.y }]);
        return;
      }

      // Text tool
      if (activeTool === 'text') {
        const enclosing = findEnclosingFrame(pt.x, pt.y);
        const parentOrigin = enclosing
          ? getNodeWorldOrigin(enclosing, activePage.nodes)
          : { x: 0, y: 0 };
        const txt = createTextNode({
          x: pt.x - parentOrigin.x,
          y: pt.y - parentOrigin.y,
          text: 'Text',
          parentId: enclosing,
        });
        addNode(txt, true);
        setEditingTextId(txt.id);
        setActiveTool('select');
        return;
      }

      // Shape / Frame drawing tools
      if (activeTool !== 'select') {
        const enclosing =
          activeTool === 'frame' ? null : findEnclosingFrame(pt.x, pt.y);
        interactionRef.current = {
          type: 'draw',
          tool: activeTool,
          startCanvasX: pt.x,
          startCanvasY: pt.y,
          currentCanvasX: pt.x,
          currentCanvasY: pt.y,
          parentId: enclosing,
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        forceOverlayTick((t) => t + 1);
        return;
      }

      // Select tool
      const hitId = hitTest(pt.x, pt.y, e.metaKey || e.ctrlKey);
      if (!hitId) {
        if (!e.shiftKey) setSelectedIds([]);
        setEditingTextId(null);
        interactionRef.current = {
          type: 'marquee',
          startCanvasX: pt.x,
          startCanvasY: pt.y,
          currentCanvasX: pt.x,
          currentCanvasY: pt.y,
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        forceOverlayTick((t) => t + 1);
        return;
      }

      let nextSelection = selectedIds;
      if (e.shiftKey) {
        toggleSelectId(hitId);
        nextSelection = selectedIds.includes(hitId)
          ? selectedIds.filter((id) => id !== hitId)
          : [...selectedIds, hitId];
      } else if (!selectedIds.includes(hitId)) {
        setSelectedIds([hitId]);
        nextSelection = [hitId];
      }

      if (editingTextId && editingTextId !== hitId) {
        setEditingTextId(null);
      }

      if (mode === 'design' && nextSelection.length > 0) {
        const initialPositions: Record<
          string,
          { x: number; y: number; worldX: number; worldY: number }
        > = {};
        for (const id of nextSelection) {
          const n = activePage.nodes[id];
          if (!n) continue;
          const world = getNodeWorldRect(id, activePage.nodes);
          initialPositions[id] = { x: n.x, y: n.y, worldX: world.x, worldY: world.y };
        }
        interactionRef.current = {
          type: 'move',
          startCanvasX: pt.x,
          startCanvasY: pt.y,
          initialPositions,
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
    },
    [
      activePage,
      activeTool,
      spacePressed,
      viewport,
      penAnchors,
      finishPenPath,
      findEnclosingFrame,
      addNode,
      setEditingTextId,
      setActiveTool,
      hitTest,
      setSelectedIds,
      selectedIds,
      toggleSelectId,
      editingTextId,
      mode,
    ],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!containerRef.current || !activePage) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);

      const inter = interactionRef.current;

      if (inter.type === 'idle') {
        if (activeTool === 'pen') {
          setPenCursor(pt);
        } else if (activeTool === 'select') {
          const hit = hitTest(pt.x, pt.y, e.metaKey || e.ctrlKey);
          setHoveredId(hit);
        }
        return;
      }

      if (inter.type === 'pan') {
        setViewport({
          panX: inter.startPanX + (e.clientX - inter.startClientX),
          panY: inter.startPanY + (e.clientY - inter.startClientY),
        });
        return;
      }

      if (inter.type === 'marquee') {
        inter.currentCanvasX = pt.x;
        inter.currentCanvasY = pt.y;
        forceOverlayTick((t) => t + 1);
        return;
      }

      if (inter.type === 'draw') {
        inter.currentCanvasX = pt.x;
        inter.currentCanvasY = pt.y;
        forceOverlayTick((t) => t + 1);
        return;
      }

      if (inter.type === 'proto-drag') {
        inter.toX = pt.x;
        inter.toY = pt.y;
        forceOverlayTick((t) => t + 1);
        return;
      }

      if (inter.type === 'move') {
        beginTransaction();
        let dx = pt.x - inter.startCanvasX;
        let dy = pt.y - inter.startCanvasY;

        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }

        if (settings.snapToGrid && settings.gridSize > 1) {
          const firstId = Object.keys(inter.initialPositions)[0];
          if (firstId) {
            const init = inter.initialPositions[firstId];
            const snappedX = Math.round((init.worldX + dx) / settings.gridSize) * settings.gridSize;
            const snappedY = Math.round((init.worldY + dy) / settings.gridSize) * settings.gridSize;
            dx = snappedX - init.worldX;
            dy = snappedY - init.worldY;
          }
        }

        const movingIds = Object.keys(inter.initialPositions);
        let guides: SnapGuide[] = [];

        if (settings.snapToObjects && movingIds.length > 0 && !settings.snapToGrid) {
          // Compute moving bounds
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const id of movingIds) {
            const n = activePage.nodes[id];
            const init = inter.initialPositions[id];
            if (!n || !init) continue;
            minX = Math.min(minX, init.worldX + dx);
            minY = Math.min(minY, init.worldY + dy);
            maxX = Math.max(maxX, init.worldX + dx + n.width);
            maxY = Math.max(maxY, init.worldY + dy + n.height);
          }

          const targetRects: Rect[] = [];
          for (const [id, node] of Object.entries(activePage.nodes)) {
            if (movingIds.includes(id) || !node.visible) continue;
            if (node.parentId === activePage.nodes[movingIds[0]]?.parentId || !node.parentId) {
              targetRects.push(getNodeWorldRect(id, activePage.nodes));
            }
          }

          const snapped = computeSnapDelta(
            { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
            targetRects,
            6 / viewport.zoom,
          );
          dx += snapped.dx;
          dy += snapped.dy;
          guides = snapped.guides;
        }

        setSnapGuides(guides);
        const batch = movingIds.map((id) => ({
          id,
          patch: {
            x: Math.round(inter.initialPositions[id].x + dx),
            y: Math.round(inter.initialPositions[id].y + dy),
          },
        }));
        updateNodesBatch(batch, false);
        return;
      }

      if (inter.type === 'resize') {
        beginTransaction();
        const dx = pt.x - inter.startCanvasX;
        const dy = pt.y - inter.startCanvasY;
        const b = inter.initialBounds;

        let newX = b.x;
        let newY = b.y;
        let newW = b.width;
        let newH = b.height;

        if (inter.handle.includes('e')) newW = Math.max(4, b.width + dx);
        if (inter.handle.includes('s')) newH = Math.max(4, b.height + dy);
        if (inter.handle.includes('w')) {
          const right = b.x + b.width;
          newX = Math.min(right - 4, b.x + dx);
          newW = right - newX;
        }
        if (inter.handle.includes('n')) {
          const bottom = b.y + b.height;
          newY = Math.min(bottom - 4, b.y + dy);
          newH = bottom - newY;
        }

        if (e.shiftKey && b.width > 0 && b.height > 0) {
          const ratio = b.width / b.height;
          if (inter.handle === 'n' || inter.handle === 's') {
            newW = newH * ratio;
          } else {
            newH = newW / ratio;
            if (inter.handle.includes('n')) {
              newY = b.y + b.height - newH;
            }
          }
        }

        const scaleX = b.width > 0 ? newW / b.width : 1;
        const scaleY = b.height > 0 ? newH / b.height : 1;

        const updates: Array<{ id: string; patch: Partial<SceneNode> }> = [];
        for (const [id, init] of Object.entries(inter.initialNodes)) {
          const relX = init.worldX - b.x;
          const relY = init.worldY - b.y;
          const targetWorldX = newX + relX * scaleX;
          const targetWorldY = newY + relY * scaleY;
          const targetW = Math.max(4, Math.round(init.width * scaleX));
          const targetH = Math.max(4, Math.round(init.height * scaleY));
          const parentOriginX = init.worldX - init.x;
          const parentOriginY = init.worldY - init.y;

          const patch: Partial<SceneNode> = {
            x: Math.round(targetWorldX - parentOriginX),
            y: Math.round(targetWorldY - parentOriginY),
            width: targetW,
            height: targetH,
          };

          if (init.points) {
            (patch as { points: [{ x: number; y: number }, { x: number; y: number }] }).points = [
              { x: Math.round(init.points[0].x * scaleX), y: Math.round(init.points[0].y * scaleY) },
              { x: Math.round(init.points[1].x * scaleX), y: Math.round(init.points[1].y * scaleY) },
            ];
          }
          updates.push({ id, patch });
        }
        updateNodesBatch(updates, false);
        return;
      }

      if (inter.type === 'rotate') {
        beginTransaction();
        const angle = (Math.atan2(pt.y - inter.centerY, pt.x - inter.centerX) * 180) / Math.PI;
        let delta = angle - inter.startAngle;
        if (e.shiftKey) {
          delta = Math.round(delta / 15) * 15;
        }
        const updates = Object.entries(inter.initialRotations).map(([id, initRot]) => ({
          id,
          patch: { rotation: Math.round((initRot + delta) % 360) },
        }));
        updateNodesBatch(updates, false);
      }
    },
    [
      activePage,
      activeTool,
      viewport,
      hitTest,
      setViewport,
      beginTransaction,
      settings,
      updateNodesBatch,
    ],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const inter = interactionRef.current;
      interactionRef.current = { type: 'idle' };
      setSnapGuides([]);

      if (!activePage) return;

      if (inter.type === 'move' || inter.type === 'resize' || inter.type === 'rotate') {
        commitTransaction();
        scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
      } else if (inter.type === 'marquee') {
        const x = Math.min(inter.startCanvasX, inter.currentCanvasX);
        const y = Math.min(inter.startCanvasY, inter.currentCanvasY);
        const width = Math.abs(inter.currentCanvasX - inter.startCanvasX);
        const height = Math.abs(inter.currentCanvasY - inter.startCanvasY);
        if (width > 3 || height > 3) {
          const marquee: Rect = { x, y, width, height };
          const hitIds: string[] = [];
          for (const id of activePage.rootIds) {
            const node = activePage.nodes[id];
            if (!node || !node.visible || node.locked) continue;
            if (rectsIntersect(marquee, getNodeWorldRect(id, activePage.nodes))) {
              hitIds.push(id);
            }
          }
          setSelectedIds(hitIds);
        }
        forceOverlayTick((t) => t + 1);
      } else if (inter.type === 'draw') {
        let x = Math.min(inter.startCanvasX, inter.currentCanvasX);
        let y = Math.min(inter.startCanvasY, inter.currentCanvasY);
        let width = Math.abs(inter.currentCanvasX - inter.startCanvasX);
        let height = Math.abs(inter.currentCanvasY - inter.startCanvasY);

        // Single click creates clean default dimensions
        if (width < 6 && height < 6) {
          if (inter.tool === 'frame') {
            width = 390;
            height = 844;
          } else if (inter.tool === 'line' || inter.tool === 'arrow') {
            width = 140;
            height = 2;
          } else {
            width = 120;
            height = 120;
          }
        } else if (e.shiftKey) {
          const side = Math.max(width, height);
          width = side;
          height = side;
        }

        const parentOrigin = inter.parentId
          ? getNodeWorldOrigin(inter.parentId, activePage.nodes)
          : { x: 0, y: 0 };
        const localX = x - parentOrigin.x;
        const localY = y - parentOrigin.y;

        let created: SceneNode | null = null;
        switch (inter.tool) {
          case 'frame':
            created = createFrameNode({ x: localX, y: localY, width, height });
            break;
          case 'rectangle':
            created = createRectangleNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
          case 'ellipse':
            created = createEllipseNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
          case 'line':
            created = createLineNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
          case 'arrow':
            created = createArrowNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
          case 'polygon':
            created = createPolygonNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
          case 'star':
            created = createStarNode({ x: localX, y: localY, width, height, parentId: inter.parentId });
            break;
        }

        if (created) {
          addNode(created, true);
          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        }
        setActiveTool('select');
        forceOverlayTick((t) => t + 1);
      } else if (inter.type === 'proto-drag' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);
        const targetFrameId = findEnclosingFrame(pt.x, pt.y);
        if (targetFrameId && targetFrameId !== inter.sourceNodeId) {
          addPrototypeConnection({
            sourceNodeId: inter.sourceNodeId,
            targetFrameId,
            trigger: 'click',
            transition: 'dissolve',
          });
          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        }
        forceOverlayTick((t) => t + 1);
      }
    },
    [
      activePage,
      commitTransaction,
      scheduleAutosave,
      settings,
      setSelectedIds,
      addNode,
      setActiveTool,
      viewport,
      findEnclosingFrame,
      addPrototypeConnection,
    ],
  );

  const handleHandlePointerDown = useCallback(
    (handle: ResizeHandle | 'rotate', e: React.PointerEvent) => {
      if (!containerRef.current || !activePage || selectedIds.length === 0) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);
      const bounds = getSelectionWorldBounds(selectedIds, activePage.nodes);
      if (!bounds) return;

      if (handle === 'rotate') {
        const centerX = bounds.x + bounds.width / 2;
        const centerY = bounds.y + bounds.height / 2;
        const startAngle = (Math.atan2(pt.y - centerY, pt.x - centerX) * 180) / Math.PI;
        const initialRotations: Record<string, number> = {};
        for (const id of selectedIds) {
          if (activePage.nodes[id]) initialRotations[id] = activePage.nodes[id].rotation;
        }
        interactionRef.current = {
          type: 'rotate',
          centerX,
          centerY,
          startAngle,
          initialRotations,
        };
      } else {
        const initialNodes: Record<
          string,
          {
            x: number;
            y: number;
            width: number;
            height: number;
            worldX: number;
            worldY: number;
            points?: [{ x: number; y: number }, { x: number; y: number }];
          }
        > = {};
        for (const id of selectedIds) {
          const n = activePage.nodes[id];
          if (!n) continue;
          const world = getNodeWorldRect(id, activePage.nodes);
          initialNodes[id] = {
            x: n.x,
            y: n.y,
            width: n.width,
            height: n.height,
            worldX: world.x,
            worldY: world.y,
            points: 'points' in n ? structuredClone(n.points) : undefined,
          };
        }
        interactionRef.current = {
          type: 'resize',
          handle,
          startCanvasX: pt.x,
          startCanvasY: pt.y,
          initialBounds: bounds,
          initialNodes,
        };
      }
      containerRef.current.setPointerCapture(e.pointerId);
    },
    [activePage, selectedIds, viewport],
  );

  const handleStartPrototypeDrag = useCallback(
    (sourceNodeId: string) => {
      if (!activePage) return;
      const world = getNodeWorldRect(sourceNodeId, activePage.nodes);
      interactionRef.current = {
        type: 'proto-drag',
        sourceNodeId,
        fromX: world.x + world.width,
        fromY: world.y + world.height / 2,
        toX: world.x + world.width,
        toY: world.y + world.height / 2,
      };
      forceOverlayTick((t) => t + 1);
    },
    [activePage],
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!containerRef.current || !activePage || mode !== 'design') return;
      const rect = containerRef.current.getBoundingClientRect();
      const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);
      const hitId = hitTest(pt.x, pt.y, true);
      if (hitId && activePage.nodes[hitId]?.type === 'text') {
        setSelectedIds([hitId]);
        setEditingTextId(hitId);
      }
    },
    [activePage, mode, viewport, hitTest, setSelectedIds, setEditingTextId],
  );

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      if (!containerRef.current || !activePage) return;
      const files = Array.from(e.dataTransfer.files);
      if (files.length === 0) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pt = screenToCanvas(e.clientX, e.clientY, rect, viewport);

      for (const file of files) {
        try {
          setUploadError(null);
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
          const maxDim = 420;
          const ratio =
            prepared.width > maxDim ? maxDim / prepared.width : 1;
          const imgNode = createImageNode({
            x: pt.x - (prepared.width * ratio) / 2,
            y: pt.y - (prepared.height * ratio) / 2,
            width: Math.round(prepared.width * ratio),
            height: Math.round(prepared.height * ratio),
            assetId,
            name: file.name.replace(/\.[^.]+$/, '') || 'Image',
            parentId: findEnclosingFrame(pt.x, pt.y),
          });
          if (imgNode.parentId) {
            const po = getNodeWorldOrigin(imgNode.parentId, activePage.nodes);
            imgNode.x -= po.x;
            imgNode.y -= po.y;
          }
          addNode(imgNode, true);
          scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Failed to import image.');
        }
      }
    },
    [
      activePage,
      viewport,
      registerAsset,
      findEnclosingFrame,
      addNode,
      scheduleAutosave,
      settings,
    ],
  );

  if (!document || !activePage) {
    return null;
  }

  const inter = interactionRef.current;
  const marqueeRect: Rect | null =
    inter.type === 'marquee'
      ? {
          x: Math.min(inter.startCanvasX, inter.currentCanvasX),
          y: Math.min(inter.startCanvasY, inter.currentCanvasY),
          width: Math.abs(inter.currentCanvasX - inter.startCanvasX),
          height: Math.abs(inter.currentCanvasY - inter.startCanvasY),
        }
      : null;

  const drawingPreview =
    inter.type === 'draw'
      ? {
          type: inter.tool,
          rect: {
            x: Math.min(inter.startCanvasX, inter.currentCanvasX),
            y: Math.min(inter.startCanvasY, inter.currentCanvasY),
            width: Math.abs(inter.currentCanvasX - inter.startCanvasX),
            height: Math.abs(inter.currentCanvasY - inter.startCanvasY),
          },
        }
      : null;

  const prototypeDragLine =
    inter.type === 'proto-drag'
      ? { fromX: inter.fromX, fromY: inter.fromY, toX: inter.toX, toY: inter.toY }
      : null;

  const editingTextNode =
    editingTextId && activePage.nodes[editingTextId]?.type === 'text'
      ? (activePage.nodes[editingTextId] as TextNode)
      : null;
  const editingTextWorld = editingTextNode
    ? getNodeWorldRect(editingTextNode.id, activePage.nodes)
    : null;

  const pageComments = document.comments.filter((c) => c.pageId === activePage.id);
  const pageConnections = document.prototype.connections.filter(
    (c) => c.pageId === activePage.id,
  );

  const canvasBg =
    settings.theme === 'dark' ? settings.canvasBackgroundDark : settings.canvasBackgroundLight;

  const cursorClass =
    spacePressed || activeTool === 'hand' || inter.type === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'select'
        ? 'cursor-default'
        : 'cursor-crosshair';

  const gridSpacing = Math.max(8, settings.gridSize) * viewport.zoom;

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Design Canvas"
      className={`relative flex-1 overflow-hidden select-none ${cursorClass}`}
      style={{
        backgroundColor: canvasBg,
        backgroundImage: settings.showGrid
          ? `radial-gradient(${
              settings.theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'
            } 1px, transparent 1px)`
          : undefined,
        backgroundSize: settings.showGrid ? `${gridSpacing}px ${gridSpacing}px` : undefined,
        backgroundPosition: settings.showGrid
          ? `${viewport.panX}px ${viewport.panY}px`
          : undefined,
      }}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onContextMenu={(e) => {
        e.preventDefault();
        if (selectedIds.length > 0 && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }
      }}
    >
      {settings.showRulers && (
        <Rulers
          viewport={viewport}
          width={containerSize.width}
          height={containerSize.height}
        />
      )}

      {/* Primary SVG Scene Graph */}
      <svg className="h-full w-full block">
        <g transform={`translate(${viewport.panX}, ${viewport.panY}) scale(${viewport.zoom})`}>
          {activePage.rootIds.map((id) => (
            <NodeRenderer
              key={id}
              nodeId={id}
              nodes={activePage.nodes}
              tokens={document.tokens}
              editingTextId={editingTextId}
              zoom={viewport.zoom}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
            />
          ))}

          <SelectionOverlay
            nodes={activePage.nodes}
            selectedIds={selectedIds}
            viewport={viewport}
            marqueeRect={marqueeRect}
            snapGuides={snapGuides}
            drawingPreview={drawingPreview}
            penState={activeTool === 'pen' ? { anchors: penAnchors, cursor: penCursor } : null}
            mode={mode}
            prototypeConnections={pageConnections}
            startFrameId={document.prototype.startFrameIdByPage[activePage.id]}
            onHandlePointerDown={handleHandlePointerDown}
            onStartPrototypeDrag={handleStartPrototypeDrag}
            prototypeDragLine={prototypeDragLine}
          />
        </g>
      </svg>

      {/* Inline Text Editor Overlay */}
      {editingTextNode && editingTextWorld && (
        <textarea
          autoFocus
          value={editingTextNode.text}
          onChange={(e) => {
            updateNode(editingTextNode.id, { text: e.target.value }, false);
            scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
          }}
          onBlur={() => setEditingTextId(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setEditingTextId(null);
            }
          }}
          style={{
            position: 'absolute',
            left: `${editingTextWorld.x * viewport.zoom + viewport.panX}px`,
            top: `${editingTextWorld.y * viewport.zoom + viewport.panY}px`,
            width: `${Math.max(40, editingTextWorld.width * viewport.zoom)}px`,
            minHeight: `${Math.max(24, editingTextWorld.height * viewport.zoom)}px`,
            fontFamily: `${editingTextNode.fontFamily}, sans-serif`,
            fontSize: `${editingTextNode.fontSize * viewport.zoom}px`,
            fontWeight: editingTextNode.fontWeight,
            lineHeight: editingTextNode.lineHeight,
            letterSpacing: `${editingTextNode.letterSpacing * viewport.zoom}px`,
            textAlign: editingTextNode.textAlign,
            color: editingTextNode.fills[0]?.color ?? '#0F172A',
          }}
          className="z-30 resize-none border border-blue-600 bg-transparent p-0 outline-none focus:ring-0"
        />
      )}

      {/* Comment Pins Overlay */}
      {pageComments.map((thread) => {
        const sx = thread.x * viewport.zoom + viewport.panX;
        const sy = thread.y * viewport.zoom + viewport.panY;
        return (
          <button
            key={thread.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCommentThread?.(thread.id);
            }}
            style={{ transform: `translate(${sx - 14}px, ${sy - 28}px)` }}
            title={`${thread.author}: ${thread.text}`}
            className={`absolute top-0 left-0 z-20 flex h-7 w-7 items-center justify-center rounded-full rounded-bl-none border shadow-sm transition-transform hover:scale-110 ${
              thread.resolved
                ? 'border-neutral-300 bg-neutral-100 text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400'
                : 'border-blue-700 bg-blue-600 text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
          </button>
        );
      })}

      {/* Comment Composer Popover */}
      {commentComposer && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(
              containerSize.width - 280,
              Math.max(16, commentComposer.canvasX * viewport.zoom + viewport.panX),
            )}px`,
            top: `${Math.min(
              containerSize.height - 160,
              Math.max(24, commentComposer.canvasY * viewport.zoom + viewport.panY),
            )}px`,
          }}
          className="absolute z-40 w-64 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 shadow-lg"
        >
          <div className="text-xs font-medium text-neutral-700 dark:text-neutral-200 mb-2">
            Add Comment
          </div>
          <textarea
            autoFocus
            rows={3}
            value={commentComposer.text}
            onChange={(e) =>
              setCommentComposer({ ...commentComposer, text: e.target.value })
            }
            placeholder="Write feedback for this location..."
            className="w-full rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 p-2 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-blue-500"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCommentComposer(null)}
              className="rounded px-2.5 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!commentComposer.text.trim()) return;
                addCommentThread({
                  pageId: activePage.id,
                  x: commentComposer.canvasX,
                  y: commentComposer.canvasY,
                  author: 'Local Workspace',
                  text: commentComposer.text.trim(),
                });
                scheduleAutosave(settings.autosaveEnabled, settings.autosaveIntervalMs);
                setCommentComposer(null);
                setActiveTool('select');
              }}
              className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
            >
              Post
            </button>
          </div>
        </div>
      )}

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(containerSize.width - 196, contextMenu.x)}px`,
            top: `${Math.min(containerSize.height - 260, contextMenu.y)}px`,
          }}
          className="absolute z-50 w-48 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 py-1 shadow-xl text-xs"
        >
          <button
            type="button"
            onClick={() => {
              useEditorStore.getState().bringToFront();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span>Bring to Front</span>
            <kbd className="text-[10px] text-neutral-400">]</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              useEditorStore.getState().sendToBack();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span>Send to Back</span>
            <kbd className="text-[10px] text-neutral-400">[</kbd>
          </button>
          <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />
          {selectedIds.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                useEditorStore.getState().groupSelection();
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span>Group Selection</span>
              <kbd className="text-[10px] text-neutral-400">Ctrl+G</kbd>
            </button>
          )}
          {selectedIds.length === 1 && activePage.nodes[selectedIds[0]]?.type === 'group' && (
            <button
              type="button"
              onClick={() => {
                useEditorStore.getState().ungroupSelection();
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span>Ungroup</span>
              <kbd className="text-[10px] text-neutral-400">Ctrl+Shift+G</kbd>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onRequestCreateComponent?.();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span>Create Component</span>
          </button>
          {selectedIds.length === 1 && activePage.nodes[selectedIds[0]]?.type === 'instance' && (
            <button
              type="button"
              onClick={() => {
                useEditorStore.getState().detachSelectedInstance();
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span>Detach Instance</span>
            </button>
          )}
          <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />
          <button
            type="button"
            onClick={() => {
              useEditorStore.getState().duplicateSelection();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <span>Duplicate</span>
            <kbd className="text-[10px] text-neutral-400">Ctrl+D</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              useEditorStore.getState().deleteSelection();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <span>Delete</span>
            <kbd className="text-[10px]">Del</kbd>
          </button>
        </div>
      )}

      {/* Upload error toast */}
      {uploadError && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 px-4 py-2 text-xs text-red-700 dark:text-red-300 shadow">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
