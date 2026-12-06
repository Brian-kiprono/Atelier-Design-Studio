import React, { useEffect, useState } from 'react';
import {
  anchorsToSvgPath,
  getPolygonPointsString,
  getStarPointsString,
} from '@/src/editor/document/nodeFactory';
import { resolveNodeStyles } from '@/src/editor/document/tokenResolver';
import { getAssetObjectUrl } from '@/src/services/assets/assetManager';
import type { DesignToken, FillStyle, SceneNode } from '@/src/types/document';

interface NodeRendererProps {
  nodeId: string;
  nodes: Record<string, SceneNode>;
  tokens: DesignToken[];
  editingTextId: string | null;
  zoom: number;
  selectedIds: string[];
  hoveredId: string | null;
}

const ImageHrefLoader: React.FC<{
  assetId: string;
  width: number;
  height: number;
  fitMode: 'cover' | 'contain' | 'fill';
  clipId?: string;
}> = ({ assetId, width, height, fitMode, clipId }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getAssetObjectUrl(assetId).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [assetId]);

  const preserve =
    fitMode === 'cover'
      ? 'xMidYMid slice'
      : fitMode === 'contain'
        ? 'xMidYMid meet'
        : 'none';

  if (!url) {
    return (
      <g clipPath={clipId ? `url(#${clipId})` : undefined}>
        <rect x={0} y={0} width={width} height={height} fill="#E2E8F0" />
        <line x1={0} y1={0} x2={width} y2={height} stroke="#94A3B8" strokeWidth={1} />
        <line x1={width} y1={0} x2={0} y2={height} stroke="#94A3B8" strokeWidth={1} />
      </g>
    );
  }

  return (
    <image
      href={url}
      x={0}
      y={0}
      width={width}
      height={height}
      preserveAspectRatio={preserve}
      clipPath={clipId ? `url(#${clipId})` : undefined}
    />
  );
};

function renderGradientDef(nodeId: string, fill: FillStyle): React.ReactNode {
  if (fill.type === 'solid') return null;
  const gradId = `canvas_grad_${nodeId}_${fill.id}`;
  const stops =
    fill.gradientStops && fill.gradientStops.length > 0
      ? fill.gradientStops
      : [
          { offset: 0, color: fill.color },
          { offset: 1, color: '#ffffff' },
        ];

  if (fill.type === 'linear-gradient') {
    const angle = ((fill.gradientAngle ?? 135) * Math.PI) / 180;
    const x1 = `${(50 - Math.cos(angle) * 50).toFixed(1)}%`;
    const y1 = `${(50 - Math.sin(angle) * 50).toFixed(1)}%`;
    const x2 = `${(50 + Math.cos(angle) * 50).toFixed(1)}%`;
    const y2 = `${(50 + Math.sin(angle) * 50).toFixed(1)}%`;
    return (
      <linearGradient key={gradId} id={gradId} x1={x1} y1={y1} x2={x2} y2={y2}>
        {stops.map((s, idx) => (
          <stop key={idx} offset={`${Math.round(s.offset * 100)}%`} stopColor={s.color} />
        ))}
      </linearGradient>
    );
  }

  return (
    <radialGradient key={gradId} id={gradId}>
      {stops.map((s, idx) => (
        <stop key={idx} offset={`${Math.round(s.offset * 100)}%`} stopColor={s.color} />
      ))}
    </radialGradient>
  );
}

export const NodeRenderer: React.FC<NodeRendererProps> = React.memo(
  ({ nodeId, nodes, tokens, editingTextId, zoom, selectedIds, hoveredId }) => {
    const node = nodes[nodeId];
    if (!node || !node.visible) return null;

    const resolved = resolveNodeStyles(node, tokens);
    const cx = node.width / 2;
    const cy = node.height / 2;
    const transform =
      node.rotation !== 0
        ? `translate(${node.x}, ${node.y}) rotate(${node.rotation}, ${cx}, ${cy})`
        : `translate(${node.x}, ${node.y})`;

    const visibleFill = resolved.fills.find((f) => f.visible);
    const fillAttr = !visibleFill
      ? 'none'
      : visibleFill.type === 'solid'
        ? visibleFill.color
        : `url(#canvas_grad_${node.id}_${visibleFill.id})`;
    const fillOpacity = visibleFill ? visibleFill.opacity : 1;

    const visibleStroke = resolved.strokes.find((s) => s.visible);
    const strokeProps = visibleStroke
      ? {
          stroke: visibleStroke.color,
          strokeWidth: visibleStroke.width,
          strokeOpacity: visibleStroke.opacity,
          strokeDasharray: visibleStroke.dashArray?.length
            ? visibleStroke.dashArray.join(' ')
            : undefined,
          strokeLinecap: visibleStroke.lineCap ?? 'round',
          strokeLinejoin: visibleStroke.lineJoin ?? 'round',
        }
      : { stroke: 'none' };

    const activeShadow = resolved.effects.find(
      (e) => e.visible && (e.type === 'drop-shadow' || e.type === 'layer-blur'),
    );
    const filterId = activeShadow ? `canvas_fx_${node.id}` : undefined;

    const isSelected = selectedIds.includes(node.id);
    const isHovered = hoveredId === node.id && !isSelected;

    const defsContent = (
      <defs>
        {visibleFill && renderGradientDef(node.id, visibleFill)}
        {activeShadow && activeShadow.type === 'drop-shadow' && (
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow
              dx={activeShadow.offsetX}
              dy={activeShadow.offsetY}
              stdDeviation={activeShadow.blur / 2}
              floodColor={activeShadow.color}
            />
          </filter>
        )}
        {activeShadow && activeShadow.type === 'layer-blur' && (
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation={activeShadow.blur / 2} />
          </filter>
        )}
        {node.type === 'frame' && node.clipContent && (
          <clipPath id={`canvas_clip_${node.id}`}>
            <rect
              x={0}
              y={0}
              width={node.width}
              height={node.height}
              rx={resolved.cornerRadius}
            />
          </clipPath>
        )}
        {node.type === 'image' && resolved.cornerRadius > 0 && (
          <clipPath id={`canvas_img_clip_${node.id}`}>
            <rect
              x={0}
              y={0}
              width={node.width}
              height={node.height}
              rx={resolved.cornerRadius}
            />
          </clipPath>
        )}
        {node.type === 'arrow' && (
          <marker
            id={`canvas_arrow_${node.id}`}
            markerWidth="10"
            markerHeight="10"
            refX="8"
            refY="3"
            orient="auto"
            markerUnits="strokeWidth"
          >
            <path d="M0,0 L0,6 L9,3 z" fill={visibleStroke?.color ?? '#334155'} />
          </marker>
        )}
      </defs>
    );

    const hoverOutline = isHovered ? (
      <rect
        x={0}
        y={0}
        width={node.width}
        height={node.height}
        fill="none"
        stroke={node.type === 'instance' ? '#7C3AED' : '#3B82F6'}
        strokeWidth={1.25 / zoom}
        pointerEvents="none"
      />
    ) : null;

    if (node.type === 'frame') {
      const frameBg = visibleFill ? fillAttr : node.backgroundColor;
      const labelFontSize = Math.max(10, Math.min(13, 11 / zoom));
      const labelY = -6 / zoom;
      return (
        <g transform={transform} opacity={node.opacity} data-node-id={node.id}>
          {defsContent}
          {/* Frame label above top-left */}
          {!node.parentId && (
            <text
              x={0}
              y={labelY}
              fontSize={labelFontSize}
              fontWeight={500}
              fontFamily="DM Sans, sans-serif"
              fill={isSelected ? '#2563EB' : '#64748B'}
              className="select-none pointer-events-auto cursor-pointer"
            >
              {node.name}
            </text>
          )}
          <g filter={filterId ? `url(#${filterId})` : undefined}>
            <rect
              x={0}
              y={0}
              width={node.width}
              height={node.height}
              rx={resolved.cornerRadius}
              fill={frameBg}
              fillOpacity={visibleFill ? fillOpacity : 1}
              {...strokeProps}
            />
          </g>
          <g clipPath={node.clipContent ? `url(#canvas_clip_${node.id})` : undefined}>
            {node.children.map((childId) => (
              <NodeRenderer
                key={childId}
                nodeId={childId}
                nodes={nodes}
                tokens={tokens}
                editingTextId={editingTextId}
                zoom={zoom}
                selectedIds={selectedIds}
                hoveredId={hoveredId}
              />
            ))}
          </g>
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'group' || node.type === 'instance') {
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          {node.children.map((childId) => (
            <NodeRenderer
              key={childId}
              nodeId={childId}
              nodes={nodes}
              tokens={tokens}
              editingTextId={editingTextId}
              zoom={zoom}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
            />
          ))}
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'rectangle') {
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <rect
            x={0}
            y={0}
            width={node.width}
            height={node.height}
            rx={resolved.cornerRadius}
            fill={fillAttr}
            fillOpacity={fillOpacity}
            {...strokeProps}
          />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'ellipse') {
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <ellipse
            cx={node.width / 2}
            cy={node.height / 2}
            rx={node.width / 2}
            ry={node.height / 2}
            fill={fillAttr}
            fillOpacity={fillOpacity}
            {...strokeProps}
          />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'line') {
      const [p1, p2] = node.points;
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            {...strokeProps}
            stroke={visibleStroke?.color ?? '#334155'}
            strokeWidth={visibleStroke?.width ?? 2}
          />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'arrow') {
      const [p1, p2] = node.points;
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            {...strokeProps}
            stroke={visibleStroke?.color ?? '#334155'}
            strokeWidth={visibleStroke?.width ?? 2}
            markerEnd={`url(#canvas_arrow_${node.id})`}
          />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'polygon') {
      const pts = getPolygonPointsString(node.width, node.height, node.sides);
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <polygon points={pts} fill={fillAttr} fillOpacity={fillOpacity} {...strokeProps} />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'star') {
      const pts = getStarPointsString(
        node.width,
        node.height,
        node.pointsCount,
        node.innerRadiusRatio,
      );
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <polygon points={pts} fill={fillAttr} fillOpacity={fillOpacity} {...strokeProps} />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'path') {
      const d = anchorsToSvgPath(node.anchors, node.closed);
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <path d={d} fill={fillAttr} fillOpacity={fillOpacity} {...strokeProps} />
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'text') {
      const isEditing = editingTextId === node.id;
      const fontFamily = resolved.fontFamily ?? node.fontFamily;
      const fontSize = resolved.fontSize ?? node.fontSize;
      const fontWeight = resolved.fontWeight ?? node.fontWeight;
      const lineHeight = resolved.lineHeight ?? node.lineHeight;
      const letterSpacing = resolved.letterSpacing ?? node.letterSpacing;
      const textColor = visibleFill ? visibleFill.color : '#0F172A';

      return (
        <g
          transform={transform}
          opacity={isEditing ? 0 : node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <foreignObject x={0} y={0} width={Math.max(10, node.width)} height={Math.max(10, node.height)}>
            <div
              style={{
                width: '100%',
                height: '100%',
                fontFamily: `${fontFamily}, sans-serif`,
                fontSize: `${fontSize}px`,
                fontWeight,
                lineHeight,
                letterSpacing: `${letterSpacing}px`,
                textAlign: node.textAlign,
                textDecoration: node.textDecoration,
                color: textColor,
                opacity: fillOpacity,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                userSelect: 'none',
                overflow: 'hidden',
              }}
            >
              {node.text}
            </div>
          </foreignObject>
          {hoverOutline}
        </g>
      );
    }

    if (node.type === 'image') {
      return (
        <g
          transform={transform}
          opacity={node.opacity}
          filter={filterId ? `url(#${filterId})` : undefined}
          data-node-id={node.id}
        >
          {defsContent}
          <ImageHrefLoader
            assetId={node.assetId}
            width={node.width}
            height={node.height}
            fitMode={node.fitMode}
            clipId={resolved.cornerRadius > 0 ? `canvas_img_clip_${node.id}` : undefined}
          />
          {visibleStroke && (
            <rect
              x={0}
              y={0}
              width={node.width}
              height={node.height}
              rx={resolved.cornerRadius}
              fill="none"
              {...strokeProps}
            />
          )}
          {hoverOutline}
        </g>
      );
    }

    return null;
  },
);

NodeRenderer.displayName = 'NodeRenderer';
