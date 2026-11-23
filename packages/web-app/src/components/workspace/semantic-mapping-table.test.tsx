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
            parentId: null,
            children: [],
          },
          {
            semanticId: "page-header",
            screenId: "api-keys",
            primitive: "header",
            objectCount: 1,
            types: ["text"],
            parentId: null,
            children: [],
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
            parentId: null,
            children: [],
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

  it("keeps the selected row while another row is highlighted", () => {
    render(
      <SemanticMappingTable
        rows={[
          {
            semanticId: "create-key",
            screenId: "api-keys",
            primitive: "button",
            objectCount: 2,
            types: ["rectangle", "text"],
            parentId: null,
            children: [],
          },
          {
            semanticId: "page-header",
            screenId: "api-keys",
            primitive: "header",
            objectCount: 1,
            types: ["text"],
            parentId: null,
            children: [],
          },
        ]}
        selectedSemanticId="create-key"
        highlightedSemanticId="page-header"
        onSelect={() => {}}
      />,
    );

    const selected = screen.getByRole("row", {
      name: "Select create-key on the canvas",
    });
    const hovered = screen.getByRole("row", {
      name: "Select page-header on the canvas",
    });

    expect(selected).toHaveAttribute("data-selected", "true");
    expect(selected).not.toHaveAttribute("data-highlighted");
    expect(hovered).toHaveAttribute("data-highlighted", "true");
    expect(hovered).not.toHaveAttribute("data-selected");
  });

  it("collapses and expands children with +/- nodes", async () => {
    const user = userEvent.setup();
    render(
      <SemanticMappingTable
        rows={[
          {
            semanticId: "api-keys",
            screenId: "api-keys",
            primitive: "frame",
            objectCount: 1,
            types: ["frame"],
            parentId: null,
            children: [
              {
                semanticId: "usage-card",
                screenId: "api-keys",
                primitive: "card",
                objectCount: 2,
                types: ["rectangle", "text"],
                parentId: "api-keys",
                children: [
                  {
                    semanticId: "usage-copy",
                    screenId: "api-keys",
                    primitive: "text",
                    objectCount: 1,
                    types: ["text"],
                    parentId: "usage-card",
                    children: [],
                  },
                ],
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText("usage-copy")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Collapse api-keys" }),
    ).toHaveAttribute("aria-expanded", "true");

    await user.click(
      screen.getByRole("button", { name: "Collapse api-keys" }),
    );
    expect(screen.queryByText("usage-card")).not.toBeInTheDocument();
    expect(screen.queryByText("usage-copy")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand api-keys" }));
    expect(screen.getByText("usage-card")).toBeInTheDocument();
    expect(screen.getByText("usage-copy")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.queryByText("usage-card")).not.toBeInTheDocument();
    expect(screen.queryByText("usage-copy")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(screen.getByText("usage-card")).toBeInTheDocument();
    expect(screen.getByText("usage-copy")).toBeInTheDocument();
  });

  it("renders an empty state without rows", () => {
    render(<SemanticMappingTable rows={[]} />);

    expect(
      screen.getByText("No semantic objects on the board yet."),
    ).toBeInTheDocument();
  });
});
