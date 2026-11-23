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

/** Vertical icon rail for the two sidebar groups. */
function sidebarRail(
  prefix: string,
  active: "artifact" | "review",
  badge?: number,
): LayoutChild {
  const id = (name: string) => (prefix ? `${prefix}-${name}` : name);
  return {
    id: id("sidebar-rail"),
    type: "container",
    width: 64,
    padding: 6,
    gap: 8,
    align: "end",
    children: [
      row(
        id("rail-artifact-row"),
        [
          button(id("sidebar-tab-artifact-revisions"), "▣", {
            width: 30,
            height: 30,
            variant: active === "artifact" ? "secondary" : "ghost",
          }),
        ],
        { gap: 2 },
      ),
      row(
        id("rail-review-row"),
        [
          button(id("sidebar-tab-review-mapping"), "☰", {
            width: 30,
            height: 30,
            variant: active === "review" ? "secondary" : "ghost",
          }),
          ...(badge
            ? [
                button(id("review-badge"), String(badge), {
                  width: 18,
                  height: 18,
                  variant: "primary",
                }),
              ]
            : []),
        ],
        { gap: 2 },
      ),
    ],
  };
}

/**
 * A dogfood wireframe of the plugin's own review workspace: the artifact
 * header, agent card, tab bar and the Review tab contents. It exists so the
 * plugin can be reviewed and annotated in its own UI.
 */
export function createPluginWorkspaceDocument(): WireframeDocument {
  const artifactPanel = {
    id: "artifact-panel",
    type: "container" as const,
    padding: 0,
    gap: 6,
    children: [
      row(
        "artifact-tabs",
        [
          button("tab-artifact", "Artifact", {
            width: 96,
            height: 28,
            variant: "secondary",
          }),
          button("tab-revisions", "Revisions", {
            width: 96,
            height: 28,
            variant: "ghost",
          }),
        ],
        { gap: 6 },
      ),
      {
        id: "artifact-card",
        type: "card" as const,
        padding: 10,
        gap: 6,
        children: [
          {
            id: "artifact-select",
            type: "select" as const,
            label: "Artifact",
            placeholder: "plugin-workspace",
            options: ["plugin-workspace", "settings-api-keys"],
            searchable: true,
            height: 30,
          },
          row(
            "artifact-badges",
            [
              text("artifact-revision", "rev-NNN", {
                width: 50,
                height: 16,
                typography: { fontSize: 12 },
              }),
              text("artifact-current", "current", {
                width: 46,
                height: 16,
                muted: true,
                typography: { fontSize: 12 },
              }),
              button("artifact-mode", "Edit mode", {
                width: 74,
                height: 20,
                variant: "secondary",
              }),
            ],
            { gap: 6 },
          ),
          text("artifact-title", "Wireframer review workspace", { height: 20 }),
          button("approve-revision", "Approve revision", {
            height: 28,
            variant: "secondary",
          }),
          button("build-revision", "Build approved revision", {
            height: 28,
            variant: "secondary",
          }),
          text("build-busy-hint", "Disabled while the agent is working.", {
            height: 16,
            muted: true,
            typography: { fontSize: 12 },
          }),
        ],
      },
    ],
  };

  const agentCard = {
    id: "agent-card",
    type: "card" as const,
    title: "Agent",
    padding: 10,
    gap: 6,
    children: [
      row(
        "agent-status-row",
        [
          text("agent-status", "Working", { width: 84, muted: true }),
        ],
        { gap: 6 },
      ),
      {
        id: "agent-select",
        type: "select" as const,
        label: "Agent",
        placeholder: "build",
        options: ["build", "plan"],
        searchable: true,
        height: 30,
      },
      {
        id: "model-select",
        type: "select" as const,
        label: "Model",
        placeholder: "provider/model",
        options: ["provider/model", "provider/faster-model"],
        searchable: true,
        height: 30,
      },
      button("interrupt-agent", "Interrupt", { height: 28 }),
      button("submit-review", "Submit review to agent", {
        height: 28,
        variant: "ghost",
      }),
      text("agent-reconnect-note", "Reconnect appears when disconnected.", {
        width: 280,
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
    ],
  };

  const tabs = row(
    "workspace-tabs",
    [
      button("tab-review", "Review", { width: 96, height: 28, variant: "secondary" }),
      button("tab-mapping", "Mapping", { width: 96, height: 28, variant: "ghost" }),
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
      text("agent-feedback-label", "Agent feedback · 1 open", { height: 16, typography: { fontWeight: 600 } }),
      {
        id: "agent-feedback-card",
        type: "card" as const,
        padding: 8,
        gap: 4,
        children: [
          row("agent-feedback-row", [
            text("agent-feedback-id", "ann-002", { width: 70 }),
            text("agent-feedback-source", "agent", { width: 40, muted: true }),
          ]),
          text("agent-feedback-body", "Should the empty state keep the same copy?", {
            height: 30,
            typography: { fontSize: 12 },
          }),
          text("agent-feedback-meta", "workspace · on empty-state · agent", { height: 16, muted: true, typography: { fontSize: 12 } }),
          row("agent-feedback-actions", [
            button("dismiss-agent-feedback", "Dismiss", { width: 70, height: 24, variant: "ghost" }),
            button("reply-agent-feedback", "Reply", { width: 60, height: 24, variant: "ghost" }),
            text("agent-feedback-replies", "1 reply", { width: 50, height: 16, muted: true, typography: { fontSize: 12 } }),
          ], { gap: 4 }),
        ],
      },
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
            text("annotation-replies", "2 replies", { width: 56, height: 16, muted: true, typography: { fontSize: 12 } }),
          ], { gap: 6 }),
          text("annotation-body", "Show the model next to the agent status.", {
            height: 30,
            typography: { fontSize: 12 },
          }),
          text("annotation-meta", "workspace · on agent-card · reviewer", { height: 16, muted: true, typography: { fontSize: 12 } }),
          {
            id: "annotation-thread",
            type: "container" as const,
            padding: 6,
            gap: 4,
            children: [
              row("thread-reply-agent", [
                text("thread-agent-author", "agent", { width: 44, height: 16, muted: true, typography: { fontSize: 12 } }),
                text("thread-agent-time", "2m", { width: 30, height: 16, muted: true, typography: { fontSize: 12 } }),
              ], { gap: 6 }),
              text("thread-agent-body", "Updated in rev-006; the destructive style is intentional.", {
                height: 30,
                typography: { fontSize: 12 },
              }),
              row("thread-reply-reviewer", [
                text("thread-reviewer-author", "reviewer", { width: 60, height: 16, muted: true, typography: { fontSize: 12 } }),
                text("thread-reviewer-time", "1m", { width: 30, height: 16, muted: true, typography: { fontSize: 12 } }),
              ], { gap: 6 }),
              text("thread-reviewer-body", "Makes sense — keep it.", {
                height: 16,
                typography: { fontSize: 12 },
              }),
              row("thread-reply-composer", [
                { id: "thread-reply-input", type: "input" as const, placeholder: "Reply…", height: 30 },
                button("send-thread-reply", "Send", { width: 56, height: 28, variant: "secondary" }),
              ], { gap: 6 }),
            ],
          },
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
          "Tabbed sidebar: vertical icon tabs sit on the right edge and switch between the Artifact & revisions group and the Review/Mapping group. This screen shows the Review/Mapping group with its Review inner tab. The Artifact & revisions group has its own Artifact/Revisions inner tabs. When Review/Mapping is inactive and new agent annotations arrive, its tab icon shows a count badge. Annotations are threads; reviewer and agent replies appear under the root note with author/time and either side can reply. Root status drives counts and gates; replies do not add open notes. Board markers show the reply count. See the Artifact and Revisions screens for the other group and the fixed-height history card.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "app-topbar",
              type: "container",
              height: 84,
              padding: 10,
              gap: 4,
              children: [
                row("app-topbar-row", [
                  { id: "logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                  text("app-spacer", " ", { height: 1 }),
                  button("reload-revision", "Reload revision", { width: 130 }),
                  button("save-snapshot", "Save snapshot", { width: 120 }),
                  button("restore-snapshot", "Restore snapshot", { width: 140 }),
                ], { gap: 12 }),
                row("app-topbar-tooltip-row", [
                  text("tooltip-spacer", " ", { width: 1010, height: 1 }),
                  {
                    id: "topbar-tooltip",
                    type: "tooltip" as const,
                    text: "Reload revision — re-render the current revision",
                    width: 300,
                    height: 26,
                  },
                ], { gap: 12 }),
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
                  height: 916,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("canvas-hint", "Excalidraw scene · semantic wireframe and review markers", { height: 18, muted: true }),
                    {
                      id: "canvas-area",
                      type: "container",
                      height: 792,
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
                            text("canvas-annotation-pin", "①  Pin annotation · 2 replies", { height: 18 }),
                            text("canvas-annotation-area", "▢  Area annotation around a group", { height: 18, muted: true }),
                            text("canvas-agent-feedback", "②  Agent feedback · 1 reply", { height: 18, muted: true }),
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
                  height: 916,
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "workspace-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        {
                          id: "sidebar-content",
                          type: "container",
                          width: 280,
                          padding: 12,
                          gap: 6,
                          children: [agentCard, tabs, selectedTarget, annotations],
                        },
                        sidebarRail("", "review"),
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      {
        id: "artifact-tab",
        title: "Artifact & revisions — Artifact",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Artifact & revisions group active on the Artifact inner tab. The vertical icon rail switches groups; the Review/Mapping tab is inactive and shows a badge with the number of new agent annotations. The artifact card keeps the selector, approve/build actions and current/current-ui state. See the Revisions screen for the history inner tab.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "art-topbar",
              type: "container",
              height: 52,
              padding: 12,
              gap: 0,
              children: [
                row("art-topbar-row", [
                  { id: "art-logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("art-app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                ], { gap: 12 }),
              ],
            },
            {
              id: "art-workspace-main",
              type: "row",
              gap: 0,
              align: "stretch",
              children: [
                {
                  id: "art-board-canvas",
                  type: "card",
                  title: "Board canvas",
                  width: 1096,
                  height: 948,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("art-canvas-note", "Excalidraw scene stays in place while the sidebar group changes.", { height: 18, muted: true }),
                  ],
                },
                {
                  id: "art-sidebar",
                  type: "container",
                  width: 344,
                  height: 948,
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "art-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        {
                          id: "art-sidebar-content",
                          type: "container",
                          width: 280,
                          padding: 12,
                          gap: 6,
                          children: [artifactPanel],
                        },
                        sidebarRail("art", "artifact", 3),
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      {
        id: "revisions",
        title: "Revisions tab",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Artifact & revisions group active on the Revisions inner tab. The history card has a fixed height and scrolls internally. The Review/Mapping vertical tab is inactive and shows a count badge for new agent annotations. Approved and historical states remain separate; discard and the semantic diff live in this card.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "rev-topbar",
              type: "container",
              height: 52,
              padding: 12,
              gap: 0,
              children: [
                row("rev-topbar-row", [
                  { id: "rev-logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("rev-app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                ], { gap: 12 }),
              ],
            },
            {
              id: "rev-workspace-main",
              type: "row",
              gap: 0,
              align: "stretch",
              children: [
                {
                  id: "rev-board-canvas",
                  type: "card",
                  title: "Board canvas",
                  width: 1096,
                  height: 948,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("rev-canvas-note", "Excalidraw scene stays in place while revision history scrolls.", { height: 18, muted: true }),
                  ],
                },
                {
                  id: "rev-sidebar",
                  type: "container",
                  width: 344,
                  height: 948,
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "rev-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        {
                          id: "rev-sidebar-content",
                          type: "container",
                          width: 280,
                          padding: 12,
                          gap: 6,
                          children: [
                        {
                          id: "rev-artifact-panel",
                          type: "container",
                          padding: 0,
                          gap: 6,
                          children: [
                            row("rev-artifact-tabs", [
                              button("rev-tab-artifact", "Artifact", { width: 96, height: 28, variant: "ghost" }),
                              button("rev-tab-revisions", "Revisions", { width: 96, height: 28, variant: "secondary" }),
                            ], { gap: 6 }),
                            {
                              id: "revision-history-card",
                              type: "card",
                              padding: 10,
                              gap: 6,
                              height: 250,
                              children: [
                                text("revision-history-title", "Revision history · fixed height", { height: 16, typography: { fontWeight: 600 } }),
                                row("revision-row-rev-008", [
                                  text("revision-id-rev-008", "rev-008", { width: 58 }),
                                  text("revision-current-ui", "current-ui", { width: 70, height: 16, typography: { fontSize: 12 } }),
                                  text("revision-approved", "approved", { width: 64, height: 16, muted: true, typography: { fontSize: 12 } }),
                                ], { gap: 6 }),
                                text("revision-meta-rev-008", "0 open · 0 resolved · built into the app", { height: 16, muted: true, typography: { fontSize: 12 } }),
                                row("revision-row-rev-007", [
                                  text("revision-id-rev-007", "rev-007", { width: 58 }),
                                  text("revision-approved-rev-007", "approved", { width: 64, height: 16, muted: true, typography: { fontSize: 12 } }),
                                  text("revision-historical", "historical", { width: 64, height: 16, muted: true, typography: { fontSize: 12 } }),
                                ], { gap: 6 }),
                                text("revision-meta-rev-007", "1 open · 2 resolved · not built", { height: 16, muted: true, typography: { fontSize: 12 } }),
                                row("revision-row-rev-006", [
                                  text("revision-id-rev-006", "rev-006", { width: 58 }),
                                  text("revision-pending", "pending", { width: 58, height: 16, muted: true, typography: { fontSize: 12 } }),
                                ], { gap: 6 }),
                                text("revision-meta-rev-006", "0 open · 0 resolved · not built", { height: 16, muted: true, typography: { fontSize: 12 } }),
                                text("revision-scroll-hint", "↕ scrolls inside the fixed-height card", { height: 16, muted: true, typography: { fontSize: 12 } }),
                              ],
                            },
                            text("revision-card-note", "The card clips and scrolls; it never pushes the agent card down.", { height: 28, muted: true, typography: { fontSize: 12 } }),
                            button("revision-discard", "Discard revision", { height: 28, variant: "secondary" }),
                            text("revision-diff-label", "Changes in this revision · +3 / -1", { height: 16, muted: true, typography: { fontSize: 12 } }),
                          ],
                        },
                      ],
                    },
                    sidebarRail("rev", "artifact", 3),
                  ],
                },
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
