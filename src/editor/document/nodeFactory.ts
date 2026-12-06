import type {
  ArrowNode,
  Constraints,
  EllipseNode,
  FrameNode,
  ImageNode,
  LineNode,
  PathAnchor,
  PathNode,
  PolygonNode,
  RectangleNode,
  StarNode,
  TextNode,
} from '@/src/types/document';
import { generateId } from '@/src/utils/id';

export interface FramePreset {
  id: string;
  label: string;
  category: string;
  width: number;
  height: number;
}

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'desktop', label: 'Desktop', category: 'Web', width: 1440, height: 900 },
  { id: 'laptop', label: 'Laptop', category: 'Web', width: 1280, height: 800 },
  { id: 'tablet', label: 'Tablet', category: 'Device', width: 768, height: 1024 },
  { id: 'mobile', label: 'Mobile', category: 'Device', width: 390, height: 844 },
  { id: 'presentation', label: 'Presentation 16:9', category: 'Slides', width: 1920, height: 1080 },
  { id: 'social', label: 'Social Card', category: 'Social', width: 1200, height: 630 },
];

const DEFAULT_CONSTRAINTS: Constraints = {
  horizontal: 'left',
  vertical: 'top',
};

export function createFrameNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  name?: string;
  parentId?: string | null;
  backgroundColor?: string;
}): FrameNode {
  return {
    id: generateId('frm'),
    parentId: params.parentId ?? null,
    type: 'frame',
    name: params.name ?? 'Frame',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width ?? 390)),
    height: Math.max(1, Math.round(params.height ?? 844)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.backgroundColor ?? '#FFFFFF',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [
      {
        id: generateId('fx'),
        type: 'drop-shadow',
        color: 'rgba(15, 23, 42, 0.08)',
        offsetX: 0,
        offsetY: 8,
        blur: 24,
        visible: true,
      },
    ],
    constraints: { ...DEFAULT_CONSTRAINTS },
    children: [],
    clipContent: true,
    backgroundColor: params.backgroundColor ?? '#FFFFFF',
    cornerRadius: 0,
    layoutMode: 'none',
  };
}

export function createRectangleNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  name?: string;
  parentId?: string | null;
  color?: string;
  cornerRadius?: number;
}): RectangleNode {
  return {
    id: generateId('rect'),
    parentId: params.parentId ?? null,
    type: 'rectangle',
    name: params.name ?? 'Rectangle',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width ?? 140)),
    height: Math.max(1, Math.round(params.height ?? 100)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.color ?? '#CBD5E1',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    cornerRadius: params.cornerRadius ?? 0,
  };
}

export function createEllipseNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  name?: string;
  parentId?: string | null;
  color?: string;
}): EllipseNode {
  return {
    id: generateId('ell'),
    parentId: params.parentId ?? null,
    type: 'ellipse',
    name: params.name ?? 'Ellipse',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width ?? 100)),
    height: Math.max(1, Math.round(params.height ?? 100)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.color ?? '#94A3B8',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
  };
}

export function createLineNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  parentId?: string | null;
  color?: string;
}): LineNode {
  const w = Math.max(1, Math.round(params.width ?? 140));
  const h = Math.max(1, Math.round(params.height ?? 2));
  return {
    id: generateId('line'),
    parentId: params.parentId ?? null,
    type: 'line',
    name: 'Line',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [
      {
        id: generateId('stk'),
        color: params.color ?? '#334155',
        width: 2,
        opacity: 1,
        visible: true,
        lineCap: 'round',
        lineJoin: 'round',
      },
    ],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    points: [
      { x: 0, y: 0 },
      { x: w, y: h <= 2 ? 0 : h },
    ],
  };
}

export function createArrowNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  parentId?: string | null;
  color?: string;
}): ArrowNode {
  const w = Math.max(1, Math.round(params.width ?? 140));
  const h = Math.max(1, Math.round(params.height ?? 2));
  return {
    id: generateId('arr'),
    parentId: params.parentId ?? null,
    type: 'arrow',
    name: 'Arrow',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [
      {
        id: generateId('stk'),
        color: params.color ?? '#334155',
        width: 2,
        opacity: 1,
        visible: true,
        lineCap: 'round',
        lineJoin: 'round',
      },
    ],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    points: [
      { x: 0, y: 0 },
      { x: w, y: h <= 2 ? 0 : h },
    ],
  };
}

export function createPolygonNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  sides?: number;
  name?: string;
  parentId?: string | null;
  color?: string;
}): PolygonNode {
  return {
    id: generateId('poly'),
    parentId: params.parentId ?? null,
    type: 'polygon',
    name: params.name ?? 'Polygon',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width ?? 110)),
    height: Math.max(1, Math.round(params.height ?? 110)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.color ?? '#94A3B8',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    sides: params.sides ?? 6,
  };
}

export function createStarNode(params: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  pointsCount?: number;
  name?: string;
  parentId?: string | null;
  color?: string;
}): StarNode {
  return {
    id: generateId('star'),
    parentId: params.parentId ?? null,
    type: 'star',
    name: params.name ?? 'Star',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width ?? 110)),
    height: Math.max(1, Math.round(params.height ?? 110)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.color ?? '#F59E0B',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    pointsCount: params.pointsCount ?? 5,
    innerRadiusRatio: 0.44,
  };
}

export function createPathNode(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  anchors: PathAnchor[];
  closed: boolean;
  parentId?: string | null;
}): PathNode {
  return {
    id: generateId('path'),
    parentId: params.parentId ?? null,
    type: 'path',
    name: 'Vector Path',
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(params.width)),
    height: Math.max(1, Math.round(params.height)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: params.closed
      ? [
          {
            id: generateId('fill'),
            type: 'solid',
            color: '#CBD5E1',
            opacity: 1,
            visible: true,
          },
        ]
      : [],
    strokes: [
      {
        id: generateId('stk'),
        color: '#1E293B',
        width: 2,
        opacity: 1,
        visible: true,
        lineCap: 'round',
        lineJoin: 'round',
      },
    ],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    anchors: params.anchors,
    closed: params.closed,
  };
}

export function createTextNode(params: {
  x: number;
  y: number;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  color?: string;
  width?: number;
  height?: number;
  parentId?: string | null;
  name?: string;
}): TextNode {
  const fontSize = params.fontSize ?? 16;
  return {
    id: generateId('txt'),
    parentId: params.parentId ?? null,
    type: 'text',
    name: params.name ?? (params.text?.slice(0, 24) || 'Text'),
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(20, Math.round(params.width ?? 180)),
    height: Math.max(20, Math.round(params.height ?? Math.ceil(fontSize * 1.5))),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [
      {
        id: generateId('fill'),
        type: 'solid',
        color: params.color ?? '#0F172A',
        opacity: 1,
        visible: true,
      },
    ],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    text: params.text ?? 'Double-click to edit',
    fontFamily: params.fontFamily ?? 'DM Sans',
    fontSize,
    fontWeight: params.fontWeight ?? 500,
    lineHeight: 1.4,
    letterSpacing: 0,
    textAlign: 'left',
    textDecoration: 'none',
    autoResize: true,
  };
}

export function createImageNode(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  assetId: string;
  name: string;
  parentId?: string | null;
}): ImageNode {
  return {
    id: generateId('img'),
    parentId: params.parentId ?? null,
    type: 'image',
    name: params.name,
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(10, Math.round(params.width)),
    height: Math.max(10, Math.round(params.height)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [],
    effects: [],
    constraints: { ...DEFAULT_CONSTRAINTS },
    assetId: params.assetId,
    fitMode: 'cover',
    cornerRadius: 0,
  };
}

export function getPolygonPointsString(width: number, height: number, sides: number): string {
  const count = Math.max(3, Math.min(24, Math.round(sides)));
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const pts: string[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

export function getStarPointsString(
  width: number,
  height: number,
  pointsCount: number,
  innerRatio: number,
): string {
  const count = Math.max(3, Math.min(24, Math.round(pointsCount)));
  const cx = width / 2;
  const cy = height / 2;
  const rxOuter = width / 2;
  const ryOuter = height / 2;
  const rxInner = rxOuter * Math.max(0.15, Math.min(0.9, innerRatio));
  const ryInner = ryOuter * Math.max(0.15, Math.min(0.9, innerRatio));
  const pts: string[] = [];

  for (let i = 0; i < count * 2; i++) {
    const isOuter = i % 2 === 0;
    const angle = (i * Math.PI) / count - Math.PI / 2;
    const rx = isOuter ? rxOuter : rxInner;
    const ry = isOuter ? ryOuter : ryInner;
    pts.push(`${(cx + rx * Math.cos(angle)).toFixed(2)},${(cy + ry * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function anchorsToSvgPath(anchors: PathAnchor[], closed: boolean): string {
  if (anchors.length === 0) return '';
  const cmds: string[] = [`M ${anchors[0].x.toFixed(2)} ${anchors[0].y.toFixed(2)}`];
  for (let i = 1; i < anchors.length; i++) {
    const prev = anchors[i - 1];
    const curr = anchors[i];
    if (
      prev.cx2 !== undefined &&
      prev.cy2 !== undefined &&
      curr.cx1 !== undefined &&
      curr.cy1 !== undefined
    ) {
      cmds.push(
        `C ${prev.cx2.toFixed(2)} ${prev.cy2.toFixed(2)}, ${curr.cx1.toFixed(2)} ${curr.cy1.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`,
      );
    } else if (curr.cx1 !== undefined && curr.cy1 !== undefined) {
      cmds.push(
        `Q ${curr.cx1.toFixed(2)} ${curr.cy1.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`,
      );
    } else {
      cmds.push(`L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`);
    }
  }
  if (closed) cmds.push('Z');
  return cmds.join(' ');
}
