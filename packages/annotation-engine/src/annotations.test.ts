import { describe, expect, it } from "vitest";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  addAnnotation,
  addReply,
  agentFeedback,
  approveSuggestion,
  annotationSource,
  annotationStats,
  hasApprovedSuggestion,
  hasReviewerReply,
  createAnnotationDocument,
  formatAnnotationsForPrompt,
  formatApprovedSuggestions,
  nextAnnotationId,
  openAnnotations,
  parseAnnotationDocument,
  removeAnnotation,
  reopenAnnotation,
  targetElementIds,
  resolveAnnotation,
  updateAnnotationBody,
  updateAnnotationRects,
  type AddAnnotationInput,
} from "./index";

const now = () => new Date("2026-11-20T10:00:00.000Z");
const document = createSettingsApiKeysDocument();

function withAnnotations(...inputs: AddAnnotationInput[]) {
  let annotations = createAnnotationDocument({
    artifactId: document.id,
    revisionId: "rev-001",
  });
  for (const input of inputs) {
    annotations = addAnnotation(annotations, input, { now });
  }
  return annotations;
}

const buttonAnnotation: AddAnnotationInput = {
  kind: "pin",
  target: { screenId: "api-keys", wireframeElementId: "create-key" },
  rect: { x: 132, y: 296, width: 24, height: 24 },
  body: 'The button should say "Add key" instead of "Create API Key".',
};

const mobileAnnotation: AddAnnotationInput = {
  kind: "area",
  target: { screenId: "api-keys-mobile" },
  rect: { x: 1500, y: 400, width: 350, height: 120 },
  body: "Add an empty state for when there are no keys.",
};

describe("annotation document", () => {
  it("assigns stable sequential ids", () => {
    const document = withAnnotations(buttonAnnotation, mobileAnnotation);
    expect(document.annotations.map((annotation) => annotation.id)).toEqual([
      "ann-001",
      "ann-002",
    ]);
    expect(document.annotations[0]?.revisionId).toBe("rev-001");
    expect(document.annotations[0]?.status).toBe("open");
    expect(document.annotations[0]?.createdAt).toBe(
      "2026-11-20T10:00:00.000Z",
    );
  });

  it("computes the next id from gaps and high numbers", () => {
    expect(nextAnnotationId([])).toBe("ann-001");

    const base = withAnnotations(buttonAnnotation).annotations[0]!;
    expect(
      nextAnnotationId([
        { ...base, id: "ann-009" },
        { ...base, id: "ann-010" },
      ]),
    ).toBe("ann-011");
  });

  it("resolves and reopens annotations with timestamps", () => {
    const first = withAnnotations(buttonAnnotation, mobileAnnotation);
    const resolved = resolveAnnotation(first, "ann-001", {
      now: () => new Date("2026-11-20T11:00:00.000Z"),
    });

    expect(resolved.annotations[0]?.status).toBe("resolved");
    expect(resolved.annotations[0]?.resolvedAt).toBe(
      "2026-11-20T11:00:00.000Z",
    );
    expect(openAnnotations(resolved).map((annotation) => annotation.id)).toEqual([
      "ann-002",
    ]);
    expect(annotationStats(resolved)).toEqual({
      total: 2,
      open: 1,
      resolved: 1,
    });

    const reopened = reopenAnnotation(resolved, "ann-001", {
      now: () => new Date("2026-11-20T12:00:00.000Z"),
    });
    expect(reopened.annotations[0]?.status).toBe("open");
    expect(reopened.annotations[0]?.resolvedAt).toBeUndefined();
    expect(openAnnotations(reopened)).toHaveLength(2);
  });

  it("adds reviewer and agent replies without changing review counts", () => {
    const start = withAnnotations(buttonAnnotation);
    const agentReply = addReply(
      start,
      "ann-001",
      {
        body: "Updated in rev-006; the destructive style is intentional.",
        author: "agent",
        source: "agent",
      },
      { now },
    );
    const withHuman = addReply(
      agentReply,
      "ann-001",
      { body: "Makes sense — keep it.", author: "Ada" },
      { now },
    );

    expect(withHuman.annotations[0]?.replies).toEqual([
      expect.objectContaining({
        id: "rep-001",
        body: "Updated in rev-006; the destructive style is intentional.",
        author: "agent",
        source: "agent",
      }),
      expect.objectContaining({
        id: "rep-002",
        body: "Makes sense — keep it.",
        author: "Ada",
        source: "reviewer",
      }),
    ]);
    expect(annotationStats(withHuman)).toMatchObject({
      total: 1,
      open: 1,
      resolved: 0,
    });

    const prompt = formatAnnotationsForPrompt(withHuman);
    expect(prompt).toContain("↳ agent:");
    expect(prompt).toContain("Updated in rev-006");
    expect(prompt).toContain("↳ Ada:");
    expect(prompt).toContain("Makes sense");
  });

  it("includes an agent thread after a reviewer reply", () => {
    const agentRoot = withAnnotations({
      kind: "pin",
      target: { screenId: "api-keys", wireframeElementId: "create-key" },
      rect: { x: 132, y: 296, width: 24, height: 24 },
      body: "Should the empty state keep this copy?",
      source: "agent",
      author: "agent",
    });

    expect(formatAnnotationsForPrompt(agentRoot)).not.toContain(
      "Should the empty state keep this copy?",
    );

    const replied = addReply(
      agentRoot,
      "ann-001",
      { body: "Keep it for now.", author: "Ada" },
      { now },
    );
    expect(hasReviewerReply(replied.annotations[0]!)).toBe(true);
    const prompt = formatAnnotationsForPrompt(replied);
    expect(prompt).toContain("Should the empty state keep this copy?");
    expect(prompt).toContain("↳ Ada:");
    expect(prompt).toContain("Keep it for now.");
    expect(prompt).toContain("1 annotation to address.");
  });

  it("approves a suggestion and includes it in the prompt and brief", () => {
    const start = withAnnotations({
      kind: "pin",
      target: { screenId: "api-keys", wireframeElementId: "create-key" },
      rect: { x: 132, y: 296, width: 24, height: 24 },
      body: "Choose how the empty state should look.",
      source: "agent",
      suggestion: {
        options: ["Keep the current copy", "Use a shorter title"],
      },
    });

    expect(formatApprovedSuggestions(start)).toBe("");

    const approved = approveSuggestion(start, "ann-001", {
      approvedBy: "Ada",
      selectedOption: "Use a shorter title",
    });
    expect(hasApprovedSuggestion(approved.annotations[0]!)).toBe(true);
    expect(approved.annotations[0]?.suggestion).toMatchObject({
      approved: true,
      approvedBy: "Ada",
      selectedOption: "Use a shorter title",
    });

    const prompt = formatAnnotationsForPrompt(approved);
    expect(prompt).toContain("Approved suggestions to implement");
    expect(prompt).toContain("Use a shorter title");
    expect(prompt).toContain("Approved by Ada");

    expect(() =>
      approveSuggestion(start, "ann-001", {
        selectedOption: "Not an option",
      }),
    ).toThrow(/not part of suggestion/);
  });

  it("separates agent feedback from reviewer notes", () => {
    const annotations = withAnnotations(buttonAnnotation, {
      kind: "pin",
      target: { screenId: "api-keys", wireframeElementId: "create-key" },
      rect: { x: 132, y: 296, width: 24, height: 24 },
      body: "Should this keep the destructive style?",
      source: "agent",
      author: "agent",
    });

    expect(annotationSource(annotations.annotations[0]!)).toBe("reviewer");
    expect(annotationSource(annotations.annotations[1]!)).toBe("agent");
    expect(agentFeedback(annotations).map((item) => item.id)).toEqual([
      "ann-002",
    ]);
    expect(
      annotationStats(annotations, { source: "reviewer" }),
    ).toMatchObject({ total: 1, open: 1, resolved: 0 });
    expect(
      annotationStats(annotations, { source: "agent" }),
    ).toMatchObject({ total: 1, open: 1, resolved: 0 });

    const prompt = formatAnnotationsForPrompt(annotations);
    expect(prompt).toContain("1 annotation to address.");
    expect(prompt).not.toContain("Should this keep the destructive style?");
  });

  it("supports multi-element targets", () => {
    const annotations = withAnnotations({
      kind: "pin",
      target: {
        screenId: "api-keys",
        wireframeElementIds: ["create-key", "search-keys"],
      },
      rect: { x: 100, y: 200, width: 24, height: 24 },
      body: "These controls belong together.",
    });

    expect(targetElementIds(annotations.annotations[0]!.target)).toEqual([
      "create-key",
      "search-keys",
    ]);

    const prompt = formatAnnotationsForPrompt(annotations, { document });
    expect(prompt).toContain(
      "on elements `create-key` (button), `search-keys` (input)",
    );

    expect(() =>
      addAnnotation(annotations, {
        kind: "pin",
        target: {
          screenId: "api-keys",
          wireframeElementIds: ["create-key", "create-key"],
        },
        rect: { x: 0, y: 0, width: 24, height: 24 },
        body: "Duplicate ids.",
      }),
    ).toThrow();
  });

  it("updates the body and rejects unknown annotation ids", () => {
    const annotations = withAnnotations(buttonAnnotation);
    const updated = updateAnnotationBody(
      annotations,
      "ann-001",
      "  Use sentence case.  ",
      { now },
    );
    expect(updated.annotations[0]?.body).toBe("Use sentence case.");
    expect(updated.annotations[0]?.updatedAt).toBe(
      "2026-11-20T10:00:00.000Z",
    );

    expect(() => resolveAnnotation(annotations, "ann-404")).toThrow(
      /Unknown annotation "ann-404"/,
    );
  });

  it("removes annotations and updates geometry only when it changed", () => {
    const annotations = withAnnotations(buttonAnnotation, mobileAnnotation);

    const removed = removeAnnotation(annotations, "ann-001");
    expect(removed.annotations.map((annotation) => annotation.id)).toEqual([
      "ann-002",
    ]);
    expect(() => removeAnnotation(annotations, "ann-404")).toThrow(
      /Unknown annotation/,
    );

    const moved = updateAnnotationRects(
      annotations,
      {
        "ann-001": { x: 300, y: 400, width: 24, height: 24 },
        "ann-002": mobileAnnotation.rect,
      },
      { now },
    );
    expect(moved.annotations[0]?.rect).toEqual({
      x: 300,
      y: 400,
      width: 24,
      height: 24,
    });
    expect(moved.annotations[0]?.updatedAt).toBe(
      "2026-11-20T10:00:00.000Z",
    );
    expect(moved.annotations[1]?.rect).toEqual(mobileAnnotation.rect);

    expect(updateAnnotationRects(moved, {
      "ann-001": moved.annotations[0]!.rect,
    })).toBe(moved);
  });

  it("rejects invalid bodies, duplicate ids and revision mismatches", () => {
    const empty = withAnnotations();
    expect(() =>
      addAnnotation(empty, { ...buttonAnnotation, body: "   " }, { now }),
    ).toThrow();

    const base = withAnnotations(buttonAnnotation);
    const duplicated = {
      ...base,
      annotations: [
        { ...base.annotations[0]!, id: "ann-001" },
        { ...base.annotations[0]!, id: "ann-001" },
      ],
    };
    expect(() => parseAnnotationDocument(duplicated)).toThrow(
      /duplicate annotation id/,
    );

    expect(() =>
      parseAnnotationDocument({
        ...base,
        revisionId: "rev-002",
      }),
    ).toThrow(/belongs to revision/);
  });
});

describe("annotation prompt", () => {
  it("formats open annotations grouped by screen in document order", () => {
    const annotations = withAnnotations(buttonAnnotation, mobileAnnotation);
    const prompt = formatAnnotationsForPrompt(annotations, { document });

    expect(prompt).toContain("## Wireframe review — settings-api-keys @ rev-001");
    expect(prompt).toContain("2 annotations to address.");
    expect(prompt).toMatch(
      /### Screen "API Keys" \(`api-keys`\)[\s\S]*### Screen "API Keys \(mobile\)" \(`api-keys-mobile`\)/,
    );
    expect(prompt).toContain(
      '1. `ann-001` · pin · at (132, 296) · on element `create-key` (button)',
    );
    expect(prompt).toContain(
      "   The button should say \"Add key\" instead of \"Create API Key\".",
    );
    expect(prompt).toContain(
      "1. `ann-002` · area · 350×120 at (1500, 400) · on the screen",
    );
  });

  it("omits resolved annotations and reports the count", () => {
    const annotations = resolveAnnotation(
      withAnnotations(buttonAnnotation, mobileAnnotation),
      "ann-002",
      { now },
    );
    const prompt = formatAnnotationsForPrompt(annotations, { document });

    expect(prompt).toContain("1 annotation to address.");
    expect(prompt).toContain("1 resolved annotation omitted.");
    expect(prompt).not.toContain("ann-002");
    expect(prompt).not.toContain("API Keys (mobile)");

    const withResolved = formatAnnotationsForPrompt(annotations, {
      document,
      includeResolved: true,
    });
    expect(withResolved).toContain("2 annotations to address.");
    expect(withResolved).toContain("`ann-002` · area");
    expect(withResolved).toContain("— resolved");
  });

  it("is deterministic and handles empty annotation sets", () => {
    const annotations = withAnnotations(buttonAnnotation, mobileAnnotation);
    const first = formatAnnotationsForPrompt(annotations, { document });
    const second = formatAnnotationsForPrompt(
      { ...annotations, annotations: [...annotations.annotations].reverse() },
      { document },
    );
    expect(second).toBe(first);

    const empty = formatAnnotationsForPrompt(
      createAnnotationDocument({ artifactId: "settings-api-keys", revisionId: "rev-001" }),
    );
    expect(empty).toContain("No open annotations to address.");
  });

  it("keeps multi-line bodies readable", () => {
    const annotations = withAnnotations({
      ...buttonAnnotation,
      body: "First line.\nSecond line.",
    });
    const prompt = formatAnnotationsForPrompt(annotations, { document });

    expect(prompt).toContain("   First line.\n   Second line.");
  });
});
