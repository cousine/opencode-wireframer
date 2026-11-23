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
      />,
    );

    expect(screen.getByText("Revision updated.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Save failed.");

    await userEvent.click(
      screen.getAllByRole("button", { name: "Dismiss notification" })[0]!,
    );
    expect(onDismiss).toHaveBeenCalledWith("toast-1");
  });

  it("renders nothing without toasts", () => {
    const { container } = render(
      <ToastViewport toasts={[]} onDismiss={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
