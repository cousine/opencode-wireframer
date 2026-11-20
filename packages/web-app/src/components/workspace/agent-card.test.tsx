import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgentCatalog, AgentState } from "@wireframer/core";
import { AgentCard } from "./agent-card";

const ready: AgentState = {
  connected: true,
  sessionId: "ses_test",
  agent: "build",
  model: "anthropic/claude-sonnet",
  status: "ready",
};

const working: AgentState = { ...ready, status: "working" };

const catalog: AgentCatalog = {
  agents: ["build", "plan"],
  models: ["anthropic/claude-sonnet", "anthropic/claude-haiku"],
};

function renderCard(
  state: AgentState | null,
  overrides: Partial<Parameters<typeof AgentCard>[0]> = {},
) {
  const props = {
    state,
    catalog: null,
    switching: false,
    onSwitchAgent: vi.fn(),
    onSwitchModel: vi.fn(),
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
    renderCard(ready, { catalog });

    expect(screen.getByRole("combobox", { name: "Agent" })).toHaveValue(
      "build",
    );
    expect(screen.getByRole("combobox", { name: "Model" })).toHaveValue(
      "anthropic/claude-sonnet",
    );
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("switches the agent and the model", async () => {
    const props = renderCard(ready, { catalog });

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Agent" }),
      "plan",
    );
    expect(props.onSwitchAgent).toHaveBeenCalledWith("plan");

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Model" }),
      "anthropic/claude-haiku",
    );
    expect(props.onSwitchModel).toHaveBeenCalledWith(
      "anthropic/claude-haiku",
    );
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

    expect(screen.getAllByText("No live session").length).toBeGreaterThan(0);
    expect(screen.getByRole("combobox", { name: "Agent" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Model" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("disables the selectors while a switch is in flight", () => {
    renderCard(ready, { catalog, switching: true });

    expect(screen.getByRole("combobox", { name: "Agent" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Model" })).toBeDisabled();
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

  it("keeps the build action out of the agent card", () => {
    renderCard(ready, { catalog });

    expect(
      screen.queryByRole("button", { name: /Build approved revision/ }),
    ).not.toBeInTheDocument();
  });
});
