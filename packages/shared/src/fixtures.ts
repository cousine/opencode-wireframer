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

/** Semantic colour accents used by the self-wireframe and the app UI. */
const WORKSPACE_COLORS = {
  accent: "#4f46e5",
  accentSoft: "#e0e7ff",
  accentBorder: "#6366f1",
  accentText: "#3730a3",
  success: "#059669",
  successSoft: "#ecfdf5",
  successBorder: "#34d399",
  successText: "#047857",
  danger: "#dc2626",
  dangerSoft: "#fef2f2",
  dangerBorder: "#f87171",
  dangerText: "#b91c1c",
  info: "#2563eb",
  infoSoft: "#eff6ff",
  infoBorder: "#93c5fd",
  infoText: "#1d4ed8",
  annotation: "#b45309",
  annotationSoft: "#fef3c7",
  annotationBorder: "#fbbf24",
  annotationText: "#92400e",
  violetText: "#6d28d9",
  violetSoft: "#f5f3ff",
  violetBorder: "#c4b5fd",
  tealText: "#0f766e",
  skyText: "#0369a1",
  slateText: "#475569",
} as const;

interface TextOptions {
  width?: number;
  height?: number;
  muted?: boolean;
  typography?: {
    fontSize?: number;
    fontWeight?: 400 | 500 | 600 | 700;
    color?: string;
  };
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
  options: {
    width?: number;
    height?: number;
    variant?: "primary" | "secondary" | "ghost";
    background?: string;
    border?: string;
    color?: string;
  } = {},
) {
  return {
    id,
    type: "button" as const,
    label,
    width: options.width,
    height: options.height ?? 32,
    ...(options.variant ? { variant: options.variant } : {}),
    ...(options.background ? { background: options.background } : {}),
    ...(options.border ? { border: options.border } : {}),
    ...(options.color ? { typography: { color: options.color } } : {}),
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

/** Dark left edge that doubles as a drag handle for resizing the sidebar. */
function sidebarLeftBorder(prefix: string, height: number): LayoutChild {
  const id = (name: string) => (prefix ? `${prefix}-${name}` : name);
  const gripHeight = 40;
  const spacer = Math.max(0, Math.round((height - gripHeight) / 2));
  return {
    id: id("sidebar-left-border"),
    type: "container",
    width: 4,
    height,
    padding: 0,
    gap: 0,
    align: "center",
    background: "#d1d5db",
    children: [
      text(id("sidebar-resize-top"), " ", { height: spacer }),
      {
        id: id("sidebar-resize-grip"),
        type: "container",
        width: 2,
        height: gripHeight,
        padding: 0,
        gap: 0,
        background: "#9ca3af",
        children: [
          text(id("sidebar-resize-grip-fill"), " ", {
            width: 1,
            height: 1,
          }),
        ],
      },
      text(id("sidebar-resize-bottom"), " ", { height: spacer }),
    ],
  };
}

/** Vertical icon rail for the sidebar groups. */
function sidebarRail(
  prefix: string,
  active: "artifact" | "agent" | "review",
  options: { badge?: number; working?: boolean; height: number },
): LayoutChild {
  const id = (name: string) => (prefix ? `${prefix}-${name}` : name);
  const variant = (tab: typeof active) =>
    active === tab ? "secondary" : "ghost";
  const { badge, working, height } = options;
  return {
    id: id("sidebar-rail"),
    type: "container",
    width: 68,
    height,
    background: "#e5e7eb",
    padding: 6,
    gap: 8,
    align: "end",
    children: [
      row(
        id("rail-agent-row"),
        [
          button(id("sidebar-tab-agent"), "🤖", {
            width: 30,
            height: 30,
            variant: variant("agent"),
            ...(active === "agent"
              ? {
                  background: WORKSPACE_COLORS.accentSoft,
                  border: WORKSPACE_COLORS.accentBorder,
                  color: WORKSPACE_COLORS.accentText,
                }
              : {}),
          }),
          ...(working
            ? [
                text(id("sidebar-agent-progress"), "◔", {
                  width: 14,
                  height: 18,
                  typography: {
                    fontSize: 14,
                    color: WORKSPACE_COLORS.accentText,
                  },
                }),
              ]
            : []),
        ],
        { gap: 2 },
      ),
      row(
        id("rail-artifact-row"),
        [
          button(id("sidebar-tab-artifact-revisions"), "▣", {
            width: 30,
            height: 30,
            variant: variant("artifact"),
            ...(active === "artifact"
              ? {
                  background: WORKSPACE_COLORS.accentSoft,
                  border: WORKSPACE_COLORS.accentBorder,
                  color: WORKSPACE_COLORS.accentText,
                }
              : {}),
          }),
        ],
        { gap: 2 },
      ),
      row(
        id("rail-review-row"),
        [
          button(id("sidebar-tab-review-mapping"), "💬", {
            width: 30,
            height: 30,
            variant: variant("review"),
            ...(active === "review"
              ? {
                  background: WORKSPACE_COLORS.accentSoft,
                  border: WORKSPACE_COLORS.accentBorder,
                  color: WORKSPACE_COLORS.accentText,
                }
              : {}),
          }),
          ...(badge
            ? [
                button(id("review-badge"), String(badge), {
                  width: 18,
                  height: 18,
                  variant: "primary",
                  background: WORKSPACE_COLORS.accent,
                  color: "#ffffff",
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
  const artifactCard = {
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
          text("artifact-current", "latest", {
            width: 46,
            height: 16,
            typography: {
              fontSize: 12,
              color: WORKSPACE_COLORS.accentText,
            },
          }),
          text("artifact-approved-state", "approved", {
            width: 64,
            height: 16,
            typography: {
              fontSize: 12,
              color: WORKSPACE_COLORS.successText,
            },
          }),
          button("artifact-mode", "Edit mode", {
            width: 74,
            height: 20,
            variant: "secondary",
            background: WORKSPACE_COLORS.accentSoft,
            border: WORKSPACE_COLORS.accentBorder,
            color: WORKSPACE_COLORS.accentText,
          }),
        ],
        { gap: 6 },
      ),
      text("artifact-title", "Wireframer review workspace", { height: 20 }),
      row("artifact-actions", [
        button("approve-revision", "Disapprove revision", {
          width: 140,
          height: 28,
          variant: "secondary",
          background: WORKSPACE_COLORS.dangerSoft,
          border: WORKSPACE_COLORS.dangerBorder,
          color: WORKSPACE_COLORS.dangerText,
        }),
        button("build-revision", "Build revision", {
          width: 105,
          height: 28,
          variant: "secondary",
          background: WORKSPACE_COLORS.accent,
          color: "#ffffff",
        }),
      ], { gap: 6 }),
      text("build-busy-hint", "Approved but not built · toggles to Disapprove.", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
    ],
  };

  const revisionHistoryCard = {
    id: "revision-history-card",
    type: "card" as const,
    padding: 10,
    gap: 6,
    height: 680,
    children: [
      text("revision-history-title", "Revision history · fills available height", {
        height: 16,
        typography: {
          fontWeight: 600,
          color: WORKSPACE_COLORS.violetText,
        },
      }),
      row("revision-row-rev-008", [
        text("revision-id-rev-008", "rev-008", { width: 58 }),
        text("revision-latest", "latest", {
          width: 44,
          height: 16,
          typography: {
            fontSize: 12,
            color: WORKSPACE_COLORS.accentText,
          },
        }),
        text("revision-current-ui", "current-ui", {
          width: 70,
          height: 16,
          typography: {
            fontSize: 12,
            color: WORKSPACE_COLORS.successText,
          },
        }),
        text("revision-approved", "approved", {
          width: 64,
          height: 16,
          typography: {
            fontSize: 12,
            color: WORKSPACE_COLORS.successText,
          },
        }),
      ], { gap: 6 }),
      text("revision-meta-rev-008", "0 open · 0 resolved · built into the app", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
      row("revision-row-rev-007", [
        text("revision-id-rev-007", "rev-007", { width: 58 }),
        text("revision-approved-rev-007", "approved", {
          width: 64,
          height: 16,
          muted: true,
          typography: { fontSize: 12 },
        }),
        text("revision-historical", "historical", {
          width: 64,
          height: 16,
          muted: true,
          typography: { fontSize: 12 },
        }),
      ], { gap: 6 }),
      text("revision-meta-rev-007", "1 open · 2 resolved · not built", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
      row("revision-row-rev-006", [
        text("revision-id-rev-006", "rev-006", { width: 58 }),
        text("revision-pending", "pending", {
          width: 58,
          height: 16,
          typography: {
            fontSize: 12,
            color: WORKSPACE_COLORS.annotationText,
          },
        }),
      ], { gap: 6 }),
      text("revision-meta-rev-006", "0 open · 0 resolved · not built", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
      text("revision-scroll-hint", "↕ revisions scroll inside this card", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
      text("approve-hover-note", "Approve hover · darker fill and border", {
        height: 16,
        muted: true,
        typography: { fontSize: 11 },
      }),
      text("review-badge-note", "Rail badge · annotations not yet submitted", {
        height: 16,
        muted: true,
        typography: { fontSize: 11 },
      }),
      button("open-diff-dialog", "Changes in this revision", {
        height: 28,
        variant: "ghost",
        color: WORKSPACE_COLORS.violetText,
      }),
    ],
  };

  const artifactPanel = {
    id: "artifact-panel",
    type: "container" as const,
    padding: 0,
    gap: 6,
    children: [
      text("artifact-section-title", "Artifact", {
        height: 16,
        typography: {
          fontWeight: 600,
          color: WORKSPACE_COLORS.accentText,
        },
      }),
      artifactCard,
      text("revisions-section-title", "Revisions", {
        height: 16,
        typography: {
          fontWeight: 600,
          color: WORKSPACE_COLORS.violetText,
        },
      }),
      revisionHistoryCard,
      text("revision-card-note", "Artifact stays pinned; only the revision list scrolls.", {
        height: 28,
        muted: true,
        typography: { fontSize: 12 },
      }),
    ],
  };

  const agentCard = {
    id: "agent-card",
    type: "card" as const,
    title: "Agent",
    padding: 10,
    gap: 6,
    typography: { color: WORKSPACE_COLORS.infoText },
    children: [
      row(
        "agent-status-row",
        [
          text("agent-status", "Working", {
            width: 84,
            typography: { color: WORKSPACE_COLORS.infoText },
          }),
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
      row("agent-actions", [
        button("interrupt-agent", "Interrupt", {
          width: 100,
          height: 28,
          variant: "ghost",
        }),
        button("submit-review", "Submit review", {
          width: 120,
          height: 28,
          variant: "primary",
          background: WORKSPACE_COLORS.accent,
          color: "#ffffff",
        }),
      ], { gap: 6 }),
      text("submit-review-hint", "Add or reopen a note before submitting.", {
        width: 260,
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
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
      button("tab-mapping", "Elements", { width: 96, height: 28, variant: "ghost" }),
    ],
    { gap: 6 },
  );

  const pinnedReviewActions = {
    id: "workspace-pinned-actions",
    type: "container" as const,
    padding: 0,
    gap: 4,
    children: [
      button("workspace-submit-review", "Submit review to agent", {
        height: 30,
        variant: "primary",
        background: WORKSPACE_COLORS.accent,
        color: "#ffffff",
      }),
      text("workspace-pinned-note", "Pinned · does not scroll with the list.", {
        height: 16,
        muted: true,
        typography: { fontSize: 12 },
      }),
    ],
  };

  const selectedTarget = {
    id: "selected-target",
    type: "card" as const,
    title: "Selected target",
    padding: 8,
    gap: 4,
    typography: { color: WORKSPACE_COLORS.skyText },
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
      text("annotations-label", "Annotations", {
        height: 16,
        typography: {
          fontWeight: 600,
          color: WORKSPACE_COLORS.annotationText,
        },
      }),
      text("agent-feedback-label", "Agent feedback · 1 open", {
        height: 16,
        typography: {
          fontWeight: 600,
          color: WORKSPACE_COLORS.infoText,
        },
      }),
      {
        id: "agent-feedback-card",
        type: "card" as const,
        background: WORKSPACE_COLORS.infoSoft,
        border: WORKSPACE_COLORS.infoBorder,
        padding: 8,
        gap: 4,
        children: [
          row("agent-feedback-row", [
            text("agent-feedback-id", "ann-002", { width: 70 }),
            text("agent-feedback-source", "agent", {
              width: 40,
              typography: {
                fontSize: 12,
                color: WORKSPACE_COLORS.infoText,
              },
            }),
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
            button("composer-pin", "Pin", {
              width: 120,
              height: 28,
              variant: "secondary",
              background: WORKSPACE_COLORS.accentSoft,
              border: WORKSPACE_COLORS.accentBorder,
              color: WORKSPACE_COLORS.accentText,
            }),
            button("composer-area", "Area", { width: 120, height: 28, variant: "ghost" }),
          ]),
          { id: "composer-input", type: "input" as const, placeholder: "What should change?", height: 44 },
          button("add-note", "Add note", {
            width: 90,
            height: 30,
            variant: "primary",
            background: WORKSPACE_COLORS.accent,
            color: "#ffffff",
          }),
        ],
      },
      row("annotation-stats-row", [
        text("annotation-stats", "1 open · 0 resolved", { width: 160, height: 16, muted: true, typography: { fontSize: 12 } }),
        button("copy-prompt", "Copy prompt", { width: 100, height: 24, variant: "ghost" }),
      ], { gap: 8 }),
      {
        id: "annotation-card",
        type: "card" as const,
        border: WORKSPACE_COLORS.annotationBorder,
        padding: 8,
        gap: 4,
        children: [
          row("annotation-row", [
            text("annotation-id", "ann-001", { width: 70 }),
            text("annotation-kind", "pin", { width: 40, muted: true }),
            text("annotation-replies", "2 replies", { width: 56, height: 16, muted: true, typography: { fontSize: 12 } }),
            button("annotation-focus-badge", "focused", {
              width: 60,
              height: 16,
              background: WORKSPACE_COLORS.annotationSoft,
              border: WORKSPACE_COLORS.annotationBorder,
              color: WORKSPACE_COLORS.annotationText,
            }),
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
            button("resolve-note", "Resolve", {
              width: 70,
              height: 24,
              variant: "ghost",
              color: WORKSPACE_COLORS.successText,
            }),
            button("edit-note", "Edit", {
              width: 50,
              height: 24,
              variant: "ghost",
              color: WORKSPACE_COLORS.accentText,
            }),
            button("delete-note", "Delete", {
              width: 60,
              height: 24,
              variant: "ghost",
              color: WORKSPACE_COLORS.dangerText,
            }),
          ], { gap: 4 }),
        ],
      },
      button("revision-prompt", "Revision prompt", {
        height: 30,
        variant: "secondary",
        background: WORKSPACE_COLORS.accentSoft,
        border: WORKSPACE_COLORS.accentBorder,
        color: WORKSPACE_COLORS.accentText,
      }),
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
        sidebar: "#f3f4f6",
        rail: "#e5e7eb",
        handle: "#d1d5db",
        accent: "#4f46e5",
        accentSoft: "#e0e7ff",
        success: "#059669",
        successSoft: "#ecfdf5",
        danger: "#dc2626",
        dangerSoft: "#fef2f2",
        info: "#2563eb",
        infoSoft: "#eff6ff",
        annotation: "#b45309",
        annotationSoft: "#fef3c7",
      },
      typography: { fontFamily: "Inter", sizes: { body: 14, label: 12 } },
    },
    screens: [
      {
        id: "workspace",
        title: "Review workspace",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Tabbed sidebar: vertical icon tabs sit on the right edge for Artifact & revisions, Agent and Review/Mapping. This screen shows the Review/Mapping group with its Review inner tab; the second inner tab is Elements. The agent card has its own tab. Submit review sits above the Selected target card in a pinned block and stays visible while the review list scrolls. The Agent tab is at the top of the rail. Clicking an annotation on the canvas switches to this Review group and scrolls the focused annotation card into view; the card is outlined and marked focused. Revision prompt is a secondary button that opens a modal dialog. Canvas highlights are clipped to the board, so highlighting an element never changes page height or adds a scrollbar. The sidebar has no status footer; transient status appears as toasts instead. Hovering a rail tab shows its name in a tooltip. The Agent tab shows a progress circle while the agent is working. The sidebar uses a light gray surface with a narrow dark left resize handle; the rail has its own slightly darker gray surface that spans the full sidebar height and leaves right padding for badges. Drag the narrow left handle to resize the sidebar. When Review/Mapping is inactive and annotations are not yet submitted, its tab icon shows a count badge. Annotations are threads; reviewer and agent replies appear under the root note with author/time and either side can reply. Root status drives counts and gates; replies do not add open notes. Board markers show the reply count. See the Agent, Elements and Artifact screens for the other states.",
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
                  background: "#f3f4f6",
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "workspace-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        sidebarLeftBorder("", 916),
                        {
                          id: "sidebar-content",
                          type: "container",
                          width: 272,
                          padding: 12,
                          gap: 6,
                          children: [
                            tabs,
                            pinnedReviewActions,
                            selectedTarget,
                            annotations,
                          ],
                        },
                        sidebarRail("", "review", { working: true, height: 916 }),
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
        id: "agent-tab",
        title: "Agent",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Agent group active. The agent card owns the status, agent/model selects, Reconnect when disconnected and a horizontal Interrupt / Submit review row. The Agent tab is at the top of the rail. A hover tooltip shows its name; every rail tab has an equivalent tooltip with its own name. The Agent tab shows a progress circle while the agent is working. The sidebar uses a light gray surface with a narrow dark left resize handle; the rail has its own slightly darker gray surface that spans the full sidebar height and leaves right padding for badges. Drag the narrow left handle to resize the sidebar. The Review/Mapping rail tab is inactive and shows the unsubmitted-annotation badge. Artifact & revisions remains a separate group.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "agent-topbar",
              type: "container",
              height: 52,
              padding: 12,
              gap: 0,
              children: [
                row("agent-topbar-row", [
                  { id: "agent-logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("agent-app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                ], { gap: 12 }),
              ],
            },
            {
              id: "agent-workspace-main",
              type: "row",
              gap: 0,
              align: "stretch",
              children: [
                {
                  id: "agent-board-canvas",
                  type: "card",
                  title: "Board canvas",
                  width: 1096,
                  height: 948,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("agent-canvas-note", "Excalidraw scene stays in place while the agent group is active.", { height: 18, muted: true }),
                  ],
                },
                {
                  id: "agent-sidebar",
                  type: "container",
                  width: 344,
                  height: 948,
                  background: "#f3f4f6",
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "agent-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        sidebarLeftBorder("agent", 948),
                        {
                          id: "agent-sidebar-content",
                          type: "container",
                          width: 272,
                          padding: 12,
                          gap: 6,
                          children: [
                            text("agent-tooltip-spacer", " ", { height: 26 }),
                            row("agent-tooltip-row", [
                              text("agent-tooltip-fill", " ", { height: 1 }),
                              {
                                id: "rail-tab-tooltip-agent",
                                type: "tooltip" as const,
                                text: "Agent",
                                width: 80,
                                height: 26,
                              },
                            ], { gap: 6 }),
                            text("rail-tooltip-note", "Hover a rail tab for its name.", {
                              height: 18,
                              muted: true,
                              typography: { fontSize: 12 },
                            }),
                            agentCard,
                          ],
                        },
                        sidebarRail("agent", "agent", {
                          badge: 1,
                          working: true,
                          height: 948,
                        }),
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
        id: "mapping-tab",
        title: "Elements",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Review/Mapping group active on the Elements inner tab. The selected canvas target is highlighted in the mapping list; the selected row is filled and marked selected. Submit review is pinned above Selected target in the Review tab. The Agent tab is at the top of the rail. Rail tabs reveal their names on hover and the Agent tab shows a progress circle while working. The sidebar uses a light gray surface with a narrow dark left resize handle, and the rail has its own darker surface across the full height with right padding for badges. Drag the narrow left handle to resize the sidebar. The selected row stays highlighted while hovering other rows. The list keeps its expanded/collapsed state and scroll position when switching between Review and Elements or sidebar groups. The Artifact & revisions and Agent rail tabs are inactive. The Review tab remains available for annotations.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "map-topbar",
              type: "container",
              height: 52,
              padding: 12,
              gap: 0,
              children: [
                row("map-topbar-row", [
                  { id: "map-logo", type: "avatar", initials: "W", width: 24, height: 24 },
                  text("map-app-name", "Wireframer", { width: 100, typography: { fontWeight: 600 } }),
                ], { gap: 12 }),
              ],
            },
            {
              id: "map-workspace-main",
              type: "row",
              gap: 0,
              align: "stretch",
              children: [
                {
                  id: "map-board-canvas",
                  type: "card",
                  title: "Board canvas",
                  width: 1096,
                  height: 948,
                  padding: 16,
                  gap: 12,
                  children: [
                    text("map-canvas-note", "Selecting a target on the board highlights its mapping row.", { height: 18, muted: true }),
                  ],
                },
                {
                  id: "map-sidebar",
                  type: "container",
                  width: 344,
                  height: 948,
                  background: "#f3f4f6",
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "map-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        sidebarLeftBorder("map", 948),
                        {
                          id: "map-sidebar-content",
                          type: "container",
                          width: 272,
                          padding: 12,
                          gap: 6,
                          children: [
                            row("map-tabs", [
                              button("map-tab-review", "Review", { width: 96, height: 28, variant: "ghost" }),
                              button("map-tab-mapping", "Elements", { width: 96, height: 28, variant: "secondary" }),
                            ], { gap: 6 }),
                            {
                              id: "map-selected-target",
                              type: "card",
                              title: "Selected target",
                              padding: 8,
                              gap: 4,
                              typography: { color: WORKSPACE_COLORS.skyText },
                              children: [
                                text("map-selected-id", "create-key · button", { height: 16, typography: { fontSize: 12 } }),
                              ],
                            },
                            {
                              id: "map-mapping-card",
                              type: "card",
                              title: "Semantic id mapping",
                              padding: 8,
                              gap: 4,
                              typography: { color: WORKSPACE_COLORS.tealText },
                              children: [
                                button("mapping-selected-row", "create-key · button · selected", {
                                  height: 28,
                                  variant: "primary",
                                }),
                                text("mapping-selected-meta", "screen api-keys · 2 objects · highlighted", {
                                  height: 16,
                                  muted: true,
                                  typography: { fontSize: 12 },
                                }),
                                text("mapping-row-search", "search-keys · input", {
                                  height: 18,
                                  muted: true,
                                  typography: { fontSize: 12 },
                                }),
                                text("mapping-row-table", "key-list · table", {
                                  height: 18,
                                  muted: true,
                                  typography: { fontSize: 12 },
                                }),
                                text("mapping-highlight-note", "Selected row persists while hovering.", {
                                  width: 220,
                                  height: 24,
                                  muted: true,
                                  typography: { fontSize: 12 },
                                }),
                              ],
                            },
                          ],
                        },
                        sidebarRail("map", "review", {
                          working: true,
                          height: 948,
                        }),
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
        title: "Artifact & revisions",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Artifact & revisions group active. The panel is flattened: Artifact is a fixed section at the top and Revisions takes the remaining height and scrolls internally. The Agent tab is at the top of the rail; the active artifact tab is filled and clearly highlighted. Rail tabs reveal their names on hover and the Agent tab shows a progress circle while working. The sidebar uses a light gray surface with a narrow dark left resize handle; the rail has its own slightly darker gray surface that spans the full sidebar height and leaves right padding for badges. Drag the narrow left handle to resize the sidebar. The Review/Mapping tab is inactive and shows a speech-bubble icon with a badge counting annotations not yet submitted. Clicking an annotation on the canvas opens the Review group at its focused card. Changes in this revision opens a modal dialog with the diff. The approval button toggles between Approve revision and Disapprove revision while the revision is approved but not built. Approve has a stronger hover fill and border. The viewed revision is marked latest; current-ui remains separate.",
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
                  background: "#f3f4f6",
                  padding: 0,
                  gap: 0,
                  children: [
                    {
                      id: "art-sidebar-shell",
                      type: "row",
                      gap: 0,
                      align: "stretch",
                      children: [
                        sidebarLeftBorder("art", 948),
                        {
                          id: "art-sidebar-content",
                          type: "container",
                          width: 272,
                          padding: 12,
                          gap: 6,
                          children: [artifactPanel],
                        },
                        sidebarRail("art", "artifact", {
                          badge: 1,
                          working: true,
                          height: 948,
                        }),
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
        id: "revision-prompt-dialog",
        title: "Revision prompt dialog",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Revision prompt opens in a modal dialog over the workspace. The dialog traps focus, closes with Escape or the close button, and the sidebar prompt button is the trigger. The workspace behind is dimmed. The sidebar status footer is removed; transient status appears as toasts instead.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "revision-prompt-overlay",
              type: "container",
              height: 1000,
              background: "#d1d5db",
              padding: 0,
              gap: 0,
              align: "center",
              children: [
                text("revision-prompt-context", "Review workspace dimmed behind the dialog", {
                  height: 20,
                  typography: { fontSize: 12 },
                }),
                text("revision-prompt-spacer-top", " ", { height: 350 }),
                {
                  id: "revision-prompt-modal",
                  type: "card",
                  width: 820,
                  padding: 20,
                  gap: 10,
                  children: [
                    row("revision-prompt-modal-header", [
                      text("revision-prompt-modal-title", "Revision prompt", {
                        height: 22,
                        typography: {
                          fontWeight: 600,
                          color: WORKSPACE_COLORS.accentText,
                        },
                      }),
                      text("revision-prompt-modal-header-fill", " ", { height: 1 }),
                      button("revision-prompt-modal-close-icon", "✕", {
                        width: 24,
                        height: 24,
                        variant: "ghost",
                      }),
                    ], { gap: 8 }),
                    text("revision-prompt-modal-subtitle", "What the agent will address", {
                      height: 16,
                      muted: true,
                      typography: { fontSize: 12 },
                    }),
                    {
                      id: "revision-prompt-modal-prompt",
                      type: "container",
                      background: "#f3f4f6",
                      padding: 12,
                      gap: 4,
                      children: [
                        text("revision-prompt-modal-body", "3 annotations to address.", {
                          height: 18,
                          typography: { fontSize: 12 },
                        }),
                        text("revision-prompt-modal-line-1", "1. ann-001 · workspace · revision-prompt: open in a modal dialog.", {
                          height: 18,
                          typography: { fontSize: 12 },
                        }),
                        text("revision-prompt-modal-line-2", "2. ann-002 · workspace · sidebar: remove the status footer.", {
                          height: 18,
                          typography: { fontSize: 12 },
                        }),
                        text("revision-prompt-modal-line-3", "3. ann-003 · artifact-tab · revision-history: open the diff in a modal dialog.", {
                          height: 18,
                          typography: { fontSize: 12 },
                        }),
                      ],
                    },
                    row("revision-prompt-modal-actions", [
                      text("revision-prompt-modal-actions-fill", " ", { height: 1 }),
                      button("revision-prompt-modal-copy", "Copy prompt", {
                        width: 120,
                        height: 30,
                        variant: "secondary",
                        background: WORKSPACE_COLORS.accentSoft,
                        border: WORKSPACE_COLORS.accentBorder,
                        color: WORKSPACE_COLORS.accentText,
                      }),
                      button("revision-prompt-modal-close", "Close", {
                        width: 90,
                        height: 30,
                        variant: "ghost",
                      }),
                    ], { gap: 6 }),
                  ],
                },
                text("revision-prompt-spacer-bottom", " ", { height: 200 }),
              ],
            },
          ],
        },
      },
      {
        id: "diff-dialog",
        title: "Changes in revision dialog",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Changes in this revision opens in a modal dialog from the revision history card. The diff scrolls inside the dialog; Close returns to the artifact panel. The artifact panel behind is dimmed.",
        layout: {
          type: "column",
          gap: 0,
          padding: 0,
          children: [
            {
              id: "diff-dialog-overlay",
              type: "container",
              height: 1000,
              background: "#d1d5db",
              padding: 0,
              gap: 0,
              align: "center",
              children: [
                text("diff-dialog-context", "Artifact & revisions dimmed behind the dialog", {
                  height: 20,
                  typography: { fontSize: 12 },
                }),
                text("diff-dialog-spacer-top", " ", { height: 300 }),
                {
                  id: "diff-dialog-modal",
                  type: "card",
                  width: 900,
                  padding: 20,
                  gap: 10,
                  children: [
                    row("diff-dialog-header", [
                      text("diff-dialog-title", "Changes in rev-020", {
                        height: 22,
                        typography: {
                          fontWeight: 600,
                          color: WORKSPACE_COLORS.violetText,
                        },
                      }),
                      text("diff-dialog-header-fill", " ", { height: 1 }),
                      button("diff-dialog-close-icon", "✕", {
                        width: 24,
                        height: 24,
                        variant: "ghost",
                      }),
                    ], { gap: 8 }),
                    text("diff-dialog-subtitle", "Semantic diff · scrolls inside the dialog", {
                      height: 16,
                      muted: true,
                      typography: { fontSize: 12 },
                    }),
                    {
                      id: "diff-dialog-body",
                      type: "container",
                      background: "#f3f4f6",
                      padding: 12,
                      gap: 3,
                      children: [
                        text("diff-dialog-line-1", "Screens: ~2 changed", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-2", "  ~ workspace", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-3", "  ~ artifact-tab", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-4", "Elements: +3 added, ~27 changed", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-5", "  + annotation-focus-badge", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-6", "  + approve-hover-note", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-7", "  + review-badge-note", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-8", "  ~ annotation-card", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-9", "  ~ revision-history-card", { height: 16, typography: { fontSize: 12 } }),
                        text("diff-dialog-line-10", "  ~ sidebar-rail", { height: 16, typography: { fontSize: 12 } }),
                      ],
                    },
                    row("diff-dialog-actions", [
                      text("diff-dialog-actions-fill", " ", { height: 1 }),
                      button("diff-dialog-copy", "Copy diff", {
                        width: 110,
                        height: 30,
                        variant: "secondary",
                        background: WORKSPACE_COLORS.violetSoft,
                        border: WORKSPACE_COLORS.violetBorder,
                        color: WORKSPACE_COLORS.violetText,
                      }),
                      button("diff-dialog-close", "Close", {
                        width: 90,
                        height: 30,
                        variant: "ghost",
                      }),
                    ], { gap: 6 }),
                  ],
                },
                text("diff-dialog-spacer-bottom", " ", { height: 180 }),
              ],
            },
          ],
        },
      },
      {
        id: "notifications",
        title: "Notifications",
        viewport: { width: 1440, height: 1000, device: "desktop" },
        notes:
          "Only events that need attention raise a toast: errors, approvals, review and build outcomes, new revisions and agent connection changes. Routine edits, focus changes and copy actions stay inline. Toast copy is short. Success toasts are green, errors red, and informational notices blue.",
        layout: {
          type: "column",
          gap: 14,
          padding: 24,
          children: [
            text("notifications-title", "Notifications", {
              height: 30,
              typography: {
                fontSize: 20,
                fontWeight: 600,
                color: WORKSPACE_COLORS.accentText,
              },
            }),
            text("notifications-policy", "Only events that need attention. Routine actions stay inline.", {
              height: 18,
              muted: true,
              typography: { fontSize: 12 },
            }),
            {
              id: "toast-success",
              type: "card",
              width: 420,
              background: WORKSPACE_COLORS.successSoft,
              border: WORKSPACE_COLORS.successBorder,
              padding: 12,
              gap: 6,
              children: [
                row("toast-success-header", [
                  text("toast-success-title", "Revision approved", {
                    height: 18,
                    typography: {
                      fontWeight: 600,
                      color: WORKSPACE_COLORS.successText,
                    },
                  }),
                  text("toast-success-fill", " ", { height: 1 }),
                  button("toast-success-dismiss", "✕", {
                    width: 24,
                    height: 24,
                    variant: "ghost",
                    color: WORKSPACE_COLORS.successText,
                  }),
                ], { gap: 8 }),
                text("toast-success-body", "rev-023 is ready to build.", {
                  height: 16,
                  typography: { fontSize: 12 },
                }),
              ],
            },
            {
              id: "toast-error",
              type: "card",
              width: 420,
              background: WORKSPACE_COLORS.dangerSoft,
              border: WORKSPACE_COLORS.dangerBorder,
              padding: 12,
              gap: 6,
              children: [
                row("toast-error-header", [
                  text("toast-error-title", "Approval failed", {
                    height: 18,
                    typography: {
                      fontWeight: 600,
                      color: WORKSPACE_COLORS.dangerText,
                    },
                  }),
                  text("toast-error-fill", " ", { height: 1 }),
                  button("toast-error-dismiss", "✕", {
                    width: 24,
                    height: 24,
                    variant: "ghost",
                    color: WORKSPACE_COLORS.dangerText,
                  }),
                ], { gap: 8 }),
                text("toast-error-body", "The agent session is unavailable. Reconnect and retry.", {
                  height: 16,
                  typography: { fontSize: 12 },
                }),
              ],
            },
            {
              id: "toast-info",
              type: "card",
              width: 420,
              background: WORKSPACE_COLORS.infoSoft,
              border: WORKSPACE_COLORS.infoBorder,
              padding: 12,
              gap: 6,
              children: [
                row("toast-info-header", [
                  text("toast-info-title", "New revision available", {
                    height: 18,
                    typography: {
                      fontWeight: 600,
                      color: WORKSPACE_COLORS.infoText,
                    },
                  }),
                  text("toast-info-fill", " ", { height: 1 }),
                  button("toast-info-dismiss", "✕", {
                    width: 24,
                    height: 24,
                    variant: "ghost",
                    color: WORKSPACE_COLORS.infoText,
                  }),
                ], { gap: 8 }),
                text("toast-info-body", "rev-024 is ready to review.", {
                  height: 16,
                  typography: { fontSize: 12 },
                }),
              ],
            },
          ],
        },
      },
    ],
  };
}