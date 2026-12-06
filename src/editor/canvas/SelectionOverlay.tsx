import React from 'react';
import {
  getNodeWorldRect,
  getSelectionWorldBounds,
  type Rect,
  type SnapGuide,
  type ViewportState,
} from '@/src/editor/transforms/coordinates';
import type {
  PathAnchor,
  PrototypeConnection,
  SceneNode,
} from '@/src/types/document';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface SelectionOverlayProps {
  nodes: Record<string, SceneNode>;
  selectedIds: string[];
  viewport: ViewportState;
  marqueeRect: Rect | null;
  snapGuides: SnapGuide[];
  drawingPreview: {
    type: string;
    rect: Rect;
  } | null;
  penState: {
    anchors: PathAnchor[];
    cursor: { x: number; y: number } | null;
  } | null;
  mode: 'design' | 'prototype';
  prototypeConnections: PrototypeConnection[];
  startFrameId?: string;
  onHandlePointerDown: (handle: ResizeHandle | 'rotate', e: React.PointerEvent) => void;
  onStartPrototypeDrag?: (sourceNodeId: string, e: React.PointerEvent) => void;
  prototypeDragLine?: { fromX: number; fromY: number; toX: number; toY: number } | null;
}

export const SelectionOverlay: React.FC<SelectionOverlayProps> = ({
  nodes,
  selectedIds,
  viewport,
  marqueeRect,
  snapGuides,
  drawingPreview,
  penState,
  mode,
  prototypeConnections,
  startFrameId,
  onHandlePointerDown,
  onStartPrototypeDrag,
  prototypeDragLine,
}) => {
  const z = viewport.zoom;
  const bounds = getSelectionWorldBounds(selectedIds, nodes);
  const singleNode = selectedIds.length === 1 ? nodes[selectedIds[0]] : null;
  const isInstance = singleNode?.type === 'instance';
  const strokeColor = isInstance ? '#7C3AED' : '#2563EB';
  const handleSize = 8 / z;
  const halfHandle = handleSize / 2;

  const handles: Array<{ id: ResizeHandle; x: number; y: number; cursor: string }> = bounds
    ? [
        { id: 'nw', x: bounds.x, y: bounds.y, cursor: 'nwse-resize' },
        { id: 'n', x: bounds.x + bounds.width / 2, y: bounds.y, cursor: 'ns-resize' },
        { id: 'ne', x: bounds.x + bounds.width, y: bounds.y, cursor: 'nesw-resize' },
        { id: 'e', x: bounds.x + bounds.width, y: bounds.y + bounds.height / 2, cursor: 'ew-resize' },
        { id: 'se', x: bounds.x + bounds.width, y: bounds.y + bounds.height, cursor: 'nwse-resize' },
        { id: 's', x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height, cursor: 'ns-resize' },
        { id: 'sw', x: bounds.x, y: bounds.y + bounds.height, cursor: 'nesw-resize' },
        { id: 'w', x: bounds.x, y: bounds.y + bounds.height / 2, cursor: 'ew-resize' },
      ]
    : [];

  return (
    <g>
      {/* Smart snap guides */}
      {snapGuides.map((g, idx) =>
        g.orientation === 'vertical' ? (
          <line
            key={idx}
            x1={g.position}
            y1={g.start}
            x2={g.position}
            y2={g.end}
            stroke="#EF4444"
            strokeWidth={1 / z}
            strokeDasharray={`${4 / z} ${3 / z}`}
            pointerEvents="none"
          />
        ) : (
          <line
            key={idx}
            x1={g.start}
            y1={g.position}
            x2={g.end}
            y2={g.position}
            stroke="#EF4444"
            strokeWidth={1 / z}
            strokeDasharray={`${4 / z} ${3 / z}`}
            pointerEvents="none"
          />
        ),
      )}

      {/* Shape creation preview */}
      {drawingPreview && (
        <rect
          x={drawingPreview.rect.x}
          y={drawingPreview.rect.y}
          width={drawingPreview.rect.width}
          height={drawingPreview.rect.height}
          rx={drawingPreview.type === 'ellipse' ? Math.max(drawingPreview.rect.width, drawingPreview.rect.height) : 0}
          fill="rgba(37, 99, 235, 0.08)"
          stroke="#2563EB"
          strokeWidth={1.5 / z}
          pointerEvents="none"
        />
      )}

      {/* Pen tool preview */}
      {penState && penState.anchors.length > 0 && (
        <g pointerEvents="none">
          <polyline
            points={[
              ...penState.anchors,
              ...(penState.cursor ? [penState.cursor] : []),
            ]
              .map((p) => `${p.x},${p.y}`)
              .join(' ')}
            fill="none"
            stroke="#2563EB"
            strokeWidth={1.5 / z}
          />
          {penState.anchors.map((a, idx) => (
            <circle
              key={idx}
              cx={a.x}
              cy={a.y}
              r={(idx === 0 ? 5 : 3.5) / z}
              fill={idx === 0 ? '#2563EB' : '#FFFFFF'}
              stroke="#2563EB"
              strokeWidth={1.5 / z}
            />
          ))}
        </g>
      )}

      {/* Marquee selection box */}
      {marqueeRect && (
        <rect
          x={marqueeRect.x}
          y={marqueeRect.y}
          width={marqueeRect.width}
          height={marqueeRect.height}
          fill="rgba(37, 99, 235, 0.08)"
          stroke="#2563EB"
          strokeWidth={1 / z}
          pointerEvents="none"
        />
      )}

      {/* Prototype connection arrows & starting badge */}
      {mode === 'prototype' && (
        <g>
          <defs>
            <marker
              id="proto_arrow_head"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 z" fill="#2563EB" />
            </marker>
          </defs>
          {startFrameId && nodes[startFrameId] && (() => {
            const sr = getNodeWorldRect(startFrameId, nodes);
            return (
              <g transform={`translate(${sr.x}, ${sr.y - 24 / z})`} pointerEvents="none">
                <rect
                  x={0}
                  y={0}
                  width={56 / z}
                  height={18 / z}
                  rx={4 / z}
                  fill="#2563EB"
                />
                <text
                  x={28 / z}
                  y={12.5 / z}
                  fontSize={10 / z}
                  fontWeight={600}
                  textAnchor="middle"
                  fill="#FFFFFF"
                >
                  START
                </text>
              </g>
            );
          })()}

          {prototypeConnections.map((conn) => {
            const src = nodes[conn.sourceNodeId];
            const tgt = nodes[conn.targetFrameId];
            if (!src || !tgt) return null;
            const sr = getNodeWorldRect(src.id, nodes);
            const tr = getNodeWorldRect(tgt.id, nodes);
            const x1 = sr.x + sr.width;
            const y1 = sr.y + sr.height / 2;
            const x2 = tr.x;
            const y2 = tr.y + tr.height / 2;
            const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
            const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
            return (
              <path
                key={conn.id}
                d={d}
                fill="none"
                stroke="#2563EB"
                strokeWidth={2 / z}
                markerEnd="url(#proto_arrow_head)"
                pointerEvents="none"
              />
            );
          })}

          {prototypeDragLine && (
            <line
              x1={prototypeDragLine.fromX}
              y1={prototypeDragLine.fromY}
              x2={prototypeDragLine.toX}
              y2={prototypeDragLine.toY}
              stroke="#2563EB"
              strokeWidth={2 / z}
              strokeDasharray={`${4 / z} ${3 / z}`}
              markerEnd="url(#proto_arrow_head)"
              pointerEvents="none"
            />
          )}
        </g>
      )}

      {/* Selection bounding box & transform handles */}
      {bounds && (
        <g
          transform={
            singleNode && singleNode.rotation !== 0
              ? `rotate(${singleNode.rotation}, ${bounds.x + bounds.width / 2}, ${bounds.y + bounds.height / 2})`
              : undefined
          }
        >
          {/* Individual outlines in multi-selection */}
          {selectedIds.length > 1 &&
            selectedIds.map((id) => {
              const r = getNodeWorldRect(id, nodes);
              return (
                <rect
                  key={id}
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={1 / z}
                  strokeOpacity={0.5}
                  pointerEvents="none"
                />
              );
            })}

          <rect
            x={bounds.x}
            y={bounds.y}
            width={bounds.width}
            height={bounds.height}
            fill="none"
            stroke={strokeColor}
            strokeWidth={1.5 / z}
            pointerEvents="none"
          />

          {/* Dimension label below selection */}
          <g
            transform={`translate(${bounds.x + bounds.width / 2}, ${bounds.y + bounds.height + 16 / z})`}
            pointerEvents="none"
          >
            <rect
              x={(-36) / z}
              y={(-9) / z}
              width={72 / z}
              height={18 / z}
              rx={4 / z}
              fill={strokeColor}
            />
            <text
              x={0}
              y={3 / z}
              fontSize={10 / z}
              fontFamily="JetBrains Mono, monospace"
              fontWeight={500}
              textAnchor="middle"
              fill="#FFFFFF"
            >
              {Math.round(bounds.width)} × {Math.round(bounds.height)}
            </text>
          </g>

          {/* Prototype interaction noodle handle on right edge */}
          {mode === 'prototype' && singleNode && onStartPrototypeDrag && (
            <circle
              cx={bounds.x + bounds.width}
              cy={bounds.y + bounds.height / 2}
              r={6 / z}
              fill="#FFFFFF"
              stroke="#2563EB"
              strokeWidth={2 / z}
              className="cursor-crosshair"
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartPrototypeDrag(singleNode.id, e);
              }}
            />
          )}

          {/* Design mode resize & rotate handles */}
          {mode === 'design' && (
            <>
              {/* Rotation handle */}
              <line
                x1={bounds.x + bounds.width / 2}
                y1={bounds.y}
                x2={bounds.x + bounds.width / 2}
                y2={bounds.y - 20 / z}
                stroke={strokeColor}
                strokeWidth={1 / z}
                pointerEvents="none"
              />
              <circle
                cx={bounds.x + bounds.width / 2}
                cy={bounds.y - 22 / z}
                r={4.5 / z}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.5 / z}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHandlePointerDown('rotate', e);
                }}
              />

              {/* 8 Resize handles */}
              {handles.map((h) => (
                <rect
                  key={h.id}
                  x={h.x - halfHandle}
                  y={h.y - halfHandle}
                  width={handleSize}
                  height={handleSize}
                  rx={1.5 / z}
                  fill="#FFFFFF"
                  stroke={strokeColor}
                  strokeWidth={1.5 / z}
                  style={{ cursor: h.cursor }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onHandlePointerDown(h.id, e);
                  }}
                />
              ))}
            </>
          )}
        </g>
      )}
    </g>
  );
};
