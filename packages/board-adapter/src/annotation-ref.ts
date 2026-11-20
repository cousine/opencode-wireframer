import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Annotation } from "@wireframer/annotation-engine";

/** Namespace used inside `customData` for review annotations. */
export const ANNOTATION_REF_KEY = "wireframerAnnotation";

/**
 * Annotation identity attached to every board object that renders a review
 * note. The full annotation is embedded so a board can be exported back into
 * annotations without reading the sidecar file.
 */
export interface AnnotationRef {
  annotationId: string;
  revisionId: string;
  screenId: string;
  status: Annotation["status"];
  annotation: Annotation;
}

export function withAnnotationRef(annotation: Annotation): Record<string, unknown> {
  const ref: AnnotationRef = {
    annotationId: annotation.id,
    revisionId: annotation.revisionId,
    screenId: annotation.target.screenId,
    status: annotation.status,
    annotation,
  };
  return { [ANNOTATION_REF_KEY]: ref };
}

export function getAnnotationRef(
  element: Pick<OrderedExcalidrawElement, "customData">,
): AnnotationRef | undefined {
  const value = element.customData?.[ANNOTATION_REF_KEY];
  if (!value || typeof value !== "object") {
    return undefined;
  }
  return value as AnnotationRef;
}

export function isAnnotationElement(
  element: Pick<OrderedExcalidrawElement, "customData">,
): boolean {
  return getAnnotationRef(element) !== undefined;
}

/** Indexes board objects by annotation id. */
export function indexByAnnotationId(
  elements: readonly OrderedExcalidrawElement[],
): Map<string, OrderedExcalidrawElement[]> {
  const index = new Map<string, OrderedExcalidrawElement[]>();
  for (const element of elements) {
    const ref = getAnnotationRef(element);
    if (!ref) {
      continue;
    }
    const bucket = index.get(ref.annotationId);
    if (bucket) {
      bucket.push(element);
    } else {
      index.set(ref.annotationId, [element]);
    }
  }
  return index;
}
