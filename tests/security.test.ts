import { describe, expect, it } from 'vitest';
import { parseAndRestorePortablePackage } from '@/src/editor/export/exporters';
import {
  detectImageMimeFromBytes,
  isSafeDataOrBlobUrl,
  sanitizeSvgContent,
} from '@/src/utils/security';

describe('Security Validation & Sanitization', () => {
  it('strips script tags, event handlers, foreignObject, and javascript: URIs from SVGs', () => {
    const maliciousSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" width="100" height="100">
        <script>alert('xss')</script>
        <foreignObject><div>evil</div></foreignObject>
        <a href="javascript:alert(2)"><rect x="0" y="0" width="50" height="50" onclick="steal()" /></a>
      </svg>
    `;
    const clean = sanitizeSvgContent(maliciousSvg);
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('foreignobject');
    expect(clean.toLowerCase()).not.toContain('onload');
    expect(clean.toLowerCase()).not.toContain('onclick');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean).toContain('<rect');
  });

  it('rejects disguised non-image files using magic bytes rather than MIME headers', async () => {
    const fakePng = new Blob(['<html><body>not an image</body></html>'], {
      type: 'image/png',
    });
    const detected = await detectImageMimeFromBytes(fakePng);
    expect(detected).toBeNull();

    // Valid PNG magic bytes
    const realPngHeader = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])], {
      type: 'application/octet-stream',
    });
    expect(await detectImageMimeFromBytes(realPngHeader)).toBe('image/png');
  });

  it('rejects malformed or invalid portable JSON imports', async () => {
    await expect(parseAndRestorePortablePackage('{not json')).rejects.toThrow();
    await expect(
      parseAndRestorePortablePackage(JSON.stringify({ format: 'wrong', document: {} })),
    ).rejects.toThrow();
  });

  it('blocks unsafe URLs in asset data URL check', () => {
    expect(isSafeDataOrBlobUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeDataOrBlobUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeDataOrBlobUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeDataOrBlobUrl('blob:https://example.com/123')).toBe(true);
  });
});
