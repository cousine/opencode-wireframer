import {
  hasChildren,
  isLayoutNode,
  type LayoutChild,
  type WireframeDocument,
  type WireframeElement,
} from "@wireframer/shared";
import {
  agentThreadsWithReviewerReplies,
  annotationStats,
  openAnnotations,
  reviewerAnnotations,
  targetElementIds,
  type Annotation,
  type AnnotationDocument,
} from "./annotations";

export interface FormatAnnotationsOptions {
  /** Resolves element types and screen titles for a readable prompt. */
  document?: WireframeDocument;
  /** Include annotations already marked resolved. Defaults to false. */
  includeResolved?: boolean;
}

/**
 * Turns review annotations into the prompt fragment used for the revise step.
 *
 * The output is deterministic for a given annotation set: annotations are
 * ordered by id and grouped by screen, so asking twice produces the same
 * instructions and does not churn the agent's context.
 */
export function formatAnnotationsForPrompt(
  annotationDocument: AnnotationDocument,
  options: FormatAnnotationsOptions = {},
): string {
  const annotations = [
    ...(options.includeResolved
      ? reviewerAnnotations(annotationDocument)
      : openAnnotations(annotationDocument, { source: "reviewer" })),
    // Agent feedback is normally reviewer-only context, but a human reply is
    // review input and must reach the agent.
    ...agentThreadsWithReviewerReplies(annotationDocument),
  ]
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));

  const stats = annotationStats(annotationDocument, { source: "reviewer" });
  const header = `## Wireframe review — ${annotationDocument.artifactId} @ ${annotationDocument.revisionId}`;
  const approved = formatApprovedSuggestions(annotationDocument);

  if (annotations.length === 0) {
    return [
      header,
      "",
      `No ${options.includeResolved ? "" : "open "}annotations to address.`,
      ...(approved ? ["", approved] : []),
    ].join("\n");
  }

  const elementTypes = indexElementTypes(options.document);
  const screenTitles = indexScreenTitles(options.document);
  const groups = groupByScreen(annotations, options.document);

  const lines: string[] = [
    header,
    "",
    `${annotations.length} annotation${annotations.length === 1 ? "" : "s"} to address.`,
  ];
  if (!options.includeResolved && stats.resolved > 0) {
    lines.push(
      `${stats.resolved} resolved annotation${stats.resolved === 1 ? "" : "s"} omitted.`,
    );
  }
  lines.push("");

  for (const [screenId, screenAnnotations] of groups) {
    const title = screenTitles.get(screenId);
    lines.push(
      `### Screen ${title ? `"${title}" ` : ""}(\`${screenId}\`)`,
      "",
    );
    screenAnnotations.forEach((annotation, index) => {
      lines.push(
        `${index + 1}. ${describeAnnotation(annotation, elementTypes)}`,
        ...annotation.body.split("\n").map((line) => `   ${line}`),
        ...(annotation.replies ?? []).flatMap((reply) => [
          `   ↳ ${reply.author ?? reply.source ?? "reviewer"}:`,
          ...reply.body.split("\n").map((line) => `     ${line}`),
        ]),
        "",
      );
    });
  }

  if (approved) {
    lines.push("", approved);
  }

  return lines.join("\n").trimEnd();
}

/** Markdown section listing suggestions the reviewer approved for implementation. */
export function formatApprovedSuggestions(
  annotationDocument: AnnotationDocument,
): string {
  const suggestions = annotationDocument.annotations.filter(
    (annotation) => annotation.suggestion?.approved,
  );
  if (suggestions.length === 0) {
    return "";
  }

  const lines = [
    "## Approved suggestions to implement",
    "",
  ];
  for (const annotation of suggestions) {
    const elementIds = targetElementIds(annotation.target);
    const target =
      elementIds.length > 0
        ? elementIds.map((id) => `\`${id}\``).join(", ")
        : `screen \`${annotation.target.screenId}\``;
    lines.push(
      `- ${annotation.id} · on ${target}: ${annotation.body}`,
      ...(annotation.suggestion?.selectedOption
        ? [`  Selected option: ${annotation.suggestion.selectedOption}`]
        : []),
      ...(annotation.suggestion?.approvedBy
        ? [`  Approved by ${annotation.suggestion.approvedBy}`]
        : []),
    );
  }
  return lines.join("\n");
}

function describeAnnotation(
  annotation: Annotation,
  elementTypes: Map<string, WireframeElement["type"]>,
): string {
  const parts: string[] = [`\`${annotation.id}\``, annotation.kind];

  if (annotation.kind === "area") {
    parts.push(
      `${annotation.rect.width}×${annotation.rect.height} at (${round(annotation.rect.x)}, ${round(annotation.rect.y)})`,
    );
  } else {
    parts.push(`at (${round(annotation.rect.x)}, ${round(annotation.rect.y)})`);
  }

  const elementIds = targetElementIds(annotation.target);
  if (elementIds.length === 1) {
    const elementId = elementIds[0]!;
    const type = elementTypes.get(elementId);
    parts.push(`on element \`${elementId}\`${type ? ` (${type})` : ""}`);
  } else if (elementIds.length > 1) {
    const described = elementIds.map((elementId) => {
      const type = elementTypes.get(elementId);
      return `\`${elementId}\`${type ? ` (${type})` : ""}`;
    });
    parts.push(`on elements ${described.join(", ")}`);
  } else {
    parts.push("on the screen");
  }

  if (annotation.status === "resolved") {
    parts.push("— resolved");
  }

  return parts.join(" · ");
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function groupByScreen(
  annotations: readonly Annotation[],
  document: WireframeDocument | undefined,
): Array<[string, Annotation[]]> {
  const groups = new Map<string, Annotation[]>();
  for (const annotation of annotations) {
    const bucket = groups.get(annotation.target.screenId);
    if (bucket) {
      bucket.push(annotation);
    } else {
      groups.set(annotation.target.screenId, [annotation]);
    }
  }

  const order = document?.screens.map((screen) => screen.id) ?? [];
  return [...groups.entries()].sort(([a], [b]) => {
    const indexA = order.indexOf(a);
    const indexB = order.indexOf(b);
    if (indexA === -1 && indexB === -1) return a.localeCompare(b);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

function indexElementTypes(
  document: WireframeDocument | undefined,
): Map<string, WireframeElement["type"]> {
  const types = new Map<string, WireframeElement["type"]>();
  for (const screen of document?.screens ?? []) {
    walk(screen.layout.children, (element) => {
      types.set(element.id, element.type);
    });
  }
  return types;
}

function indexScreenTitles(
  document: WireframeDocument | undefined,
): Map<string, string> {
  return new Map((document?.screens ?? []).map((screen) => [screen.id, screen.title]));
}

function walk(
  children: readonly LayoutChild[],
  visit: (element: WireframeElement) => void,
): void {
  for (const child of children) {
    if (isLayoutNode(child)) {
      walk(child.children, visit);
      continue;
    }
    visit(child);
    if (hasChildren(child)) {
      walk(child.children, visit);
    }
  }
}
