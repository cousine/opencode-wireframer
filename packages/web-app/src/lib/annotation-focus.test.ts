import { describe, expect, it } from "vitest";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { bringAnnotationToFront } from "./annotation-focus";

function element(
  id: string,
  index: string,
  annotationId?: string,
): OrderedExcalidrawElement {
  return {
    id,
    type: "rectangle",
    index,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    customData: annotationId
      ? { wireframerAnnotation: { annotationId } }
      : undefined,
  } as unknown as OrderedExcalidrawElement;
}

describe("bringAnnotationToFront", () => {
  it("moves every object of an annotation above the wireframe", () => {
    const scene = [
      element("badge", "a1", "ann-001"),
      element("frame", "a2"),
      element("body", "a3", "ann-001"),
      element("button", "a4"),
    ];

    const focus = bringAnnotationToFront(scene, "ann-001");

    expect(focus.selected.map((item) => item.id)).toEqual(["badge", "body"]);
    expect(focus.elements.map((item) => item.id)).toEqual([
      "frame",
      "button",
      "badge",
      "body",
    ]);
    expect(focus.elements.at(-2)!.index > "a4").toBe(true);
    expect(focus.elements.at(-1)!.index > focus.elements.at(-2)!.index).toBe(
      true,
    );
  });

  it("leaves the scene alone when the annotation is not on the board", () => {
    const scene = [element("frame", "a1")];

    const focus = bringAnnotationToFront(scene, "ann-999");

    expect(focus.selected).toEqual([]);
    expect(focus.elements).toEqual(scene);
  });
});
