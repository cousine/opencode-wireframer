import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AnnotationRect } from "@wireframer/annotation-engine";
import {
  getAnnotationRef,
  getSemanticRef,
  type SemanticRef,
} from "@wireframer/board-adapter";

export interface ScenePoint {
  x: number;
  y: number;
}

export interface SceneRect extends ScenePoint {
  width: number;
  height: number;
}

export interface SemanticTarget {
  screenId: string;
  elementIds: string[];
  objects: OrderedExcalidrawElement[];
}

export interface InlineAnnotationTarget {
  screenId: string;
  elementIds: string[];
  rect: AnnotationRect;
}

export interface InlineAnnotationInput {
  kind: "pin" | "area";
  body: string;
  targets: InlineAnnotationTarget[];
}

function keyOf(ref: SemanticRef): string {
  return `${ref.screenId}:${ref.wireframeElementId}`;
}

function isTargetable(element: OrderedExcalidrawElement): boolean {
  const ref = getSemanticRef(element);
  return (
    !element.isDeleted &&
    element.type !== "frame" &&
    getAnnotationRef(element) === undefined &&
    ref !== undefined &&
    ref.primitive !== "frame"
  );
}

function groupTarget(
  elements: readonly OrderedExcalidrawElement[],
  ref: SemanticRef,
): SemanticTarget {
  const key = keyOf(ref);
  const objects = elements.filter((element) => {
    if (!isTargetable(element)) {
      return false;
    }
    const candidate = getSemanticRef(element);
    return candidate !== undefined && keyOf(candidate) === key;
  });
  return {
    screenId: ref.screenId,
    elementIds: [ref.wireframeElementId],
    objects,
  };
}

/** Topmost semantic element under a scene point. */
export function semanticTargetAtPoint(
  elements: readonly OrderedExcalidrawElement[],
  point: ScenePoint,
): SemanticTarget | null {
  let best: { element: OrderedExcalidrawElement; area: number } | null = null;
  for (const element of elements) {
    if (!isTargetable(element)) {
      continue;
    }
    if (
      point.x < element.x ||
      point.x > element.x + element.width ||
      point.y < element.y ||
      point.y > element.y + element.height
    ) {
      continue;
    }
    // Prefer the smallest object under the cursor: a button label over its
    // button, or a control over the card that contains it.
    const area = element.width * element.height;
    if (!best || area < best.area) {
      best = { element, area };
    }
  }
  return best
    ? groupTarget(elements, getSemanticRef(best.element)!)
    : null;
}

/**
 * Semantic elements whose centre lies inside a dragged selection.
 * Centre-based matching keeps a large drag from pulling in every edge it
 * merely crosses.
 */
export function semanticTargetsInRect(
  elements: readonly OrderedExcalidrawElement[],
  rect: SceneRect,
): SemanticTarget[] {
  const targets = new Map<string, SemanticTarget>();
  for (const element of elements) {
    if (!isTargetable(element)) {
      continue;
    }
    const centreX = element.x + element.width / 2;
    const centreY = element.y + element.height / 2;
    if (
      centreX < rect.x ||
      centreX > rect.x + rect.width ||
      centreY < rect.y ||
      centreY > rect.y + rect.height
    ) {
      continue;
    }
    const ref = getSemanticRef(element)!;
    const key = keyOf(ref);
    if (!targets.has(key)) {
      targets.set(key, groupTarget(elements, ref));
    }
  }
  return [...targets.values()];
}
