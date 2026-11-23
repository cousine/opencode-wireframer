import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Annotation } from "@wireframer/annotation-engine";
import { AnnotationCard } from "./annotation-card";

const annotation: Annotation = {
  id: "ann-001",
  kind: "pin",
  revisionId: "rev-001",
  target: { screenId: "api-keys", wireframeElementId: "create-key" },
  rect: { x: 112, y: 212, width: 24, height: 24 },
  body: 'The primary action should read "Add key".',
  author: "reviewer",
  createdAt: "2026-11-20T10:00:00.000Z",
  status: "open",
};

describe("AnnotationCard", () => {
  it("shows the annotation target, body and author", () => {
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("ann-001")).toBeInTheDocument();
    expect(screen.getByText(annotation.body)).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(
      screen.getByText("api-keys · on create-key · reviewer"),
    ).toBeInTheDocument();
  });

  it("resolves an open annotation", async () => {
    const onToggleStatus = vi.fn();
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });

  it("selects and approves an agent suggestion", async () => {
    const onApproveSuggestion = vi.fn();
    const suggestion = {
      ...annotation,
      source: "agent" as const,
      suggestion: {
        options: ["Keep the current copy", "Use a shorter title"],
      },
    };
    render(
      <AnnotationCard
        annotation={suggestion}
        index={1}
        reviewer="Ada"
        onReply={vi.fn()}
        onApproveSuggestion={onApproveSuggestion}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const approve = screen.getByRole("button", {
      name: "Approve suggestion",
    });
    expect(approve).toBeDisabled();

    await userEvent.click(screen.getByLabelText("Use a shorter title"));
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    expect(onApproveSuggestion).toHaveBeenCalledWith(
      "ann-001",
      "Use a shorter title",
    );
  });

  it("shows an approved suggestion without the approve action", () => {
    render(
      <AnnotationCard
        annotation={{
          ...annotation,
          source: "agent",
          suggestion: {
            options: ["Keep the current copy", "Use a shorter title"],
            approved: true,
            approvedAt: "2026-11-23T07:00:00.000Z",
            approvedBy: "Ada",
            selectedOption: "Use a shorter title",
          },
        }}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("Suggestion approved")).toBeInTheDocument();
    expect(
      screen.getByText(/Selected: Use a shorter title/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve suggestion" }),
    ).not.toBeInTheDocument();
  });

  it("shows thread replies and sends a human reply", async () => {
    const onReply = vi.fn();
    render(
      <AnnotationCard
        annotation={{
          ...annotation,
          replies: [
            {
              id: "rep-001",
              body: "Updated in rev-006.",
              author: "agent",
              source: "agent",
              createdAt: "2026-11-23T06:00:00.000Z",
            },
            {
              id: "rep-002",
              body: "Makes sense.",
              author: "Ada",
              source: "reviewer",
              createdAt: "2026-11-23T06:01:00.000Z",
            },
          ],
        }}
        index={1}
        reviewer="Ada"
        onReply={onReply}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("Updated in rev-006.")).toBeInTheDocument();
    expect(screen.getByText("Makes sense.")).toBeInTheDocument();
    expect(screen.getByText("2 replies")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    await userEvent.type(
      screen.getByLabelText("Reply to ann-001"),
      "Thanks, will keep it.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onReply).toHaveBeenCalledWith("ann-001", "Thanks, will keep it.");
  });

  it("labels agent feedback and dismisses it", async () => {
    const onToggleStatus = vi.fn();
    render(
      <AnnotationCard
        annotation={{
          ...annotation,
          source: "agent",
          author: "agent",
          body: "Should this keep the destructive style?",
        }}
        index={2}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("agent")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });

  it("focuses the annotation on the board when the card is clicked", async () => {
    const onSelect = vi.fn();
    const onToggleStatus = vi.fn();
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onSelect={onSelect}
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByText(annotation.body));
    expect(onSelect).toHaveBeenCalledWith("ann-001");

    onSelect.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });

  it("applies the flash class without changing the annotation", () => {
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        flashing
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(
      document.querySelector('[data-annotation-id="ann-001"]'),
    ).toHaveClass("annotation-flash");
  });

  it("shows a multi-element target", () => {
    render(
      <AnnotationCard
        annotation={{
          ...annotation,
          target: {
            screenId: "api-keys",
            wireframeElementIds: ["create-key", "search-keys"],
          },
        }}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(
      screen.getByText("api-keys · on create-key, search-keys · reviewer"),
    ).toBeInTheDocument();
  });

  it("edits the body inline", async () => {
    const user = userEvent.setup();
    const onUpdateBody = vi.fn();
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={onUpdateBody}
        onDelete={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Edit" }));
    const textarea = screen.getByLabelText("Edit note ann-001");
    await user.clear(textarea);
    await user.type(textarea, "Use sentence case.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onUpdateBody).toHaveBeenCalledWith("ann-001", "Use sentence case.");
    expect(screen.queryByLabelText("Edit note ann-001")).not.toBeInTheDocument();
  });

  it("deletes the annotation", async () => {
    const onDelete = vi.fn();
    render(
      <AnnotationCard
        annotation={annotation}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={vi.fn()}
        onUpdateBody={vi.fn()}
        onDelete={onDelete}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith("ann-001");
  });

  it("reads as resolved and offers reopening", async () => {
    const onToggleStatus = vi.fn();
    render(
      <AnnotationCard
        annotation={{
          ...annotation,
          status: "resolved",
          resolvedAt: "2026-11-20T11:00:00.000Z",
        }}
        index={1}
        reviewer=""
        onReply={vi.fn()}
        onApproveSuggestion={vi.fn()}
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText(annotation.body).className).toContain(
      "line-through",
    );
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });
});
