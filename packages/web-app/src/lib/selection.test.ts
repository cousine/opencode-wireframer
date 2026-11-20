import { describe, expect, it } from "vitest";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import { renderWireframeDocument } from "@wireframer/board-adapter";
import {
  selectedSemanticRefs,
  selectionArea,
  selectionBounds,
  semanticHighlightFrame,
  toContainerFrame,
  type ViewportState,
} from "./selection";

const document = createSettingsApiKeysDocument();
const board = renderWireframeDocument({
  document,
  artifactId: document.id,
  revisionId: "rev-001",
});

function idsOf(semanticId: string): string[] {
  return board.mapping.entries.find((entry) => entry.semanticId === semanticId)!
    .objectIds;
}

describe("selection helpers", () => {
  it("deduplicates multi-object semantic elements", () => {
    const buttonIds = idsOf("create-key");
    expect(buttonIds.length).toBe(2);

    const refs = selectedSemanticRefs(board.elements, buttonIds);
    expect(refs.map((ref) => ref.wireframeElementId)).toEqual(["create-key"]);
  });

  it("keeps several selected elements in board order", () => {
    const ids = [
      ...idsOf("create-key"),
      ...idsOf("search-keys"),
      ...idsOf("page-header"),
    ];

    const refs = selectedSemanticRefs(board.elements, ids);
    expect(refs.map((ref) => ref.wireframeElementId)).toEqual([
      "page-header",
      "create-key",
      "search-keys",
    ]);
  });

  it("places the marker at the union top-left", () => {
    const button = board.elements.find(
      (element) => element.id === "wf-button-create-key",
    )!;
    const input = board.elements.find(
      (element) => element.id === "wf-field-search-keys",
    )!;

    const bounds = selectionBounds(board.elements, [
      "create-key",
      "search-keys",
    ]);
    expect(bounds.x).toBe(Math.min(button.x, input.x));
    expect(bounds.y).toBe(Math.min(button.y, input.y));
    expect(bounds.width).toBe(24);
    expect(bounds.height).toBe(24);

    const area = selectionArea(board.elements, ["create-key", "search-keys"]);
    expect(area.x).toBe(bounds.x - 8);
    expect(area.y).toBe(bounds.y - 8);
    expect(area.width).toBeGreaterThan(24);
    expect(area.height).toBeGreaterThan(24);
  });

  it("maps an element to viewport coordinates for highlighting", () => {
    const viewport = {
      zoom: { value: 1 },
      scrollX: 0,
      scrollY: 0,
      offsetLeft: 0,
      offsetTop: 0,
    } as ViewportState;

    const frame = semanticHighlightFrame(
      board.elements,
      viewport,
      "create-key",
    )!;
    const shape = board.elements.find(
      (element) => element.id === "wf-button-create-key",
    )!;
    const label = board.elements.find(
      (element) => element.id === "wf-label-create-key",
    )!;

    expect(frame.left).toBe(Math.min(shape.x, label.x));
    expect(frame.top).toBe(Math.min(shape.y, label.y));
    expect(frame.width).toBeGreaterThan(0);
    expect(frame.height).toBeGreaterThan(0);
    expect(semanticHighlightFrame(board.elements, viewport, "missing")).toBeNull();

    expect(
      toContainerFrame(frame, { left: 0, top: 96 }),
    ).toEqual({
      ...frame,
      top: frame.top - 96,
    });
  });

  it("falls back when semantic ids have no objects", () => {
    expect(selectionBounds(board.elements, ["missing"])).toEqual({
      x: 80,
      y: 80,
      width: 24,
      height: 24,
    });
  });
});
