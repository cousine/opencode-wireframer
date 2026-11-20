import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SemanticMappingTable } from "./semantic-mapping-table";

describe("SemanticMappingTable", () => {
  it("renders one row per semantic id with object counts and types", () => {
    render(
      <SemanticMappingTable
        rows={[
          { semanticId: "poc-button", objectCount: 2, types: ["rectangle", "text"] },
          { semanticId: "poc-header", objectCount: 1, types: ["text"] },
        ]}
      />,
    );

    expect(screen.getByText("poc-button")).toBeInTheDocument();
    expect(screen.getByText("rectangle, text")).toBeInTheDocument();
    expect(screen.getByText("poc-header")).toBeInTheDocument();
    expect(screen.getByText("text")).toBeInTheDocument();
  });

  it("renders an empty state without rows", () => {
    render(<SemanticMappingTable rows={[]} />);

    expect(
      screen.getByText("No semantic objects on the board yet."),
    ).toBeInTheDocument();
  });
});
