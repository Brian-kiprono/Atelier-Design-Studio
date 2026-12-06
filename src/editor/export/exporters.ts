import {
  anchorsToSvgPath,
  getPolygonPointsString,
  getStarPointsString,
} from '@/src/editor/document/nodeFactory';
import { resolveNodeStyles } from '@/src/editor/document/tokenResolver';
import { getNodeWorldRect, getSelectionWorldBounds } from '@/src/editor/transforms/coordinates';
import {
  blobToDataUrl,
  dataUrlToBlob,
  storeAssetBlob,
} from '@/src/services/assets/assetManager';
import { localAssetRepository } from '@/src/services/storage/indexedDbStorage';
import type {
  AtelierDocument,
  DesignToken,
  FillStyle,
  Page,
  PortableDocumentPackage,
  SceneNode,
} from '@/src/types/document';
import { generateId } from '@/src/utils/id';
import { isSafeDataOrBlobUrl, portablePackageSchema } from '@/src/utils/security';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function resolveAssetsDataUrls(
  assetIds: Set<string>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const assetId of assetIds) {
    const blob = await localAssetRepository.getAssetBlob(assetId);
    if (blob) {
      const dataUrl = await blobToDataUrl(blob);
      if (isSafeDataOrBlobUrl(dataUrl)) {
        result.set(assetId, dataUrl);
      }
    }
  }
  return result;
}

function collectAssetIdsInSubtree(
  nodeIds: string[],
  nodes: Record<string, SceneNode>,
  acc: Set<string>,
): void {
  for (const id of nodeIds) {
    const node = nodes[id];
    if (!node || !node.visible) continue;
    if (node.type === 'image') {
      acc.add(node.assetId);
    }
    if ('children' in node && Array.isArray(node.children)) {
      collectAssetIdsInSubtree(node.children, nodes, acc);
    }
  }
}

export async function generateSvgString(params: {
  page: Page;
  tokens: DesignToken[];
  targetNodeIds?: string[];
  padding?: number;
}): Promise<{ svg: string; width: number; height: number }> {
  const { page, tokens, targetNodeIds, padding = 0 } = params;
  const rootList =
    targetNodeIds && targetNodeIds.length > 0 ? targetNodeIds : page.rootIds;

  const bounds = getSelectionWorldBounds(rootList, page.nodes);
  const originX = (bounds?.x ?? 0) - padding;
  const originY = (bounds?.y ?? 0) - padding;
  const width = Math.max(1, Math.ceil((bounds?.width ?? 800) + padding * 2));
  const height = Math.max(1, Math.ceil((bounds?.height ?? 600) + padding * 2));

  const assetIds = new Set<string>();
  collectAssetIdsInSubtree(rootList, page.nodes, assetIds);
  const assetDataUrls = await resolveAssetsDataUrls(assetIds);

  const defs: string[] = [];

  const renderFillAttr = (nodeId: string, fills: FillStyle[]): string => {
    const visibleFill = fills.find((f) => f.visible);
    if (!visibleFill) return 'none';
    if (visibleFill.type === 'solid') return visibleFill.color;
    const gradId = `grad_${nodeId}_${visibleFill.id}`;
    const stops =
      visibleFill.gradientStops && visibleFill.gradientStops.length > 0
        ? visibleFill.gradientStops
        : [
            { offset: 0, color: visibleFill.color },
            { offset: 1, color: '#ffffff' },
          ];
    const stopsMarkup = stops
      .map(
        (s) =>
          `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${escapeXml(s.color)}" />`,
      )
      .join('');
    if (visibleFill.type === 'linear-gradient') {
      const angle = ((visibleFill.gradientAngle ?? 135) * Math.PI) / 180;
      const x1 = 50 - Math.cos(angle) * 50;
      const y1 = 50 - Math.sin(angle) * 50;
      const x2 = 50 + Math.cos(angle) * 50;
      const y2 = 50 + Math.sin(angle) * 50;
      defs.push(
        `<linearGradient id="${gradId}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%">${stopsMarkup}</linearGradient>`,
      );
      return `url(#${gradId})`;
    }
    defs.push(`<radialGradient id="${gradId}">${stopsMarkup}</radialGradient>`);
    return `url(#${gradId})`;
  };

  const renderNode = (nodeId: string, offsetX: number, offsetY: number): string => {
    const node = page.nodes[nodeId];
    if (!node || !node.visible) return '';

    const resolved = resolveNodeStyles(node, tokens);
    const x = node.x - offsetX;
    const y = node.y - offsetY;
    const cx = node.width / 2;
    const cy = node.height / 2;
    const transform =
      node.rotation !== 0
        ? `translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${node.rotation.toFixed(2)}, ${cx.toFixed(2)}, ${cy.toFixed(2)})`
        : `translate(${x.toFixed(2)}, ${y.toFixed(2)})`;

    const visibleFill = resolved.fills.find((f) => f.visible);
    const fillAttr = renderFillAttr(node.id, resolved.fills);
    const fillOpacity = visibleFill ? visibleFill.opacity : 1;

    const visibleStroke = resolved.strokes.find((s) => s.visible);
    const strokeAttr = visibleStroke
      ? `stroke="${escapeXml(visibleStroke.color)}" stroke-width="${visibleStroke.width}" stroke-opacity="${visibleStroke.opacity}"${
          visibleStroke.dashArray?.length
            ? ` stroke-dasharray="${visibleStroke.dashArray.join(' ')}"`
            : ''
        }`
      : 'stroke="none"';

    let filterAttr = '';
    const activeShadow = resolved.effects.find(
      (e) => e.visible && (e.type === 'drop-shadow' || e.type === 'layer-blur'),
    );
    if (activeShadow) {
      const fId = `fx_${node.id}`;
      if (activeShadow.type === 'drop-shadow') {
        defs.push(
          `<filter id="${fId}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="${activeShadow.offsetX}" dy="${activeShadow.offsetY}" stdDeviation="${(activeShadow.blur / 2).toFixed(2)}" flood-color="${escapeXml(activeShadow.color)}" /></filter>`,
        );
      } else {
        defs.push(
          `<filter id="${fId}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${(activeShadow.blur / 2).toFixed(2)}" /></filter>`,
        );
      }
      filterAttr = ` filter="url(#${fId})"`;
    }

    const opacityAttr = node.opacity < 1 ? ` opacity="${node.opacity}"` : '';

    if (node.type === 'frame') {
      const clipId = `clip_${node.id}`;
      if (node.clipContent) {
        defs.push(
          `<clipPath id="${clipId}"><rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${resolved.cornerRadius}" /></clipPath>`,
        );
      }
      const frameBg = node.fills.length > 0 ? fillAttr : node.backgroundColor;
      const childrenSvg = node.children.map((cid) => renderNode(cid, 0, 0)).join('');
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${resolved.cornerRadius}" fill="${escapeXml(frameBg)}" ${strokeAttr} />
        <g${node.clipContent ? ` clip-path="url(#${clipId})"` : ''}>${childrenSvg}</g>
      </g>`;
    }

    if (node.type === 'group' || node.type === 'instance') {
      const childrenSvg = node.children.map((cid) => renderNode(cid, 0, 0)).join('');
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>${childrenSvg}</g>`;
    }

    if (node.type === 'rectangle') {
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${resolved.cornerRadius}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}" ${strokeAttr} />
      </g>`;
    }

    if (node.type === 'ellipse') {
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <ellipse cx="${(node.width / 2).toFixed(2)}" cy="${(node.height / 2).toFixed(2)}" rx="${(node.width / 2).toFixed(2)}" ry="${(node.height / 2).toFixed(2)}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}" ${strokeAttr} />
      </g>`;
    }

    if (node.type === 'line') {
      const [p1, p2] = node.points;
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" ${strokeAttr} stroke-linecap="round" />
      </g>`;
    }

    if (node.type === 'arrow') {
      const [p1, p2] = node.points;
      const markerId = `arrow_${node.id}`;
      const col = visibleStroke?.color ?? '#334155';
      defs.push(
        `<marker id="${markerId}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="${escapeXml(col)}" /></marker>`,
      );
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" ${strokeAttr} stroke-linecap="round" marker-end="url(#${markerId})" />
      </g>`;
    }

    if (node.type === 'polygon') {
      const pts = getPolygonPointsString(node.width, node.height, node.sides);
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <polygon points="${pts}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}" ${strokeAttr} />
      </g>`;
    }

    if (node.type === 'star') {
      const pts = getStarPointsString(
        node.width,
        node.height,
        node.pointsCount,
        node.innerRadiusRatio,
      );
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <polygon points="${pts}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}" ${strokeAttr} />
      </g>`;
    }

    if (node.type === 'path') {
      const d = anchorsToSvgPath(node.anchors, node.closed);
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <path d="${escapeXml(d)}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}" ${strokeAttr} />
      </g>`;
    }

    if (node.type === 'text') {
      const fontSize = resolved.fontSize ?? node.fontSize;
      const fontFamily = resolved.fontFamily ?? node.fontFamily;
      const fontWeight = resolved.fontWeight ?? node.fontWeight;
      const lineHeight = resolved.lineHeight ?? node.lineHeight;
      const letterSpacing = resolved.letterSpacing ?? node.letterSpacing;
      const lines = node.text.split('\n');
      const anchor =
        node.textAlign === 'center' ? 'middle' : node.textAlign === 'right' ? 'end' : 'start';
      const xPos =
        node.textAlign === 'center'
          ? node.width / 2
          : node.textAlign === 'right'
            ? node.width
            : 0;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${xPos.toFixed(1)}" dy="${idx === 0 ? fontSize : fontSize * lineHeight}">${escapeXml(line || ' ')}</tspan>`,
        )
        .join('');
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <text font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fontSize}" font-weight="${fontWeight}" letter-spacing="${letterSpacing}px" text-anchor="${anchor}" text-decoration="${node.textDecoration}" fill="${escapeXml(fillAttr)}" fill-opacity="${fillOpacity}">${tspans}</text>
      </g>`;
    }

    if (node.type === 'image') {
      const href = assetDataUrls.get(node.assetId);
      if (!href) return '';
      const preserve =
        node.fitMode === 'cover'
          ? 'xMidYMid slice'
          : node.fitMode === 'contain'
            ? 'xMidYMid meet'
            : 'none';
      const clipId = `img_clip_${node.id}`;
      if (resolved.cornerRadius > 0) {
        defs.push(
          `<clipPath id="${clipId}"><rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${resolved.cornerRadius}" /></clipPath>`,
        );
      }
      return `<g transform="${transform}"${opacityAttr}${filterAttr}>
        <image href="${href}" x="0" y="0" width="${node.width}" height="${node.height}" preserveAspectRatio="${preserve}"${
          resolved.cornerRadius > 0 ? ` clip-path="url(#${clipId})"` : ''
        } />
      </g>`;
    }

    return '';
  };

  // Compute each root node's offset relative to originX / originY
  const body = rootList
    .map((id) => {
      const node = page.nodes[id];
      if (!node) return '';
      const world = getNodeWorldRect(id, page.nodes);
      const localOffsetX = node.x - (world.x - originX);
      const localOffsetY = node.y - (world.y - originY);
      return renderNode(id, localOffsetX, localOffsetY);
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>${defs.join('\n')}</defs>
  ${body}
</svg>`;

  return { svg, width, height };
}

export async function renderSvgToPngBlob(
  svgString: string,
  width: number,
  height: number,
  scale = 2,
): Promise<Blob> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG for PNG export.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    );
    if (!pngBlob) throw new Error('Failed to encode PNG output.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Generates a genuine single-page PDF 1.4 binary wrapping a high-resolution JPEG raster of the exported frame/canvas.
 */
export async function renderSvgToPdfBlob(
  svgString: string,
  width: number,
  height: number,
  scale = 2,
): Promise<Blob> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG for PDF export.'));
      image.src = url;
    });

    const pxW = Math.max(1, Math.round(width * scale));
    const pxH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const base64 = jpegDataUrl.split(',')[1];
    const binaryStr = atob(base64);
    const imgBytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      imgBytes[i] = binaryStr.charCodeAt(i);
    }

    // PDF points (72 dpi)
    const ptW = Math.round(width * 0.75);
    const ptH = Math.round(height * 0.75);
    const encoder = new TextEncoder();

    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let byteLength = 0;

    const pushBytes = (arr: Uint8Array) => {
      chunks.push(arr);
      byteLength += arr.length;
    };
    const pushText = (str: string) => pushBytes(encoder.encode(str));

    pushText('%PDF-1.4\n');

    offsets.push(byteLength);
    pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets.push(byteLength);
    pushText('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    offsets.push(byteLength);
    pushText(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    );

    offsets.push(byteLength);
    pushText(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`,
    );
    pushBytes(imgBytes);
    pushText('\nendstream\nendobj\n');

    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(byteLength);
    pushText(
      `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`,
    );

    const xrefStart = byteLength;
    pushText(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
    for (const off of offsets) {
      pushText(`${String(off).padStart(10, '0')} 00000 n \n`);
    }
    pushText(
      `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`,
    );

    return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPortablePackage(
  doc: AtelierDocument,
): Promise<PortableDocumentPackage> {
  const embeddedAssets: Record<string, { mimeType: string; dataUrl: string }> = {};
  for (const [assetId, ref] of Object.entries(doc.assets)) {
    const blob = await localAssetRepository.getAssetBlob(assetId);
    if (blob) {
      const dataUrl = await blobToDataUrl(blob);
      embeddedAssets[assetId] = {
        mimeType: ref.mimeType,
        dataUrl,
      };
    }
  }

  return {
    format: 'atelier-studio-document',
    formatVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    document: doc,
    embeddedAssets,
  };
}

export async function parseAndRestorePortablePackage(
  rawJson: string,
): Promise<AtelierDocument> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  const validation = portablePackageSchema.safeParse(parsed);
  if (!validation.success) {
    throw new Error(
      'Invalid Atelier project file format. Please verify the file was exported from Atelier.',
    );
  }

  const pkg = validation.data;
  const importedDoc = structuredClone(pkg.document) as AtelierDocument;

  // Assign a fresh ID so importing doesn't silently overwrite an existing document
  importedDoc.id = generateId('doc');
  importedDoc.updatedAt = new Date().toISOString();
  importedDoc.trashedAt = null;

  if (pkg.embeddedAssets) {
    for (const [assetId, assetData] of Object.entries(pkg.embeddedAssets)) {
      const blob = await dataUrlToBlob(assetData.dataUrl);
      await storeAssetBlob(assetId, blob);
    }
  }

  return importedDoc;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
