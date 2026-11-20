import { render, screen } from "@testing-library/react";
import { MessageSquare } from "lucide-react";
import { describe, expect, it } from "vitest";
import { SectionHeading } from "./section-heading";

describe("SectionHeading", () => {
  it("renders a heading with its icon", () => {
    const { container } = render(
      <SectionHeading icon={MessageSquare}>Annotations</SectionHeading>,
    );

    expect(
      screen.getByRole("heading", { name: "Annotations" }),
    ).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });
});
