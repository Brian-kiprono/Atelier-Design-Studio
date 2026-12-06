import { localAssetRepository } from '@/src/services/storage/indexedDbStorage';
import { isSafeDataOrBlobUrl } from '@/src/utils/security';

const objectUrlCache = new Map<string, string>();

export async function getAssetObjectUrl(assetId: string): Promise<string | null> {
  const cached = objectUrlCache.get(assetId);
  if (cached && isSafeDataOrBlobUrl(cached)) {
    return cached;
  }

  const blob = await localAssetRepository.getAssetBlob(assetId);
  if (!blob) {
    return null;
  }

  const url = URL.createObjectURL(blob);
  objectUrlCache.set(assetId, url);
  return url;
}

export async function storeAssetBlob(assetId: string, blob: Blob): Promise<string> {
  await localAssetRepository.saveAssetBlob(assetId, blob);
  const existing = objectUrlCache.get(assetId);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(assetId, url);
  return url;
}

export async function removeAssetBlob(assetId: string): Promise<void> {
  const existing = objectUrlCache.get(assetId);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(assetId);
  }
  await localAssetRepository.deleteAssetBlob(assetId);
}

export function releaseAllAssetUrls(): void {
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const mime = blob.type || 'application/octet-stream';
    return `data:${mime};base64,${btoa(binary)}`;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode asset.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read asset blob.'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  if (!isSafeDataOrBlobUrl(dataUrl)) {
    throw new Error('Blocked unsafe embedded asset URL.');
  }
  const commaIdx = dataUrl.indexOf(',');
  if (dataUrl.startsWith('data:') && commaIdx > -1) {
    const meta = dataUrl.slice(5, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mime = meta.split(';')[0] || 'application/octet-stream';
    const isBase64 = meta.includes(';base64');
    const binary = isBase64 ? atob(body) : decodeURIComponent(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  const response = await fetch(dataUrl);
  return response.blob();
}
