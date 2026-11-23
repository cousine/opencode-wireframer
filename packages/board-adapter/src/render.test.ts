import { describe, expect, it } from "vitest";
import {
  collectLayoutIds,
  createSettingsApiKeysDocument,
  parseSemanticObjectMapping,
  serializeSemanticObjectMapping,
} from "@wireframer/shared";
import {
  frameObjectIdFor,
  getSemanticRef,
  indexBySemanticId,
  renderWireframeDocument,
  restoreBoard,
  serializeBoard,
} from "./index";

const document = createSettingsApiKeysDocument();

const rendered = renderWireframeDocument({
  document,
  artifactId: "settings-api-keys",
  revisionId: "rev-001",
  generatedAt: "2026-01-01T00:00:00.000Z",
});

function objectIdsFor(semanticId: string): string[] {
  return (
    rendered.mapping.entries.find((entry) => entry.semanticId === semanticId)
      ?.objectIds ?? []
  );
}

describe("semantic wireframe board renderer", () => {
  it("creates one named frame per screen with viewport geometry", () => {
    const frames = rendered.elements.filter((element) => element.type === "frame");

    expect(frames).toHaveLength(document.screens.length);
    expect(frames[0]?.id).toBe(frameObjectIdFor("api-keys"));
    const firstFrame = frames[0] as { name?: string } | undefined;
    expect(firstFrame?.name).toBe("API Keys");
    expect(frames[0]?.width).toBe(1280);
    expect(frames[0]?.height).toBe(900);
    expect(frames[0]?.x).toBe(80);
    expect(frames[1]?.x).toBeGreaterThan(frames[0]!.x + frames[0]!.width);
    expect(rendered.mapping.screens).toEqual([
      { screenId: "api-keys", frameObjectId: frameObjectIdFor("api-keys") },
      {
        screenId: "api-keys-mobile",
        frameObjectId: frameObjectIdFor("api-keys-mobile"),
      },
    ]);
  });

  it("maps every semantic id in the document exactly once", () => {
    const expected = document.screens.flatMap((screen) => [
      screen.id,
      ...collectLayoutIds(screen.layout),
    ]);

    const mapped = rendered.mapping.entries.map((entry) => entry.semanticId);
    expect(new Set(mapped).size).toBe(mapped.length);
    expect(new Set(mapped)).toEqual(new Set(expected));

    const elementIds = new Set(rendered.elements.map((element) => element.id));
    for (const entry of rendered.mapping.entries) {
      expect(entry.objectIds.length).toBeGreaterThan(0);
      for (const objectId of entry.objectIds) {
        expect(elementIds, `unknown object ${objectId}`).toContain(objectId);
      }
    }
    expect(parseSemanticObjectMapping(rendered.mapping)).toEqual(rendered.mapping);
  });

  it("renders a button as a rounded rectangle plus its bound label", () => {
    const buttonIds = objectIdsFor("create-key");
    const buttonObjects = rendered.elements.filter((element) =>
      buttonIds.includes(element.id),
    );

    expect(buttonObjects.map((element) => element.type).sort()).toEqual([
      "rectangle",
      "text",
    ]);

    const shape = buttonObjects.find((element) => element.type === "rectangle");
    expect(shape?.id).toBe("wf-button-create-key");
    expect(shape?.backgroundColor).toBe("#e5e7eb");
    expect(getSemanticRef(shape!)).toMatchObject({
      wireframeElementId: "create-key",
      screenId: "api-keys",
      revisionId: "rev-001",
      role: "wireframe",
      primitive: "button",
    });

    const label = buttonObjects.find((element) => element.type === "text");
    expect(label && "text" in label ? label.text : undefined).toBe(
      "Create API Key",
    );
    expect(getSemanticRef(label!)).toEqual(getSemanticRef(shape!));
  });

  it("groups every table object and maps it to the table semantic id", () => {
    const tableIds = objectIdsFor("key-list");
    const tableObjects = rendered.elements.filter((element) =>
      tableIds.includes(element.id),
    );

    expect(tableObjects.length).toBeGreaterThanOrEqual(1 + 1 + 4 + 3 + 2);
    expect(new Set(tableObjects.map((element) => element.type))).toEqual(
      new Set(["rectangle", "text", "line"]),
    );
    for (const object of tableObjects) {
      expect(object.groupIds).toEqual(["wf-group-key-list"]);
      expect(getSemanticRef(object)?.wireframeElementId).toBe("key-list");
    }
  });

  it("puts every object of a screen inside that screen's frame", () => {
    for (const screen of rendered.mapping.screens) {
      const frame = rendered.elements.find(
        (element) => element.id === screen.frameObjectId,
      )!;
      const objects = rendered.elements.filter(
        (element) => getSemanticRef(element)?.screenId === screen.screenId,
      );

      expect(objects.length).toBeGreaterThan(1);
      for (const object of objects) {
        if (object.type === "frame") {
          continue;
        }
        expect(object.frameId, `${object.id} not in ${frame.id}`).toBe(
          frame.id,
        );
      }
    }
  });

  it("places nested card children inside the card surface", () => {
    const card = rendered.elements.find(
      (element) => element.id === "wf-surface-usage-card",
    )!;
    expect(card).toBeDefined();

    for (const semanticId of ["usage-copy", "usage-divider", "upgrade-plan"]) {
      for (const objectId of objectIdsFor(semanticId)) {
        const object = rendered.elements.find(
          (element) => element.id === objectId,
        )!;
        expect(object.x).toBeGreaterThanOrEqual(card.x);
        expect(object.y).toBeGreaterThanOrEqual(card.y);
        expect(object.x + object.width).toBeLessThanOrEqual(
          card.x + card.width + 0.001,
        );
        expect(object.y + object.height).toBeLessThanOrEqual(
          card.y + card.height + 0.001,
        );
      }
    }
  });

  it("keeps deterministic object ids derived from semantic ids", () => {
    expect(
      rendered.elements.some((element) => element.id === "wf-text-page-header"),
    ).toBe(true);
    expect(
      rendered.elements.some((element) => element.id === "wf-field-search-keys"),
    ).toBe(true);
    expect(
      rendered.elements.some((element) => element.id === "wf-divider-usage-divider"),
    ).toBe(true);

    const again = renderWireframeDocument({
      document,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      generatedAt: "2026-01-01T00:00:00.000Z",
    });

    const deterministicIds = (elements: typeof again.elements) =>
      elements
        .filter((element) => !(element.type === "text" && element.containerId))
        .map((element) => element.id)
        .sort();

    expect(deterministicIds(again.elements)).toEqual(
      deterministicIds(rendered.elements),
    );
    expect(again.mapping).toEqual(rendered.mapping);
  });

  it("honours responsive full-width rules for the mobile screen", () => {
    const mobileButtonIds = objectIdsFor("mobile-create-key");
    const button = rendered.elements.find(
      (element) => element.id === mobileButtonIds[0],
    )!;

    expect(button.width).toBe(390 - 20 * 2);
    expect(getSemanticRef(button)?.screenId).toBe("api-keys-mobile");
  });

  it("honours semantic background and border on surfaces", () => {
    const surface = renderWireframeDocument({
      document: {
        schemaVersion: 1,
        id: "surface",
        title: "Surface",
        screens: [
          {
            id: "surface-screen",
            title: "Surface",
            viewport: { width: 400, height: 300 },
            layout: {
              type: "column",
              children: [
                {
                  id: "panel",
                  type: "container",
                  background: "#e5e7eb",
                  border: "#9ca3af",
                  children: [
                    { id: "panel-label", type: "text", text: "Panel" },
                  ],
                },
              ],
            },
          },
        ],
      },
      artifactId: "surface",
      revisionId: "rev-001",
    });

    const panel = surface.elements.find(
      (element) =>
        element.id === "wf-surface-panel" && element.type === "rectangle",
    );
    expect(panel?.backgroundColor).toBe("#e5e7eb");
    expect(panel?.strokeColor).toBe("#9ca3af");
  });

  it("honours semantic button and text colours", () => {
    const coloured = renderWireframeDocument({
      document: {
        schemaVersion: 1,
        id: "colours",
        title: "Colours",
        screens: [
          {
            id: "colours-screen",
            title: "Colours",
            viewport: { width: 400, height: 300 },
            layout: {
              type: "column",
              children: [
                {
                  id: "approve",
                  type: "button",
                  label: "Approve",
                  background: "#059669",
                  border: "#047857",
                  typography: { color: "#ffffff" },
                },
                {
                  id: "success-label",
                  type: "text",
                  text: "Green",
                  typography: { color: "#047857" },
                },
              ],
            },
          },
        ],
      },
      artifactId: "colours",
      revisionId: "rev-001",
    });

    const button = coloured.elements.find(
      (element) =>
        element.id === "wf-button-approve" && element.type === "rectangle",
    );
    expect(button?.backgroundColor).toBe("#059669");
    expect(button?.strokeColor).toBe("#047857");

    const buttonLabel = coloured.elements.find(
      (element) =>
        element.type === "text" &&
        getSemanticRef(element)?.wireframeElementId === "approve",
    );
    expect(buttonLabel && "strokeColor" in buttonLabel
      ? buttonLabel.strokeColor
      : undefined).toBe("#ffffff");

    const label = coloured.elements.find(
      (element) => element.id === "wf-text-success-label",
    );
    expect(label && "strokeColor" in label ? label.strokeColor : undefined).toBe(
      "#047857",
    );
  });

  it("can lock every object for review mode", () => {
    const locked = renderWireframeDocument({
      document,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      locked: true,
    });

    expect(locked.elements.length).toBeGreaterThan(0);
    expect(locked.elements.every((element) => element.locked === true)).toBe(
      true,
    );
  });

  it("survives the board snapshot round-trip with mapping intact", () => {
    const snapshot = serializeBoard({
      elements: rendered.elements,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    const restored = restoreBoard(snapshot);

    expect(restored.elements).toHaveLength(rendered.elements.length);

    const before = indexBySemanticId(rendered.elements);
    const after = indexBySemanticId(restored.elements);
    expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
    for (const [semanticId, objects] of before) {
      expect(after.get(semanticId)?.map((object) => object.id).sort()).toEqual(
        objects.map((object) => object.id).sort(),
      );
    }
  });
});
