import { z } from "zod";

/**
 * Annotations are the user's review notes on a wireframe revision.
 *
 * They are domain objects, not board objects: the web workspace renders them
 * on the canvas, but their text, target and lifecycle live here so they can be
 * persisted, diffed and turned into an agent prompt without Excalidraw.
 */

const ANNOTATION_ID = /^ann-\d{3,}$/;

export const AnnotationIdSchema = z.string().regex(ANNOTATION_ID);
export const AnnotationKindSchema = z.enum(["pin", "area"]);
export const AnnotationStatusSchema = z.enum(["open", "resolved"]);
export const AnnotationSourceSchema = z.enum(["reviewer", "agent"]);
export type AnnotationSource = z.infer<typeof AnnotationSourceSchema>;

const BodySchema = z.string().trim().min(1).max(2000);
const ScreenIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
const ElementIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);

export interface AnnotationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnnotationTarget {
  /** Screen the annotation belongs to. */
  screenId: string;
  /** Single-element target, kept for older documents. */
  wireframeElementId?: string;
  /** Multi-select target; takes precedence when present. */
  wireframeElementIds?: string[];
}

/** Every semantic element a note targets, deduplicated. */
export function targetElementIds(target: AnnotationTarget): string[] {
  const ids = [
    ...(target.wireframeElementIds ?? []),
    ...(target.wireframeElementId ? [target.wireframeElementId] : []),
  ];
  return [...new Set(ids)];
}

export interface AnnotationSuggestion {
  /** Optional choices for the reviewer; empty means approve the edit as proposed. */
  options: string[];
  approved?: boolean;
  approvedAt?: string;
  approvedBy?: string;
  /** The option the reviewer chose, when options were offered. */
  selectedOption?: string;
}

export interface AnnotationReply {
  /** Stable id within the annotation thread, e.g. rep-001. */
  id: string;
  body: string;
  author?: string;
  source?: AnnotationSource;
  createdAt: string;
}

export interface Annotation {
  /** Stable id, independent of revision and of board object ids. */
  id: string;
  kind: "pin" | "area";
  revisionId: string;
  target: AnnotationTarget;
  /** Board coordinates of the marker (pin) or the area top-left corner. */
  rect: AnnotationRect;
  body: string;
  author?: string;
  /**
   * Who wrote the note. Reviewer notes drive the revision prompt and approval;
   * agent notes are feedback on the wireframe and never block the loop.
   * Legacy annotations without a source are reviewer notes.
   */
  source?: AnnotationSource;
  createdAt: string;
  updatedAt?: string;
  status: "open" | "resolved";
  resolvedAt?: string;
  /** Ordered thread replies from the reviewer or the agent. */
  replies?: AnnotationReply[];
  /** Agent-proposed options or edit awaiting reviewer approval. */
  suggestion?: AnnotationSuggestion;
}

export interface AnnotationDocument {
  schemaVersion: 1;
  artifactId: string;
  revisionId: string;
  annotations: Annotation[];
}

export const AnnotationRectSchema: z.ZodType<AnnotationRect> = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().min(0),
  height: z.number().finite().min(0),
});

export const AnnotationTargetSchema: z.ZodType<AnnotationTarget> = z
  .object({
    screenId: ScreenIdSchema,
    wireframeElementId: ElementIdSchema.optional(),
    wireframeElementIds: z
      .array(ElementIdSchema)
      .min(1)
      .max(50)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "element ids must be unique",
      )
      .optional(),
  });

const ReplyIdSchema = z.string().regex(/^rep-\d{3,}$/);

const SuggestionOptionSchema = z.string().trim().min(1).max(200);

export const AnnotationSuggestionSchema: z.ZodType<AnnotationSuggestion> =
  z
    .object({
      options: z.array(SuggestionOptionSchema).max(10),
      approved: z.boolean().optional(),
      approvedAt: z.string().min(1).optional(),
      approvedBy: z.string().trim().min(1).max(120).optional(),
      selectedOption: SuggestionOptionSchema.optional(),
    })
    .superRefine((suggestion, ctx) => {
      if (
        suggestion.selectedOption !== undefined &&
        !suggestion.options.includes(suggestion.selectedOption)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "selectedOption must be one of the suggestion options",
          path: ["selectedOption"],
        });
      }
      if (suggestion.approved && !suggestion.approvedAt) {
        ctx.addIssue({
          code: "custom",
          message: "approved suggestions need approvedAt",
          path: ["approvedAt"],
        });
      }
    });

export const AnnotationReplySchema: z.ZodType<AnnotationReply> = z.object({
  id: ReplyIdSchema,
  body: BodySchema,
  author: z.string().trim().min(1).max(120).optional(),
  source: AnnotationSourceSchema.optional(),
  createdAt: z.string().min(1),
});

export const AnnotationSchema: z.ZodType<Annotation> = z.object({
  id: AnnotationIdSchema,
  kind: AnnotationKindSchema,
  revisionId: z.string().min(1),
  target: AnnotationTargetSchema,
  rect: AnnotationRectSchema,
  body: BodySchema,
  author: z.string().trim().min(1).max(120).optional(),
  source: AnnotationSourceSchema.optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1).optional(),
  status: AnnotationStatusSchema,
  resolvedAt: z.string().min(1).optional(),
  replies: z.array(AnnotationReplySchema).max(100).optional(),
  suggestion: AnnotationSuggestionSchema.optional(),
});

export const AnnotationDocumentSchema: z.ZodType<AnnotationDocument> = z
  .object({
    schemaVersion: z.literal(1),
    artifactId: ElementIdSchema,
    revisionId: z.string().min(1),
    annotations: z.array(AnnotationSchema).max(500),
  })
  .superRefine((document, ctx) => {
    const seen = new Set<string>();
    document.annotations.forEach((annotation, index) => {
      if (seen.has(annotation.id)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate annotation id "${annotation.id}" at index ${index}`,
        });
      }
      seen.add(annotation.id);

      if (annotation.revisionId !== document.revisionId) {
        ctx.addIssue({
          code: "custom",
          message: `annotation "${annotation.id}" belongs to revision "${annotation.revisionId}", not "${document.revisionId}"`,
        });
      }
      if (annotation.status === "resolved" && !annotation.resolvedAt) {
        ctx.addIssue({
          code: "custom",
          message: `resolved annotation "${annotation.id}" is missing resolvedAt`,
        });
      }
      if (annotation.status === "open" && annotation.resolvedAt) {
        ctx.addIssue({
          code: "custom",
          message: `open annotation "${annotation.id}" must not have resolvedAt`,
        });
      }

      const replyIds = new Set<string>();
      for (const reply of annotation.replies ?? []) {
        if (replyIds.has(reply.id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate reply id "${reply.id}" on annotation "${annotation.id}"`,
          });
        }
        replyIds.add(reply.id);
      }
    });
  });

export function parseAnnotationDocument(input: unknown): AnnotationDocument {
  return AnnotationDocumentSchema.parse(input);
}

export function serializeAnnotationDocument(
  document: AnnotationDocument,
): string {
  return JSON.stringify(AnnotationDocumentSchema.parse(document), null, 2);
}

export function createAnnotationDocument(input: {
  artifactId: string;
  revisionId: string;
  annotations?: Annotation[];
}): AnnotationDocument {
  return AnnotationDocumentSchema.parse({
    schemaVersion: 1,
    artifactId: input.artifactId,
    revisionId: input.revisionId,
    annotations: input.annotations ?? [],
  });
}

export function nextAnnotationId(existing: readonly Annotation[]): string {
  const highest = existing.reduce((max, annotation) => {
    const match = /^ann-(\d+)$/.exec(annotation.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `ann-${String(highest + 1).padStart(3, "0")}`;
}

export function nextReplyId(existing: readonly AnnotationReply[]): string {
  const highest = existing.reduce((max, reply) => {
    const match = /^rep-(\d+)$/.exec(reply.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `rep-${String(highest + 1).padStart(3, "0")}`;
}

export interface AddReplyInput {
  body: string;
  author?: string;
  source?: AnnotationSource;
  /** Explicit id for deterministic tests and imports. */
  id?: string;
}

export interface AddAnnotationInput {
  kind: "pin" | "area";
  target: AnnotationTarget;
  rect: AnnotationRect;
  body: string;
  author?: string;
  source?: AnnotationSource;
  suggestion?: AnnotationSuggestion;
  /** Explicit id for deterministic tests and imports. */
  id?: string;
}

export interface AnnotationMutationOptions {
  now?: () => Date;
}

function timestamp(options: AnnotationMutationOptions | undefined): string {
  return (options?.now ?? (() => new Date()))().toISOString();
}

/** Adds an annotation, assigning the next stable id. */
export function addAnnotation(
  document: AnnotationDocument,
  input: AddAnnotationInput,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const createdAt = timestamp(options);
  const annotation: Annotation = {
    id: input.id ?? nextAnnotationId(document.annotations),
    kind: input.kind,
    revisionId: document.revisionId,
    target: input.target,
    rect: input.rect,
    body: input.body.trim(),
    createdAt,
    status: "open",
    source: input.source ?? "reviewer",
    ...(input.author ? { author: input.author } : {}),
    ...(input.suggestion ? { suggestion: input.suggestion } : {}),
  };

  return AnnotationDocumentSchema.parse({
    ...document,
    annotations: [...document.annotations, annotation],
  });
}

export interface ApproveSuggestionInput {
  approvedBy?: string;
  selectedOption?: string;
}

export function approveSuggestion(
  document: AnnotationDocument,
  annotationId: string,
  input: ApproveSuggestionInput = {},
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const approvedAt = timestamp(options);
  return updateAnnotationEntry(document, annotationId, (annotation) => {
    if (!annotation.suggestion) {
      throw new Error(`Annotation "${annotationId}" is not a suggestion`);
    }
    if (
      annotation.suggestion.options.length > 0 &&
      input.selectedOption !== undefined &&
      !annotation.suggestion.options.includes(input.selectedOption)
    ) {
      throw new Error(
        `Option "${input.selectedOption}" is not part of suggestion "${annotationId}"`,
      );
    }
    return {
      ...annotation,
      status: "resolved",
      resolvedAt: approvedAt,
      suggestion: {
        ...annotation.suggestion,
        approved: true,
        approvedAt,
        ...(input.approvedBy ? { approvedBy: input.approvedBy } : {}),
        ...(input.selectedOption
          ? { selectedOption: input.selectedOption }
          : {}),
      },
      updatedAt: approvedAt,
    };
  });
}

export function addReply(
  document: AnnotationDocument,
  annotationId: string,
  input: AddReplyInput,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const createdAt = timestamp(options);
  return updateAnnotationEntry(document, annotationId, (annotation) => {
    const replies = annotation.replies ?? [];
    const reply: AnnotationReply = {
      id: input.id ?? nextReplyId(replies),
      body: input.body.trim(),
      createdAt,
      ...(input.author ? { author: input.author } : {}),
      source: input.source ?? "reviewer",
    };
    return {
      ...annotation,
      replies: [...replies, reply],
    };
  });
}

export function resolveAnnotation(
  document: AnnotationDocument,
  annotationId: string,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const resolvedAt = timestamp(options);
  return updateAnnotationEntry(document, annotationId, (annotation) => ({
    ...annotation,
    status: "resolved",
    resolvedAt,
    updatedAt: resolvedAt,
  }));
}

export function reopenAnnotation(
  document: AnnotationDocument,
  annotationId: string,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const updatedAt = timestamp(options);
  return updateAnnotationEntry(document, annotationId, (annotation) => {
    const { resolvedAt: _resolvedAt, ...rest } = annotation;
    return {
      ...rest,
      status: "open",
      updatedAt,
    };
  });
}

export function updateAnnotationBody(
  document: AnnotationDocument,
  annotationId: string,
  body: string,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const updatedAt = timestamp(options);
  return updateAnnotationEntry(document, annotationId, (annotation) => ({
    ...annotation,
    body: body.trim(),
    updatedAt,
  }));
}

export function removeAnnotation(
  document: AnnotationDocument,
  annotationId: string,
): AnnotationDocument {
  if (!document.annotations.some((annotation) => annotation.id === annotationId)) {
    throw new Error(`Unknown annotation "${annotationId}"`);
  }
  return AnnotationDocumentSchema.parse({
    ...document,
    annotations: document.annotations.filter(
      (annotation) => annotation.id !== annotationId,
    ),
  });
}

/**
 * Applies marker/area geometry from the board after a reviewer moved a note.
 * Unchanged annotations are left untouched, so repeated syncs are no-ops.
 */
export function updateAnnotationRects(
  document: AnnotationDocument,
  rects: ReadonlyMap<string, AnnotationRect> | Record<string, AnnotationRect>,
  options?: AnnotationMutationOptions,
): AnnotationDocument {
  const rectFor = (
    value: ReadonlyMap<string, AnnotationRect> | Record<string, AnnotationRect>,
    id: string,
  ): AnnotationRect | undefined =>
    isReadonlyMap(value) ? value.get(id) : value[id];

  let changed = false;
  const updatedAt = timestamp(options);
  const annotations = document.annotations.map((annotation) => {
    const rect = rectFor(rects, annotation.id);
    if (!rect || sameRect(rect, annotation.rect)) {
      return annotation;
    }
    changed = true;
    return { ...annotation, rect, updatedAt };
  });

  if (!changed) {
    return document;
  }
  return AnnotationDocumentSchema.parse({ ...document, annotations });
}

function isReadonlyMap(
  value: ReadonlyMap<string, AnnotationRect> | Record<string, AnnotationRect>,
): value is ReadonlyMap<string, AnnotationRect> {
  return value instanceof Map;
}

function sameRect(a: AnnotationRect, b: AnnotationRect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.01 &&
    Math.abs(a.y - b.y) < 0.01 &&
    Math.abs(a.width - b.width) < 0.01 &&
    Math.abs(a.height - b.height) < 0.01
  );
}

function updateAnnotationEntry(
  document: AnnotationDocument,
  annotationId: string,
  update: (annotation: Annotation) => Annotation,
): AnnotationDocument {
  if (!document.annotations.some((annotation) => annotation.id === annotationId)) {
    throw new Error(`Unknown annotation "${annotationId}"`);
  }
  return AnnotationDocumentSchema.parse({
    ...document,
    annotations: document.annotations.map((annotation) =>
      annotation.id === annotationId ? update(annotation) : annotation,
    ),
  });
}

export function annotationSource(
  annotation: Annotation,
): AnnotationSource {
  return annotation.source ?? "reviewer";
}

export interface AnnotationFilter {
  source?: AnnotationSource;
}

function filterAnnotations(
  document: AnnotationDocument,
  filter: AnnotationFilter | undefined,
): Annotation[] {
  if (!filter?.source) {
    return document.annotations;
  }
  return document.annotations.filter(
    (annotation) => annotationSource(annotation) === filter.source,
  );
}

export function annotationsBySource(
  document: AnnotationDocument,
  source: AnnotationSource,
): Annotation[] {
  return filterAnnotations(document, { source });
}

export function agentFeedback(document: AnnotationDocument): Annotation[] {
  return annotationsBySource(document, "agent");
}

export function reviewerAnnotations(
  document: AnnotationDocument,
): Annotation[] {
  return annotationsBySource(document, "reviewer");
}

/** True when the thread contains at least one human/reviewer reply. */
export function hasReviewerReply(annotation: Annotation): boolean {
  return (annotation.replies ?? []).some(
    (reply) => (reply.source ?? "reviewer") === "reviewer",
  );
}

/** True when the reviewer approved a suggestion on the revision. */
export function hasApprovedSuggestion(annotation: Annotation): boolean {
  return annotation.suggestion?.approved === true;
}

/** Agent feedback threads that a reviewer has replied to. */
export function agentThreadsWithReviewerReplies(
  document: AnnotationDocument,
): Annotation[] {
  return document.annotations.filter(
    (annotation) =>
      annotationSource(annotation) === "agent" &&
      hasReviewerReply(annotation),
  );
}

export function openAnnotations(
  document: AnnotationDocument,
  filter?: AnnotationFilter,
): Annotation[] {
  return filterAnnotations(document, filter).filter(
    (annotation) => annotation.status === "open",
  );
}

export function annotationStats(
  document: AnnotationDocument,
  filter?: AnnotationFilter,
): {
  total: number;
  open: number;
  resolved: number;
} {
  const annotations = filterAnnotations(document, filter);
  const resolved = annotations.filter(
    (annotation) => annotation.status === "resolved",
  ).length;
  return {
    total: annotations.length,
    open: annotations.length - resolved,
    resolved,
  };
}
