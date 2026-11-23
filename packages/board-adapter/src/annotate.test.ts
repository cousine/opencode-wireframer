import { describe, expect, it } from "vitest";
import {
  addAnnotation,
  addReply,
  createAnnotationDocument,
  resolveAnnotation,
  type Annotation,
  type AddAnnotationInput,
} from "@wireframer/annotation-engine";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  extractAnnotations,
  extractAnnotationsWithGeometry,
  getAnnotationRef,
  getSemanticRef,
  indexBySemanticId,
  renderAnnotations,
  renderWireframeDocument,
  replaceBoardAnnotations,
  wrapText,
} from "./index";

const now = () => new Date("2026-11-20T10:00:00.000Z");
const document = createSettingsApiKeysDocument();

function annotationDocument(inputs: AddAnnotationInput[]) {
  let annotations = createAnnotationDocument({
    artifactId: document.id,
    revisionId: "rev-001",
  });
  for (const input of inputs) {
    annotations = addAnnotation(annotations, input, { now });
  }
  return annotations;
}

const pinInput: AddAnnotationInput = {
  kind: "pin",
  target: { screenId: "api-keys", wireframeElementId: "create-key" },
  rect: { x: 132, y: 296, width: 24, height: 24 },
  body: "The button should say Add key and use sentence case.",
};

const areaInput: AddAnnotationInput = {
  kind: "area",
  target: { screenId: "api-keys-mobile" },
  rect: { x: 1500, y: 400, width: 350, height: 120 },
  body: "Add an empty state for when there are no keys.",
};

describe("annotation rendering", () => {
  it("renders a pin as badge, number and wrapped comment", () => {
    const annotations = annotationDocument([pinInput]);
    const { elements } = renderAnnotations(annotations.annotations);

    expect(elements.map((element) => element.type)).toEqual([
      "ellipse",
      "text",
      "rectangle",
      "rectangle",
      "text",
    ]);
    expect(elements.map((element) => element.id)).toEqual([
      "wf-annotation-ann-001--badge",
      "wf-annotation-ann-001--number",
      "wf-annotation-ann-001--body-background",
      "wf-annotation-ann-001--body-text-frame",
      "wf-annotation-ann-001--body",
    ]);
    expect(new Set(elements.flatMap((element) => element.groupIds))).toEqual(
      new Set(["wf-group-annotation-ann-001"]),
    );

    const number = elements[1];
    expect(number && "text" in number ? number.text : undefined).toBe("1");

    const badge = elements[0]!;
    expect(number!.x + number!.width / 2).toBeCloseTo(
      badge.x + badge.width / 2,
      3,
    );
    expect(number!.y + number!.height / 2).toBeCloseTo(
      badge.y + badge.height / 2,
      3,
    );
    expect(number!.width).toBeLessThan(badge.width);

    const body = elements[4];
    const bodyText = body && "text" in body ? body.text : "";
    expect(bodyText).toContain("\n");
    expect(bodyText.replaceAll("\n", " ")).toBe(pinInput.body);

    for (const element of elements) {
      const ref = getAnnotationRef(element);
      expect(ref?.annotationId).toBe("ann-001");
      expect(ref?.screenId).toBe("api-keys");
      expect(ref?.status).toBe("open");
      expect(ref?.annotation.body).toBe(pinInput.body);
      expect(getSemanticRef(element)).toBeUndefined();
    }
  });

  it("renders an area as a dashed outline around the badge", () => {
    const annotations = annotationDocument([areaInput]);
    const { elements } = renderAnnotations(annotations.annotations);

    expect(elements.map((element) => element.type)).toEqual([
      "rectangle",
      "ellipse",
      "text",
      "rectangle",
      "rectangle",
      "text",
    ]);
    const area = elements[0]!;
    expect(area.width).toBe(350);
    expect(area.height).toBe(120);
    expect(area.strokeStyle).toBe("dashed");
    expect(area.backgroundColor).toBe("transparent");
    expect(elements[1]?.x).toBe(1500);
    expect(elements[1]?.y).toBe(400);
    expect(elements[3]?.backgroundColor).toBe("#ffffff");
  });

  it("shows a thread reply count in the annotation body", () => {
    const annotations = annotationDocument([pinInput]);
    const withReply = addReply(annotations, "ann-001", {
      body: "Answered.",
      source: "agent",
      author: "agent",
    });
    const { elements } = renderAnnotations(withReply.annotations);
    const body = elements.find((element) => element.id.endsWith("--body"))!;
    const text = body.type === "text" ? body.text : "";
    expect(text).toContain("↳ 1 reply");
  });

  it("marks resolved annotations with muted colours", () => {
    const annotations = annotationDocument([pinInput]);
    const resolved = resolveAnnotation(annotations, "ann-001", { now });
    const { elements } = renderAnnotations(resolved.annotations);

    const marker = elements.find((element) =>
      element.id.endsWith("--badge"),
    )!;
    expect(marker.strokeColor).toBe("#9ca3af");
    expect(marker.backgroundColor).toBe("#f3f4f6");
    expect(getAnnotationRef(marker)?.status).toBe("resolved");

    const body = elements.find((element) => element.id.endsWith("--body"))!;
    expect(body.strokeColor).toBe("#111827");
  });

  it("renders agent feedback with a distinct blue marker", () => {
    const annotations = annotationDocument([
      { ...pinInput, source: "agent", author: "agent" },
    ]);
    const { elements } = renderAnnotations(annotations.annotations);

    const marker = elements.find((element) =>
      element.id.endsWith("--badge"),
    )!;
    expect(marker.strokeColor).toBe("#2563eb");
    expect(marker.backgroundColor).toBe("#dbeafe");
    expect(getAnnotationRef(marker)?.annotation.source).toBe("agent");
  });

  it("numbers annotations in the given order", () => {
    const annotations = annotationDocument([pinInput, areaInput]);
    const { elements } = renderAnnotations(
      [...annotations.annotations].reverse(),
    );
    const numbers = elements
      .filter((element) => element.id.endsWith("--number"))
      .map((element) => (element.type === "text" ? element.text : ""));

    expect(numbers).toEqual(["1", "2"]);
  });

  it("replaces annotations without touching wireframe objects", () => {
    const board = renderWireframeDocument({
      document,
      artifactId: document.id,
      revisionId: "rev-001",
    });
    const annotations = annotationDocument([pinInput, areaInput]);

    const withAnnotations = replaceBoardAnnotations(
      board.elements,
      annotations.annotations,
    );
    expect(withAnnotations.length).toBeGreaterThan(board.elements.length);

    const mapping = indexBySemanticId(withAnnotations);
    for (const [semanticId, objects] of indexBySemanticId(board.elements)) {
      expect(mapping.get(semanticId)?.map((object) => object.id)).toEqual(
        objects.map((object) => object.id),
      );
    }

    const extracted = extractAnnotations(withAnnotations);
    expect(extracted.map((annotation) => annotation.id)).toEqual([
      "ann-001",
      "ann-002",
    ]);

    const withoutAnnotations = replaceBoardAnnotations(withAnnotations, []);
    expect(withoutAnnotations).toHaveLength(board.elements.length);
    expect(extractAnnotations(withoutAnnotations)).toEqual([]);
  });

  it("extracts annotations idempotently from a serialized-sounding board", () => {
    const annotations = annotationDocument([pinInput]);
    const { elements } = renderAnnotations(annotations.annotations);
    const duplicated = [...elements, ...elements];

    expect(extractAnnotations(duplicated)).toHaveLength(1);
    expect(extractAnnotations(elements)[0]).toMatchObject({
      id: "ann-001",
      kind: "pin",
      status: "open",
    } satisfies Partial<Annotation>);
  });

  it("reads the moved marker and area geometry back from the board", () => {
    const annotations = annotationDocument([pinInput, areaInput]);
    const { elements } = renderAnnotations(annotations.annotations);

    const moved = elements.map((element) => {
      if (element.id === "wf-annotation-ann-001--badge") {
        return { ...element, x: 500, y: 520 };
      }
      if (element.id === "wf-annotation-ann-002--area") {
        return { ...element, x: 1400, y: 300, width: 200, height: 90 };
      }
      return element;
    });

    const extracted = extractAnnotationsWithGeometry(moved);
    expect(extracted[0]?.rect).toEqual({
      x: 500,
      y: 520,
      width: 24,
      height: 24,
    });
    expect(extracted[1]?.rect).toEqual({
      x: 1400,
      y: 300,
      width: 200,
      height: 90,
    });
  });

  it("wraps text on word boundaries and keeps explicit newlines", () => {
    expect(wrapText("one two three four five", 9)).toBe(
      "one two\nthree\nfour five",
    );
    expect(wrapText("first line\nsecond line", 40)).toBe(
      "first line\nsecond line",
    );
    expect(wrapText("   ", 10)).toBe("");
  });
});
