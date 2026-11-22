import { describe, expect, it } from "vitest";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  semanticTargetAtPoint,
  semanticTargetsInRect,
} from "./annotation-tool";

function element(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  semanticId?: string,
  options: { primitive?: string; annotationId?: string } = {},
): OrderedExcalidrawElement {
  const semantic = semanticId
    ? {
        wireframer: {
          wireframeElementId: semanticId,
          screenId: "workspace",
          revisionId: "rev-001",
          role: "wireframe",
          primitive: options.primitive ?? "button",
        },
      }
    : {};
  return {
    id,
    type: "rectangle",
    index: id,
    x,
    y,
    width,
    height,
    customData: {
      ...semantic,
      ...(options.annotationId
        ? { wireframerAnnotation: { annotationId: options.annotationId } }
        : {}),
    },
  } as unknown as OrderedExcalidrawElement;
}

describe("annotation tool hit testing", () => {
  const scene = [
    element("frame", 0, 0, 1440, 1000, "workspace", { primitive: "frame" }),
    element("card", 100, 100, 400, 300, "card", { primitive: "card" }),
    element("button-shape", 120, 140, 120, 40, "create-key", {
      primitive: "button",
    }),
    element("button-label", 130, 150, 80, 20, "create-key", {
      primitive: "button",
    }),
    element("note", 120, 140, 24, 24, undefined, { annotationId: "ann-001" }),
  ];

  it("returns the topmost semantic element and its group", () => {
    const target = semanticTargetAtPoint(scene, { x: 150, y: 160 });

    expect(target?.screenId).toBe("workspace");
    expect(target?.elementIds).toEqual(["create-key"]);
    expect(target?.objects.map((object) => object.id)).toEqual([
      "button-shape",
      "button-label",
    ]);
  });

  it("ignores annotations and frame surfaces", () => {
    expect(semanticTargetAtPoint(scene, { x: 140, y: 150 })?.elementIds).toEqual(
      ["create-key"],
    );
    expect(semanticTargetAtPoint(scene, { x: 10, y: 10 })).toBeNull();
  });

  it("selects semantic elements whose centre is inside a dragged area", () => {
    const targets = semanticTargetsInRect(scene, {
      x: 90,
      y: 90,
      width: 400,
      height: 300,
    });

    expect(targets.map((target) => target.elementIds[0])).toEqual([
      "card",
      "create-key",
    ]);
  });
});
