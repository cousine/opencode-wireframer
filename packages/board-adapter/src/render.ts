import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  SemanticObjectMapping,
  SemanticObjectMappingEntry,
  WireframeDocument,
  WireframeElement,
} from "@wireframer/shared";
import {
  DEFAULTS,
  FONT_SIZES,
  layoutDocument,
  type LaidOutElement,
  type LaidOutScreen,
  type Rect,
} from "@wireframer/wireframe-engine";
import { WIREFRAME_PALETTE as PALETTE } from "./palette";
import { getSemanticRef, propagateLabelSemanticRefs, withSemanticRef } from "./semantic-ref";
import type { SemanticRef } from "./types";

/** Helvetica: the neutral wireframe typeface shipped with Excalidraw. */
const FONT_FAMILY = 2;

export interface RenderWireframeOptions {
  document: WireframeDocument;
  artifactId: string;
  revisionId: string;
  /** Where the first screen frame is placed on the infinite canvas. */
  origin?: { x: number; y: number };
  /** Horizontal gap between screen frames. */
  screenGap?: number;
  /** Lock every generated object, so review annotations cannot move them. */
  locked?: boolean;
  /** Timestamp recorded in the mapping; defaults to now. */
  generatedAt?: string;
}

export interface RenderedWireframe {
  elements: OrderedExcalidrawElement[];
  mapping: SemanticObjectMapping;
}

interface RenderContext {
  artifactId: string;
  revisionId: string;
  screenId: string;
  locked: boolean;
}

/**
 * Renders a semantic wireframe document onto an Excalidraw scene.
 *
 * Every object carries its semantic identity in `customData`, so the board can
 * always be resolved back to semantic ids even after user editing. Excalidraw
 * object ids are derived from semantic ids (never the reverse), and bound
 * label text elements inherit the identity of their container.
 */
export function renderWireframeDocument(
  options: RenderWireframeOptions,
): RenderedWireframe {
  const screens = layoutDocument(options.document, {
    originX: options.origin?.x,
    originY: options.origin?.y,
    screenGap: options.screenGap,
  });

  const skeletons: ExcalidrawElementSkeleton[] = [];
  const screenFrames: Array<{ screenId: string; frameObjectId: string }> = [];

  for (const laidOut of screens) {
    const ctx: RenderContext = {
      artifactId: options.artifactId,
      revisionId: options.revisionId,
      screenId: laidOut.screen.id,
      locked: options.locked ?? false,
    };

    const frameObjectId = frameObjectIdFor(laidOut.screen.id);
    const screenObjects = collectScreenObjects(laidOut, ctx);

    skeletons.push(frameSkeleton(laidOut, frameObjectId, screenObjects, ctx));
    skeletons.push(...screenObjects);
    screenFrames.push({ screenId: laidOut.screen.id, frameObjectId });
  }

  const elements = assignFrameMembership(
    canonicalizeBoundLabels(
      propagateLabelSemanticRefs(
        convertToExcalidrawElements(skeletons, { regenerateIds: false }),
      ),
    ),
  );

  return {
    elements,
    mapping: buildMapping({
      artifactId: options.artifactId,
      revisionId: options.revisionId,
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      screens: screenFrames,
      laidOut: screens,
      elements,
    }),
  };
}

/* ------------------------------------------------------------------------- */
/* Object ids                                                                 */
/* ------------------------------------------------------------------------- */

/**
 * Object ids are namespaced and deterministic. They may be regenerated at any
 * time without affecting the semantic document, which never reads them.
 */
export function frameObjectIdFor(screenId: string): string {
  return objectId("frame", screenId);
}

function objectId(kind: string, semanticId: string, suffix?: string): string {
  const base = `wf-${kind}-${semanticId}`;
  if (!suffix) {
    return base;
  }
  return `${base}--${suffix}`.replace(/[^A-Za-z0-9._-]/g, "-");
}

/* ------------------------------------------------------------------------- */
/* Skeleton helpers                                                           */
/* ------------------------------------------------------------------------- */

function refFor(ctx: RenderContext, id: string, primitive: string): SemanticRef {
  return {
    wireframeElementId: id,
    screenId: ctx.screenId,
    revisionId: ctx.revisionId,
    role: "wireframe",
    primitive,
  };
}

function common(
  laidOut: LaidOutElement,
  ctx: RenderContext,
  id: string,
  kind: string,
  suffix?: string,
): {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  customData: Record<string, unknown>;
  locked?: boolean;
} {
  return {
    id: objectId(kind, id, suffix),
    x: laidOut.rect.x,
    y: laidOut.rect.y,
    width: laidOut.rect.width,
    height: laidOut.rect.height,
    customData: withSemanticRef(
      refFor(ctx, laidOut.semanticId, laidOut.type),
    ),
    ...(ctx.locked ? { locked: true } : {}),
  };
}

function textSkeleton(
  rect: Rect,
  text: string,
  options: {
    id: string;
    fontSize: number;
    color: string;
    ctx: RenderContext;
    semanticId: string;
    primitive: string;
    align?: "left" | "center" | "right";
    groupIds?: string[];
    locked?: boolean;
  },
): ExcalidrawElementSkeleton {
  return {
    type: "text",
    id: options.id,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    text,
    originalText: text,
    fontSize: options.fontSize,
    fontFamily: FONT_FAMILY,
    textAlign: options.align ?? "left",
    verticalAlign: "top",
    strokeColor: options.color,
    ...(options.groupIds ? { groupIds: options.groupIds } : {}),
    customData: withSemanticRef(
      refFor(options.ctx, options.semanticId, options.primitive),
    ),
    ...(options.ctx.locked ? { locked: true } : {}),
  };
}

/* ------------------------------------------------------------------------- */
/* Screen assembly                                                            */
/* ------------------------------------------------------------------------- */

function frameSkeleton(
  laidOut: LaidOutScreen,
  frameObjectId: string,
  screenObjects: ExcalidrawElementSkeleton[],
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  return {
    type: "frame",
    id: frameObjectId,
    name: laidOut.screen.title,
    x: laidOut.frame.x,
    y: laidOut.frame.y,
    width: laidOut.frame.width,
    height: laidOut.frame.height,
    strokeColor: PALETTE.lineStrong,
    backgroundColor: PALETTE.transparent,
    children: screenObjects.map((object) => object.id as string),
    customData: withSemanticRef(refFor(ctx, laidOut.screen.id, "frame")),
    ...(ctx.locked ? { locked: true } : {}),
  };
}

function collectScreenObjects(
  laidOut: LaidOutScreen,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const objects: ExcalidrawElementSkeleton[] = [];
  for (const element of laidOut.elements) {
    if (element.type === "frame") {
      continue;
    }
    objects.push(...elementSkeletons(element, ctx));
  }
  return objects;
}

/* ------------------------------------------------------------------------- */
/* Primitive mapping                                                          */
/* ------------------------------------------------------------------------- */

function elementSkeletons(
  laidOut: LaidOutElement,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const element = laidOut.element;
  switch (element.type) {
    case "header":
      return [
        textSkeleton(laidOut.rect, element.title, {
          id: objectId("text", laidOut.semanticId),
          fontSize: fontSizeOf(element),
          color: element.typography?.color ?? PALETTE.ink,
          ctx,
          semanticId: laidOut.semanticId,
          primitive: element.type,
        }),
      ];
    case "text":
      return [
        textSkeleton(laidOut.rect, element.text, {
          id: objectId("text", laidOut.semanticId),
          fontSize: fontSizeOf(element),
          color:
            element.typography?.color ??
            (element.muted ? PALETTE.inkMuted : PALETTE.ink),
          ctx,
          semanticId: laidOut.semanticId,
          primitive: element.type,
        }),
      ];
    case "button":
      return [buttonSkeleton(laidOut, element, ctx)];
    case "input":
    case "select":
      return [fieldSkeleton(laidOut, element, ctx)];
    case "tooltip":
      return [tooltipSkeleton(laidOut, element, ctx)];
    case "checkbox":
      return checkboxSkeletons(laidOut, element, ctx);
    case "table":
      return tableSkeletons(laidOut, element, ctx);
    case "card":
    case "container":
      return surfaceSkeletons(laidOut, element, ctx);
    case "navigation":
      return navigationSkeletons(laidOut, element, ctx);
    case "image":
      return imageSkeletons(laidOut, ctx);
    case "avatar":
      return [avatarSkeleton(laidOut, element, ctx)];
    case "divider":
      return [dividerSkeleton(laidOut, ctx)];
    case "icon":
      return [iconSkeleton(laidOut, element, ctx)];
    case "frame":
      return [];
  }
}

function fontSizeOf(element: WireframeElement): number {
  if (element.typography?.fontSize) {
    return element.typography.fontSize;
  }
  if (element.type === "header") {
    if (element.level === 3) return FONT_SIZES.header3;
    if (element.level === 2) return FONT_SIZES.header2;
    return FONT_SIZES.header1;
  }
  if (element.type === "table") {
    return FONT_SIZES.table;
  }
  if (element.type === "text") {
    return FONT_SIZES.body;
  }
  return FONT_SIZES.label;
}

function buttonSkeleton(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "button" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  const variant = element.variant ?? "secondary";
  return {
    type: "rectangle",
    ...common(laidOut, ctx, laidOut.semanticId, "button"),
    strokeColor:
      element.border ??
      (variant === "ghost" ? PALETTE.transparent : PALETTE.lineStrong),
    backgroundColor:
      element.background ??
      (variant === "primary"
        ? PALETTE.fill
        : variant === "ghost"
          ? PALETTE.transparent
          : PALETTE.surface),
    roundness: { type: 3 },
    label: {
      text: element.label,
      fontSize: FONT_SIZES.body,
      fontFamily: FONT_FAMILY,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: element.typography?.color ?? PALETTE.ink,
    },
  } as ExcalidrawElementSkeleton;
}

function fieldSkeleton(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "input" | "select" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  const placeholder = element.placeholder ?? element.label ?? "Text";
  const search = element.type === "select" && element.searchable ? "⌕ " : "";
  const label =
    element.type === "select" ? `${search}${placeholder}  ▾` : placeholder;
  return {
    type: "rectangle",
    ...common(laidOut, ctx, laidOut.semanticId, "field"),
    strokeColor: element.border ?? PALETTE.lineStrong,
    backgroundColor:
      element.background ??
      (element.type === "select" ? PALETTE.surfaceMuted : PALETTE.surface),
    roundness: { type: 3 },
    label: {
      text: label,
      fontSize: FONT_SIZES.body,
      fontFamily: FONT_FAMILY,
      textAlign: "left",
      verticalAlign: "middle",
      strokeColor: element.typography?.color ?? PALETTE.inkMuted,
    },
  } as ExcalidrawElementSkeleton;
}

function tooltipSkeleton(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "tooltip" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  return {
    type: "rectangle",
    ...common(laidOut, ctx, laidOut.semanticId, "tooltip"),
    strokeColor: element.border ?? PALETTE.ink,
    backgroundColor: element.background ?? PALETTE.ink,
    roundness: { type: 3 },
    label: {
      text: element.text,
      fontSize: FONT_SIZES.label,
      fontFamily: FONT_FAMILY,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: element.typography?.color ?? PALETTE.surface,
    },
  } as ExcalidrawElementSkeleton;
}

function checkboxSkeletons(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "checkbox" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const size = Math.min(18, laidOut.rect.height);
  const box: Rect = {
    x: laidOut.rect.x,
    y: laidOut.rect.y + (laidOut.rect.height - size) / 2,
    width: size,
    height: size,
  };
  const textRect: Rect = {
    x: box.x + size + 8,
    y: laidOut.rect.y,
    width: Math.max(0, laidOut.rect.width - size - 8),
    height: laidOut.rect.height,
  };

  return [
    {
      type: "rectangle",
      ...common(laidOut, ctx, laidOut.semanticId, "checkbox"),
      ...box,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      strokeColor: PALETTE.lineStrong,
      backgroundColor: element.checked ? PALETTE.ink : PALETTE.surface,
      roundness: { type: 2 },
    } as ExcalidrawElementSkeleton,
    textSkeleton(textRect, element.label, {
      id: objectId("checkbox", laidOut.semanticId, "label"),
      fontSize: FONT_SIZES.body,
      color: PALETTE.ink,
      ctx,
      semanticId: laidOut.semanticId,
      primitive: element.type,
    }),
  ];
}

function tableSkeletons(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "table" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const groupId = objectId("group", laidOut.semanticId);
  const rows = laidOut.rows ?? element.rows ?? 3;
  const { x, y, width, height } = laidOut.rect;
  const headerHeight = DEFAULTS.tableHeaderHeight;
  const rowHeight = DEFAULTS.tableRowHeight;
  const columnWidth = width / element.columns.length;
  const objects: ExcalidrawElementSkeleton[] = [];

  const skeleton = (
    id: string,
    rect: Rect,
    extra: Record<string, unknown>,
  ): ExcalidrawElementSkeleton =>
    ({
      ...extra,
      id,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      groupIds: [groupId],
      customData: withSemanticRef(
        refFor(ctx, laidOut.semanticId, element.type),
      ),
      ...(ctx.locked ? { locked: true } : {}),
    }) as unknown as ExcalidrawElementSkeleton;

  objects.push(
    skeleton(objectId("table", laidOut.semanticId), laidOut.rect, {
      type: "rectangle",
      strokeColor: PALETTE.lineStrong,
      backgroundColor: PALETTE.surface,
    }),
  );

  objects.push(
    skeleton(
      objectId("table", laidOut.semanticId, "header"),
      { x, y, width, height: headerHeight },
      {
        type: "rectangle",
        strokeColor: PALETTE.line,
        backgroundColor: PALETTE.surfaceMuted,
      },
    ),
  );

  element.columns.forEach((column, index) => {
    objects.push(
      textSkeleton(
        {
          x: x + index * columnWidth + 8,
          y: y + (headerHeight - 16) / 2,
          width: Math.max(0, columnWidth - 16),
          height: 16,
        },
        column,
        {
          id: objectId("table", laidOut.semanticId, `column-${index}`),
          fontSize: FONT_SIZES.table,
          color: PALETTE.ink,
          ctx,
          semanticId: laidOut.semanticId,
          primitive: element.type,
          groupIds: [groupId],
        },
      ),
    );
  });

  for (let index = 1; index < element.columns.length; index += 1) {
    const separatorX = x + index * columnWidth;
    objects.push(
      skeleton(
        objectId("table", laidOut.semanticId, `column-line-${index}`),
        { x: separatorX, y, width: 0, height },
        {
          type: "line",
          strokeColor: PALETTE.line,
          points: [
            [0, 0],
            [0, height],
          ],
        },
      ),
    );
  }

  for (let index = 1; index < rows; index += 1) {
    const separatorY = y + headerHeight + index * rowHeight;
    objects.push(
      skeleton(
        objectId("table", laidOut.semanticId, `row-line-${index}`),
        { x, y: separatorY, width, height: 0 },
        {
          type: "line",
          strokeColor: PALETTE.line,
          points: [
            [0, 0],
            [width, 0],
          ],
        },
      ),
    );
  }

  return objects;
}

function surfaceSkeletons(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "card" | "container" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const objects: ExcalidrawElementSkeleton[] = [
    {
      type: "rectangle",
      ...common(laidOut, ctx, laidOut.semanticId, "surface"),
      strokeColor: element.border ?? PALETTE.line,
      backgroundColor:
        element.background ??
        (element.type === "card" ? PALETTE.surface : PALETTE.transparent),
      roundness: { type: 3 },
    } as ExcalidrawElementSkeleton,
  ];

  const title = element.type === "card" ? element.title : element.label;
  if (title) {
    const padding =
      element.padding ??
      (element.type === "card" ? DEFAULTS.cardPadding : DEFAULTS.padding);
    objects.push(
      textSkeleton(
        {
          x: laidOut.rect.x + padding,
          y: laidOut.rect.y + padding,
          width: Math.max(0, laidOut.rect.width - padding * 2),
          height: Math.round(FONT_SIZES.body * 1.6),
        },
        title,
        {
          id: objectId("surface", laidOut.semanticId, "title"),
          fontSize: 16,
          color: element.typography?.color ?? PALETTE.ink,
          ctx,
          semanticId: laidOut.semanticId,
          primitive: element.type,
        },
      ),
    );
  }

  return objects;
}

function navigationSkeletons(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "navigation" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const groupId = objectId("group", laidOut.semanticId);
  const { x, y, width, height } = laidOut.rect;
  const vertical = element.orientation === "vertical";
  const itemWidth = vertical
    ? width
    : Math.max(0, (width - 16 * 2) / element.items.length);

  const objects: ExcalidrawElementSkeleton[] = [
    {
      type: "rectangle",
      ...common(laidOut, ctx, laidOut.semanticId, "navigation"),
      strokeColor: PALETTE.line,
      backgroundColor: PALETTE.surfaceMuted,
      roundness: { type: 3 },
      groupIds: [groupId],
    } as ExcalidrawElementSkeleton,
  ];

  element.items.forEach((item, index) => {
    const itemRect: Rect = vertical
      ? {
          x: x + 12,
          y: y + 8 + index * DEFAULTS.navigationItemHeight,
          width: Math.max(0, width - 24),
          height: DEFAULTS.navigationItemHeight - 8,
        }
      : {
          x: x + 16 + index * itemWidth,
          y: y + Math.max(0, (height - 18) / 2),
          width: Math.max(0, itemWidth - 8),
          height: 18,
        };

    objects.push(
      textSkeleton(itemRect, item, {
        id: objectId("navigation", laidOut.semanticId, `item-${index}`),
        fontSize: FONT_SIZES.label,
        color: index === 0 ? PALETTE.ink : PALETTE.inkMuted,
        ctx,
        semanticId: laidOut.semanticId,
        primitive: element.type,
        groupIds: [groupId],
      }),
    );
  });

  return objects;
}

function imageSkeletons(
  laidOut: LaidOutElement,
  ctx: RenderContext,
): ExcalidrawElementSkeleton[] {
  const { x, y, width, height } = laidOut.rect;
  const groupId = objectId("group", laidOut.semanticId);
  const frame = {
    customData: withSemanticRef(refFor(ctx, laidOut.semanticId, "image")),
    ...(ctx.locked ? { locked: true } : {}),
  };

  return [
    {
      type: "rectangle",
      id: objectId("image", laidOut.semanticId),
      x,
      y,
      width,
      height,
      strokeColor: PALETTE.lineStrong,
      backgroundColor: PALETTE.surfaceMuted,
      groupIds: [groupId],
      ...frame,
    } as ExcalidrawElementSkeleton,
    {
      type: "line",
      id: objectId("image", laidOut.semanticId, "diagonal-a"),
      x,
      y,
      width,
      height,
      points: [
        [0, 0],
        [width, height],
      ],
      strokeColor: PALETTE.lineStrong,
      groupIds: [groupId],
      ...frame,
    } as ExcalidrawElementSkeleton,
    {
      type: "line",
      id: objectId("image", laidOut.semanticId, "diagonal-b"),
      x: x + width,
      y,
      width: -width,
      height,
      points: [
        [0, 0],
        [-width, height],
      ],
      strokeColor: PALETTE.lineStrong,
      groupIds: [groupId],
      ...frame,
    } as ExcalidrawElementSkeleton,
  ];
}

function avatarSkeleton(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "avatar" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  return {
    type: "ellipse",
    ...common(laidOut, ctx, laidOut.semanticId, "avatar"),
    strokeColor: PALETTE.lineStrong,
    backgroundColor: PALETTE.surfaceMuted,
    label: {
      text: element.initials ?? "AB",
      fontSize: FONT_SIZES.label,
      fontFamily: FONT_FAMILY,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: PALETTE.ink,
    },
  } as ExcalidrawElementSkeleton;
}

function dividerSkeleton(
  laidOut: LaidOutElement,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  return {
    type: "line",
    id: objectId("divider", laidOut.semanticId),
    x: laidOut.rect.x,
    y: laidOut.rect.y,
    width: laidOut.rect.width,
    height: 0,
    points: [
      [0, 0],
      [laidOut.rect.width, 0],
    ],
    strokeColor: PALETTE.line,
    customData: withSemanticRef(
      refFor(ctx, laidOut.semanticId, "divider"),
    ),
    ...(ctx.locked ? { locked: true } : {}),
  } as ExcalidrawElementSkeleton;
}

function iconSkeleton(
  laidOut: LaidOutElement,
  element: Extract<WireframeElement, { type: "icon" }>,
  ctx: RenderContext,
): ExcalidrawElementSkeleton {
  return {
    type: "rectangle",
    ...common(laidOut, ctx, laidOut.semanticId, "icon"),
    strokeColor: element.border ?? PALETTE.lineStrong,
    backgroundColor: element.background ?? PALETTE.surface,
    roundness: { type: 2 },
    label: {
      text: (element.name ?? "icon").slice(0, 10),
      fontSize: 9,
      fontFamily: FONT_FAMILY,
      textAlign: "center",
      verticalAlign: "middle",
      strokeColor: element.typography?.color ?? PALETTE.inkMuted,
    },
  } as ExcalidrawElementSkeleton;
}

/* ------------------------------------------------------------------------- */
/* Post-processing                                                            */
/* ------------------------------------------------------------------------- */

/**
 * Excalidraw generates a random id for the text it binds to a labelled
 * container. Those ids would make otherwise identical revisions produce
 * different snapshots, so they are replaced with ids derived from the
 * container's semantic id. Lock state is inherited as well: a locked
 * wireframe must not leave its label editable.
 */
function canonicalizeBoundLabels(
  elements: readonly OrderedExcalidrawElement[],
): OrderedExcalidrawElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));

  const renamed = new Map<string, string>();
  for (const element of elements) {
    if (element.type !== "text" || !element.containerId) {
      continue;
    }
    const container = byId.get(element.containerId);
    const ref = getSemanticRef(element);
    if (!container || !ref) {
      continue;
    }
    renamed.set(element.id, objectId("label", ref.wireframeElementId));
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
    return {
      ...element,
      id: newId,
      boundElements,
      ...(container
        ? { locked: container.locked, groupIds: [...container.groupIds] }
        : {}),
    };
  });
}

/**
 * Excalidraw binds label text as a separate object. The label belongs to the
 * same screen frame as its container, which Excalidraw does not infer.
 */
function assignFrameMembership(
  elements: readonly OrderedExcalidrawElement[],
): OrderedExcalidrawElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));

  return elements.map((element) => {
    if (element.type !== "text" || !element.containerId) {
      return element;
    }
    const container = byId.get(element.containerId);
    if (!container?.frameId || element.frameId === container.frameId) {
      return element;
    }
    return { ...element, frameId: container.frameId };
  });
}

function buildMapping(input: {
  artifactId: string;
  revisionId: string;
  generatedAt: string;
  screens: Array<{ screenId: string; frameObjectId: string }>;
  laidOut: LaidOutScreen[];
  elements: readonly OrderedExcalidrawElement[];
}): SemanticObjectMapping {
  const grouped = new Map<string, SemanticObjectMappingEntry>();

  for (const element of input.elements) {
    const ref = getSemanticRef(element);
    if (!ref) {
      continue;
    }
    const existing = grouped.get(ref.wireframeElementId);
    if (existing) {
      existing.objectIds.push(element.id);
      continue;
    }
    grouped.set(ref.wireframeElementId, {
      semanticId: ref.wireframeElementId,
      screenId: ref.screenId,
      primitive: ref.primitive ?? "unknown",
      objectIds: [element.id],
    });
  }

  const order = input.laidOut.flatMap((screen) => [
    screen.screen.id,
    ...screen.elements
      .filter((element) => element.type !== "frame")
      .map((element) => element.semanticId),
  ]);

  const entries: SemanticObjectMappingEntry[] = [];
  for (const semanticId of order) {
    const entry = grouped.get(semanticId);
    if (entry) {
      entries.push(entry);
      grouped.delete(semanticId);
    }
  }
  entries.push(...grouped.values());

  return {
    schemaVersion: 1,
    artifactId: input.artifactId,
    revisionId: input.revisionId,
    generatedAt: input.generatedAt,
    screens: input.screens,
    entries,
  };
}
