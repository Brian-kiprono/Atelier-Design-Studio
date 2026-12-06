import type { SceneNode } from '@/src/types/document';

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}

export function screenToCanvas(
  clientX: number,
  clientY: number,
  viewportRect: { left: number; top: number },
  viewport: ViewportState,
): { x: number; y: number } {
  const viewX = clientX - viewportRect.left;
  const viewY = clientY - viewportRect.top;
  return {
    x: (viewX - viewport.panX) / viewport.zoom,
    y: (viewY - viewport.panY) / viewport.zoom,
  };
}

export function canvasToScreen(
  canvasX: number,
  canvasY: number,
  viewportRect: { left: number; top: number },
  viewport: ViewportState,
): { x: number; y: number } {
  return {
    x: canvasX * viewport.zoom + viewport.panX + viewportRect.left,
    y: canvasY * viewport.zoom + viewport.panY + viewportRect.top,
  };
}

export function getNodeWorldOrigin(
  nodeId: string,
  nodes: Record<string, SceneNode>,
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let current: SceneNode | undefined = nodes[nodeId];
  const visited = new Set<string>();

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    x += current.x;
    y += current.y;
    current = current.parentId ? nodes[current.parentId] : undefined;
  }

  return { x, y };
}

export function getNodeWorldRect(nodeId: string, nodes: Record<string, SceneNode>): Rect {
  const node = nodes[nodeId];
  if (!node) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const origin = getNodeWorldOrigin(nodeId, nodes);
  return {
    x: origin.x,
    y: origin.y,
    width: node.width,
    height: node.height,
  };
}

export function getSelectionWorldBounds(
  nodeIds: string[],
  nodes: Record<string, SceneNode>,
): Rect | null {
  const validIds = nodeIds.filter((id) => Boolean(nodes[id]));
  if (validIds.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const id of validIds) {
    const rect = getNodeWorldRect(id, nodes);
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

export function pointInNode(
  canvasX: number,
  canvasY: number,
  nodeId: string,
  nodes: Record<string, SceneNode>,
  hitPadding = 4,
): boolean {
  const node = nodes[nodeId];
  if (!node || !node.visible) return false;

  const world = getNodeWorldRect(nodeId, nodes);
  const cx = world.x + world.width / 2;
  const cy = world.y + world.height / 2;

  const rad = (-node.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = canvasX - cx;
  const dy = canvasY - cy;

  const localX = dx * cos - dy * sin + world.width / 2;
  const localY = dx * sin + dy * cos + world.height / 2;

  if (node.type === 'ellipse') {
    const rx = Math.max(1, world.width / 2 + hitPadding);
    const ry = Math.max(1, world.height / 2 + hitPadding);
    const nx = (localX - world.width / 2) / rx;
    const ny = (localY - world.height / 2) / ry;
    return nx * nx + ny * ny <= 1;
  }

  return (
    localX >= -hitPadding &&
    localX <= world.width + hitPadding &&
    localY >= -hitPadding &&
    localY <= world.height + hitPadding
  );
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function isNodeHiddenOrLockedInHierarchy(
  nodeId: string,
  nodes: Record<string, SceneNode>,
): { visible: boolean; locked: boolean } {
  let visible = true;
  let locked = false;
  let current: SceneNode | undefined = nodes[nodeId];
  const visited = new Set<string>();

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (!current.visible) visible = false;
    if (current.locked) locked = true;
    current = current.parentId ? nodes[current.parentId] : undefined;
  }

  return { visible, locked };
}

export function computeSnapDelta(
  movingRect: Rect,
  targetRects: Rect[],
  threshold: number,
): { dx: number; dy: number; guides: SnapGuide[] } {
  let bestDx = 0;
  let bestDistX = threshold;
  let snappedXPos: number | null = null;
  let snappedXTarget: Rect | null = null;

  let bestDy = 0;
  let bestDistY = threshold;
  let snappedYPos: number | null = null;
  let snappedYTarget: Rect | null = null;

  const mLeft = movingRect.x;
  const mCenterX = movingRect.x + movingRect.width / 2;
  const mRight = movingRect.x + movingRect.width;

  const mTop = movingRect.y;
  const mCenterY = movingRect.y + movingRect.height / 2;
  const mBottom = movingRect.y + movingRect.height;

  for (const target of targetRects) {
    const tXs = [target.x, target.x + target.width / 2, target.x + target.width];
    const mXs = [mLeft, mCenterX, mRight];

    for (const mx of mXs) {
      for (const tx of tXs) {
        const dist = Math.abs(tx - mx);
        if (dist < bestDistX) {
          bestDistX = dist;
          bestDx = tx - mx;
          snappedXPos = tx;
          snappedXTarget = target;
        }
      }
    }

    const tYs = [target.y, target.y + target.height / 2, target.y + target.height];
    const mYs = [mTop, mCenterY, mBottom];

    for (const my of mYs) {
      for (const ty of tYs) {
        const dist = Math.abs(ty - my);
        if (dist < bestDistY) {
          bestDistY = dist;
          bestDy = ty - my;
          snappedYPos = ty;
          snappedYTarget = target;
        }
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (snappedXPos !== null && snappedXTarget) {
    guides.push({
      orientation: 'vertical',
      position: snappedXPos,
      start: Math.min(movingRect.y, snappedXTarget.y) - 16,
      end: Math.max(movingRect.y + movingRect.height, snappedXTarget.y + snappedXTarget.height) + 16,
    });
  }
  if (snappedYPos !== null && snappedYTarget) {
    guides.push({
      orientation: 'horizontal',
      position: snappedYPos,
      start: Math.min(movingRect.x, snappedYTarget.x) - 16,
      end: Math.max(movingRect.x + movingRect.width, snappedYTarget.x + snappedYTarget.width) + 16,
    });
  }

  return { dx: bestDx, dy: bestDy, guides };
}
