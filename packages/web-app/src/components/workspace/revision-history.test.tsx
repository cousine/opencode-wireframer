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
    open: 1,
    resolved: 0,
    kind: "proposal",
    discarded: false,
  },
];

function renderHistory(overrides: Partial<Parameters<typeof RevisionHistory>[0]> = {}) {
  const props = {
    revisions,
    viewedRevisionId: "rev-002",
    canApprove: false,
    approving: false,
    approvalHint: "The board must be rendered before this revision can be approved.",
    canDiscard: true,
    discarding: false,
    discardHint: null,
    diffText: "Elements: ~1 changed\n  ~ create-key",
    diffLabel: "Changes in this revision",
    reviewer: "",
    onReviewerChange: vi.fn(),
    onSelect: vi.fn(),
    onApprove: vi.fn(),
    onDiscard: vi.fn(),
    ...overrides,
  };
  render(<RevisionHistory {...props} />);
  return props;
}

describe("RevisionHistory", () => {
  it("lists revisions with state and annotation counts", () => {
    renderHistory();

    expect(screen.getByRole("button", { name: /^rev-001/ })).toHaveTextContent(
      "approved",
    );
    expect(screen.getByRole("button", { name: /^rev-002/ })).toHaveTextContent(
      "current",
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
    expect(screen.getByTestId("revision-diff")).toHaveTextContent(
      "~ create-key",
    );
  });

  it("selects a revision", async () => {
    const props = renderHistory();

    await userEvent.click(screen.getByRole("button", { name: /^rev-001/ }));
    expect(props.onSelect).toHaveBeenCalledWith("rev-001");
  });

  it("approves when allowed and explains when not", async () => {
    const props = renderHistory({ canApprove: true, approvalHint: null });

    const approve = screen.getByRole("button", {
      name: "Approve current revision",
    });
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    expect(props.onApprove).toHaveBeenCalledOnce();
  });

  it("disables approval with a hint and while approving", () => {
    renderHistory({ canApprove: false });

    expect(
      screen.getByRole("button", { name: "Approve current revision" }),
    ).toBeDisabled();
    expect(screen.getByText(/board must be rendered/)).toBeInTheDocument();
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
      revisions: [
        { ...revisions[0]!, discarded: true },
        revisions[1]!,
      ],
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

  it("accepts a reviewer name", async () => {
    const props = renderHistory();

    await userEvent.type(
      screen.getByLabelText("Reviewer name"),
      "Ada",
    );
    expect(props.onReviewerChange).toHaveBeenCalled();
  });

  it("shows the approving state", () => {
    renderHistory({ canApprove: false, approving: true });

    expect(
      screen.getByRole("button", { name: "Approving…" }),
    ).toBeDisabled();
  });
});
