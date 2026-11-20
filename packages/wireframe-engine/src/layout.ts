import {
  getElementText,
  hasChildren,
  isLayoutNode,
  type LayoutChild,
  type LayoutNode,
  type Screen,
  type Viewport,
  type WireframeDocument,
  type WireframeElement,
} from "@wireframer/shared";
import { DEFAULTS, FONT_SIZES } from "./defaults";
import type {
  LaidOutElement,
  LaidOutScreen,
  LayoutDocumentOptions,
  Rect,
} from "./types";

const CHAR_WIDTH_RATIO = 0.55;

interface LayoutContext {
  screen: Screen;
  viewport: Viewport;
  elements: LaidOutElement[];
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

function estimateTextHeight(text: string, width: number, fontSize: number): number {
  if (!text) {
    return 0;
  }
  const charsPerLine = Math.max(
    1,
    Math.floor(width / (fontSize * CHAR_WIDTH_RATIO)),
  );
  const lines = Math.max(1, Math.ceil(text.length / charsPerLine));
  return Math.ceil(lines * fontSize * DEFAULTS.textLineHeight);
}

function isHidden(element: WireframeElement, viewport: Viewport): boolean {
  if (element.hidden) {
    return true;
  }
  const hideBelow = element.responsive?.hideBelow;
  return hideBelow !== undefined && viewport.width < hideBelow;
}

function visibleChildren(
  children: LayoutChild[],
  viewport: Viewport,
): LayoutChild[] {
  return children.filter((child) =>
    isLayoutNode(child) ? true : !isHidden(child, viewport),
  );
}

function intrinsicWidth(element: WireframeElement): number | null {
  switch (element.type) {
    case "button":
      return Math.max(
        DEFAULTS.minButtonWidth,
        element.label.length * 8 + 40,
      );
    case "input":
      return 240;
    case "select":
      return 180;
    case "tooltip":
      return Math.max(120, element.text.length * 7 + 24);
    case "checkbox":
      return element.label.length * 8 + 30;
    case "avatar":
      return DEFAULTS.avatarSize;
    case "icon":
      return DEFAULTS.iconSize;
    default:
      return null;
  }
}

function resolveWidth(
  element: WireframeElement,
  available: number,
  layoutAlign: "start" | "center" | "end" | "stretch",
  viewport: Viewport,
): number {
  if (element.width) {
    return Math.min(element.width, available);
  }
  if (
    element.responsive?.fullWidthBelow !== undefined &&
    viewport.width < element.responsive.fullWidthBelow
  ) {
    return available;
  }
  const intrinsic = intrinsicWidth(element);
  if (intrinsic === null) {
    return available;
  }
  const stretches = layoutAlign === "stretch" || element.align === "stretch";
  return stretches ? available : Math.min(intrinsic, available);
}

function alignOffset(
  align: "start" | "center" | "end" | "stretch",
  available: number,
  size: number,
): number {
  if (align === "center") {
    return Math.max(0, (available - size) / 2);
  }
  if (align === "end") {
    return Math.max(0, available - size);
  }
  return 0;
}

function measureElement(
  element: WireframeElement,
  width: number,
  viewport: Viewport,
): number {
  if (element.height) {
    return element.height;
  }

  switch (element.type) {
    case "header":
      return estimateTextHeight(element.title, width, fontSizeOf(element));
    case "text":
      return estimateTextHeight(element.text, width, fontSizeOf(element));
    case "button":
      return DEFAULTS.buttonHeight;
    case "input":
      return DEFAULTS.inputHeight;
    case "select":
      return DEFAULTS.selectHeight;
    case "tooltip":
      return 26;
    case "checkbox":
      return DEFAULTS.checkboxHeight;
    case "table":
      return (
        DEFAULTS.tableHeaderHeight +
        (element.rows ?? 3) * DEFAULTS.tableRowHeight
      );
    case "navigation":
      return element.orientation === "vertical"
        ? element.items.length * DEFAULTS.navigationItemHeight + 8
        : DEFAULTS.navigationHeight;
    case "image":
      return DEFAULTS.imageHeight;
    case "avatar":
      return DEFAULTS.avatarSize;
    case "divider":
      return DEFAULTS.dividerHeight;
    case "icon":
      return DEFAULTS.iconSize;
    case "card":
    case "container":
    case "frame": {
      const padding =
        element.padding ??
        (element.type === "card" ? DEFAULTS.cardPadding : DEFAULTS.padding);
      const titleHeight = elementTitle(element)
        ? fontSizeOf(element) * DEFAULTS.textLineHeight + DEFAULTS.cardGap
        : 0;
      return (
        padding * 2 +
        titleHeight +
        measureChildrenHeight(
          element.children,
          width - padding * 2,
          viewport,
        )
      );
    }
  }
}

function elementTitle(element: WireframeElement): string {
  if (element.type === "card") return element.title ?? "";
  if (element.type === "container") return element.label ?? "";
  if (element.type === "frame") return element.title ?? "";
  return "";
}

function measureChildrenHeight(
  children: LayoutChild[],
  width: number,
  viewport: Viewport,
): number {
  const visible = visibleChildren(children, viewport);
  if (visible.length === 0) {
    return 0;
  }

  if (visible.length === 1 && isLayoutNode(visible[0]!)) {
    return measureLayoutNode(visible[0]!, width, viewport);
  }

  return visible.reduce((total, child, index) => {
    const childHeight = isLayoutNode(child)
      ? measureLayoutNode(child, width, viewport)
      : measureElement(child, width, viewport);
    return total + childHeight + (index > 0 ? DEFAULTS.cardGap : 0);
  }, 0);
}

function measureLayoutNode(
  node: LayoutNode,
  width: number,
  viewport: Viewport,
): number {
  const padding = node.padding ?? 0;
  const gap = node.gap ?? DEFAULTS.gap;
  const innerWidth = width - padding * 2;
  const visible = visibleChildren(node.children, viewport);
  if (visible.length === 0) {
    return padding * 2;
  }

  if (node.type === "row") {
    const widths = distributeRowWidths(visible, innerWidth, gap, viewport);
    const heights = visible.map((child, index) =>
      isLayoutNode(child)
        ? measureLayoutNode(child, widths[index] ?? innerWidth, viewport)
        : measureElement(child, widths[index] ?? innerWidth, viewport),
    );
    return padding * 2 + Math.max(...heights);
  }

  const heights = visible.map((child) =>
    isLayoutNode(child)
      ? measureLayoutNode(child, innerWidth, viewport)
      : measureElement(child, innerWidth, viewport),
  );
  return (
    padding * 2 +
    heights.reduce((total, height) => total + height, 0) +
    gap * (visible.length - 1)
  );
}

function distributeRowWidths(
  children: LayoutChild[],
  available: number,
  gap: number,
  viewport: Viewport,
): number[] {
  const fixed: Array<number | null> = children.map((child) => {
    if (isLayoutNode(child)) {
      return null;
    }
    if (child.width) {
      return child.width;
    }
    return intrinsicWidth(child);
  });

  const fixedTotal = fixed.reduce<number>(
    (total, width) => total + (width ?? 0),
    0,
  );
  const flexibleCount = fixed.filter((width) => width === null).length;
  const remaining =
    available - fixedTotal - gap * Math.max(0, children.length - 1);
  const flexibleWidth =
    flexibleCount > 0
      ? Math.max(40, remaining / flexibleCount)
      : undefined;

  return fixed.map((width) => width ?? flexibleWidth ?? Math.max(40, available));
}

function layoutChildrenColumn(
  ctx: LayoutContext,
  children: LayoutChild[],
  area: Rect,
  gap: number,
  align: "start" | "center" | "end" | "stretch",
  parentId: string,
  depth: number,
): number {
  const visible = visibleChildren(children, ctx.viewport);
  let cursor = area.y;

  visible.forEach((child) => {
    if (isLayoutNode(child)) {
      const height = layoutLayoutNode(ctx, child, {
        x: area.x,
        y: cursor,
        width: area.width,
        height: 0,
      }, parentId, depth);
      cursor += height + gap;
      return;
    }

    const width = resolveWidth(child, area.width, align, ctx.viewport);
    const height = measureElement(child, width, ctx.viewport);
    const x = area.x + alignOffset(
      align === "stretch" ? "start" : align,
      area.width,
      width,
    );
    placeElement(ctx, child, { x, y: cursor, width, height }, parentId, depth);
    cursor += height + gap;
  });

  return Math.max(0, cursor - area.y - gap);
}

function layoutChildrenRow(
  ctx: LayoutContext,
  children: LayoutChild[],
  area: Rect,
  gap: number,
  align: "start" | "center" | "end" | "stretch",
  parentId: string,
  depth: number,
): number {
  const visible = visibleChildren(children, ctx.viewport);
  if (visible.length === 0) {
    return 0;
  }

  const widths = distributeRowWidths(visible, area.width, gap, ctx.viewport);
  const heights = visible.map((child, index) =>
    isLayoutNode(child)
      ? measureLayoutNode(child, widths[index] ?? area.width, ctx.viewport)
      : measureElement(child, widths[index] ?? area.width, ctx.viewport),
  );
  const rowHeight = Math.max(...heights);

  let cursor = area.x;
  visible.forEach((child, index) => {
    const width = widths[index] ?? area.width;
    const height = heights[index] ?? rowHeight;
    const y = area.y + alignOffset(align, rowHeight, height);

    if (isLayoutNode(child)) {
      layoutLayoutNode(ctx, child, { x: cursor, y, width, height: rowHeight }, parentId, depth);
    } else {
      placeElement(
        ctx,
        child,
        { x: cursor, y, width, height },
        parentId,
        depth,
      );
    }
    cursor += width + gap;
  });

  return rowHeight;
}

function layoutLayoutNode(
  ctx: LayoutContext,
  node: LayoutNode,
  area: Rect,
  parentId: string,
  depth: number,
): number {
  const padding = node.padding ?? 0;
  const gap = node.gap ?? DEFAULTS.gap;
  const align = node.align ?? "stretch";
  const inner: Rect = {
    x: area.x + padding,
    y: area.y + padding,
    width: Math.max(0, area.width - padding * 2),
    height: 0,
  };

  const contentHeight =
    node.type === "row"
      ? layoutChildrenRow(ctx, node.children, inner, gap, align, parentId, depth)
      : layoutChildrenColumn(ctx, node.children, inner, gap, align, parentId, depth);

  return padding * 2 + contentHeight;
}

function placeElement(
  ctx: LayoutContext,
  element: WireframeElement,
  rect: Rect,
  parentId: string,
  depth: number,
): void {
  ctx.elements.push({
    semanticId: element.id,
    type: element.type,
    screenId: ctx.screen.id,
    parentId,
    depth,
    rect,
    element,
    text: getElementText(element),
    ...(element.type === "table" ? { rows: element.rows ?? 3 } : {}),
  });

  if (!hasChildren(element)) {
    return;
  }

  const padding =
    element.padding ??
    (element.type === "card" ? DEFAULTS.cardPadding : DEFAULTS.padding);
  const title = elementTitle(element);
  const titleHeight = title
    ? fontSizeOf(element) * DEFAULTS.textLineHeight + DEFAULTS.cardGap
    : 0;

  layoutChildrenColumn(
    ctx,
    element.children,
    {
      x: rect.x + padding,
      y: rect.y + padding + titleHeight,
      width: Math.max(0, rect.width - padding * 2),
      height: 0,
    },
    element.gap ?? DEFAULTS.cardGap,
    element.align ?? "stretch",
    element.id,
    depth + 1,
  );
}

/** Lays out one screen into absolutely positioned elements. */
export function layoutScreen(
  screen: Screen,
  origin: { x: number; y: number } = { x: 0, y: 0 },
): LaidOutScreen {
  const frame: Rect = {
    x: origin.x,
    y: origin.y,
    width: screen.viewport.width,
    height: screen.viewport.height,
  };

  const ctx: LayoutContext = {
    screen,
    viewport: screen.viewport,
    elements: [
      {
        semanticId: screen.id,
        type: "frame",
        screenId: screen.id,
        parentId: null,
        depth: 0,
        rect: frame,
        element: {
          type: "frame",
          id: screen.id,
          title: screen.title,
          children: screen.layout.children,
        },
        text: screen.title,
      },
    ],
  };

  layoutLayoutNode(
    ctx,
    screen.layout,
    { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
    screen.id,
    1,
  );

  return { screen, frame, elements: ctx.elements };
}

/** Lays out every screen of a document side by side on one canvas. */
export function layoutDocument(
  document: WireframeDocument,
  options: LayoutDocumentOptions = {},
): LaidOutScreen[] {
  const originX = options.originX ?? 80;
  const originY = options.originY ?? 80;
  const gap = options.screenGap ?? 120;

  let cursorX = originX;
  return document.screens.map((screen) => {
    const laidOut = layoutScreen(screen, { x: cursorX, y: originY });
    cursorX += screen.viewport.width + gap;
    return laidOut;
  });
}
