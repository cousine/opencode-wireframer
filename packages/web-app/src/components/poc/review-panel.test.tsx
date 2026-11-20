import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewPanel, type ReviewPanelProps } from "./review-panel";

function renderPanel(overrides: Partial<ReviewPanelProps> = {}) {
  const props: ReviewPanelProps = {
    status: { kind: "idle", message: "Ready" },
    statusVariant: "outline",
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
        wireframeElementId: "poc-button",
        screenId: "poc-screen",
        revisionId: "rev-001",
        role: "wireframe",
        primitive: "button",
      },
    });

    expect(screen.getByText("poc-button")).toBeInTheDocument();
    expect(screen.getByText("button")).toBeInTheDocument();
    expect(
      screen.getByText("screen poc-screen · rev-001 · wireframe"),
    ).toBeInTheDocument();
  });

  it("renders the mapping table and snapshot sections", () => {
    renderPanel({
      mapping: [{ semanticId: "poc-header", objectCount: 1, types: ["text"] }],
      snapshot: '{"type":"wireframer-board"}',
    });

    expect(screen.getByText("poc-header")).toBeInTheDocument();
    expect(
      screen.getByText('{"type":"wireframer-board"}'),
    ).toBeInTheDocument();
  });
});
