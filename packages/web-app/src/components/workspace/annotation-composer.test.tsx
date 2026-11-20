import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AnnotationComposer } from "./annotation-composer";

describe("AnnotationComposer", () => {
  it("is disabled until an element is selected", () => {
    render(<AnnotationComposer target={null} onSubmit={vi.fn()} />);

    expect(
      screen.getByText("Select an element to add a note."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Annotation note")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add note" })).toBeDisabled();
  });

  it("submits a trimmed note and clears the field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <AnnotationComposer target="create-key · button" onSubmit={onSubmit} />,
    );

    const textarea = screen.getByLabelText("Annotation note");
    await user.type(textarea, "  Use sentence case.  ");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(onSubmit).toHaveBeenCalledWith("Use sentence case.", "pin");
    expect(textarea).toHaveValue("");
  });

  it("submits an area note after switching kind", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AnnotationComposer target="create-key · button" onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Area" }));
    expect(screen.getByRole("button", { name: "Area" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.type(screen.getByLabelText("Annotation note"), "Group these.");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(onSubmit).toHaveBeenCalledWith("Group these.", "area");
  });

  it("does not submit an empty note", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AnnotationComposer target="create-key · button" onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits with the keyboard shortcut", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AnnotationComposer target="create-key · button" onSubmit={onSubmit} />);

    await user.type(
      screen.getByLabelText("Annotation note"),
      "Keyboard note{Control>}{Enter}{/Control}",
    );
    expect(onSubmit).toHaveBeenCalledWith("Keyboard note", "pin");
  });
});
