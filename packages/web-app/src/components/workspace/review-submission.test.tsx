import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReviewSubmission } from "./review-submission";

describe("ReviewSubmission", () => {
  it("submits the review", async () => {
    const onSubmit = vi.fn();
    render(
      <ReviewSubmission
        canSubmit
        submitting={false}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Submit review to agent" }),
    );
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("is disabled without submittable notes and explains why", () => {
    render(
      <ReviewSubmission
        canSubmit={false}
        submitting={false}
        hint="Add or reopen a note before submitting."
        onSubmit={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Submit review to agent" }),
    ).toBeDisabled();
    expect(
      screen.getByText("Add or reopen a note before submitting."),
    ).toBeInTheDocument();
  });

  it("shows the submitting state", () => {
    render(
      <ReviewSubmission
        canSubmit
        submitting
        onSubmit={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Submitting…" }),
    ).toBeDisabled();
  });
});
