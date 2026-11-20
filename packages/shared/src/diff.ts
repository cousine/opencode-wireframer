import {
  hasChildren,
  isLayoutNode,
  type LayoutChild,
  type WireframeDocument,
} from "./wireframe";

export interface DiffSet {
  added: string[];
  removed: string[];
  changed: string[];
}

export interface WireframeDiff {
  screens: DiffSet;
  elements: DiffSet;
}

/**
 * Semantic diff between two documents, keyed by stable ids.
 *
 * Board object ids never participate: a revision is described by what changed
 * in the semantic tree, independent of how Excalidraw rendered it.
 */
export function diffWireframeDocuments(
  before: WireframeDocument,
  after: WireframeDocument,
): WireframeDiff {
  return {
    screens: diffMaps(indexScreens(before), indexScreens(after)),
    elements: diffMaps(indexElements(before), indexElements(after)),
  };
}

export function hasDiffChanges(diff: WireframeDiff): boolean {
  return Object.values(diff).some(
    (set) => set.added.length + set.removed.length + set.changed.length > 0,
  );
}

export function isEmptyDiff(diff: WireframeDiff): boolean {
  return !hasDiffChanges(diff);
}

/** Human-readable bullet list for tool output. */
export function formatDocumentDiff(diff: WireframeDiff): string {
  if (isEmptyDiff(diff)) {
    return "No semantic changes.";
  }

  const lines: string[] = [];
  const describe = (label: string, set: DiffSet) => {
    const parts: string[] = [];
    if (set.added.length > 0) parts.push(`+${set.added.length} added`);
    if (set.removed.length > 0) parts.push(`-${set.removed.length} removed`);
    if (set.changed.length > 0) parts.push(`~${set.changed.length} changed`);
    if (parts.length === 0) return;
    lines.push(`${label}: ${parts.join(", ")}`);
    for (const id of set.added) lines.push(`  + ${id}`);
    for (const id of set.removed) lines.push(`  - ${id}`);
    for (const id of set.changed) lines.push(`  ~ ${id}`);
  };

  describe("Screens", diff.screens);
  describe("Elements", diff.elements);
  return lines.join("\n");
}

function indexScreens(document: WireframeDocument): Map<string, string> {
  return new Map(
    document.screens.map((screen) => [
      screen.id,
      JSON.stringify({
        title: screen.title,
        viewport: screen.viewport,
        notes: screen.notes ?? null,
      }),
    ]),
  );
}

function indexElements(document: WireframeDocument): Map<string, string> {
  const entries = new Map<string, string>();

  for (const screen of document.screens) {
    if (screen.layout.id) {
      entries.set(
        screen.layout.id,
        JSON.stringify({ parentId: screen.id, node: screen.layout }),
      );
    }
    for (const child of screen.layout.children) {
      walk(child, screen.id);
    }
  }

  return entries;

  function walk(child: LayoutChild, parentId: string): void {
    if (isLayoutNode(child)) {
      if (child.id) {
        entries.set(
          child.id,
          JSON.stringify({ parentId, node: child }),
        );
      }
      child.children.forEach((nested) => walk(nested, parentId));
      return;
    }

    entries.set(child.id, JSON.stringify({ parentId, node: child }));
    if (hasChildren(child)) {
      child.children.forEach((nested) => walk(nested, child.id));
    }
  }
}

function diffMaps(before: Map<string, string>, after: Map<string, string>): DiffSet {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];

  for (const [id, json] of after) {
    const previous = before.get(id);
    if (previous === undefined) {
      added.push(id);
    } else if (previous !== json) {
      changed.push(id);
    }
  }
  for (const id of before.keys()) {
    if (!after.has(id)) {
      removed.push(id);
    }
  }

  return {
    added: added.sort(),
    removed: removed.sort(),
    changed: changed.sort(),
  };
}
