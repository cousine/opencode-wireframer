import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PocToolbar, type PocToolbarProps } from "./poc-toolbar";

function renderToolbar(overrides: Partial<PocToolbarProps> = {}) {
  const props: PocToolbarProps = {
    locked: false,
    canRestore: true,
    onLoadSample: vi.fn(),
    onSaveSnapshot: vi.fn(),
    onRestoreSnapshot: vi.fn(),
    onToggleLock: vi.fn(),
    onClearBoard: vi.fn(),
    ...overrides,
  };
  render(<PocToolbar {...props} />);
  return props;
}

describe("PocToolbar", () => {
  it("invokes the matching callback for each action", async () => {
    const user = userEvent.setup();
    const props = renderToolbar();

    await user.click(screen.getByRole("button", { name: /Load sample scene/ }));
    await user.click(screen.getByRole("button", { name: /Serialize board/ }));
    await user.click(screen.getByRole("button", { name: /Restore snapshot/ }));
    await user.click(screen.getByRole("button", { name: /Lock wireframe/ }));
    await user.click(screen.getByRole("button", { name: /Clear board/ }));

    expect(props.onLoadSample).toHaveBeenCalledOnce();
    expect(props.onSaveSnapshot).toHaveBeenCalledOnce();
    expect(props.onRestoreSnapshot).toHaveBeenCalledOnce();
    expect(props.onToggleLock).toHaveBeenCalledOnce();
    expect(props.onClearBoard).toHaveBeenCalledOnce();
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
