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
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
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
      />,
    );

    expect(screen.getByText(annotation.body).className).toContain(
      "line-through",
    );
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(onToggleStatus).toHaveBeenCalledWith("ann-001");
  });
});
