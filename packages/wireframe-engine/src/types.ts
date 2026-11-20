import type {
  Screen,
  Viewport,
  WireframeElement,
  WireframeElementType,
} from "@wireframer/shared";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaidOutElement {
  semanticId: string;
  type: WireframeElementType;
  screenId: string;
  /** Semantic id of the containing frame, container or card. */
  parentId: string | null;
  depth: number;
  rect: Rect;
  element: WireframeElement;
  /** Resolved text the board should render for this element. */
  text: string;
  /** Row count for tables, used by the board adapter. */
  rows?: number;
}

export interface LaidOutScreen {
  screen: Screen;
  frame: Rect;
  elements: LaidOutElement[];
}

export interface LayoutDocumentOptions {
  originX?: number;
  originY?: number;
  screenGap?: number;
}

export interface ViewportContext {
  viewport: Viewport;
}
