import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppTopBar, type AppTopBarProps } from "./app-top-bar";

function renderTopBar(overrides: Partial<AppTopBarProps> = {}) {
  const props: AppTopBarProps = {
    canRestore: true,
    onReloadRevision: vi.fn(),
    onSaveSnapshot: vi.fn(),
    onRestoreSnapshot: vi.fn(),
    ...overrides,
  };
  render(<AppTopBar {...props} />);
  return props;
}

describe("AppTopBar", () => {
  it("merges identity and actions into one bar", () => {
    renderTopBar();

    expect(screen.getByText("Wireframer")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reload revision" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save snapshot" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restore snapshot" }),
    ).toBeInTheDocument();
  });

  it("describes each action as a tooltip", () => {
    renderTopBar();

    expect(
      screen.getByRole("button", { name: "Reload revision" }),
    ).toHaveAttribute("title", expect.stringContaining("re-render"));
    expect(
      screen.getByRole("button", { name: "Save snapshot" }),
    ).toHaveAttribute("title", expect.stringContaining("persist"));
    expect(
      screen.getByRole("button", { name: "Restore snapshot" }),
    ).toHaveAttribute("title", expect.stringContaining("saved board"));
  });

  it("invokes the matching callback for each action", async () => {
    const props = renderTopBar();

    await userEvent.click(
      screen.getByRole("button", { name: "Reload revision" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Save snapshot" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Restore snapshot" }),
    );

    expect(props.onReloadRevision).toHaveBeenCalledOnce();
    expect(props.onSaveSnapshot).toHaveBeenCalledOnce();
    expect(props.onRestoreSnapshot).toHaveBeenCalledOnce();
  });

  it("disables restore when no snapshot exists", () => {
    renderTopBar({ canRestore: false });

    expect(
      screen.getByRole("button", { name: "Restore snapshot" }),
    ).toBeDisabled();
  });
});
