import {
  hasChildren,
  isLayoutNode,
  type LayoutChild,
  type WireframeDocument,
} from "@wireframer/shared";

/** One semantic id with its board objects, as shown in the mapping panel. */
export interface WorkspaceMappingRow {
  semanticId: string;
  screenId: string;
  primitive: string;
  objectCount: number;
  types: string[];
  /** Nearest semantic container, or the screen id; null for screens. */
  parentId: string | null;
}

export interface MappingTreeNode extends WorkspaceMappingRow {
  children: MappingTreeNode[];
}

/**
 * Hierarchy of semantic ids: screen → frame → card/container → element.
 * Layout nodes (rows/columns) are structural and do not appear as nodes.
 */
export function buildSemanticParentLookup(
  document: WireframeDocument,
): Map<string, string | null> {
  const parents = new Map<string, string | null>();

  for (const screen of document.screens) {
    parents.set(screen.id, null);
    walk(screen.layout.children, screen.id);
  }
  return parents;

  function walk(children: readonly LayoutChild[], parentId: string): void {
    for (const child of children) {
      if (isLayoutNode(child)) {
        walk(child.children, parentId);
        continue;
      }
      parents.set(child.id, parentId);
      if (hasChildren(child)) {
        walk(child.children, child.id);
      }
    }
  }
}

/**
 * Turns flat mapping rows into a tree using `parentId`. Rows whose parent is
 * missing stay at the root so nothing disappears from the panel.
 */
export function buildMappingTree(
  rows: readonly WorkspaceMappingRow[],
): MappingTreeNode[] {
  const nodes = new Map<string, MappingTreeNode>();
  for (const row of rows) {
    nodes.set(row.semanticId, { ...row, children: [] });
  }

  const roots: MappingTreeNode[] = [];
  for (const row of rows) {
    const node = nodes.get(row.semanticId)!;
    const parent =
      row.parentId !== null ? nodes.get(row.parentId) : undefined;
    if (parent && parent !== node) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
