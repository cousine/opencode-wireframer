import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgentState } from "@wireframer/core";
import { AgentCard } from "./agent-card";

const ready: AgentState = {
  connected: true,
  sessionId: "ses_test",
  agent: "build",
  model: "anthropic/claude-sonnet",
  status: "ready",
};

const working: AgentState = { ...ready, status: "working" };

function renderCard(
  state: AgentState | null,
  overrides: Partial<Parameters<typeof AgentCard>[0]> = {},
) {
  const props = {
    state,
    interrupting: false,
    onInterrupt: vi.fn(),
    canSubmitReview: true,
    submittingReview: false,
    reviewSubmitHint: null,
    onSubmitReview: vi.fn(),
    ...overrides,
  };
  render(<AgentCard {...props} />);
  return props;
}

describe("AgentCard", () => {
  it("shows the selected agent, model and ready state", () => {
    renderCard(ready);

    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("build")).toBeInTheDocument();
    expect(screen.getByText("anthropic/claude-sonnet")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("shows a working indicator and interrupts", async () => {
    const props = renderCard(working);

    expect(screen.getByText("Working")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Interrupt" }));
    expect(props.onInterrupt).toHaveBeenCalledOnce();
  });

  it("disables interrupts while interrupting", () => {
    renderCard(working, { interrupting: true });

    expect(
      screen.getByRole("button", { name: "Interrupting…" }),
    ).toBeDisabled();
  });

  it("explains when there is no live session", () => {
    renderCard(null);

    expect(screen.getByText("No live session")).toBeInTheDocument();
    expect(screen.getByText("No agent session")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("hosts the review submission button", async () => {
    const props = renderCard(ready);

    await userEvent.click(
      screen.getByRole("button", { name: "Submit review to agent" }),
    );
    expect(props.onSubmitReview).toHaveBeenCalledOnce();
  });

  it("shows the submission hint when it cannot submit", () => {
    renderCard(ready, {
      canSubmitReview: false,
      reviewSubmitHint: "Add or reopen a note before submitting.",
    });

    expect(
      screen.getByRole("button", { name: "Submit review to agent" }),
    ).toBeDisabled();
    expect(
      screen.getByText("Add or reopen a note before submitting."),
    ).toBeInTheDocument();
  });
});
