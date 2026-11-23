import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ToastViewport } from "./toast";

describe("ToastViewport", () => {
  it("renders notification messages and dismisses one", async () => {
    const onDismiss = vi.fn();
    render(
      <ToastViewport
        toasts={[
          { id: "toast-1", kind: "success", message: "Revision updated." },
          { id: "toast-2", kind: "error", message: "Save failed." },
        ]}
        onDismiss={onDismiss}
        paused={false}
        timerEpoch={0}
      />,
    );

    expect(screen.getByText("Revision updated.")).toBeInTheDocument();
    expect(screen.getByText("Revision updated.").closest("[data-testid='toast']")).toHaveClass(
      "bg-emerald-50",
      "border-emerald-300",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Save failed.");
    expect(screen.getByRole("alert")).toHaveClass(
      "bg-red-50",
      "border-red-300",
    );
    expect(screen.getAllByTestId("toast-progress")[0]).toHaveStyle({
      animationPlayState: "running",
    });

    await userEvent.click(
      screen.getAllByRole("button", { name: "Dismiss notification" })[0]!,
    );
    expect(onDismiss).toHaveBeenCalledWith("toast-1");
  });

  it("pauses progress and applies the exit animation", () => {
    const { container } = render(
      <ToastViewport
        toasts={[
          {
            id: "toast-1",
            kind: "info",
            message: "Waiting for focus.",
            closing: false,
          },
          {
            id: "toast-2",
            kind: "success",
            message: "Closing.",
            closing: true,
          },
        ]}
        onDismiss={vi.fn()}
        paused
        timerEpoch={2}
      />,
    );

    expect(screen.getByTestId("toast-progress")).toHaveStyle({
      animationPlayState: "paused",
    });
    expect(
      container.querySelector('[data-testid="toast"]:last-child'),
    ).toHaveClass("toast-out");
    expect(screen.getAllByTestId("toast")).toHaveLength(2);
  });

  it("renders nothing without toasts", () => {
    const { container } = render(
      <ToastViewport
        toasts={[]}
        onDismiss={vi.fn()}
        paused={false}
        timerEpoch={0}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
