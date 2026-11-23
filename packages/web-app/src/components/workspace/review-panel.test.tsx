import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReviewPanel, type ReviewPanelProps } from "./review-panel";

const artifacts: ReviewPanelProps["artifacts"] = [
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
];

function renderPanel(overrides: Partial<ReviewPanelProps> = {}) {
  const props: ReviewPanelProps = {
    status: { kind: "idle", message: "Ready" },
    statusVariant: "outline",
    artifactId: "settings-api-keys",
    artifacts,
    title: "API Key Management",
    revisionId: "rev-001",
    source: "fixture",
    isCurrentRevision: false,
    isCurrentUi: false,
    mode: "edit",
    annotations: [],
    annotationCounts: { total: 0, open: 0, resolved: 0 },
    promptPreview: "No open annotations to address.",
    mapping: [],
    snapshot: null,
    selectedRefs: [],
    highlightedSemanticId: null,
    focusedAnnotationId: null,
    annotationFlash: 0,
    onHighlightMapping: () => {},
    onSelectMapping: () => {},
    onFocusAnnotation: () => {},
    onReplyAnnotation: () => {},
    onApproveSuggestion: () => {},
    revisions: [],
    viewedRevisionId: null,
    canApprove: false,
    approving: false,
    approvalHint: "Load an artifact revision to approve it.",
    canBuild: false,
    building: false,
    buildHint: "Load an artifact revision to build it.",
    canDiscard: false,
    discarding: false,
    discardHint: "Load an artifact revision to discard it.",
    diffText: null,
    diffLabel: "Changes in this revision",
    canSubmitReview: false,
    submittingReview: false,
    reviewSubmitHint: "Add or reopen a note before submitting.",
    onSubmitReview: () => {},
    agentState: null,
    agentCatalog: null,
    switchingAgent: false,
    reconnectingAgent: false,
    interruptingAgent: false,
    onSwitchAgent: () => {},
    onSwitchModel: () => {},
    onReconnectAgent: () => {},
    onInterruptAgent: () => {},
    reviewer: "",
    onReviewerChange: () => {},
    onSelectArtifact: () => {},
    onToggleMode: () => {},
    onSelectRevision: () => {},
    onApproveRevision: () => {},
    onBuildRevision: () => {},
    onDiscardRevision: () => {},
    onToggleAnnotation: () => {},
    onUpdateAnnotation: () => {},
    onDeleteAnnotation: () => {},
    onAddAnnotation: () => {},
    onCopyPrompt: () => {},
    ...overrides,
  };
  render(<ReviewPanel {...props} />);
  return props;
}

async function showArtifactGroup() {
  await userEvent.click(
    screen.getByRole("button", { name: "Artifact and revisions" }),
  );
}

describe("ReviewPanel", () => {
  it("shows an empty selection hint by default", () => {
    renderPanel();

    expect(
      screen.getByText(
        "Select one or more objects on the canvas to resolve their semantic ids.",
      ),
    ).toBeInTheDocument();
  });

  it("resolves the selected semantic target", () => {
    renderPanel({
      selectedRefs: [
        {
          wireframeElementId: "create-key",
          screenId: "api-keys",
          revisionId: "rev-001",
          role: "wireframe",
          primitive: "button",
        },
      ],
    });

    expect(screen.getByText("create-key")).toBeInTheDocument();
    expect(screen.getByText("button")).toBeInTheDocument();
    expect(
      screen.getByText("screen api-keys · rev-001 · wireframe"),
    ).toBeInTheDocument();
  });

  it("switches to Review after selecting a mapping", async () => {
    const onSelectMapping = vi.fn();
    renderPanel({
      mapping: [
        {
          semanticId: "create-key",
          screenId: "api-keys",
          primitive: "button",
          objectCount: 2,
          types: ["rectangle", "text"],
          parentId: null,
          children: [],
        },
      ],
      onSelectMapping,
    });

    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));
    await userEvent.click(
      screen.getByRole("row", {
        name: "Select create-key on the canvas",
      }),
    );

    expect(onSelectMapping).toHaveBeenCalledWith("create-key");
    expect(screen.getByRole("tab", { name: "Review" })).toHaveAttribute(
      "data-state",
      "active",
    );
  });

  it("hosts the artifact card and mapping in separate tab bars", async () => {
    renderPanel({
      mapping: [
        {
          semanticId: "page-header",
          screenId: "api-keys",
          primitive: "header",
          objectCount: 1,
          types: ["text"],
          parentId: "api-keys",
          children: [],
        },
      ],
      snapshot: '{"type":"wireframer-board"}',
    });

    expect(
      screen.getByRole("button", { name: "Artifact and revisions" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("page-header")).not.toBeInTheDocument();

    await showArtifactGroup();
    expect(screen.getByText("API Key Management")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Artifact dropdown" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Review and mapping" }),
    );
    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));

    expect(screen.getByText("page-header")).toBeInTheDocument();
    expect(
      screen.getByText('{"type":"wireframer-board"}'),
    ).toBeInTheDocument();
  });

  it("renders review annotations and exposes the prompt", () => {
    renderPanel({
      annotations: [
        {
          id: "ann-001",
          kind: "pin",
          revisionId: "rev-001",
          target: { screenId: "api-keys", wireframeElementId: "create-key" },
          rect: { x: 112, y: 212, width: 24, height: 24 },
          body: "Use sentence case.",
          createdAt: "2026-11-20T10:00:00.000Z",
          status: "open",
        },
      ],
      annotationCounts: { total: 1, open: 1, resolved: 0 },
      promptPreview: "1 annotation to address.",
    });

    expect(screen.getByText("1 open · 0 resolved")).toBeInTheDocument();
    expect(screen.getByText("Use sentence case.")).toBeInTheDocument();
    expect(screen.getByTestId("annotation-prompt")).toHaveTextContent(
      "1 annotation to address.",
    );
  });

  it("hosts approval and build in the artifact group", async () => {
    renderPanel({
      source: "artifact",
      isCurrentRevision: true,
      canApprove: true,
      approvalHint: null,
      canBuild: false,
      buildHint: "Approve this revision before building.",
    });

    await showArtifactGroup();

    expect(
      screen.getByRole("button", { name: "Approve revision" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Build revision" }),
    ).toBeDisabled();
    expect(
      screen.getByText("Approve this revision before building."),
    ).toBeInTheDocument();
  });

  it("pins the review submission above the selected target", async () => {
    const onSubmitReview = vi.fn();
    renderPanel({
      canSubmitReview: true,
      onSubmitReview,
      annotationCounts: { total: 1, open: 1, resolved: 0 },
    });

    expect(
      screen.getByTestId("pinned-review-submission"),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Submit review to agent" }),
    );
    expect(onSubmitReview).toHaveBeenCalledOnce();
  });

  it("moves the agent card into its own rail group", async () => {
    const onSubmitReview = vi.fn();
    renderPanel({ canSubmitReview: true, onSubmitReview });

    expect(
      screen.queryByRole("button", { name: "Agent dropdown" }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Agent" }));

    expect(
      screen.getByRole("button", { name: "Agent dropdown" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Submit review to agent" }),
    );
    expect(onSubmitReview).toHaveBeenCalledOnce();
  });

  it("labels each rail group with a tooltip", () => {
    renderPanel();

    expect(
      screen.getAllByRole("tooltip").map((tooltip) => tooltip.textContent),
    ).toEqual(["Artifact & revisions", "Agent", "Review & mapping"]);
  });

  it("shows progress on the agent rail tab while working", () => {
    renderPanel({
      agentState: {
        connected: true,
        sessionId: "ses_test",
        agent: "build",
        model: "anthropic/claude-sonnet",
        status: "working",
      },
    });

    expect(screen.getByTestId("agent-progress")).toBeInTheDocument();
  });

  it("highlights the selected target in the elements list", async () => {
    renderPanel({
      selectedRefs: [
        {
          wireframeElementId: "create-key",
          screenId: "api-keys",
          revisionId: "rev-001",
          role: "wireframe",
          primitive: "button",
        },
      ],
      mapping: [
        {
          semanticId: "create-key",
          screenId: "api-keys",
          primitive: "button",
          objectCount: 2,
          types: ["rectangle", "text"],
          parentId: null,
          children: [],
        },
      ],
    });

    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));

    expect(
      screen.getByRole("row", { name: "Select create-key on the canvas" }),
    ).toHaveAttribute("data-highlighted", "true");
  });

  it("shows a multi-element selection", () => {
    renderPanel({
      selectedRefs: [
        {
          wireframeElementId: "create-key",
          screenId: "api-keys",
          revisionId: "rev-001",
          role: "wireframe",
          primitive: "button",
        },
        {
          wireframeElementId: "search-keys",
          screenId: "api-keys",
          revisionId: "rev-001",
          role: "wireframe",
          primitive: "input",
        },
      ],
    });

    expect(screen.getAllByText("2 elements").length).toBeGreaterThan(0);
    expect(screen.getByText("create-key, search-keys")).toBeInTheDocument();
  });

  it("renders revision history and diff in the artifact group", async () => {
    renderPanel({
      revisions: [
        {
          id: "rev-001",
          createdAt: "2026-11-20T10:00:00.000Z",
          boardStatus: "attached",
          current: true,
          approved: false,
          currentUi: false,
          open: 2,
          resolved: 0,
          kind: "proposal",
          discarded: false,
        },
      ],
      viewedRevisionId: "rev-001",
      canApprove: true,
      diffText: "Initial revision — nothing to compare.",
    });

    await showArtifactGroup();
    expect(screen.getAllByText("rev-001").length).toBeGreaterThan(0);
    expect(screen.getByTestId("revision-diff")).toHaveTextContent(
      "Initial revision",
    );
    expect(
      screen.queryByRole("button", { name: "Approve current revision" }),
    ).not.toBeInTheDocument();
  });

  it("labels the mode toggle with the active mode", async () => {
    renderPanel({ mode: "review" });

    await showArtifactGroup();
    expect(
      screen.getByRole("button", { name: "Review mode" }),
    ).toBeInTheDocument();
  });
});
