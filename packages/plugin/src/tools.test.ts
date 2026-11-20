import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addAnnotation,
  createAnnotationDocument,
  resolveAnnotation,
} from "@wireframer/annotation-engine";
import { ArtifactStore } from "@wireframer/core";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import { createWireframeTools } from "./tools";

let rootDir: string;
let store: ArtifactStore;

function boardPayload(artifactId: string, revisionId: string): string {
  return JSON.stringify({
    type: "wireframer-board",
    version: 1,
    createdAt: "2026-11-20T10:00:00.000Z",
    artifactId,
    revisionId,
    elements: [],
    appState: {},
    files: {},
  });
}

async function seedArtifact() {
  const document = createSettingsApiKeysDocument();
  await store.createArtifact({
    document,
    board: boardPayload(document.id, "rev-001"),
    mapping: {
      schemaVersion: 1,
      artifactId: document.id,
      revisionId: "rev-001",
      generatedAt: "2026-11-20T10:00:00.000Z",
      screens: [{ screenId: "api-keys", frameObjectId: "wf-frame-api-keys" }],
      entries: [],
    },
  });

  let annotations = createAnnotationDocument({
    artifactId: document.id,
    revisionId: "rev-001",
  });
  annotations = addAnnotation(
    annotations,
    {
      id: "ann-001",
      kind: "pin",
      target: { screenId: "api-keys", wireframeElementId: "create-key" },
      rect: { x: 112, y: 212, width: 24, height: 24 },
      body: "Use sentence case.",
    },
    { now: () => new Date("2026-11-20T10:00:00.000Z") },
  );
  annotations = addAnnotation(
    annotations,
    {
      id: "ann-002",
      kind: "area",
      target: { screenId: "api-keys-mobile" },
      rect: { x: 1500, y: 267, width: 350, height: 160 },
      body: "Add an empty state.",
    },
    { now: () => new Date("2026-11-20T10:01:00.000Z") },
  );
  annotations = resolveAnnotation(annotations, "ann-002", {
    now: () => new Date("2026-11-20T11:00:00.000Z"),
  });

  await store.saveAnnotations(document.id, "rev-001", annotations);
  return document;
}

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), "wireframer-plugin-"));
  store = new ArtifactStore({ rootDir });
});

afterEach(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

describe("wireframe plugin tools", () => {
  it("lists artifacts with revision, annotation counts and approval state", async () => {
    await seedArtifact();
    const tools = createWireframeTools(store);
    const status = tools.find((tool) => tool.name === "status")!;

    const result = await status.execute({});

    expect(result.content).toContain("## Wireframe artifacts");
    expect(result.content).toContain(
      "- settings-api-keys · rev-001 · 1 open / 1 resolved annotation · not approved",
    );
    expect(result.metadata).toMatchObject({
      artifacts: [
        {
          artifactId: "settings-api-keys",
          revisionId: "rev-001",
          open: 1,
          resolved: 1,
          approved: false,
        },
      ],
    });
  });

  it("reports an empty workspace", async () => {
    const tools = createWireframeTools(store);
    const result = await tools
      .find((tool) => tool.name === "status")!
      .execute({});

    expect(result.content).toContain("No wireframe artifacts");
    expect(result.metadata).toEqual({ artifacts: [] });
  });

  it("turns open annotations into the revision prompt", async () => {
    await seedArtifact();
    const tools = createWireframeTools(store);
    const review = tools.find((tool) => tool.name === "review")!;

    const result = await review.execute({ artifactId: "settings-api-keys" });

    expect(result.content).toContain(
      "## Wireframe review — settings-api-keys @ rev-001",
    );
    expect(result.content).toContain("1 annotation to address.");
    expect(result.content).toContain("1 resolved annotation omitted.");
    expect(result.content).toContain("`ann-001` · pin");
    expect(result.content).not.toContain("ann-002");
    expect(result.metadata).toEqual({
      ok: true,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      open: 1,
      resolved: 1,
      approved: false,
      current: true,
    });
  });

  it("accepts an explicit revision and requires an artifact id", async () => {
    await seedArtifact();
    const review = createWireframeTools(store).find(
      (tool) => tool.name === "review",
    )!;

    const revision = await review.execute({
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
    });
    expect(revision.metadata).toMatchObject({ current: true });

    const missing = await review.execute({});
    expect(missing.metadata).toEqual({
      ok: false,
      reason: "missing-artifact-id",
    });
    expect(missing.content).toContain("wireframe_status");
  });

  it("surfaces unknown artifacts as errors", async () => {
    const review = createWireframeTools(store).find(
      (tool) => tool.name === "review",
    )!;

    await expect(
      review.execute({ artifactId: "does-not-exist" }),
    ).rejects.toThrow(/Unknown artifact "does-not-exist"/);
  });
});
