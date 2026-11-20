import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SemanticMappingTable } from "./semantic-mapping-table";

describe("SemanticMappingTable", () => {
  it("renders one row per semantic id with primitive, screen and object count", () => {
    render(
      <SemanticMappingTable
        rows={[
          {
            semanticId: "create-key",
            screenId: "api-keys",
            primitive: "button",
            objectCount: 2,
            types: ["rectangle", "text"],
          },
          {
            semanticId: "page-header",
            screenId: "api-keys",
            primitive: "header",
            objectCount: 1,
            types: ["text"],
          },
        ]}
      />,
    );

    expect(screen.getByText("create-key")).toBeInTheDocument();
    expect(screen.getByText("button")).toBeInTheDocument();
    expect(screen.getByText("rectangle, text")).toBeInTheDocument();
    expect(screen.getByText("page-header")).toBeInTheDocument();
    expect(screen.getAllByText("api-keys")).toHaveLength(2);
  });

  it("highlights and selects a mapping on the canvas", async () => {
    const onHighlight = vi.fn();
    const onSelect = vi.fn();
    render(
      <SemanticMappingTable
        rows={[
          {
            semanticId: "create-key",
            screenId: "api-keys",
            primitive: "button",
            objectCount: 2,
            types: ["rectangle", "text"],
          },
        ]}
        onHighlight={onHighlight}
        onSelect={onSelect}
      />,
    );

    const target = screen.getByRole("row", {
      name: "Select create-key on the canvas",
    });
    await userEvent.hover(target);
    expect(onHighlight).toHaveBeenCalledWith("create-key");

    await userEvent.unhover(target);
    expect(onHighlight).toHaveBeenLastCalledWith(null);

    await userEvent.click(target);
    expect(onSelect).toHaveBeenCalledWith("create-key");

    target.focus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("renders an empty state without rows", () => {
    render(<SemanticMappingTable rows={[]} />);

    expect(
      screen.getByText("No semantic objects on the board yet."),
    ).toBeInTheDocument();
  });
});
