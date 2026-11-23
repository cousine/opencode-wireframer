import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CurrentUiChip } from "./current-ui-chip";

describe("CurrentUiChip", () => {
  it("renders the shared blue current-ui marker", () => {
    render(<CurrentUiChip />);

    const chip = screen.getByText("current-ui").closest('[data-slot="badge"]');
    expect(chip).toHaveClass("border-blue-200", "bg-blue-50", "text-blue-700");
    expect(chip?.querySelector("svg")).toBeInTheDocument();
  });
});
