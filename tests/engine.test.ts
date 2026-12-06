import { beforeEach, describe, expect, it } from 'vitest';
import { createBlankDocument, createInteractiveDemoProject } from '@/src/data/templates';
import {
  createFrameNode,
  createRectangleNode,
  createTextNode,
} from '@/src/editor/document/nodeFactory';
import { resolveNodeStyles } from '@/src/editor/document/tokenResolver';
import {
  computeSnapDelta,
  pointInNode,
  screenToCanvas,
} from '@/src/editor/transforms/coordinates';
import { localProjectRepository, resetDbCacheForTests } from '@/src/services/storage/indexedDbStorage';
import { useEditorStore } from '@/src/stores/editorStore';

describe('Canvas Coordinates & Snapping', () => {
  it('converts screen coordinates to canvas coordinates across zoom and pan', () => {
    const pt = screenToCanvas(
      320,
      240,
      { left: 20, top: 40 },
      { panX: 100, panY: 50, zoom: 2 },
    );
    expect(pt).toEqual({ x: 100, y: 75 });
  });

  it('hit-tests rotated rectangles accurately', () => {
    const rect = createRectangleNode({ x: 100, y: 100, width: 100, height: 40 });
    rect.rotation = 90;
    const nodes = { [rect.id]: rect };
    // Center is (150, 120). When rotated 90deg, (150, 165) is inside (45px below center)
    expect(pointInNode(150, 165, rect.id, nodes, 0)).toBe(true);
    // (195, 120) would have been inside unrotated, now outside
    expect(pointInNode(195, 120, rect.id, nodes, 0)).toBe(false);
  });

  it('computes smart snap delta and alignment guides', () => {
    const snap = computeSnapDelta(
      { x: 103, y: 50, width: 80, height: 80 },
      [{ x: 100, y: 200, width: 120, height: 60 }],
      6,
    );
    expect(snap.dx).toBe(-3);
    expect(snap.guides.length).toBeGreaterThan(0);
    expect(snap.guides[0].orientation).toBe('vertical');
  });
});

describe('Editor Store: Scene Graph, Undo/Redo, Components, Tokens, Pages, Prototyping & Comments', () => {
  beforeEach(async () => {
    resetDbCacheForTests();
    const doc = createBlankDocument('Unit Test Doc');
    await localProjectRepository.saveProject(doc);
    await useEditorStore.getState().loadDocument(doc.id);
  });

  it('creates shapes, groups, ungroups, and supports undo/redo', () => {
    const store = useEditorStore.getState();
    const r1 = createRectangleNode({ x: 10, y: 10, width: 60, height: 60 });
    const r2 = createRectangleNode({ x: 100, y: 30, width: 80, height: 80 });
    store.addNode(r1);
    store.addNode(r2);

    let page = useEditorStore.getState().document!.pages[0];
    expect(page.rootIds).toHaveLength(2);

    store.setSelectedIds([r1.id, r2.id]);
    store.groupSelection();
    page = useEditorStore.getState().document!.pages[0];
    expect(page.rootIds).toHaveLength(1);
    const groupNode = page.nodes[page.rootIds[0]];
    expect(groupNode.type).toBe('group');

    store.ungroupSelection();
    page = useEditorStore.getState().document!.pages[0];
    expect(page.rootIds).toHaveLength(2);

    store.undo(); // reverts ungroup
    page = useEditorStore.getState().document!.pages[0];
    expect(page.rootIds).toHaveLength(1);

    store.redo(); // reapplies ungroup
    page = useEditorStore.getState().document!.pages[0];
    expect(page.rootIds).toHaveLength(2);
  });

  it('prevents invalid parent-child cycles in layer reordering', () => {
    const store = useEditorStore.getState();
    const frame = createFrameNode({ x: 0, y: 0, width: 300, height: 300 });
    store.addNode(frame);
    const child = createRectangleNode({ x: 10, y: 10, width: 50, height: 50, parentId: frame.id });
    store.addNode(child);

    // Attempt to drag parent frame inside its own child
    store.reorderLayer(frame.id, child.id, 'inside');
    const page = useEditorStore.getState().document!.pages[0];
    expect(page.nodes[frame.id].parentId).toBeNull();
  });

  it('updates text typography and resolves global design tokens', () => {
    const store = useEditorStore.getState();
    const txt = createTextNode({ x: 20, y: 20, text: 'Hello Atelier', fontSize: 16 });
    store.addNode(txt);
    store.updateNode(txt.id, { fontSize: 28, fontWeight: 700 });

    const doc = useEditorStore.getState().document!;
    const updatedTxt = doc.pages[0].nodes[txt.id];
    expect(updatedTxt.type === 'text' && updatedTxt.fontSize).toBe(28);

    // Bind primary color token and mutate token globally
    store.setSelectedIds([txt.id]);
    store.bindTokenToSelection('fillTokenId', 'tok_brand');
    store.updateToken('tok_brand', { value: '#DC2626' });

    const latestDoc = useEditorStore.getState().document!;
    const resolved = resolveNodeStyles(
      latestDoc.pages[0].nodes[txt.id],
      latestDoc.tokens,
    );
    expect(resolved.fills[0].color).toBe('#DC2626');
  });

  it('creates components, inserts linked instances, syncs main updates, and detaches', () => {
    const store = useEditorStore.getState();
    const btn = createRectangleNode({ x: 40, y: 40, width: 120, height: 44, color: '#2563EB' });
    store.addNode(btn);
    store.setSelectedIds([btn.id]);
    store.createComponentFromSelection('Action Pill', 'Buttons');

    let doc = useEditorStore.getState().document!;
    const compId = Object.keys(doc.components)[0];
    expect(compId).toBeDefined();

    store.insertComponentInstance(compId, 240, 40);
    doc = useEditorStore.getState().document!;
    const instances = Object.values(doc.pages[0].nodes).filter((n) => n.type === 'instance');
    expect(instances).toHaveLength(2);

    // Update main component color and verify both instances sync
    const mainRootId = doc.components[compId].rootNodeId;
    store.updateComponentNode(compId, mainRootId, {
      fills: [
        {
          id: 'f1',
          type: 'solid',
          color: '#16A34A',
          opacity: 1,
          visible: true,
        },
      ],
    });

    doc = useEditorStore.getState().document!;
    const childInsideSecondInst = Object.values(doc.pages[0].nodes).find(
      (n) => n.parentId === instances[1].id,
    );
    expect(childInsideSecondInst?.fills[0].color).toBe('#16A34A');

    // Detach second instance
    store.setSelectedIds([instances[1].id]);
    store.detachSelectedInstance();
    doc = useEditorStore.getState().document!;
    expect(doc.pages[0].nodes[instances[1].id].type).toBe('group');
  });

  it('manages pages, prototype connections, and comments', () => {
    const demo = createInteractiveDemoProject();
    expect(demo.prototype.connections.length).toBeGreaterThanOrEqual(2);
    expect(demo.comments.length).toBeGreaterThanOrEqual(1);

    const store = useEditorStore.getState();
    store.addPage('Settings Screen');
    let doc = useEditorStore.getState().document!;
    expect(doc.pages).toHaveLength(2);

    store.addCommentThread({
      pageId: doc.activePageId,
      x: 100,
      y: 200,
      author: 'Reviewer',
      text: 'Increase contrast here.',
    });
    doc = useEditorStore.getState().document!;
    expect(doc.comments).toHaveLength(1);
    const threadId = doc.comments[0].id;

    store.toggleResolveComment(threadId);
    doc = useEditorStore.getState().document!;
    expect(doc.comments[0].resolved).toBe(true);
  });
});
