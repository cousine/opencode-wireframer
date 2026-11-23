import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Annotation } from "@wireframer/annotation-engine";
import { AnnotationsPanel } from "./annotations-panel";

const annotation: Annotation = {
  id: "ann-001",
  kind: "pin",
  revisionId: "rev-001",
  target: { screenId: "api-keys", wireframeElementId: "create-key" },
  rect: { x: 112, y: 212, width: 24, height: 24 },
  body: 'The primary action should read "Add key".',
  createdAt: "2026-11-20T10:00:00.000Z",
  status: "open",
};

const prompt = "## Wireframe review — settings-api-keys @ rev-001";

describe("AnnotationsPanel", () => {
  it("shows counts, cards and the revision prompt", async () => {
    render(
      <AnnotationsPanel
        annotations={[annotation]}
        stats={{ total: 2, open: 1, resolved: 1 }}
        prompt={prompt}
        focusedAnnotationId={null}
        flashNonce={0}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
        onFocusAnnotation={vi.fn()}
        onCopyPrompt={vi.fn()}
      />,
    );

    expect(screen.getByText("1 open · 1 resolved")).toBeInTheDocument();
    expect(screen.getByText("ann-001")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Revision prompt" }),
    );
    expect(screen.getByTestId("annotation-prompt")).toHaveTextContent(prompt);
  });

  it("separates agent feedback from reviewer annotations", () => {
    render(
      <AnnotationsPanel
        annotations={[
          annotation,
          {
            ...annotation,
            id: "ann-002",
            source: "agent",
            author: "agent",
            body: "Should the empty state keep this copy?",
          },
        ]}
        stats={{ total: 1, open: 1, resolved: 0 }}
        prompt={prompt}
        focusedAnnotationId={null}
        flashNonce={0}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
        onFocusAnnotation={vi.fn()}
        onCopyPrompt={vi.fn()}
      />,
    );

    expect(screen.getByText("Agent feedback · 1 open")).toBeInTheDocument();
    expect(
      screen.getByText("Should the empty state keep this copy?"),
    ).toBeInTheDocument();
    expect(screen.getByText("ann-001")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resolve" })).toBeInTheDocument();
  });

  it("scrolls to and flashes a focused annotation", async () => {
    render(
      <AnnotationsPanel
        annotations={[annotation]}
        stats={{ total: 1, open: 1, resolved: 0 }}
        prompt={prompt}
        focusedAnnotationId="ann-001"
        flashNonce={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
        onFocusAnnotation={vi.fn()}
        onCopyPrompt={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(
        document.querySelector('[data-annotation-id="ann-001"]'),
      ).toHaveClass("annotation-flash");
    });
  });

  it("renders an empty state", () => {
    render(
      <AnnotationsPanel
        annotations={[]}
        stats={{ total: 0, open: 0, resolved: 0 }}
        prompt={prompt}
        focusedAnnotationId={null}
        flashNonce={0}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
        onFocusAnnotation={vi.fn()}
        onCopyPrompt={vi.fn()}
      />,
    );

    expect(
      screen.getByText("No annotations for this revision yet."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy prompt" })).toBeDisabled();
  });

  it("copies the prompt and toggles a note", async () => {
    const onCopyPrompt = vi.fn();
    const onToggleStatus = vi.fn();
    render(
      <AnnotationsPanel
        annotations={[annotation]}
        stats={{ total: 1, open: 1, resolved: 0 }}
        prompt={prompt}
        focusedAnnotationId={null}
        flashNonce={0}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
        onFocusAnnotation={vi.fn()}
        onCopyPrompt={onCopyPrompt}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
    expect(onCopyPrompt).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });
});
