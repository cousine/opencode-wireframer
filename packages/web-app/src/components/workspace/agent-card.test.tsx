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
    reconnecting: false,
    onSwitchAgent: vi.fn(),
    onSwitchModel: vi.fn(),
    onReconnect: vi.fn(),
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

    expect(
      screen.getByRole("button", { name: "Agent dropdown" }),
    ).toHaveTextContent("build");
    expect(
      screen.getByRole("button", { name: "Model dropdown" }),
    ).toHaveTextContent("anthropic/claude-sonnet");
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("switches the agent and the model", async () => {
    const props = renderCard(ready, { catalog });

    await userEvent.click(
      screen.getByRole("button", { name: "Agent dropdown" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search Agent" }),
      "pl",
    );
    await userEvent.click(screen.getByRole("option", { name: "plan" }));
    expect(props.onSwitchAgent).toHaveBeenCalledWith("plan");

    await userEvent.click(
      screen.getByRole("button", { name: "Model dropdown" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search Model" }),
      "haiku",
    );
    await userEvent.click(
      screen.getByRole("option", { name: "anthropic/claude-haiku" }),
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
    expect(
      screen.getByRole("button", { name: "Agent dropdown" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Model dropdown" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Interrupt" })).toBeDisabled();
  });

  it("offers to reconnect a disconnected session", async () => {
    const props = renderCard(null);

    const reconnect = screen.getByRole("button", {
      name: "Reconnect session",
    });
    expect(reconnect).toBeEnabled();
    await userEvent.click(reconnect);
    expect(props.onReconnect).toHaveBeenCalledOnce();
  });

  it("shows the reconnecting state", () => {
    renderCard(null, { reconnecting: true });

    expect(
      screen.getByRole("button", { name: "Reconnecting…" }),
    ).toBeDisabled();
  });

  it("hides reconnect while the session is connected", () => {
    renderCard(ready);

    expect(
      screen.queryByRole("button", { name: "Reconnect session" }),
    ).not.toBeInTheDocument();
  });

  it("disables the selectors while a switch is in flight", () => {
    renderCard(ready, { catalog, switching: true });

    expect(
      screen.getByRole("button", { name: "Agent dropdown" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Model dropdown" }),
    ).toBeDisabled();
  });

  it("hosts the review submission button", async () => {
    const props = renderCard(ready);

    await userEvent.click(
      screen.getByRole("button", { name: "Submit review to agent" }),
    );
    expect(props.onSubmitReview).toHaveBeenCalledOnce();
  });

  it("keeps interrupt and submit review on one horizontal row", () => {
    renderCard(working);

    const interrupt = screen.getByRole("button", { name: "Interrupt" });
    const submit = screen.getByRole("button", {
      name: "Submit review to agent",
    });
    expect(interrupt.parentElement).toBe(submit.parentElement);
    expect(interrupt.parentElement).toHaveClass("flex");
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
      screen.queryByRole("button", { name: /Build revision/ }),
    ).not.toBeInTheDocument();
  });
});
