import { describe, expect, it } from "vitest";
import {
  collectLayoutIds,
  createPluginWorkspaceDocument,
  createSettingsApiKeysDocument,
  parseWireframeDocument,
  safeParseWireframeDocument,
  serializeWireframeDocument,
  type WireframeDocument,
} from "./index";

describe("semantic wireframe schema", () => {
  it("accepts the reference document", () => {
    const document = createSettingsApiKeysDocument();
    const parsed = parseWireframeDocument(document);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.screens).toHaveLength(2);
    expect(parsed.screens[0]?.viewport.device).toBe("desktop");
    expect(parsed.screens[1]?.viewport.width).toBe(390);
  });

  it("rejects documents without screens", () => {
    const result = safeParseWireframeDocument({
      schemaVersion: 1,
      id: "empty",
      title: "Empty",
      screens: [],
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown primitives", () => {
    const result = safeParseWireframeDocument({
      schemaVersion: 1,
      id: "unknown",
      title: "Unknown",
      screens: [
        {
          id: "screen",
          title: "Screen",
          viewport: { width: 800, height: 600 },
          layout: {
            type: "column",
            children: [{ id: "mystery", type: "hologram" }],
          },
        },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects duplicate stable ids across screens and nested layouts", () => {
    const document = {
      schemaVersion: 1,
      id: "dup",
      title: "Duplicate ids",
      screens: [
        {
          id: "screen-a",
          title: "A",
          viewport: { width: 800, height: 600 },
          layout: {
            type: "column",
            children: [
              { id: "shared", type: "text", text: "One" },
              {
                type: "row",
                children: [{ id: "shared", type: "text", text: "Two" }],
              },
            ],
          },
        },
      ],
    };

    const result = safeParseWireframeDocument(document);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/duplicate stable id/);
    }
  });

  it("rejects ids that could escape the artifact path", () => {
    const document = createSettingsApiKeysDocument();
    document.id = "../evil";

    const result = safeParseWireframeDocument(document);
    expect(result.success).toBe(false);
  });

  it("round-trips through serialization", () => {
    const document = createSettingsApiKeysDocument();
    const json = serializeWireframeDocument(document);
    const parsed = parseWireframeDocument(JSON.parse(json));

    expect(parsed).toEqual(document);
  });

  it("validates the plugin workspace self-wireframe", () => {
    const document = parseWireframeDocument(createPluginWorkspaceDocument());

    expect(document.id).toBe("plugin-workspace");
    expect(document.metadata?.kind).toBe("self");
    expect(document.screens.map((screen) => screen.id)).toEqual([
      "workspace",
      "agent-tab",
      "mapping-tab",
      "artifact-tab",
      "revision-prompt-dialog",
      "diff-dialog",
      "notifications",
    ]);

    const screenIds = document.screens.map((screen) => screen.id);
    expect(new Set(screenIds).size).toBe(screenIds.length);

    const ids = document.screens.flatMap((screen) => [
      screen.id,
      ...collectLayoutIds(screen.layout),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      "app-topbar",
      "board-canvas",
      "workspace-sidebar",
      "sidebar-content",
      "sidebar-rail",
      "sidebar-left-border",
      "sidebar-resize-grip",
      "sidebar-tab-artifact-revisions",
      "sidebar-tab-agent",
      "sidebar-tab-review-mapping",
      "sidebar-agent-progress",
      "art-sidebar-rail",
      "art-sidebar-tab-artifact-revisions",
      "art-sidebar-tab-agent",
      "art-sidebar-tab-review-mapping",
      "art-sidebar-agent-progress",
      "art-review-badge",
      "agent-sidebar-tab-agent",
      "agent-sidebar-agent-progress",
      "agent-sidebar-left-border",
      "agent-sidebar-resize-grip",
      "map-sidebar-tab-review-mapping",
      "map-sidebar-agent-progress",
      "map-sidebar-left-border",
      "map-sidebar-resize-grip",
      "art-sidebar-left-border",
      "art-sidebar-resize-grip",
      "rail-tab-tooltip-agent",
      "rail-tooltip-note",
      "revision-latest",
      "artifact-panel",
      "artifact-card",
      "artifact-section-title",
      "revisions-section-title",
      "artifact-current",
      "artifact-approved-state",
      "artifact-select",
      "artifact-actions",
      "topbar-tooltip",
      "build-busy-hint",
      "agent-feedback-card",
      "agent-feedback-body",
      "dismiss-agent-feedback",
      "annotation-replies",
      "annotation-thread",
      "thread-agent-body",
      "thread-reviewer-body",
      "thread-reply-composer",
      "send-thread-reply",
      "canvas-agent-feedback",
      "approve-revision",
      "build-revision",
      "agent-card",
      "agent-actions",
      "interrupt-agent",
      "submit-review",
      "submit-review-hint",
      "agent-select",
      "model-select",
      "tab-review",
      "tab-mapping",
      "workspace-pinned-actions",
      "workspace-submit-review",
      "workspace-pinned-note",
      "mapping-selected-row",
      "mapping-highlight-note",
      "map-tab-mapping",
      "annotation-composer",
      "annotation-card",
      "annotation-focus-badge",
      "revision-prompt",
      "revision-prompt-overlay",
      "revision-prompt-modal",
      "revision-prompt-modal-title",
      "revision-prompt-modal-body",
      "revision-prompt-modal-copy",
      "revision-prompt-modal-close",
      "approve-hover-note",
      "review-badge-note",
      "open-diff-dialog",
      "diff-dialog-overlay",
      "diff-dialog-modal",
      "diff-dialog-title",
      "diff-dialog-body",
      "diff-dialog-copy",
      "diff-dialog-close",
      "notifications-title",
      "toast-success",
      "toast-success-title",
      "toast-success-dismiss",
      "toast-error",
      "toast-error-title",
      "toast-error-dismiss",
      "toast-info",
      "toast-info-title",
      "toast-info-dismiss",
      "revision-history-card",
      "revision-current-ui",
      "revision-row-rev-006",
    ]) {
      expect(ids).toContain(id);
    }
    for (const removed of [
      "app-header",
      "app-toolbar",
      "app-milestone",
      "app-context",
      "lock-wireframe",
      "artifact-board",
      "reconnect-agent",
    ]) {
      expect(ids).not.toContain(removed);
    }
  });

  it("collects every stable id exactly once in the fixture", () => {
    const document: WireframeDocument = createSettingsApiKeysDocument();
    const ids = document.screens.flatMap((screen) => [
      screen.id,
      ...collectLayoutIds(screen.layout),
    ]);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("create-key");
    expect(ids).toContain("usage-divider");
    expect(ids).toContain("mobile-key-list");
  });
});
