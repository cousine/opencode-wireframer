import type { LayoutChild, WireframeDocument } from "./wireframe";

/**
 * Reference document used by Milestone 1 to exercise the schema, layout engine,
 * board adapter and persistence. Mirrors the API key settings example in the
 * specification.
 */
export function createSettingsApiKeysDocument(): WireframeDocument {
  return {
    schemaVersion: 1,
    id: "settings-api-keys",
    title: "API Key Management",
    description:
      "Reference wireframe: list, create and manage API keys for the settings area.",
    designTokens: {
      spacingUnit: 8,
      colors: {
        text: "#111827",
        mutedText: "#6b7280",
        border: "#d1d5db",
        surface: "#ffffff",
        surfaceMuted: "#f3f4f6",
        accent: "#e5e7eb",
      },
      typography: {
        fontFamily: "Inter",
        sizes: { body: 14, label: 13, heading: 28 },
      },
    },
    screens: [
      {
        id: "api-keys",
        title: "API Keys",
        viewport: { width: 1280, height: 900, device: "desktop" },
        layout: {
          type: "column",
          gap: 20,
          padding: 32,
          align: "stretch",
          children: [
            {
              id: "page-header",
              type: "header",
              title: "API Keys",
              level: 1,
            },
            {
              id: "page-subtitle",
              type: "text",
              text: "Create and revoke keys used by your integrations.",
              muted: true,
            },
            {
              type: "row",
              gap: 12,
              align: "center",
              children: [
                {
                  id: "create-key",
                  type: "button",
                  label: "Create API Key",
                  variant: "primary",
                },
                {
                  id: "search-keys",
                  type: "input",
                  placeholder: "Search keys",
                  width: 260,
                },
                {
                  id: "filter-keys",
                  type: "select",
                  placeholder: "All keys",
                  options: ["All keys", "Active", "Revoked"],
                  width: 160,
                },
              ],
            },
            {
              id: "key-list",
              type: "table",
              columns: ["Name", "Created", "Last used", "Actions"],
              rows: 3,
            },
            {
              id: "usage-card",
              type: "card",
              title: "Usage this month",
              padding: 20,
              children: [
                {
                  type: "column",
                  gap: 12,
                  children: [
                    {
                      id: "usage-copy",
                      type: "text",
                      text: "You have used 42% of your included API requests.",
                      muted: true,
                    },
                    {
                      id: "usage-divider",
                      type: "divider",
                    },
                    {
                      id: "upgrade-plan",
                      type: "button",
                      label: "Upgrade plan",
                      variant: "secondary",
                      width: 160,
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      {
        id: "api-keys-mobile",
        title: "API Keys (mobile)",
        viewport: { width: 390, height: 844, device: "mobile" },
        layout: {
          type: "column",
          gap: 16,
          padding: 20,
          children: [
            {
              id: "mobile-header",
              type: "header",
              title: "API Keys",
              level: 2,
            },
            {
              id: "mobile-create-key",
              type: "button",
              label: "Create API Key",
              responsive: { fullWidthBelow: 480 },
            },
            {
              id: "mobile-search",
              type: "input",
              placeholder: "Search keys",
              responsive: { fullWidthBelow: 480 },
            },
            {
              id: "mobile-key-list",
              type: "table",
              columns: ["Name", "Actions"],
              rows: 3,
            },
            {
              id: "mobile-help",
              type: "text",
              text: "Tap a key to view details.",
              muted: true,
            },
          ],
        },
      },
    ],
    metadata: {
      mode: "requirements-driven",
      revisionNote: "Initial semantic wireframe",
    },
  };
}

/* ------------------------------------------------------------------------- */
/* The plugin's own review workspace                                          */
/* ------------------------------------------------------------------------- */

interface TextOptions {
  width?: number;
  height?: number;
  muted?: boolean;
  typography?: { fontSize?: number; fontWeight?: 400 | 500 | 600 | 700 };
}

function text(id: string, value: string, options: TextOptions = {}) {
  return {
    id,
    type: "text" as const,
    text: value,
    width: options.width,
    height: options.height ?? 18,
    ...(options.muted ? { muted: true } : {}),
    ...(options.typography ? { typography: options.typography } : {}),
  };
}

function button(
  id: string,
  label: string,
  options: { width?: number; height?: number; variant?: "primary" | "secondary" | "ghost" } = {},
) {
  return {
    id,
    type: "button" as const,
    label,
    width: options.width,
    height: options.height ?? 32,
    ...(options.variant ? { variant: options.variant } : {}),
  };
}

function row(
  id: string,
  children: LayoutChild[],
  options: { gap?: number; align?: "start" | "center" | "end" | "stretch" } = {},
): LayoutChild {
  return {
    id,
    type: "row",
    gap: options.gap ?? 8,
    align: options.align ?? "center",
    children,
  };
}

function column(id: string, children: LayoutChild[], gap = 6): LayoutChild {
  return { id, type: "column", gap, children };
}

/**
 * A dogfood wireframe of the plugin's own review workspace: the artifact
 * header, agent card, tab bar and the Review tab contents. It exists so the
 * plugin can be reviewed and annotated in its own UI.
 */
export function createPluginWorkspaceDocument(): WireframeDocument {
  const artifactCard = {
    id: "artifact-card",
    type: "card" as const,
    title: "Artifact",
    padding: 10,
    gap: 6,
    children: [
      row("artifact-badges", [
        text("artifact-revision", "rev-001", { width: 56 }),
        text("artifact-board", "board attached", { width: 100 }),
        text("artifact-mode", "edit mode", { width: 74 }),
      ]),
      text("artifact-title", "Wireframer review workspace", { height: 20 }),
      text("artifact-id", "plugin-workspace", { muted: true }),
      text("artifact-source", "source: artifact store", { height: 16, muted: true, typography: { fontSize: 12 } }),
      text("artifact-screens", "Workspace 1440×1000 · desktop", { height: 16, muted: true, typography: { fontSize: 12 } }),
    ],
  };

  const agentCard = {
    id: "agent-card",
    type: "card" as const,
    title: "Agent",
    padding: 10,
    gap: 6,
    children: [
      row("agent-row", [
        text("agent-name", "build", { width: 80 }),
        text("agent-status", "Working", { width: 80, muted: true }),
      ]),
      text("agent-model", "provider/model", { height: 16, muted: true, typography: { fontSize: 12 } }),
      button("interrupt-agent", "Interrupt", { height: 30 }),
      button("submit-review", "Submit review to agent", { height: 30, variant: "primary" }),
    ],
  };

  const tabs = row(
    "workspace-tabs",
    [
      button("tab-review", "Review", { width: 92, height: 28, variant: "secondary" }),
      button("tab-revisions", "Revisions", { width: 92, height: 28, variant: "ghost" }),
      button("tab-mapping", "Mapping", { width: 92, height: 28, variant: "ghost" }),
    ],
    { gap: 6 },
  );

  const selectedTarget = {
    id: "selected-target",
    type: "card" as const,
    title: "Selected target",
    padding: 8,
    gap: 4,
    children: [
      text("selected-empty", "Select one or more objects on the canvas.", { height: 30, muted: true }),
    ],
  };

  const annotations = {
    id: "annotations-section",
    type: "container" as const,
    padding: 0,
    gap: 6,
    children: [
      text("annotations-label", "Annotations", { height: 16, typography: { fontWeight: 600 } }),
      {
        id: "annotation-composer",
        type: "card" as const,
        padding: 8,
        gap: 6,
        children: [
          row("composer-kinds", [
            button("composer-pin", "Pin", { width: 120, height: 28, variant: "secondary" }),
            button("composer-area", "Area", { width: 120, height: 28, variant: "ghost" }),
          ]),
          { id: "composer-input", type: "input" as const, placeholder: "What should change?", height: 44 },
          button("add-note", "Add note", { width: 90, height: 30, variant: "primary" }),
        ],
      },
      row("annotation-stats-row", [
        text("annotation-stats", "1 open · 0 resolved", { width: 160, height: 16, muted: true, typography: { fontSize: 12 } }),
        button("copy-prompt", "Copy prompt", { width: 100, height: 24, variant: "ghost" }),
      ], { gap: 8 }),
      {
        id: "annotation-card",
        type: "card" as const,
        padding: 8,
        gap: 4,
        children: [
          row("annotation-row", [
            text("annotation-id", "ann-001", { width: 70 }),
            text("annotation-kind", "pin", { width: 40, muted: true }),
          ]),
          text("annotation-body", "Show the model next to the agent status.", {
            height: 30,
            typography: { fontSize: 12 },
          }),
          text("annotation-meta", "workspace · on agent-card · reviewer", { height: 16, muted: true, typography: { fontSize: 12 } }),
          row("annotation-actions", [
            button("resolve-note", "Resolve", { width: 70, height: 24, variant: "ghost" }),
            button("edit-note", "Edit", { width: 50, height: 24, variant: "ghost" }),
            button("delete-note", "Delete", { width: 60, height: 24, variant: "ghost" }),
          ], { gap: 4 }),
        ],
      },
      button("revision-prompt", "Revision prompt", { height: 26, variant: "ghost" }),
    ],
  };

  return {
    schemaVersion: 1,
    id: "plugin-workspace",
    title: "Wireframer review workspace",
    description:
      "Wireframe of the plugin's own review and annotation workspace (Review tab).",
    metadata: {
      kind: "self",
      purpose: "Review and annotate the plugin UI itself",
    },
    designTokens: {
      spacingUnit: 8,
      colors: {
        text: "#111827",
        mutedText: "#6b7280",
        border: "#d1d5db",
        surface: "#ffffff",
        surfaceMuted: "#f3f4f6",
      },
      typography: { fontFamily: "Inter", sizes: { body: 14, label: 12 } },
    },
    screens: [
      {
        id: "workspace",
        title: "Review workspace",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Default Review tab. Revisions and Mapping share the tab bar; the sidebar scrolls.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "app-header",
              type: "container",
              height: 48,
              padding: 12,
              gap: 0,
              children: [
                row("app-header-row", [
                  { id: "logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                  text("app-milestone", "Milestone 8 · live review workspace", { width: 260, height: 16, muted: true, typography: { fontSize: 12 } }),
                  text("app-context", "plugin-workspace · Review tab", { width: 300, height: 16, muted: true, typography: { fontSize: 12 } }),
                ], { gap: 12 }),
              ],
            },
            {
              id: "app-toolbar",
              type: "container",
              height: 48,
              padding: 10,
              gap: 0,
              children: [
                row("toolbar-actions", [
                  button("reload-revision", "Reload revision", { width: 130 }),
                  button("save-snapshot", "Save snapshot", { width: 120 }),
                  button("restore-snapshot", "Restore snapshot", { width: 140 }),
                  button("lock-wireframe", "Lock wireframe", { width: 160 }),
                ], { gap: 8 }),
              ],
            },
            {
              id: "workspace-main",
              type: "row",
              gap: 0,
              align: "stretch",
              children: [
                {
                  id: "board-canvas",
                  type: "card",
                  title: "Board canvas",
                  width: 1096,
                  height: 904,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("canvas-hint", "Excalidraw scene · semantic wireframe and review markers", { height: 18, muted: true }),
                    {
                      id: "canvas-area",
                      type: "container",
                      height: 780,
                      padding: 16,
                      gap: 10,
                      children: [
                        text("canvas-note", "Wireframe rendered by the board adapter", { height: 18, muted: true }),
                        {
                          id: "canvas-annotations",
                          type: "container",
                          height: 480,
                          padding: 12,
                          gap: 8,
                          children: [
                            text("canvas-annotation-pin", "①  Pin annotation on an element", { height: 18 }),
                            text("canvas-annotation-area", "▢  Area annotation around a group", { height: 18, muted: true }),
                          ],
                        },
                      ],
                    },
                  ],
                },
                {
                  id: "workspace-sidebar",
                  type: "container",
                  width: 344,
                  height: 904,
                  padding: 12,
                  gap: 8,
                  children: [
                    artifactCard,
                    agentCard,
                    tabs,
                    selectedTarget,
                    annotations,
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  };
}
