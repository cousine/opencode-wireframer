import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ArtifactSummary } from "@wireframer/core";
import { ArtifactCard, type ArtifactCardProps } from "./artifact-card";

const artifacts: ArtifactSummary[] = [
  {
    artifactId: "settings-api-keys",
    title: "API Key Management",
    currentRevision: "rev-001",
    revisions: 1,
    boardStatus: "attached",
    open: 0,
    resolved: 0,
    approved: false,
    updatedAt: "2026-11-20T10:00:00.000Z",
  },
  {
    artifactId: "plugin-workspace",
    title: "Wireframer review workspace",
    currentRevision: "rev-008",
    revisions: 8,
    boardStatus: "attached",
    open: 0,
    resolved: 0,
    approved: true,
    updatedAt: "2026-11-20T11:00:00.000Z",
  },
];

function renderCard(overrides: Partial<ArtifactCardProps> = {}) {
  const props: ArtifactCardProps = {
    artifactId: "settings-api-keys",
    artifacts,
    title: "API Key Management",
    revisionId: "rev-001",
    source: "artifact",
    isCurrentRevision: true,
    isCurrentUi: false,
    approved: false,
    mode: "edit",
    canApprove: true,
    approving: false,
    approvalHint: null,
    canDisapprove: false,
    disapproving: false,
    onDisapprove: vi.fn(),
    canBuild: false,
    building: false,
    buildHint: "Approve this revision before building.",
    reviewer: "",
    onReviewerChange: vi.fn(),
    onSelectArtifact: vi.fn(),
    onToggleMode: vi.fn(),
    onApprove: vi.fn(),
    onBuild: vi.fn(),
    ...overrides,
  };
  render(<ArtifactCard {...props} />);
  return props;
}

describe("ArtifactCard", () => {
  it("selects another artifact", async () => {
    const props = renderCard();

    expect(
      screen.getByRole("button", { name: "Artifact dropdown" }),
    ).toHaveTextContent("settings-api-keys");

    await userEvent.click(
      screen.getByRole("button", { name: "Artifact dropdown" }),
    );
    await userEvent.type(screen.getByRole("textbox", { name: "Search Artifact" }), "plugin");
    await userEvent.click(
      screen.getByRole("option", { name: "plugin-workspace" }),
    );

    expect(props.onSelectArtifact).toHaveBeenCalledWith("plugin-workspace");
  });

  it("marks the viewed revision as current or historical", () => {
    const { unmount } = render(
      <ArtifactCard
        artifactId="settings-api-keys"
        artifacts={artifacts}
        title="API Key Management"
        revisionId="rev-001"
        source="artifact"
        isCurrentRevision={false}
        isCurrentUi={false}
        approved={false}
        mode="edit"
        canApprove={false}
        approving={false}
        approvalHint="Historical revision selected."
        canDisapprove={false}
        disapproving={false}
        onDisapprove={vi.fn()}
        canBuild={false}
        building={false}
        buildHint={null}
        reviewer=""
        onReviewerChange={vi.fn()}
        onSelectArtifact={vi.fn()}
        onToggleMode={vi.fn()}
        onApprove={vi.fn()}
        onBuild={vi.fn()}
      />,
    );

    expect(screen.getByTestId("artifact-current-state")).toHaveTextContent(
      "historical",
    );
    unmount();

    renderCard();
    expect(screen.getByTestId("artifact-current-state")).toHaveTextContent(
      "latest",
    );
  });

  it("toggles the edit/review mode chip", async () => {
    const props = renderCard();

    expect(
      screen.getByRole("button", { name: "Edit mode" }),
    ).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Edit mode" }));
    expect(props.onToggleMode).toHaveBeenCalledOnce();
  });

  it("shows the current-ui chip when the app implements the revision", () => {
    renderCard({ isCurrentUi: true });

    expect(screen.getByText("current-ui")).toBeInTheDocument();
  });

  it("shows review mode", () => {
    renderCard({ mode: "review" });

    expect(screen.getByRole("button", { name: "Review mode" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByText("board attached")).not.toBeInTheDocument();
  });

  it("approves and accepts a reviewer name", async () => {
    const props = renderCard();

    await userEvent.type(screen.getByLabelText("Reviewer name"), "Ada");
    expect(props.onReviewerChange).toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Approve revision" }),
    );
    expect(props.onApprove).toHaveBeenCalledOnce();
  });

  it("keeps approval and build on one horizontal row", () => {
    renderCard();

    const approve = screen.getByRole("button", { name: "Approve revision" });
    const build = screen.getByRole("button", { name: "Build revision" });
    expect(approve.parentElement).toBe(build.parentElement);
    expect(approve.parentElement).toHaveClass("flex");
  });

  it("toggles to disapprove while approved but not built", async () => {
    const props = renderCard({
      approved: true,
      canApprove: false,
      canDisapprove: true,
      approvalHint: null,
    });

    const disapprove = screen.getByRole("button", {
      name: "Disapprove revision",
    });
    expect(disapprove).toBeEnabled();
    expect(
      screen.getByText("Approved but not built · click to withdraw approval."),
    ).toBeInTheDocument();

    await userEvent.click(disapprove);
    expect(props.onDisapprove).toHaveBeenCalledOnce();
  });

  it("hides disapprove once the revision is built", () => {
    renderCard({
      approved: true,
      isCurrentUi: true,
      canApprove: false,
      canDisapprove: false,
    });

    expect(
      screen.queryByRole("button", { name: "Disapprove revision" }),
    ).not.toBeInTheDocument();
  });

  it("gates build on approval and explains why", () => {
    renderCard();

    expect(
      screen.getByRole("button", { name: "Build revision" }),
    ).toBeDisabled();
    expect(
      screen.getByText("Approve this revision before building."),
    ).toBeInTheDocument();
  });

  it("builds an approved revision", async () => {
    const props = renderCard({ canBuild: true, buildHint: null });

    const build = screen.getByRole("button", {
      name: "Build revision",
    });
    expect(build).toBeEnabled();
    await userEvent.click(build);
    expect(props.onBuild).toHaveBeenCalledOnce();
  });
});
