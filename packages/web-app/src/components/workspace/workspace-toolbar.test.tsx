import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceToolbar, type WorkspaceToolbarProps } from "./workspace-toolbar";

function renderToolbar(overrides: Partial<WorkspaceToolbarProps> = {}) {
  const props: WorkspaceToolbarProps = {
    locked: false,
    canRestore: true,
    onReloadRevision: vi.fn(),
    onSaveSnapshot: vi.fn(),
    onRestoreSnapshot: vi.fn(),
    onToggleLock: vi.fn(),
    ...overrides,
  };
  render(<WorkspaceToolbar {...props} />);
  return props;
}

describe("WorkspaceToolbar", () => {
  it("invokes the matching callback for each action", async () => {
    const user = userEvent.setup();
    const props = renderToolbar();

    await user.click(screen.getByRole("button", { name: /Reload revision/ }));
    await user.click(screen.getByRole("button", { name: /Save snapshot/ }));
    await user.click(screen.getByRole("button", { name: /Restore snapshot/ }));
    await user.click(screen.getByRole("button", { name: /Lock wireframe/ }));

    expect(props.onReloadRevision).toHaveBeenCalledOnce();
    expect(props.onSaveSnapshot).toHaveBeenCalledOnce();
    expect(props.onRestoreSnapshot).toHaveBeenCalledOnce();
    expect(props.onToggleLock).toHaveBeenCalledOnce();
  });

  it("disables restore when no snapshot exists", () => {
    renderToolbar({ canRestore: false });

    expect(
      screen.getByRole("button", { name: /Restore snapshot/ }),
    ).toBeDisabled();
  });

  it("labels the lock action according to the current mode", () => {
    renderToolbar({ locked: true });

    expect(
      screen.getByRole("button", { name: /Unlock wireframe/ }),
    ).toBeInTheDocument();
  });
});
