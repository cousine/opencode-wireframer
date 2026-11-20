import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SnapshotPreview } from "./snapshot-preview";

describe("SnapshotPreview", () => {
  it("renders an empty state without a snapshot", () => {
    render(<SnapshotPreview snapshot={null} />);

    expect(
      screen.getByText(
        "Serialize the board to inspect the persisted snapshot.",
      ),
    ).toBeInTheDocument();
  });

  it("renders a short snapshot verbatim", () => {
    render(<SnapshotPreview snapshot='{"type":"wireframer-board"}' />);

    expect(
      screen.getByText('{"type":"wireframer-board"}'),
    ).toBeInTheDocument();
  });

  it("truncates long snapshots with an ellipsis marker", () => {
    render(<SnapshotPreview snapshot={"x".repeat(2000)} />);

    const preview = screen.getByText(/xxx/);
    expect(preview.textContent?.endsWith("…")).toBe(true);
    expect(preview.textContent?.length).toBeLessThan(2000);
  });
});
