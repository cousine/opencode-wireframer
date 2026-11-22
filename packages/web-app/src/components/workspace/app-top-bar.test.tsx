import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppTopBar, type AppTopBarProps } from "./app-top-bar";

function renderTopBar(overrides: Partial<AppTopBarProps> = {}) {
  const props: AppTopBarProps = {
    canRestore: true,
    annotationsVisible: true,
    annotateMode: false,
    onReloadRevision: vi.fn(),
    onSaveSnapshot: vi.fn(),
    onRestoreSnapshot: vi.fn(),
    onToggleAnnotations: vi.fn(),
    onToggleAnnotate: vi.fn(),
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

    expect(screen.getAllByRole("tooltip")).toHaveLength(5);
    expect(screen.getByText(/re-render the current revision/)).toBeInTheDocument();
    expect(screen.getByText(/persist the board/)).toBeInTheDocument();
    expect(screen.getByText(/load the saved board/)).toBeInTheDocument();
    expect(screen.getByText(/Hide annotation markers/)).toBeInTheDocument();
    expect(screen.getByText(/Annotate mode/)).toBeInTheDocument();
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
    await userEvent.click(
      screen.getByRole("button", { name: "Annotate" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Hide annotations" }),
    );

    expect(props.onReloadRevision).toHaveBeenCalledOnce();
    expect(props.onSaveSnapshot).toHaveBeenCalledOnce();
    expect(props.onRestoreSnapshot).toHaveBeenCalledOnce();
    expect(props.onToggleAnnotations).toHaveBeenCalledOnce();
    expect(props.onToggleAnnotate).toHaveBeenCalledOnce();
  });

  it("shows the annotate mode state", () => {
    renderTopBar({ annotateMode: true });

    expect(
      screen.getByRole("button", { name: "Stop annotating" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("labels the annotation toggle by the current visibility", () => {
    renderTopBar({ annotationsVisible: false });

    expect(
      screen.getByRole("button", { name: "Show annotations" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("disables restore when no snapshot exists", () => {
    renderTopBar({ canRestore: false });

    expect(
      screen.getByRole("button", { name: "Restore snapshot" }),
    ).toBeDisabled();
  });
});
