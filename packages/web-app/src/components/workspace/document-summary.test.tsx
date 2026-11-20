import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DocumentSummary, type DocumentSummaryProps } from "./document-summary";

const props: DocumentSummaryProps = {
  artifactId: "settings-api-keys",
  title: "API Key Management",
  revisionId: "rev-001",
  source: "artifact",
  boardStatus: "attached",
  locked: false,
  screens: [
    {
      id: "api-keys",
      title: "API Keys",
      width: 1280,
      height: 900,
      device: "desktop",
    },
    {
      id: "api-keys-mobile",
      title: "API Keys (mobile)",
      width: 390,
      height: 844,
      device: "mobile",
    },
  ],
};

describe("DocumentSummary", () => {
  it("shows the artifact, revision and edit mode", () => {
    render(<DocumentSummary {...props} />);

    expect(screen.getByText("settings-api-keys")).toBeInTheDocument();
    expect(screen.getByText("API Key Management")).toBeInTheDocument();
    expect(screen.getByText("rev-001")).toBeInTheDocument();
    expect(screen.getByText("edit mode")).toBeInTheDocument();
    expect(screen.getByText("board attached")).toBeInTheDocument();
    expect(screen.getByText("source: artifact store")).toBeInTheDocument();
  });

  it("shows a pending board and the fixture source", () => {
    render(
      <DocumentSummary
        {...props}
        source="fixture"
        boardStatus="pending"
      />,
    );

    expect(screen.getByText("board pending")).toBeInTheDocument();
    expect(screen.getByText("source: reference fixture")).toBeInTheDocument();
  });

  it("lists every screen with its viewport", () => {
    render(<DocumentSummary {...props} />);

    expect(screen.getByText("API Keys")).toBeInTheDocument();
    expect(screen.getByText("1280×900 · desktop")).toBeInTheDocument();
    expect(screen.getByText("API Keys (mobile)")).toBeInTheDocument();
    expect(screen.getByText("390×844 · mobile")).toBeInTheDocument();
  });

  it("switches the mode badge when review mode is active", () => {
    render(<DocumentSummary {...props} locked />);

    expect(screen.getByText("review mode")).toBeInTheDocument();
    expect(screen.queryByText("edit mode")).not.toBeInTheDocument();
  });
});
