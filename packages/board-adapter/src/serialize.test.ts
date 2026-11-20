import { describe, expect, it } from "vitest";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  frameObjectIdFor,
  getSemanticRef,
  renderWireframeDocument,
  restoreBoard,
  serializeBoard,
} from "./index";

const document = createSettingsApiKeysDocument();

function renderedBoard(locked = false) {
  return renderWireframeDocument({
    document,
    artifactId: document.id,
    revisionId: "rev-001",
    locked,
  });
}

describe("board snapshots", () => {
  it("rejects foreign or unsupported snapshots", () => {
    expect(() => restoreBoard('{"type":"something-else"}')).toThrow(
      /Not a wireframer board snapshot/,
    );
    expect(() =>
      restoreBoard('{"type":"wireframer-board","version":99}'),
    ).toThrow(/Unsupported board snapshot version/);
  });

  it("round-trips semantic ids, frames, groups and lock state", () => {
    const { elements } = renderedBoard(true);
    const snapshot = serializeBoard({
      elements,
      artifactId: document.id,
      revisionId: "rev-001",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    const restored = restoreBoard(snapshot);

    expect(restored.artifactId).toBe(document.id);
    expect(restored.revisionId).toBe("rev-001");
    expect(restored.elements).toHaveLength(elements.length);
    expect(restored.elements.every((element) => element.locked)).toBe(true);

    const frameId = frameObjectIdFor("api-keys");
    const frameChildren = restored.elements.filter(
      (element) => element.frameId === frameId,
    );
    expect(frameChildren.length).toBeGreaterThan(5);

    const tableObjects = restored.elements.filter(
      (element) => getSemanticRef(element)?.wireframeElementId === "key-list",
    );
    expect(tableObjects.every((element) => element.groupIds.length === 1)).toBe(
      true,
    );
  });
});
