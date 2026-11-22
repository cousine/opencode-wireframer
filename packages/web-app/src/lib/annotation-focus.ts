import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { getAnnotationRef } from "@wireframer/board-adapter";

export interface AnnotationFocus {
  /** Scene elements with the annotation objects moved to the top. */
  elements: OrderedExcalidrawElement[];
  /** Every board object that belongs to the annotation. */
  selected: OrderedExcalidrawElement[];
}

/**
 * Moves every object belonging to an annotation to the top of the scene.
 *
 * Excalidraw orders elements by their fractional `index`; appending them to
 * the array alone is not enough. A high base index keeps the annotation above
 * wireframe objects without touching their geometry or semantic identity.
 */
export function bringAnnotationToFront(
  elements: readonly OrderedExcalidrawElement[],
  annotationId: string,
): AnnotationFocus {
  const selected = elements.filter(
    (element) => getAnnotationRef(element)?.annotationId === annotationId,
  );
  if (selected.length === 0) {
    return { elements: [...elements], selected: [] };
  }

  const selectedIds = new Set(selected.map((element) => element.id));
  const rest = elements.filter((element) => !selectedIds.has(element.id));
  const highest = rest.reduce(
    (max, element) => (element.index > max ? element.index : max),
    "",
  );
  let base = "zzzz";
  while (base <= highest) {
    base = `z${base}`;
  }
  const front = selected.map((element, position) => ({
    ...element,
    index: `${base}${String(position).padStart(6, "0")}`,
  })) as OrderedExcalidrawElement[];

  return { elements: [...rest, ...front], selected: front };
}
