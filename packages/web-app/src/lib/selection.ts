import { sceneCoordsToViewportCoords } from "@excalidraw/excalidraw";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";
import {
  ANNOTATION_BADGE_SIZE,
  findBySemanticId,
  getSemanticRef,
  type SemanticRef,
} from "@wireframer/board-adapter";

export interface SelectionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Resolves the current Excalidraw selection into semantic references.
 *
 * One semantic element can map to several board objects (a button is a shape
 * plus its label), so refs are deduplicated by screen + semantic id.
 */
export function selectedSemanticRefs(
  elements: readonly OrderedExcalidrawElement[],
  selectedElementIds: readonly string[],
): SemanticRef[] {
  const selected = new Set(selectedElementIds);
  const refs: SemanticRef[] = [];
  const seen = new Set<string>();

  for (const element of elements) {
    if (!selected.has(element.id)) {
      continue;
    }
    const ref = getSemanticRef(element);
    if (!ref) {
      continue;
    }
    const key = `${ref.screenId}:${ref.wireframeElementId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    refs.push(ref);
  }

  return refs;
}

export interface HighlightFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type ViewportState = Pick<
  AppState,
  "zoom" | "scrollX" | "scrollY" | "offsetLeft" | "offsetTop"
>;

/**
 * Page-space rectangle for highlighting a semantic element on the canvas.
 *
 * Excalidraw's conversion includes the canvas offset within the page, so a
 * consumer that positions an overlay inside the canvas wrapper must translate
 * the result with `toContainerFrame`.
 *
 * Returns null when the element is not on the board. Multiple board objects
 * (for example a button and its label) are merged into one outline.
 */
export function semanticHighlightFrame(
  elements: readonly OrderedExcalidrawElement[],
  appState: ViewportState,
  semanticId: string,
): HighlightFrame | null {
  const objects = findBySemanticId(elements, semanticId);
  if (objects.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const element of objects) {
    minX = Math.min(minX, element.x);
    minY = Math.min(minY, element.y);
    maxX = Math.max(maxX, element.x + element.width);
    maxY = Math.max(maxY, element.y + element.height);
  }

  const topLeft = sceneCoordsToViewportCoords(
    { sceneX: minX, sceneY: minY },
    appState,
  );
  const bottomRight = sceneCoordsToViewportCoords(
    { sceneX: maxX, sceneY: maxY },
    appState,
  );

  return {
    left: topLeft.x,
    top: topLeft.y,
    width: Math.max(0, bottomRight.x - topLeft.x),
    height: Math.max(0, bottomRight.y - topLeft.y),
  };
}

/** Converts a page-space highlight frame into wrapper-local coordinates. */
export function toContainerFrame(
  frame: HighlightFrame,
  container: { left: number; top: number },
): HighlightFrame {
  return {
    left: frame.left - container.left,
    top: frame.top - container.top,
    width: frame.width,
    height: frame.height,
  };
}

/** Full union of the selected semantic elements' board bounds. */
export function selectionUnion(
  elements: readonly OrderedExcalidrawElement[],
  semanticIds: readonly string[],
): SelectionBounds | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const semanticId of semanticIds) {
    for (const element of findBySemanticId(elements, semanticId)) {
      minX = Math.min(minX, element.x);
      minY = Math.min(minY, element.y);
      maxX = Math.max(maxX, element.x + element.width);
      maxY = Math.max(maxY, element.y + element.height);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/** Marker position for a group of semantic elements: top-left of their union. */
export function selectionBounds(
  elements: readonly OrderedExcalidrawElement[],
  semanticIds: readonly string[],
  size = ANNOTATION_BADGE_SIZE,
): SelectionBounds {
  const union = selectionUnion(elements, semanticIds);
  if (!union) {
    return { x: 80, y: 80, width: size, height: size };
  }
  return { x: union.x, y: union.y, width: size, height: size };
}

/** Area annotation rect around the selection, with breathing room. */
export function selectionArea(
  elements: readonly OrderedExcalidrawElement[],
  semanticIds: readonly string[],
  padding = 8,
): SelectionBounds {
  const union = selectionUnion(elements, semanticIds);
  if (!union) {
    return { x: 80, y: 80, width: 240, height: 120 };
  }
  return {
    x: union.x - padding,
    y: union.y - padding,
    width: union.width + padding * 2,
    height: union.height + padding * 2,
  };
}
