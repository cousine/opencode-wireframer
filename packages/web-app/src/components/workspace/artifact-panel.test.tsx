import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ArtifactPanel, type ArtifactPanelProps } from "./artifact-panel";

function renderPanel(overrides: Partial<ArtifactPanelProps> = {}) {
  const props: ArtifactPanelProps = {
    artifactId: "settings-api-keys",
    artifacts: [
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
    ],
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
    buildHint: null,
    reviewer: "",
    onReviewerChange: vi.fn(),
    onSelectArtifact: vi.fn(),
    onToggleMode: vi.fn(),
    onApprove: vi.fn(),
    onBuild: vi.fn(),
    revisions: [
      {
        id: "rev-001",
        createdAt: "2026-11-20T10:00:00.000Z",
        boardStatus: "attached",
        current: true,
        approved: false,
        currentUi: false,
        open: 0,
        resolved: 0,
        kind: "proposal",
        discarded: false,
      },
    ],
    viewedRevisionId: "rev-001",
    canDiscard: false,
    discarding: false,
    discardHint: "At least one active revision must remain.",
    diffText: "Initial revision — nothing to compare.",
    diffLabel: "Changes in this revision",
    onSelectRevision: vi.fn(),
    onDiscardRevision: vi.fn(),
    ...overrides,
  };
  render(<ArtifactPanel {...props} />);
  return props;
}

describe("ArtifactPanel", () => {
  it("pins the artifact section above the revisions section", async () => {
    renderPanel();

    expect(
      screen.getByRole("button", { name: "Artifact dropdown" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Approve revision" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Artifact" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Revisions" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^rev-001/ })).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Changes in this revision" }),
    );
    expect(screen.getByTestId("revision-diff")).toHaveTextContent(
      "Initial revision",
    );
  });
});
