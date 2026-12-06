import { beforeEach, describe, expect, it } from 'vitest';
import { createBlankDocument } from '@/src/data/templates';
import { createRectangleNode } from '@/src/editor/document/nodeFactory';
import {
  exportPortablePackage,
  parseAndRestorePortablePackage,
} from '@/src/editor/export/exporters';
import {
  localAssetRepository,
  localProjectRepository,
  resetDbCacheForTests,
} from '@/src/services/storage/indexedDbStorage';
import { useEditorStore } from '@/src/stores/editorStore';

describe('IndexedDB Persistence & Portable Export/Import', () => {
  beforeEach(() => {
    resetDbCacheForTests();
  });

  it('persists, restores, and deletes projects in IndexedDB', async () => {
    const doc = createBlankDocument('Persisted Studio Doc');
    await localProjectRepository.saveProject(doc);

    const list = await localProjectRepository.listProjects();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Persisted Studio Doc');

    await useEditorStore.getState().loadDocument(doc.id);
    const rect = createRectangleNode({ x: 50, y: 60, width: 120, height: 90 });
    useEditorStore.getState().addNode(rect);
    const saved = await useEditorStore.getState().saveNow();
    expect(saved).toBe(true);
    expect(useEditorStore.getState().saveStatus).toBe('saved-local');

    // Simulate fresh reload from IndexedDB
    useEditorStore.getState().unloadDocument();
    const reopened = await useEditorStore.getState().loadDocument(doc.id);
    expect(reopened).toBe(true);
    const loadedDoc = useEditorStore.getState().document!;
    expect(Object.keys(loadedDoc.pages[0].nodes)).toContain(rect.id);

    await localProjectRepository.deleteProjectPermanently(doc.id);
    const afterDelete = await localProjectRepository.listProjects();
    expect(afterDelete).toHaveLength(0);
  });

  it('persists binary asset blobs separately from document JSON and embeds on portable export', async () => {
    const doc = createBlankDocument('Asset Package Test');
    const svgBlob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'], {
      type: 'image/svg+xml',
    });
    await localAssetRepository.saveAssetBlob('ast_1', svgBlob);
    doc.assets['ast_1'] = {
      id: 'ast_1',
      name: 'icon.svg',
      mimeType: 'image/svg+xml',
      width: 10,
      height: 10,
      size: svgBlob.size,
      createdAt: new Date().toISOString(),
    };

    const pkg = await exportPortablePackage(doc);
    expect(pkg.format).toBe('atelier-studio-document');
    expect(pkg.embeddedAssets?.['ast_1']).toBeDefined();

    // Import into a clean environment
    const restored = await parseAndRestorePortablePackage(JSON.stringify(pkg));
    expect(restored.name).toBe('Asset Package Test');
    expect(restored.id).not.toBe(doc.id);
  });
});
