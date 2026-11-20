import { describe, expect, it } from "vitest";
import {
  diffWireframeDocuments,
  formatDocumentDiff,
  hasDiffChanges,
  createSettingsApiKeysDocument,
  type LayoutChild,
  type WireframeDocument,
} from "./index";

function documentWithLabel(label: string): WireframeDocument {
  const document = createSettingsApiKeysDocument();
  const screen = document.screens[0]!;
  const findButton = (children: typeof screen.layout.children): void => {
    for (const child of children) {
      if ("type" in child && child.type === "button" && child.id === "create-key") {
        child.label = label;
      }
      if ("children" in child) {
        findButton(child.children);
      }
    }
  };
  findButton(screen.layout.children);
  return document;
}

describe("semantic document diff", () => {
  it("reports no changes for the same document", () => {
    const document = createSettingsApiKeysDocument();
    const diff = diffWireframeDocuments(document, document);

    expect(hasDiffChanges(diff)).toBe(false);
    expect(formatDocumentDiff(diff)).toBe("No semantic changes.");
  });

  it("detects changed elements by stable id", () => {
    const diff = diffWireframeDocuments(
      createSettingsApiKeysDocument(),
      documentWithLabel("Add key"),
    );

    expect(diff.elements.changed).toEqual(["create-key"]);
    expect(diff.elements.added).toEqual([]);
    expect(diff.elements.removed).toEqual([]);
    expect(diff.screens.changed).toEqual([]);
    expect(formatDocumentDiff(diff)).toBe(
      ["Elements: ~1 changed", "  ~ create-key"].join("\n"),
    );
  });

  it("detects added and removed elements, including layout nodes", () => {
    const before = createSettingsApiKeysDocument();
    const after = createSettingsApiKeysDocument();
    const screen = after.screens[1]!;
    screen.layout.children = screen.layout.children.filter(
      (child) => !("id" in child) || child.id !== "mobile-help",
    );
    screen.layout.children.push(
      {
        id: "mobile-footer",
        type: "text",
        text: "Need help? Contact support.",
      },
      { id: "mobile-actions", type: "row", children: [{ id: "mobile-refresh", type: "button", label: "Refresh" }] },
    );

    const diff = diffWireframeDocuments(before, after);

    expect(diff.elements.added).toEqual([
      "mobile-actions",
      "mobile-footer",
      "mobile-refresh",
    ]);
    expect(diff.elements.removed).toEqual(["mobile-help"]);
    expect(diff.screens.changed).toEqual([]);
  });

  it("detects elements moved between containers", () => {
    const before = createSettingsApiKeysDocument();
    const after = structuredClone(before);
    const screen = after.screens[0]!;

    const card = screen.layout.children.find(
      (child) =>
        "type" in child &&
        child.type === "card" &&
        child.id === "usage-card",
    ) as { children: LayoutChild[] } | undefined;
    expect(card).toBeDefined();

    const column = card!.children[0] as { children: LayoutChild[] };
    const index = column.children.findIndex(
      (child) => "id" in child && child.id === "upgrade-plan",
    );
    expect(index).toBeGreaterThanOrEqual(0);

    const [moved] = column.children.splice(index, 1);
    screen.layout.children.push(moved!);

    const diff = diffWireframeDocuments(before, after);
    expect(diff.elements.added).toEqual([]);
    expect(diff.elements.removed).toEqual([]);
    expect(diff.elements.changed).toContain("upgrade-plan");
  });

  it("detects screen metadata changes", () => {
    const after = createSettingsApiKeysDocument();
    after.screens[0]!.viewport = { width: 1440, height: 900, device: "desktop" };

    const diff = diffWireframeDocuments(createSettingsApiKeysDocument(), after);
    expect(diff.screens.changed).toEqual(["api-keys"]);
    expect(diff.elements.changed).toEqual([]);
  });
});
