import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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

  it("renders an empty state without rows", () => {
    render(<SemanticMappingTable rows={[]} />);

    expect(
      screen.getByText("No semantic objects on the board yet."),
    ).toBeInTheDocument();
  });
});
