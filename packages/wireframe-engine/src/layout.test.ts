import { describe, expect, it } from "vitest";
import {
  collectLayoutIds,
  createSettingsApiKeysDocument,
  type Screen,
} from "@wireframer/shared";
import { layoutDocument, layoutScreen } from "./layout";

function screenWith(
  elements: Screen["layout"]["children"],
  viewportWidth = 800,
): Screen {
  return {
    id: "test-screen",
    title: "Test screen",
    viewport: { width: viewportWidth, height: 800 },
    layout: { type: "column", padding: 16, gap: 12, children: elements },
  };
}

describe("wireframe layout engine", () => {
  it("lays out every screen side by side with frame bounds", () => {
    const document = createSettingsApiKeysDocument();
    const screens = layoutDocument(document);

    expect(screens).toHaveLength(2);
    expect(screens[0]?.frame).toEqual({
      x: 80,
      y: 80,
      width: 1280,
      height: 900,
    });
    expect(screens[1]?.frame.x).toBe(80 + 1280 + 120);
  });

  it("positions the desktop screen in reading order inside the frame", () => {
    const laidOut = layoutScreen(createSettingsApiKeysDocument().screens[0]!);
    const byId = new Map(laidOut.elements.map((element) => [element.semanticId, element]));

    const header = byId.get("page-header")!;
    const subtitle = byId.get("page-subtitle")!;
    const createKey = byId.get("create-key")!;
    const table = byId.get("key-list")!;
    const card = byId.get("usage-card")!;

    expect(header.rect.x).toBe(32);
    expect(header.rect.y).toBe(32);
    expect(subtitle.rect.y).toBeGreaterThan(header.rect.y);
    expect(createKey.rect.y).toBeGreaterThan(subtitle.rect.y);
    expect(table.rect.y).toBeGreaterThan(createKey.rect.y);
    expect(card.rect.y).toBeGreaterThan(table.rect.y);

    // Full-width primitives span the padded content area.
    expect(table.rect.width).toBe(1280 - 32 * 2);
    expect(table.rect.height).toBe(40 + 3 * 40);
  });

  it("places row children on a shared line and nested card children inside the card", () => {
    const laidOut = layoutScreen(createSettingsApiKeysDocument().screens[0]!);
    const byId = new Map(laidOut.elements.map((element) => [element.semanticId, element]));

    const button = byId.get("create-key")!;
    const input = byId.get("search-keys")!;
    const select = byId.get("filter-keys")!;

    expect(input.rect.y).toBe(button.rect.y);
    expect(select.rect.y).toBe(button.rect.y);
    expect(input.rect.x).toBeGreaterThan(button.rect.x);
    expect(select.rect.x).toBeGreaterThan(input.rect.x);

    const card = byId.get("usage-card")!;
    const usageCopy = byId.get("usage-copy")!;
    const divider = byId.get("usage-divider")!;
    const upgrade = byId.get("upgrade-plan")!;

    for (const child of [usageCopy, divider, upgrade]) {
      expect(child.parentId).toBe("usage-card");
      expect(child.rect.y).toBeGreaterThanOrEqual(card.rect.y);
      expect(child.rect.y + child.rect.height).toBeLessThanOrEqual(
        card.rect.y + card.rect.height,
      );
      expect(child.rect.x).toBeGreaterThanOrEqual(card.rect.x);
    }
    expect(usageCopy.rect.y).toBeLessThan(divider.rect.y);
    expect(divider.rect.y).toBeLessThan(upgrade.rect.y);
  });

  it("maps every semantic id to exactly one laid-out element", () => {
    const screen = createSettingsApiKeysDocument().screens[0]!;
    const laidOut = layoutScreen(screen);
    const semanticIds = new Set([
      screen.id,
      ...collectLayoutIds(screen.layout),
    ]);

    const laidOutIds = laidOut.elements.map((element) => element.semanticId);
    expect(new Set(laidOutIds).size).toBe(laidOutIds.length);
    expect(new Set(laidOutIds)).toEqual(semanticIds);
  });

  it("keeps every element inside its screen frame", () => {
    const document = createSettingsApiKeysDocument();
    for (const screen of layoutDocument(document)) {
      for (const element of screen.elements) {
        expect(element.rect.x).toBeGreaterThanOrEqual(screen.frame.x);
        expect(element.rect.y).toBeGreaterThanOrEqual(screen.frame.y);
        expect(element.rect.x + element.rect.width).toBeLessThanOrEqual(
          screen.frame.x + screen.frame.width + 0.001,
        );
        expect(element.rect.y + element.rect.height).toBeLessThanOrEqual(
          screen.frame.y + screen.frame.height + 0.001,
        );
      }
    }
  });

  it("applies responsive full-width behaviour on narrow viewports", () => {
    const mobile = layoutScreen(createSettingsApiKeysDocument().screens[1]!);
    const button = mobile.elements.find((element) => element.semanticId === "mobile-create-key")!;
    const search = mobile.elements.find((element) => element.semanticId === "mobile-search")!;

    const contentWidth = 390 - 20 * 2;
    expect(button.rect.width).toBe(contentWidth);
    expect(search.rect.width).toBe(contentWidth);
  });

  it("hides elements below their responsive breakpoint", () => {
    const screen = screenWith(
      [
        { id: "always", type: "text", text: "Always visible" },
        {
          id: "wide-only",
          type: "text",
          text: "Wide only",
          responsive: { hideBelow: 1000 },
        },
      ],
      800,
    );

    const narrow = layoutScreen(screen);
    expect(narrow.elements.map((element) => element.semanticId)).not.toContain(
      "wide-only",
    );

    const wide = layoutScreen({ ...screen, viewport: { width: 1200, height: 800 } });
    expect(wide.elements.map((element) => element.semanticId)).toContain(
      "wide-only",
    );
  });

  it("shares remaining row space between flexible children", () => {
    const screen = screenWith([
      { id: "fixed", type: "button", label: "Fixed", width: 200 },
      { id: "flex-a", type: "text", text: "A" },
      { id: "flex-b", type: "text", text: "B" },
    ]);
    screen.layout = {
      type: "row",
      padding: 16,
      gap: 16,
      children: screen.layout.children,
    };

    const laidOut = layoutScreen(screen);
    const byId = new Map(laidOut.elements.map((element) => [element.semanticId, element]));

    const available = 800 - 16 * 2;
    const flexibleWidth = (available - 200 - 16 * 2) / 2;
    expect(byId.get("fixed")?.rect.width).toBe(200);
    expect(byId.get("flex-a")?.rect.width).toBeCloseTo(flexibleWidth, 5);
    expect(byId.get("flex-b")?.rect.width).toBeCloseTo(flexibleWidth, 5);
  });
});
