import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ReviewPanel,
  SIDEBAR_WIDTH_STORAGE_KEY,
  type ReviewPanelProps,
} from "./review-panel";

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
    artifactId: "settings-api-keys",
    artifacts,
    title: "API Key Management",
    revisionId: "rev-001",
    source: "fixture",
    isCurrentRevision: false,
    isCurrentUi: false,
    approved: false,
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
    unsubmittedAnnotationCount: 0,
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
    canDisapprove: false,
    disapproving: false,
    onDisapproveRevision: () => {},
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

beforeEach(() => {
  try {
    localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY);
  } catch {
    // Storage is optional in the test environment.
  }
});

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
    expect(
      screen.queryByRole("row", {
        name: "Select page-header on the canvas",
      }),
    ).not.toBeInTheDocument();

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

  it("renders review annotations and exposes the prompt", async () => {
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
    await userEvent.click(
      screen.getByRole("button", { name: "Revision prompt" }),
    );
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
    ).toEqual(["Agent", "Artifact & revisions", "Review & mapping"]);
  });

  it("shows the unsubmitted annotation count while the review group is inactive", async () => {
    renderPanel({ unsubmittedAnnotationCount: 2 });

    expect(screen.queryByTestId("review-badge")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Agent" }),
    );
    expect(screen.getByTestId("review-badge")).toHaveTextContent("2");

    await userEvent.click(
      screen.getByRole("button", { name: "Review and mapping" }),
    );
    expect(screen.queryByTestId("review-badge")).not.toBeInTheDocument();
  });

  it("resizes the sidebar from the left handle", async () => {
    renderPanel();

    const handle = screen.getByRole("separator", {
      name: "Resize sidebar",
    });
    expect(handle).toHaveAttribute("aria-valuenow", "344");
    expect(screen.getByTestId("sidebar-panel")).toHaveStyle({
      width: "344px",
    });

    handle.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(handle).toHaveAttribute("aria-valuenow", "360");
    expect(screen.getByTestId("sidebar-panel")).toHaveStyle({
      width: "360px",
    });

    await userEvent.keyboard("{ArrowRight}");
    expect(handle).toHaveAttribute("aria-valuenow", "344");

    await userEvent.keyboard("{Home}");
    expect(handle).toHaveAttribute("aria-valuenow", "300");
    await userEvent.keyboard("{End}");
    expect(handle).toHaveAttribute("aria-valuenow", "560");
  });

  it("switches to Review when a canvas annotation is focused", async () => {
    const { rerender } = render(
      <ReviewPanel
        {...({
          artifactId: "settings-api-keys",
          artifacts,
          title: "API Key Management",
          revisionId: "rev-001",
          source: "fixture",
          isCurrentRevision: false,
          isCurrentUi: false,
          approved: false,
          mode: "edit",
          annotations: [],
          annotationCounts: { total: 0, open: 0, resolved: 0 },
          promptPreview: "",
          mapping: [],
          snapshot: null,
          selectedRefs: [],
          highlightedSemanticId: null,
          focusedAnnotationId: null,
          annotationFlash: 0,
          unsubmittedAnnotationCount: 0,
          onHighlightMapping: () => {},
          onSelectMapping: () => {},
          onFocusAnnotation: () => {},
          onReplyAnnotation: () => {},
          onApproveSuggestion: () => {},
          revisions: [],
          viewedRevisionId: null,
          canApprove: false,
          approving: false,
          approvalHint: null,
          canDisapprove: false,
          disapproving: false,
          onDisapproveRevision: () => {},
          canBuild: false,
          building: false,
          buildHint: null,
          canDiscard: false,
          discarding: false,
          discardHint: null,
          diffText: null,
          diffLabel: "Changes in this revision",
          canSubmitReview: false,
          submittingReview: false,
          reviewSubmitHint: null,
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
        } satisfies ReviewPanelProps)}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Artifact and revisions" }),
    );
    rerender(
      <ReviewPanel
        {...({
          artifactId: "settings-api-keys",
          artifacts,
          title: "API Key Management",
          revisionId: "rev-001",
          source: "fixture",
          isCurrentRevision: false,
          isCurrentUi: false,
          approved: false,
          mode: "edit",
          annotations: [],
          annotationCounts: { total: 0, open: 0, resolved: 0 },
          promptPreview: "",
          mapping: [],
          snapshot: null,
          selectedRefs: [],
          highlightedSemanticId: null,
          focusedAnnotationId: "ann-001",
          annotationFlash: 1,
          unsubmittedAnnotationCount: 0,
          onHighlightMapping: () => {},
          onSelectMapping: () => {},
          onFocusAnnotation: () => {},
          onReplyAnnotation: () => {},
          onApproveSuggestion: () => {},
          revisions: [],
          viewedRevisionId: null,
          canApprove: false,
          approving: false,
          approvalHint: null,
          canDisapprove: false,
          disapproving: false,
          onDisapproveRevision: () => {},
          canBuild: false,
          building: false,
          buildHint: null,
          canDiscard: false,
          discarding: false,
          discardHint: null,
          diffText: null,
          diffLabel: "Changes in this revision",
          canSubmitReview: false,
          submittingReview: false,
          reviewSubmitHint: null,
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
        } satisfies ReviewPanelProps)}
      />,
    );

    expect(screen.getByRole("tab", { name: "Review" })).toHaveAttribute(
      "data-state",
      "active",
    );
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

  it("keeps the selected target highlighted while another row is hovered", async () => {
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
      highlightedSemanticId: "page-header",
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
        {
          semanticId: "page-header",
          screenId: "api-keys",
          primitive: "header",
          objectCount: 1,
          types: ["text"],
          parentId: null,
          children: [],
        },
      ],
    });

    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));

    expect(
      screen.getByRole("row", { name: "Select create-key on the canvas" }),
    ).toHaveAttribute("data-selected", "true");
    expect(
      screen.getByRole("row", { name: "Select page-header on the canvas" }),
    ).toHaveAttribute("data-highlighted", "true");
  });

  it("keeps the elements list state across tabs and groups", async () => {
    renderPanel({
      mapping: [
        {
          semanticId: "api-keys",
          screenId: "api-keys",
          primitive: "frame",
          objectCount: 1,
          types: ["frame"],
          parentId: null,
          children: [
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
        },
      ],
    });

    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Collapse api-keys" }),
    );
    expect(screen.queryByText("page-header")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "Review" }));
    await userEvent.click(screen.getByRole("tab", { name: "Elements" }));
    expect(screen.queryByText("page-header")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Agent" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Review and mapping" }),
    );
    expect(screen.getByRole("tab", { name: "Elements" })).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(screen.queryByText("page-header")).not.toBeInTheDocument();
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
    await userEvent.click(
      screen.getByRole("button", { name: "Changes in this revision" }),
    );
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
