import type { WireframeDocument } from "./wireframe";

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
