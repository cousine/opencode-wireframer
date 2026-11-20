import { describe, expect, it } from "vitest";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  buildMappingTree,
  buildSemanticParentLookup,
  type WorkspaceMappingRow,
} from "./mapping-tree";

function row(
  semanticId: string,
  parentId: string | null,
): WorkspaceMappingRow {
  return {
    semanticId,
    screenId: "api-keys",
    primitive: "text",
    objectCount: 1,
    types: ["text"],
    parentId,
  };
}

describe("mapping tree", () => {
  it("nests rows under their semantic parents", () => {
    const tree = buildMappingTree([
      row("api-keys", null),
      row("page-header", "api-keys"),
      row("usage-card", "api-keys"),
      row("usage-copy", "usage-card"),
      row("upgrade-plan", "usage-card"),
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.semanticId).toBe("api-keys");
    expect(tree[0]?.children.map((node) => node.semanticId)).toEqual([
      "page-header",
      "usage-card",
    ]);
    expect(tree[0]?.children[1]?.children.map((node) => node.semanticId)).toEqual(
      ["usage-copy", "upgrade-plan"],
    );
  });

  it("keeps orphans at the root", () => {
    const tree = buildMappingTree([
      row("orphan", "missing-parent"),
      row("api-keys", null),
    ]);

    expect(tree.map((node) => node.semanticId)).toEqual(["orphan", "api-keys"]);
    expect(tree[0]?.children).toEqual([]);
  });

  it("derives parents from the semantic document", () => {
    const parents = buildSemanticParentLookup(createSettingsApiKeysDocument());

    expect(parents.get("api-keys")).toBeNull();
    expect(parents.get("page-header")).toBe("api-keys");
    expect(parents.get("usage-card")).toBe("api-keys");
    expect(parents.get("usage-copy")).toBe("usage-card");
    expect(parents.get("upgrade-plan")).toBe("usage-card");
    expect(parents.get("create-key")).toBe("api-keys");
    expect(parents.get("mobile-key-list")).toBe("api-keys-mobile");
  });
});
