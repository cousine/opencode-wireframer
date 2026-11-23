import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RevisionSummary } from "@wireframer/core";
import { RevisionHistory } from "./revision-history";

const revisions: RevisionSummary[] = [
  {
    id: "rev-001",
    createdAt: "2026-11-20T10:00:00.000Z",
    boardStatus: "attached",
    current: false,
    approved: true,
    currentUi: true,
    open: 0,
    resolved: 2,
    kind: "proposal",
    discarded: false,
  },
  {
    id: "rev-002",
    createdAt: "2026-11-20T11:00:00.000Z",
    boardStatus: "pending",
    basedOn: "rev-001",
    current: true,
    approved: false,
    currentUi: false,
    open: 1,
    resolved: 0,
    kind: "proposal",
    discarded: false,
  },
];

function renderHistory(
  overrides: Partial<Parameters<typeof RevisionHistory>[0]> = {},
) {
  const props = {
    revisions,
    viewedRevisionId: "rev-002",
    canDiscard: true,
    discarding: false,
    discardHint: null,
    diffText: "Elements: ~1 changed\n  ~ create-key",
    diffLabel: "Changes in this revision",
    onSelect: vi.fn(),
    onDiscard: vi.fn(),
    ...overrides,
  };
  render(<RevisionHistory {...props} />);
  return props;
}

describe("RevisionHistory", () => {
  it("lists revisions with state and annotation counts", async () => {
    renderHistory();

    expect(screen.getByRole("button", { name: /^rev-001/ })).toHaveTextContent(
      "current-ui",
    );
    expect(screen.getByRole("button", { name: /^rev-001/ })).toHaveTextContent(
      "approved",
    );
    expect(screen.getByRole("button", { name: /^rev-002/ })).toHaveTextContent(
      "latest",
    );
    expect(screen.getByRole("button", { name: /^rev-002/ })).toHaveTextContent(
      "pending",
    );
    expect(screen.getByRole("button", { name: /^rev-001/ })).toHaveTextContent(
      "0 open · 2 resolved",
    );
    expect(screen.getByRole("button", { name: /^rev-002/ })).toHaveTextContent(
      "from rev-001",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Changes in this revision" }),
    );
    expect(screen.getByTestId("revision-diff")).toHaveTextContent(
      "~ create-key",
    );
  });

  it("shows a single current-ui chip for a built baseline", () => {
    renderHistory({
      revisions: [
        {
          ...revisions[0]!,
          kind: "baseline",
          currentUi: true,
        },
      ],
    });

    expect(screen.getAllByText("current-ui")).toHaveLength(1);
    expect(screen.queryByText("current UI")).not.toBeInTheDocument();
  });

  it("fills the available height", () => {
    renderHistory();

    expect(screen.getByTestId("revision-history-card")).toHaveClass(
      "h-full",
      "min-h-0",
      "overflow-hidden",
    );
    expect(screen.getByTestId("revision-history-card")).not.toHaveClass(
      "h-[22rem]",
    );
  });

  it("selects a revision", async () => {
    const props = renderHistory();

    await userEvent.click(screen.getByRole("button", { name: /^rev-001/ }));
    expect(props.onSelect).toHaveBeenCalledWith("rev-001");
  });

  it("discards a revision after confirmation", async () => {
    const props = renderHistory();

    await userEvent.click(
      screen.getByRole("button", { name: "Discard revision" }),
    );
    expect(props.onDiscard).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Confirm discard" }),
    );
    expect(props.onDiscard).toHaveBeenCalledOnce();
  });

  it("marks discarded revisions and explains why they cannot be discarded", () => {
    renderHistory({
      revisions: [{ ...revisions[0]!, discarded: true }, revisions[1]!],
      canDiscard: false,
      discardHint: "This revision is already discarded.",
    });

    expect(screen.getByText("discarded")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Discard revision" }),
    ).toBeDisabled();
    expect(
      screen.getByText("This revision is already discarded."),
    ).toBeInTheDocument();
  });
});
