import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusLine } from "./status-line";

describe("StatusLine", () => {
  it("renders the status kind and message", () => {
    render(
      <StatusLine
        status={{ kind: "success", message: "Snapshot saved" }}
        variant="secondary"
      />,
    );

    expect(screen.getByText("success")).toBeInTheDocument();
    expect(screen.getByText("Snapshot saved")).toBeInTheDocument();
  });

  it("renders errors with their message", () => {
    render(
      <StatusLine
        status={{ kind: "error", message: "Save failed" }}
        variant="destructive"
      />,
    );

    expect(screen.getByText("error")).toBeInTheDocument();
    expect(screen.getByText("Save failed")).toBeInTheDocument();
  });
});
