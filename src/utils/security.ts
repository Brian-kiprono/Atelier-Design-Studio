import { z } from 'zod';

const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';

/**
 * Inspects file magic bytes instead of trusting file extension or MIME header alone.
 */
export async function detectImageMimeFromBytes(file: Blob): Promise<AllowedImageMime | null> {
  const slice = file.slice(0, 512);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // SVG: text starting with optional BOM/whitespace/XML prolog and <svg
  const headerText = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trimStart();
  if (
    headerText.startsWith('<svg') ||
    (headerText.startsWith('<?xml') && headerText.includes('<svg'))
  ) {
    return 'image/svg+xml';
  }

  return null;
}

/**
 * Strips scripts, event handlers, foreignObject, external unsafe references, and javascript: URIs from SVG.
 */
export function sanitizeSvgContent(rawSvg: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Invalid SVG markup.');
  }

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') {
    throw new Error('Uploaded file does not contain a valid <svg> root element.');
  }

  const forbiddenTags = new Set([
    'script',
    'foreignobject',
    'iframe',
    'object',
    'embed',
    'audio',
    'video',
    'animate',
    'set',
    'link',
    'meta',
  ]);

  const walkAndClean = (el: Element) => {
    const children = Array.from(el.children);
    for (const child of children) {
      if (forbiddenTags.has(child.tagName.toLowerCase())) {
        child.remove();
      } else {
        walkAndClean(child);
      }
    }

    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();

      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }

      if (name === 'href' || name === 'xlink:href' || name === 'src') {
        const normalized = val.replace(/\s+/g, '').toLowerCase();
        if (
          normalized.startsWith('javascript:') ||
          normalized.startsWith('data:text/html') ||
          normalized.startsWith('http:') ||
          normalized.startsWith('https:')
        ) {
          el.removeAttribute(attr.name);
        }
      }

      if (name === 'style' && /expression\s*\(|javascript:|url\s*\(\s*["']?https?:/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    }
  };

  walkAndClean(root);

  if (!root.getAttribute('xmlns')) {
    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }

  return new XMLSerializer().serializeToString(root);
}

export async function validateAndPrepareImageUpload(file: File): Promise<{
  blob: Blob;
  mimeType: AllowedImageMime;
  width: number;
  height: number;
}> {
  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('Image exceeds the 10 MB upload limit.');
  }

  const detectedMime = await detectImageMimeFromBytes(file);
  if (!detectedMime) {
    throw new Error('Unsupported or unrecognized image format. Please use PNG, JPEG, WebP, or SVG.');
  }

  let finalBlob: Blob = file;
  if (detectedMime === 'image/svg+xml') {
    const text = await file.text();
    const cleanSvg = sanitizeSvgContent(text);
    finalBlob = new Blob([cleanSvg], { type: 'image/svg+xml' });
  }

  const dimensions = await readImageDimensions(finalBlob);
  return {
    blob: finalBlob,
    mimeType: detectedMime,
    width: dimensions.width,
    height: dimensions.height,
  };
}

function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 320;
      const height = img.naturalHeight || 240;
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 320, height: 240 });
    };
    img.src = url;
  });
}

export function isSafeDataOrBlobUrl(url: string): boolean {
  return url.startsWith('blob:') || /^data:image\/(png|jpeg|webp|svg\+xml);/i.test(url);
}

// Zod schemas for safe JSON document import validation
const fillSchema = z.object({
  id: z.string(),
  type: z.enum(['solid', 'linear-gradient', 'radial-gradient']),
  color: z.string(),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  gradientStops: z.array(z.object({ offset: z.number(), color: z.string() })).optional(),
  gradientAngle: z.number().optional(),
  tokenId: z.string().optional(),
});

const strokeSchema = z.object({
  id: z.string(),
  color: z.string(),
  width: z.number().min(0),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  align: z.enum(['center', 'inside', 'outside']).optional(),
  dashArray: z.array(z.number()).optional(),
  lineCap: z.enum(['butt', 'round', 'square']).optional(),
  lineJoin: z.enum(['miter', 'round', 'bevel']).optional(),
  tokenId: z.string().optional(),
});

const effectSchema = z.object({
  id: z.string(),
  type: z.enum(['drop-shadow', 'inner-shadow', 'layer-blur']),
  color: z.string(),
  offsetX: z.number(),
  offsetY: z.number(),
  blur: z.number().min(0),
  spread: z.number().optional(),
  visible: z.boolean(),
  tokenId: z.string().optional(),
});

const sceneNodeSchema = z
  .object({
    id: z.string().min(1),
    parentId: z.string().nullable(),
    type: z.enum([
      'frame',
      'group',
      'rectangle',
      'ellipse',
      'line',
      'arrow',
      'polygon',
      'star',
      'path',
      'text',
      'image',
      'instance',
    ]),
    name: z.string(),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().min(0),
    height: z.number().finite().min(0),
    rotation: z.number().finite(),
    opacity: z.number().min(0).max(1),
    visible: z.boolean(),
    locked: z.boolean(),
    fills: z.array(fillSchema),
    strokes: z.array(strokeSchema),
    effects: z.array(effectSchema),
    constraints: z.object({
      horizontal: z.enum(['left', 'right', 'center', 'scale', 'left-right']),
      vertical: z.enum(['top', 'bottom', 'center', 'scale', 'top-bottom']),
    }),
  })
  .passthrough();

const pageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rootIds: z.array(z.string()),
  nodes: z.record(z.string(), sceneNodeSchema),
  backgroundColor: z.string().optional(),
});

export const atelierDocumentSchema = z.object({
  formatVersion: z.literal('1.0.0'),
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  starred: z.boolean(),
  trashedAt: z.string().nullable(),
  folderId: z.string().nullable(),
  workspaceCategory: z.enum(['projects', 'drafts', 'shared', 'team']),
  thumbnailSvg: z.string().optional(),
  pages: z.array(pageSchema).min(1),
  activePageId: z.string(),
  tokens: z.array(z.any()),
  components: z.record(z.string(), z.any()),
  prototype: z.object({
    startFrameIdByPage: z.record(z.string(), z.string()),
    connections: z.array(z.any()),
  }),
  comments: z.array(z.any()),
  assets: z.record(z.string(), z.any()),
});

export const portablePackageSchema = z.object({
  format: z.literal('atelier-studio-document'),
  formatVersion: z.literal('1.0.0'),
  exportedAt: z.string(),
  document: atelierDocumentSchema,
  embeddedAssets: z
    .record(
      z.string(),
      z.object({
        mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
        dataUrl: z.string(),
      }),
    )
    .optional(),
});
