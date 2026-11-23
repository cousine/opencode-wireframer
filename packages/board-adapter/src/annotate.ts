import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  annotationSource,
  type Annotation,
} from "@wireframer/annotation-engine";
import { getAnnotationRef, withAnnotationRef } from "./annotation-ref";
import { WIREFRAME_PALETTE as PALETTE } from "./palette";

const FONT_FAMILY = 2;
export const ANNOTATION_BADGE_SIZE = 24;
const BADGE_SIZE = ANNOTATION_BADGE_SIZE;
const BODY_BUBBLE_WIDTH = 264;
const BODY_FONT_SIZE = 14;
/**
 * Excalidraw's default 1.25 × fontSize gives 17.5 at 14 px. On a 2× display
 * that is a whole number of device pixels (35), so multi-line text stays sharp.
 */
const BODY_LINE_HEIGHT = BODY_FONT_SIZE * 1.25;
const BODY_WRAP = 30;
/** Bubble insets around the transparent text frame. */
const BODY_LEFT_PADDING = 16;
const BODY_RIGHT_PADDING = 20;
const BODY_TOP_PADDING = 8;
const BODY_BOTTOM_PADDING = 8;
/** Excalidraw's internal padding for text bound to a rectangle. */
const BOUND_TEXT_PADDING = 5;
const BODY_GAP = 8;

export interface RenderAnnotationsOptions {
  /** Lock annotation objects so review notes are not moved by accident. */
  locked?: boolean;
}

export interface RenderedAnnotations {
  elements: OrderedExcalidrawElement[];
}

/**
 * Renders review annotations over a wireframe board.
 *
 * Annotations are read-only review artifacts in this milestone: each one is a
 * numbered marker, an optional area outline and a wrapped comment. Every
 * object carries the full annotation in `customData`, so the board can be
 * exported back to annotations without the sidecar file.
 */
export function renderAnnotations(
  annotations: readonly Annotation[],
  options: RenderAnnotationsOptions = {},
): RenderedAnnotations {
  const skeletons: ExcalidrawElementSkeleton[] = [];
  const locked = options.locked ?? false;

  annotations.forEach((annotation, index) => {
    skeletons.push(
      ...annotationSkeletons(annotation, index + 1, locked),
    );
  });

  return {
    elements: centerAnnotationNumbers(
      canonicalizeAnnotationLabels(
        convertToExcalidrawElements(skeletons, {
          regenerateIds: false,
        }),
      ),
    ),
  };
}

/**
 * Centers the badge number inside its marker.
 *
 * Excalidraw ignores `textAlign` for standalone text elements, so passing a
 * centered alignment is not enough: the text keeps its own measured width.
 * The number is therefore positioned from the measured box after creation.
 */
function centerAnnotationNumbers(
  elements: readonly OrderedExcalidrawElement[],
): OrderedExcalidrawElement[] {
  const badges = new Map<string, OrderedExcalidrawElement>();
  for (const element of elements) {
    const ref = getAnnotationRef(element);
    if (ref && element.id.endsWith("--badge")) {
      badges.set(ref.annotationId, element);
    }
  }

  return elements.map((element) => {
    const ref = getAnnotationRef(element);
    if (!ref || !element.id.endsWith("--number")) {
      return element;
    }
    const badge = badges.get(ref.annotationId);
    if (!badge) {
      return element;
    }
    return {
      ...element,
      x: badge.x + (badge.width - element.width) / 2,
      y: badge.y + (badge.height - element.height) / 2,
    };
  });
}

/**
 * Bound text created from a rectangle label needs the annotation identity of
 * its container, and a stable id so `replaceBoardAnnotations` can remove it.
 */
function canonicalizeAnnotationLabels(
  elements: readonly OrderedExcalidrawElement[],
): OrderedExcalidrawElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const renamed = new Map<string, string>();

  for (const element of elements) {
    if (element.type !== "text" || !element.containerId) {
      continue;
    }
    const container = byId.get(element.containerId);
    if (!container || !container.id.endsWith("--body-text-frame")) {
      continue;
    }
    renamed.set(
      element.id,
      container.id.replace(/--body-text-frame$/, "--body"),
    );
  }

  if (renamed.size === 0) {
    return elements as OrderedExcalidrawElement[];
  }

  return elements.map((element) => {
    const boundElements = element.boundElements
      ? element.boundElements.map((bound) => ({
          ...bound,
          id: renamed.get(bound.id) ?? bound.id,
        }))
      : element.boundElements;
    const newId = renamed.get(element.id);
    if (!newId || element.type !== "text" || !element.containerId) {
      return boundElements === element.boundElements
        ? element
        : { ...element, boundElements };
    }
    const container = byId.get(element.containerId);
    const ref = container ? getAnnotationRef(container) : undefined;
    return {
      ...element,
      id: newId,
      boundElements,
      ...(container
        ? {
            groupIds: [...container.groupIds],
            locked: container.locked,
          }
        : {}),
      ...(ref ? { customData: withAnnotationRef(ref.annotation) } : {}),
    };
  });
}

/**
 * Replaces every annotation object on a board while keeping wireframe objects.
 * Used after a note is added, resolved or removed.
 */
export function replaceBoardAnnotations(
  elements: readonly OrderedExcalidrawElement[],
  annotations: readonly Annotation[],
  options: RenderAnnotationsOptions = {},
): OrderedExcalidrawElement[] {
  const wireframe = elements.filter(
    (element) => getAnnotationRef(element) === undefined,
  );
  return [...wireframe, ...renderAnnotations(annotations, options).elements];
}

/** Reads annotations back out of a board, ordered by annotation id. */
export function extractAnnotations(
  elements: readonly OrderedExcalidrawElement[],
): Annotation[] {
  const byId = new Map<string, Annotation>();
  for (const element of elements) {
    const ref = getAnnotationRef(element);
    if (ref) {
      byId.set(ref.annotationId, ref.annotation);
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Reads annotations back with the marker or area geometry currently on the
 * board, so a note dragged by the reviewer keeps its new position.
 */
export function extractAnnotationsWithGeometry(
  elements: readonly OrderedExcalidrawElement[],
): Annotation[] {
  const annotations = new Map<string, Annotation>();
  const rects = new Map<string, { x: number; y: number; width: number; height: number }>();

  for (const element of elements) {
    const ref = getAnnotationRef(element);
    if (!ref) {
      continue;
    }
    annotations.set(ref.annotationId, ref.annotation);

    const isArea = element.id.endsWith("--area");
    const isBadge = element.id.endsWith("--badge");
    if (isArea || (isBadge && !rects.has(ref.annotationId))) {
      rects.set(ref.annotationId, {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      });
    }
  }

  return [...annotations.values()]
    .map((annotation) => ({
      ...annotation,
      rect: rects.get(annotation.id) ?? annotation.rect,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function annotationSkeletons(
  annotation: Annotation,
  number: number,
  locked: boolean,
): ExcalidrawElementSkeleton[] {
  const resolved = annotation.status === "resolved";
  const agent = annotationSource(annotation) === "agent";
  const color = resolved
    ? PALETTE.annotationMuted
    : agent
      ? PALETTE.agentAnnotation
      : PALETTE.annotation;
  const fill = resolved
    ? PALETTE.surfaceMuted
    : agent
      ? PALETTE.agentAnnotationFill
      : PALETTE.annotationFill;
  const groupId = `wf-group-annotation-${annotation.id}`;
  const base = {
    groupIds: [groupId],
    customData: withAnnotationRef(annotation),
    ...(locked ? { locked: true } : {}),
  };

  const skeletons: ExcalidrawElementSkeleton[] = [];

  if (annotation.kind === "area") {
    skeletons.push({
      type: "rectangle",
      id: `wf-annotation-${annotation.id}--area`,
      x: annotation.rect.x,
      y: annotation.rect.y,
      width: annotation.rect.width,
      height: annotation.rect.height,
      strokeColor: color,
      backgroundColor: PALETTE.transparent,
      strokeStyle: "dashed",
      strokeWidth: 1.5,
      roundness: { type: 3 },
      ...base,
    } as ExcalidrawElementSkeleton);
  }

  skeletons.push({
    type: "ellipse",
    id: `wf-annotation-${annotation.id}--badge`,
    x: annotation.rect.x,
    y: annotation.rect.y,
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    strokeColor: color,
    backgroundColor: fill,
    strokeWidth: 1.5,
    ...base,
  } as ExcalidrawElementSkeleton);

  skeletons.push({
    type: "text",
    id: `wf-annotation-${annotation.id}--number`,
    x: annotation.rect.x,
    y: annotation.rect.y,
    text: String(number),
    originalText: String(number),
    fontSize: 13,
    fontFamily: FONT_FAMILY,
    textAlign: "center",
    verticalAlign: "middle",
    strokeColor: PALETTE.ink,
    ...base,
  } as ExcalidrawElementSkeleton);

  const replyCount = annotation.replies?.length ?? 0;
  const displayBody =
    replyCount > 0
      ? `${annotation.body}\n\n↳ ${replyCount} ${replyCount === 1 ? "reply" : "replies"}`
      : annotation.body;
  const wrapped = wrapText(displayBody, BODY_WRAP);
  const lines = wrapped.split("\n").length;
  const bodyTop = annotation.rect.y + BADGE_SIZE + BODY_GAP;
  const bodyLeft =
    annotation.kind === "area"
      ? annotation.rect.x + 4
      : annotation.rect.x;
  const bubble = {
    x: bodyLeft - BODY_LEFT_PADDING,
    y: bodyTop - BODY_TOP_PADDING,
    width: BODY_BUBBLE_WIDTH,
    height:
      lines * BODY_LINE_HEIGHT + BODY_TOP_PADDING + BODY_BOTTOM_PADDING,
  };

  skeletons.push({
    type: "rectangle",
    id: `wf-annotation-${annotation.id}--body-background`,
    x: bubble.x,
    y: bubble.y,
    width: bubble.width,
    height: bubble.height,
    strokeColor: color,
    backgroundColor: PALETTE.surface,
    strokeWidth: 1,
    roundness: { type: 3 },
    ...base,
  } as ExcalidrawElementSkeleton);

  // A transparent inset frame owns the bound text. This gives the bubble
  // explicit left/right padding rather than relying on Excalidraw's internal
  // bound-text inset.
  skeletons.push({
    type: "rectangle",
    id: `wf-annotation-${annotation.id}--body-text-frame`,
    x: bubble.x + BODY_LEFT_PADDING - BOUND_TEXT_PADDING,
    y: bubble.y + BODY_TOP_PADDING - BOUND_TEXT_PADDING,
    width:
      bubble.width -
      BODY_LEFT_PADDING -
      BODY_RIGHT_PADDING +
      BOUND_TEXT_PADDING * 2,
    height:
      bubble.height -
      BODY_TOP_PADDING -
      BODY_BOTTOM_PADDING +
      BOUND_TEXT_PADDING * 2,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    strokeWidth: 0,
    roundness: null,
    label: {
      text: wrapped,
      fontSize: BODY_FONT_SIZE,
      fontFamily: FONT_FAMILY,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: PALETTE.ink,
    },
    ...base,
  } as ExcalidrawElementSkeleton);

  return skeletons;
}

/** Wraps on word boundaries so board text stays inside a predictable box. */
export function wrapText(text: string, maxChars: number): string {
  return text
    .split("\n")
    .map((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let current = "";

      for (const word of words) {
        if (current.length === 0) {
          current = word;
        } else if (`${current} ${word}`.length <= maxChars) {
          current = `${current} ${word}`;
        } else {
          lines.push(current);
          current = word;
        }
      }
      if (current) {
        lines.push(current);
      }
      return lines.join("\n");
    })
    .filter((paragraph) => paragraph.length > 0)
    .join("\n");
}
