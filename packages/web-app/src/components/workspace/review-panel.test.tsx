import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewPanel, type ReviewPanelProps } from "./review-panel";

function renderPanel(overrides: Partial<ReviewPanelProps> = {}) {
  const props: ReviewPanelProps = {
    status: { kind: "idle", message: "Ready" },
    statusVariant: "outline",
    artifactId: "settings-api-keys",
    title: "API Key Management",
    revisionId: "rev-001",
    locked: false,
    screens: [
      {
        id: "api-keys",
        title: "API Keys",
        width: 1280,
        height: 900,
        device: "desktop",
      },
    ],
    mapping: [],
    snapshot: null,
    selectedRef: null,
    ...overrides,
  };
  render(<ReviewPanel {...props} />);
  return props;
}

describe("ReviewPanel", () => {
  it("shows an empty selection hint by default", () => {
    renderPanel();

    expect(
      screen.getByText(
        "Select an object on the canvas to resolve its semantic id.",
      ),
    ).toBeInTheDocument();
  });

  it("resolves the selected semantic target", () => {
    renderPanel({
      selectedRef: {
        wireframeElementId: "create-key",
        screenId: "api-keys",
        revisionId: "rev-001",
        role: "wireframe",
        primitive: "button",
      },
    });

    expect(screen.getByText("create-key")).toBeInTheDocument();
    expect(screen.getByText("button")).toBeInTheDocument();
    expect(
      screen.getByText("screen api-keys · rev-001 · wireframe"),
    ).toBeInTheDocument();
  });

  it("renders the artifact summary, mapping table and snapshot sections", () => {
    renderPanel({
      mapping: [
        {
          semanticId: "page-header",
          screenId: "api-keys",
          primitive: "header",
          objectCount: 1,
          types: ["text"],
        },
      ],
      snapshot: '{"type":"wireframer-board"}',
    });

    expect(screen.getByText("settings-api-keys")).toBeInTheDocument();
    expect(screen.getByText("API Key Management")).toBeInTheDocument();
    expect(screen.getByText("1280×900 · desktop")).toBeInTheDocument();
    expect(screen.getByText("page-header")).toBeInTheDocument();
    expect(
      screen.getByText('{"type":"wireframer-board"}'),
    ).toBeInTheDocument();
  });

  it("marks the workspace as review mode when locked", () => {
    renderPanel({ locked: true });

    expect(screen.getByText("review mode")).toBeInTheDocument();
  });
});
