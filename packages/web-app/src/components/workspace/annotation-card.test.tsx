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
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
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
        onToggleStatus={onToggleStatus}
        onUpdateBody={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("agent")).toBeInTheDocument();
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
