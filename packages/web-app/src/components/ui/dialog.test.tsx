import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "./dialog";

describe("Dialog", () => {
  it("renders a labelled modal with its content and footer", () => {
    render(
      <Dialog
        open
        onClose={vi.fn()}
        title="Revision prompt"
        description="What the agent will address"
        footer={<button type="button">Done</button>}
      >
        <p>Prompt body</p>
      </Dialog>,
    );

    expect(screen.getByRole("dialog")).toHaveAccessibleName("Revision prompt");
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "What the agent will address",
    );
    expect(screen.getByText("Prompt body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("closes from the close button and Escape", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} title="Dialog">
        <p>Body</p>
      </Dialog>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Close dialog" }),
    );
    expect(onClose).toHaveBeenCalledOnce();

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <Dialog open={false} onClose={onClose} title="Dialog">
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes when the backdrop is clicked", async () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Dialog">
        <p>Body</p>
      </Dialog>,
    );

    await userEvent.click(screen.getByTestId("dialog-overlay"));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
