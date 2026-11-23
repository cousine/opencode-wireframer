import { z } from "zod";

export const SCHEMA_VERSION = 1;

/* ------------------------------------------------------------------------- */
/* Shared value types                                                         */
/* ------------------------------------------------------------------------- */

export type Align = "start" | "center" | "end" | "stretch";

export interface Typography {
  fontSize?: number;
  fontWeight?: 400 | 500 | 600 | 700;
  align?: "left" | "center" | "right";
  /** Optional text colour; defaults to the wireframe ink palette. */
  color?: string;
}

/**
 * Responsive behaviour for narrow viewports. Variants are expressed on the
 * element so a single semantic tree can adapt to the screen it is rendered on.
 */
export interface Responsive {
  /** Hide the element when the viewport is narrower than this value. */
  hideBelow?: number;
  /** Force the element to fill the available width below this viewport width. */
  fullWidthBelow?: number;
}

export interface ResponsiveTokens {
  /** Base spacing unit in CSS pixels. */
  spacingUnit?: number;
  colors?: Record<string, string>;
  typography?: {
    fontFamily?: string;
    sizes?: Record<string, number>;
  };
}

export interface Viewport {
  width: number;
  height: number;
  device?: "desktop" | "tablet" | "mobile";
}

export interface ElementBase {
  id: string;
  width?: number;
  height?: number;
  padding?: number;
  gap?: number;
  align?: Align;
  background?: string;
  border?: string;
  typography?: Typography;
  responsive?: Responsive;
  hidden?: boolean;
}

/* ------------------------------------------------------------------------- */
/* Wireframe primitives                                                       */
/* ------------------------------------------------------------------------- */

export interface HeaderElement extends ElementBase {
  type: "header";
  title: string;
  level?: 1 | 2 | 3;
}

export interface TextElement extends ElementBase {
  type: "text";
  text: string;
  muted?: boolean;
}

export interface ButtonElement extends ElementBase {
  type: "button";
  label: string;
  variant?: "primary" | "secondary" | "ghost";
}

export interface InputElement extends ElementBase {
  type: "input";
  label?: string;
  placeholder?: string;
}

export interface SelectElement extends ElementBase {
  type: "select";
  label?: string;
  placeholder?: string;
  options?: string[];
  /** The dropdown filters its options as the user types. */
  searchable?: boolean;
}

export interface TooltipElement extends ElementBase {
  type: "tooltip";
  text: string;
}

export interface CheckboxElement extends ElementBase {
  type: "checkbox";
  label: string;
  checked?: boolean;
}

export interface TableElement extends ElementBase {
  type: "table";
  columns: string[];
  rows?: number;
}

export interface FrameElement extends ElementBase {
  type: "frame";
  title?: string;
  children: LayoutChild[];
}

export interface ContainerElement extends ElementBase {
  type: "container";
  label?: string;
  children: LayoutChild[];
}

export interface CardElement extends ElementBase {
  type: "card";
  title?: string;
  children: LayoutChild[];
}

export interface NavigationElement extends ElementBase {
  type: "navigation";
  items: string[];
  orientation?: "horizontal" | "vertical";
}

export interface ImageElement extends ElementBase {
  type: "image";
  alt?: string;
}

export interface AvatarElement extends ElementBase {
  type: "avatar";
  initials?: string;
}

export interface DividerElement extends ElementBase {
  type: "divider";
}

export interface IconElement extends ElementBase {
  type: "icon";
  name?: string;
}

export type WireframeElement =
  | FrameElement
  | ContainerElement
  | HeaderElement
  | TextElement
  | ButtonElement
  | InputElement
  | SelectElement
  | TooltipElement
  | CheckboxElement
  | TableElement
  | CardElement
  | NavigationElement
  | ImageElement
  | AvatarElement
  | DividerElement
  | IconElement;

export type WireframeElementType = WireframeElement["type"];

export interface LayoutNode {
  type: "column" | "row";
  id?: string;
  gap?: number;
  padding?: number;
  align?: Align;
  children: LayoutChild[];
}

export type LayoutChild = WireframeElement | LayoutNode;

export interface Screen {
  id: string;
  title: string;
  viewport: Viewport;
  layout: LayoutNode;
  notes?: string;
}

export interface WireframeDocument {
  schemaVersion: 1;
  id: string;
  title: string;
  description?: string;
  designTokens?: ResponsiveTokens;
  screens: Screen[];
  metadata?: Record<string, unknown>;
}

/* ------------------------------------------------------------------------- */
/* Schemas                                                                    */
/* ------------------------------------------------------------------------- */

export const ElementIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    "must be a stable id using letters, digits, dot, underscore or dash",
  );

const SpacingSchema = z.number().int().min(0).max(400);
const SizeSchema = z.number().positive().max(10_000);
const FontSizeSchema = z.number().min(8).max(96);
const ColorSchema = z.string().trim().min(1).max(64);

const AlignSchema = z.enum(["start", "center", "end", "stretch"]);

const TypographySchema: z.ZodType<Typography> = z.object({
  fontSize: FontSizeSchema.optional(),
  fontWeight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]).optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  color: ColorSchema.optional(),
});

const ResponsiveSchema: z.ZodType<Responsive> = z.object({
  hideBelow: SizeSchema.optional(),
  fullWidthBelow: SizeSchema.optional(),
});

const ResponsiveTokensSchema: z.ZodType<ResponsiveTokens> = z.object({
  spacingUnit: SizeSchema.optional(),
  colors: z.record(z.string(), ColorSchema).optional(),
  typography: z
    .object({
      fontFamily: z.string().max(120).optional(),
      sizes: z.record(z.string(), FontSizeSchema).optional(),
    })
    .optional(),
});

export const ViewportSchema: z.ZodType<Viewport> = z.object({
  width: SizeSchema,
  height: SizeSchema,
  device: z.enum(["desktop", "tablet", "mobile"]).optional(),
});

const elementBaseShape = {
  id: ElementIdSchema,
  width: SizeSchema.optional(),
  height: SizeSchema.optional(),
  padding: SpacingSchema.optional(),
  gap: SpacingSchema.optional(),
  align: AlignSchema.optional(),
  background: ColorSchema.optional(),
  border: ColorSchema.optional(),
  typography: TypographySchema.optional(),
  responsive: ResponsiveSchema.optional(),
  hidden: z.boolean().optional(),
};

const childrenSchema = z.array(z.lazy(() => LayoutChildSchema)).min(1);
const optionalChildrenSchema = z.array(z.lazy(() => LayoutChildSchema));

const FrameSchema = z.object({
  ...elementBaseShape,
  type: z.literal("frame"),
  title: z.string().max(200).optional(),
  children: childrenSchema,
});

const ContainerSchema = z.object({
  ...elementBaseShape,
  type: z.literal("container"),
  label: z.string().max(200).optional(),
  children: childrenSchema,
});

const HeaderSchema = z.object({
  ...elementBaseShape,
  type: z.literal("header"),
  title: z.string().min(1).max(200),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
});

const TextSchema = z.object({
  ...elementBaseShape,
  type: z.literal("text"),
  text: z.string().min(1).max(2000),
  muted: z.boolean().optional(),
});

const ButtonSchema = z.object({
  ...elementBaseShape,
  type: z.literal("button"),
  label: z.string().min(1).max(120),
  variant: z.enum(["primary", "secondary", "ghost"]).optional(),
});

const InputSchema = z.object({
  ...elementBaseShape,
  type: z.literal("input"),
  label: z.string().max(200).optional(),
  placeholder: z.string().max(200).optional(),
});

const SelectSchema = z.object({
  ...elementBaseShape,
  type: z.literal("select"),
  label: z.string().max(200).optional(),
  placeholder: z.string().max(200).optional(),
  options: z.array(z.string().max(120)).max(50).optional(),
  searchable: z.boolean().optional(),
});

const TooltipSchema = z.object({
  ...elementBaseShape,
  type: z.literal("tooltip"),
  text: z.string().min(1).max(200),
});

const CheckboxSchema = z.object({
  ...elementBaseShape,
  type: z.literal("checkbox"),
  label: z.string().min(1).max(200),
  checked: z.boolean().optional(),
});

const TableSchema = z.object({
  ...elementBaseShape,
  type: z.literal("table"),
  columns: z.array(z.string().min(1).max(120)).min(1).max(12),
  rows: z.number().int().min(0).max(50).optional(),
});

const CardSchema = z.object({
  ...elementBaseShape,
  type: z.literal("card"),
  title: z.string().max(200).optional(),
  children: optionalChildrenSchema,
});

const NavigationSchema = z.object({
  ...elementBaseShape,
  type: z.literal("navigation"),
  items: z.array(z.string().min(1).max(120)).min(1).max(20),
  orientation: z.enum(["horizontal", "vertical"]).optional(),
});

const ImageSchema = z.object({
  ...elementBaseShape,
  type: z.literal("image"),
  alt: z.string().max(200).optional(),
});

const AvatarSchema = z.object({
  ...elementBaseShape,
  type: z.literal("avatar"),
  initials: z.string().max(4).optional(),
});

const DividerSchema = z.object({
  ...elementBaseShape,
  type: z.literal("divider"),
});

const IconSchema = z.object({
  ...elementBaseShape,
  type: z.literal("icon"),
  name: z.string().max(120).optional(),
});

export const WireframeElementSchema: z.ZodType<WireframeElement> = z.lazy(() =>
  z.discriminatedUnion("type", [
    FrameSchema,
    ContainerSchema,
    HeaderSchema,
    TextSchema,
    ButtonSchema,
    InputSchema,
    SelectSchema,
    TooltipSchema,
    CheckboxSchema,
    TableSchema,
    CardSchema,
    NavigationSchema,
    ImageSchema,
    AvatarSchema,
    DividerSchema,
    IconSchema,
  ]) as unknown as z.ZodType<WireframeElement>,
);

export const LayoutNodeSchema: z.ZodType<LayoutNode> = z.lazy(() =>
  z.object({
    type: z.enum(["column", "row"]),
    id: ElementIdSchema.optional(),
    gap: SpacingSchema.optional(),
    padding: SpacingSchema.optional(),
    align: AlignSchema.optional(),
    children: z.array(z.lazy(() => LayoutChildSchema)).min(1),
  }),
);

export const LayoutChildSchema: z.ZodType<LayoutChild> = z.lazy(() =>
  z.union([WireframeElementSchema, LayoutNodeSchema]),
);

export const ScreenSchema: z.ZodType<Screen> = z.object({
  id: ElementIdSchema,
  title: z.string().min(1).max(200),
  viewport: ViewportSchema,
  layout: LayoutNodeSchema,
  notes: z.string().max(2000).optional(),
});

export const WireframeDocumentSchema: z.ZodType<WireframeDocument> = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: ElementIdSchema,
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    designTokens: ResponsiveTokensSchema.optional(),
    screens: z.array(ScreenSchema).min(1).max(20),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((document, ctx) => {
    const seen = new Map<string, string>();

    const register = (id: string, where: string) => {
      const existing = seen.get(id);
      if (existing) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate stable id "${id}" (already used by ${existing}, now by ${where})`,
        });
        return;
      }
      seen.set(id, where);
    };

    document.screens.forEach((screen, screenIndex) => {
      register(screen.id, `screen ${screenIndex}`);
      collectLayoutIds(screen.layout).forEach((id) =>
        register(id, `screen "${screen.id}"`),
      );
    });
  });

export function parseWireframeDocument(input: unknown): WireframeDocument {
  return WireframeDocumentSchema.parse(input);
}

export function safeParseWireframeDocument(input: unknown) {
  return WireframeDocumentSchema.safeParse(input);
}

export function serializeWireframeDocument(
  document: WireframeDocument,
): string {
  return JSON.stringify(WireframeDocumentSchema.parse(document), null, 2);
}

/** Collects every stable id in a layout tree, depth first. */
export function collectLayoutIds(node: LayoutNode | LayoutChild): string[] {
  if (isLayoutNode(node)) {
    return [
      ...(node.id ? [node.id] : []),
      ...node.children.flatMap((child) => collectLayoutIds(child)),
    ];
  }
  return [node.id, ...(hasChildren(node) ? node.children.flatMap((child) => collectLayoutIds(child)) : [])];
}

export function isLayoutNode(
  node: LayoutNode | WireframeElement,
): node is LayoutNode {
  return node.type === "column" || node.type === "row";
}

export function hasChildren(
  element: WireframeElement,
): element is FrameElement | ContainerElement | CardElement {
  return (
    element.type === "frame" ||
    element.type === "container" ||
    element.type === "card"
  );
}

/** Human-readable text the board should show for a primitive. */
export function getElementText(element: WireframeElement): string {
  switch (element.type) {
    case "header":
      return element.title;
    case "text":
      return element.text;
    case "button":
      return element.label;
    case "input":
      return element.label ?? element.placeholder ?? "Input";
    case "select":
      return element.label ?? element.placeholder ?? "Select";
    case "tooltip":
      return element.text;
    case "checkbox":
      return element.label;
    case "table":
      return "";
    case "navigation":
      return element.items.join("  ·  ");
    case "image":
      return element.alt ?? "Image";
    case "avatar":
      return element.initials ?? "AB";
    case "icon":
      return element.name ?? "Icon";
    case "divider":
      return "";
    case "container":
      return element.label ?? "";
    case "card":
      return element.title ?? "";
    case "frame":
      return element.title ?? "";
  }
}
