import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { SemanticRef } from "./types";

/** Namespace used inside `ExcalidrawElement.customData`. */
export const SEMANTIC_REF_KEY = "wireframer";

/** Wraps a semantic reference for storage in an element's `customData`. */
export function withSemanticRef(ref: SemanticRef): Record<string, unknown> {
  return { [SEMANTIC_REF_KEY]: ref };
}

/** Reads the semantic reference from an element, if present. */
export function getSemanticRef(
  element: Pick<OrderedExcalidrawElement, "customData">,
): SemanticRef | undefined {
  const value = element.customData?.[SEMANTIC_REF_KEY];
  if (!value || typeof value !== "object") {
    return undefined;
  }
  return value as SemanticRef;
}

/**
 * Indexes elements by stable semantic id.
 *
 * A semantic element may map to several Excalidraw objects (for example a
 * button is a rectangle plus a text label), so each id keeps a list.
 */
export function indexBySemanticId(
  elements: readonly OrderedExcalidrawElement[],
): Map<string, OrderedExcalidrawElement[]> {
  const index = new Map<string, OrderedExcalidrawElement[]>();
  for (const element of elements) {
    const ref = getSemanticRef(element);
    if (!ref) {
      continue;
    }
    const bucket = index.get(ref.wireframeElementId);
    if (bucket) {
      bucket.push(element);
    } else {
      index.set(ref.wireframeElementId, [element]);
    }
  }
  return index;
}

/** Returns every Excalidraw object that implements the given semantic id. */
export function findBySemanticId(
  elements: readonly OrderedExcalidrawElement[],
  wireframeElementId: string,
): OrderedExcalidrawElement[] {
  return indexBySemanticId(elements).get(wireframeElementId) ?? [];
}

/**
 * Excalidraw creates bound label/dimension text elements as separate objects.
 * They must inherit the semantic identity of their container so the mapping
 * layer can always resolve every object on the board back to a semantic id.
 */
export function propagateLabelSemanticRefs(
  elements: readonly OrderedExcalidrawElement[],
): OrderedExcalidrawElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));

  return elements.map((element) => {
    if (element.type !== "text" || !element.containerId) {
      return element;
    }
    const container = byId.get(element.containerId);
    const containerRef = container ? getSemanticRef(container) : undefined;
    if (!containerRef) {
      return element;
    }
    return { ...element, customData: withSemanticRef(containerRef) };
  });
}
