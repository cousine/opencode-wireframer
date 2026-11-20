import { describe, expect, it } from "vitest";
import {
  buildPocScene,
  findBySemanticId,
  getSemanticRef,
  indexBySemanticId,
  restoreBoard,
  serializeBoard,
} from "./index";

describe("Milestone 0 — Excalidraw board proof of concept", () => {
  it("creates a frame containing text, shapes and grouped objects", () => {
    const elements = buildPocScene();

    const frame = elements.find((element) => element.type === "frame");
    expect(frame).toBeDefined();
    expect(frame?.name).toBe("PoC screen");

    // Excalidraw frames do not store children; membership is via `frameId`.
    const children = elements.filter((element) => element.frameId === frame?.id);
    expect(children.length).toBeGreaterThanOrEqual(5);

    const text = elements.find((element) => element.type === "text");
    expect(text && "text" in text ? text.text : undefined).toBe("API Keys");

    const rectangles = elements.filter((element) => element.type === "rectangle");
    expect(rectangles.length).toBeGreaterThanOrEqual(4);

    const grouped = elements.filter((element) => element.groupIds.length > 0);
    expect(grouped.length).toBe(2);
    expect(new Set(grouped.flatMap((element) => element.groupIds))).toEqual(
      new Set(["poc-group-actions"]),
    );
  });

  it("attaches a semantic reference to every board object", () => {
    const elements = buildPocScene();
    for (const element of elements) {
      const ref = getSemanticRef(element);
      expect(ref, `missing semantic ref on ${element.id}`).toBeDefined();
      expect(ref?.screenId).toBe("poc-screen");
      expect(ref?.revisionId).toBe("rev-001");
      expect(["wireframe", "annotation", "reference"]).toContain(ref?.role);
    }
  });

  it("serializes and restores a board, preserving ids, customData and groups", () => {
    const elements = buildPocScene();
    const snapshot = serializeBoard({
      elements,
      artifactId: "poc-artifact",
      revisionId: "rev-001",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    const restored = restoreBoard(snapshot);

    expect(restored.artifactId).toBe("poc-artifact");
    expect(restored.revisionId).toBe("rev-001");
    expect(restored.elements).toHaveLength(elements.length);

    for (const before of elements) {
      const after = restored.elements.find((element) => element.id === before.id);
      expect(after, `element ${before.id} lost in round-trip`).toBeDefined();
      expect(after?.type).toBe(before.type);
      expect(getSemanticRef(after!)).toEqual(getSemanticRef(before));
    }

    const frame = restored.elements.find((element) => element.type === "frame");
    const originalFrame = elements.find((element) => element.type === "frame");
    expect(
      restored.elements.filter((element) => element.frameId === frame?.id).length,
    ).toBe(
      elements.filter((element) => element.frameId === originalFrame?.id).length,
    );

    const grouped = restored.elements.filter(
      (element) => element.groupIds.length > 0,
    );
    expect(grouped).toHaveLength(2);
  });

  it("builds a stable semantic id index that survives serialization", () => {
    const elements = buildPocScene();
    const beforeIndex = indexBySemanticId(elements);

    // A button is a rectangle plus its bound label text: one semantic id
    // maps to several Excalidraw objects.
    expect(beforeIndex.get("poc-button")).toHaveLength(2);
    expect(
      beforeIndex.get("poc-button")?.map((element) => element.type).sort(),
    ).toEqual(["rectangle", "text"]);

    const restored = restoreBoard(
      serializeBoard({
        elements,
        artifactId: "poc-artifact",
        revisionId: "rev-001",
      }),
    );

    const afterButtons = findBySemanticId(restored.elements, "poc-button");
    expect(afterButtons).toHaveLength(2);
    const beforeIds = beforeIndex
      .get("poc-button")!
      .map((element) => element.id)
      .sort();
    const afterIds = afterButtons.map((element) => element.id).sort();
    expect(afterIds).toEqual(beforeIds);
  });

  it("round-trips element locking, which review mode relies on", () => {
    const elements = buildPocScene().map((element) => ({
      ...element,
      locked: true,
    }));

    const restored = restoreBoard(
      serializeBoard({
        elements,
        artifactId: "poc-artifact",
        revisionId: "rev-001",
      }),
    );

    expect(restored.elements.every((element) => element.locked === true)).toBe(
      true,
    );
  });

  it("rejects foreign or unsupported snapshots", () => {
    expect(() => restoreBoard('{"type":"something-else"}')).toThrow(
      /Not a wireframer board snapshot/,
    );
    expect(() =>
      restoreBoard('{"type":"wireframer-board","version":99}'),
    ).toThrow(/Unsupported board snapshot version/);
  });
});
