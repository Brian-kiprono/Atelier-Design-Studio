import type {
  ComponentDefinition,
  GroupNode,
  InstanceNode,
  Page,
  SceneNode,
} from '@/src/types/document';
import { generateId } from '@/src/utils/id';

function collectSubtreeIds(
  rootId: string,
  nodes: Record<string, SceneNode>,
  acc: string[] = [],
): string[] {
  const node = nodes[rootId];
  if (!node) return acc;
  acc.push(rootId);
  if ('children' in node && Array.isArray(node.children)) {
    for (const childId of node.children) {
      collectSubtreeIds(childId, nodes, acc);
    }
  }
  return acc;
}

function deepCloneSubtree(
  sourceRootId: string,
  sourceNodes: Record<string, SceneNode>,
  newParentId: string | null,
  markComponentChildRef = false,
): { rootId: string; nodes: Record<string, SceneNode> } {
  const clonedNodes: Record<string, SceneNode> = {};

  const cloneRecursive = (srcId: string, parentId: string | null): string => {
    const src = sourceNodes[srcId];
    const newId = generateId(src.type.slice(0, 3));
    const copy = structuredClone(src) as SceneNode;
    copy.id = newId;
    copy.parentId = parentId;
    if (markComponentChildRef) {
      copy.componentChildRefId = srcId;
    }

    if ('children' in copy && Array.isArray(copy.children)) {
      const nextChildren: string[] = [];
      for (const childId of copy.children) {
        if (sourceNodes[childId]) {
          nextChildren.push(cloneRecursive(childId, newId));
        }
      }
      copy.children = nextChildren;
    }

    clonedNodes[newId] = copy;
    return newId;
  };

  const rootId = cloneRecursive(sourceRootId, newParentId);
  return { rootId, nodes: clonedNodes };
}

/**
 * Promotes a single node (or wraps multiple nodes into a frame/group) into a ComponentDefinition
 * and returns both the ComponentDefinition and a linked InstanceNode replacing it on the page.
 */
export function buildComponentFromSelection(params: {
  page: Page;
  selectedIds: string[];
  name: string;
  category: string;
}): {
  component: ComponentDefinition;
  instance: InstanceNode;
  instanceNodes: Record<string, SceneNode>;
  removedNodeIds: string[];
  parentId: string | null;
  insertIndex: number;
} | null {
  const { page, selectedIds, name, category } = params;
  const validIds = selectedIds.filter((id) => Boolean(page.nodes[id]));
  if (validIds.length === 0) return null;

  const now = new Date().toISOString();
  const componentId = generateId('cmp');

  let templateRootId: string;
  const templateNodes: Record<string, SceneNode> = {};
  let worldX = 0;
  let worldY = 0;
  let width = 100;
  let height = 100;
  const firstNode = page.nodes[validIds[0]];
  const parentId = firstNode.parentId;

  const containerChildren =
    parentId && page.nodes[parentId] && 'children' in page.nodes[parentId]
      ? (page.nodes[parentId] as { children: string[] }).children
      : page.rootIds;
  const insertIndex = Math.max(0, containerChildren.indexOf(validIds[0]));

  if (validIds.length === 1) {
    const src = page.nodes[validIds[0]];
    worldX = src.x;
    worldY = src.y;
    width = src.width;
    height = src.height;

    const cloned = deepCloneSubtree(src.id, page.nodes, null, false);
    templateRootId = cloned.rootId;
    Object.assign(templateNodes, cloned.nodes);
    templateNodes[templateRootId].x = 0;
    templateNodes[templateRootId].y = 0;
  } else {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of validIds) {
      const n = page.nodes[id];
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    worldX = minX;
    worldY = minY;
    width = Math.max(1, maxX - minX);
    height = Math.max(1, maxY - minY);

    const groupRootId = generateId('grp');
    const childRootIds: string[] = [];
    for (const id of validIds) {
      const cloned = deepCloneSubtree(id, page.nodes, groupRootId, false);
      Object.assign(templateNodes, cloned.nodes);
      templateNodes[cloned.rootId].x = page.nodes[id].x - minX;
      templateNodes[cloned.rootId].y = page.nodes[id].y - minY;
      childRootIds.push(cloned.rootId);
    }

    const groupRoot: GroupNode = {
      id: groupRootId,
      parentId: null,
      type: 'group',
      name,
      x: 0,
      y: 0,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [],
      strokes: [],
      effects: [],
      constraints: { horizontal: 'left', vertical: 'top' },
      children: childRootIds,
    };
    templateNodes[groupRootId] = groupRoot;
    templateRootId = groupRootId;
  }

  const component: ComponentDefinition = {
    id: componentId,
    name,
    category: category || 'General',
    rootNodeId: templateRootId,
    nodes: templateNodes,
    createdAt: now,
    updatedAt: now,
  };

  const { instance, nodes: instanceNodes } = instantiateComponent(
    component,
    worldX,
    worldY,
    parentId,
  );

  const removedNodeIds: string[] = [];
  for (const id of validIds) {
    collectSubtreeIds(id, page.nodes, removedNodeIds);
  }

  return {
    component,
    instance,
    instanceNodes,
    removedNodeIds,
    parentId,
    insertIndex,
  };
}

export function instantiateComponent(
  component: ComponentDefinition,
  x: number,
  y: number,
  parentId: string | null = null,
): { instance: InstanceNode; nodes: Record<string, SceneNode> } {
  const rootTemplate = component.nodes[component.rootNodeId];
  const instanceId = generateId('inst');
  const nodes: Record<string, SceneNode> = {};

  const clonedRoot = deepCloneSubtree(component.rootNodeId, component.nodes, instanceId, true);
  Object.assign(nodes, clonedRoot.nodes);

  // Keep the mirrored root inside the instance at (0,0)
  nodes[clonedRoot.rootId].x = 0;
  nodes[clonedRoot.rootId].y = 0;

  const instance: InstanceNode = {
    id: instanceId,
    parentId,
    type: 'instance',
    name: component.name,
    x: Math.round(x),
    y: Math.round(y),
    width: rootTemplate?.width ?? 120,
    height: rootTemplate?.height ?? 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [],
    effects: [],
    constraints: { horizontal: 'left', vertical: 'top' },
    componentId: component.id,
    children: [clonedRoot.rootId],
  };

  nodes[instanceId] = instance;
  return { instance, nodes };
}

/**
 * Synchronizes all instances of a ComponentDefinition across pages while preserving explicit overrides.
 */
export function syncComponentToPages(pages: Page[], component: ComponentDefinition): Page[] {
  return pages.map((page) => {
    const instanceIds = Object.values(page.nodes)
      .filter((n): n is InstanceNode => n.type === 'instance' && n.componentId === component.id)
      .map((n) => n.id);

    if (instanceIds.length === 0) return page;

    const nextNodes = { ...page.nodes };
    for (const instId of instanceIds) {
      const existingInst = nextNodes[instId] as InstanceNode | undefined;
      if (!existingInst) continue;

      // Capture any overridden text or fill values keyed by componentChildRefId
      const overridesByRef = new Map<string, Partial<SceneNode>>();
      const oldSubtreeIds = collectSubtreeIds(instId, nextNodes, []);
      for (const oldId of oldSubtreeIds) {
        if (oldId === instId) continue;
        const oldChild = nextNodes[oldId];
        if (oldChild?.componentChildRefId && oldChild.overriddenFields?.length) {
          const saved: Record<string, unknown> = {};
          for (const field of oldChild.overriddenFields) {
            saved[field] = structuredClone((oldChild as unknown as Record<string, unknown>)[field]);
          }
          overridesByRef.set(oldChild.componentChildRefId, saved as Partial<SceneNode>);
        }
        delete nextNodes[oldId];
      }

      const fresh = instantiateComponent(
        component,
        existingInst.x,
        existingInst.y,
        existingInst.parentId,
      );

      // Re-key the root instance ID back to existingInst.id so prototype/comment refs stay valid
      const freshChildRootId = fresh.instance.children[0];
      const freshSubtree = { ...fresh.nodes };
      delete freshSubtree[fresh.instance.id];
      if (freshSubtree[freshChildRootId]) {
        freshSubtree[freshChildRootId].parentId = instId;
      }

      for (const node of Object.values(freshSubtree)) {
        if (node.componentChildRefId && overridesByRef.has(node.componentChildRefId)) {
          const overrides = overridesByRef.get(node.componentChildRefId)!;
          Object.assign(node, overrides);
          node.overriddenFields = Object.keys(overrides);
        }
        nextNodes[node.id] = node;
      }

      nextNodes[instId] = {
        ...existingInst,
        width: fresh.instance.width,
        height: fresh.instance.height,
        children: [freshChildRootId],
      };
    }

    return { ...page, nodes: nextNodes };
  });
}
