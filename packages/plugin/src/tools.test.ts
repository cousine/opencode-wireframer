import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addAnnotation,
  approveSuggestion,
  createAnnotationDocument,
  resolveAnnotation,
} from "@wireframer/annotation-engine";
import { ArtifactStore } from "@wireframer/core";
import {
  createSettingsApiKeysDocument,
  type WireframeDocument,
} from "@wireframer/shared";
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

function feedbackBoard(artifactId: string, revisionId: string): string {
  const ref = {
    wireframeElementId: "create-key",
    screenId: "api-keys",
    revisionId,
    role: "wireframe",
    primitive: "button",
  };
  return JSON.stringify({
    type: "wireframer-board",
    version: 1,
    createdAt: "2026-11-20T10:00:00.000Z",
    artifactId,
    revisionId,
    appState: {},
    files: {},
    elements: [
      {
        id: "wf-button-create-key",
        type: "rectangle",
        x: 100,
        y: 200,
        width: 120,
        height: 44,
        customData: { wireframer: ref },
      },
      {
        id: "wf-text-create-key",
        type: "text",
        x: 120,
        y: 212,
        width: 80,
        height: 20,
        customData: { wireframer: ref },
      },
    ],
  });
}

function mappingPayload(artifactId: string, revisionId: string) {
  return {
    schemaVersion: 1 as const,
    artifactId,
    revisionId,
    generatedAt: "2026-11-20T10:00:00.000Z",
    screens: [{ screenId: "api-keys", frameObjectId: "wf-frame-api-keys" }],
    entries: [],
  };
}

async function attach(store: ArtifactStore, artifactId: string, revisionId: string) {
  await store.attachBoard(artifactId, revisionId, {
    board: boardPayload(artifactId, revisionId),
    mapping: mappingPayload(artifactId, revisionId),
  });
}

async function seedAttachedArtifact() {
  const document = createSettingsApiKeysDocument();
  await store.createArtifact({
    document,
    board: boardPayload(document.id, "rev-001"),
    mapping: mappingPayload(document.id, "rev-001"),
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

function withButtonLabel(document: WireframeDocument, label: string): WireframeDocument {
  const copy = structuredClone(document);
  const walk = (children: unknown[]): void => {
    for (const child of children) {
      const node = child as { id?: string; type?: string; label?: string; children?: unknown[] };
      if (node.type === "button" && node.id === "create-key") {
        node.label = label;
      }
      if (Array.isArray(node.children)) {
        walk(node.children);
      }
    }
  };
  for (const screen of copy.screens) {
    walk(screen.layout.children);
  }
  return copy;
}

function tool(name: string) {
  const found = createWireframeTools(store).find((item) => item.name === name);
  if (!found) {
    throw new Error(`Missing tool ${name}`);
  }
  return found;
}

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), "wireframer-plugin-"));
  store = new ArtifactStore({ rootDir });
});

afterEach(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

describe("wireframe_workspace", () => {
  it("returns the hosted URL and artifact entry point", async () => {
    await seedAttachedArtifact();
    const workspace = createWireframeTools(store, {
      workspaceUrl: () => "http://127.0.0.1:4319",
    }).find((tool) => tool.name === "workspace")!;

    const result = await workspace.execute({});

    expect(result.metadata).toEqual({
      ok: true,
      url: "http://127.0.0.1:4319",
      artifacts: ["settings-api-keys"],
      artifactId: "settings-api-keys",
    });
    expect(result.content).toContain(
      "http://127.0.0.1:4319/?artifact=settings-api-keys",
    );
  });

  it("opens the workspace when the opener is enabled", async () => {
    const opened: string[] = [];
    const workspace = createWireframeTools(store, {
      workspaceUrl: () => "http://127.0.0.1:4319",
      openWorkspace: (url) => opened.push(url),
    }).find((tool) => tool.name === "workspace")!;

    await workspace.execute({});
    expect(opened).toEqual(["http://127.0.0.1:4319"]);
  });

  it("opens the most recently updated artifact by default", async () => {
    await seedAttachedArtifact();
    await tool("generate").execute({
      document: {
        ...createSettingsApiKeysDocument(),
        id: "another-view",
        title: "Another view",
      },
    });

    const workspace = createWireframeTools(store, {
      workspaceUrl: () => "http://127.0.0.1:4319",
    }).find((item) => item.name === "workspace")!;

    const result = await workspace.execute({});
    expect(result.metadata).toMatchObject({ artifactId: "another-view" });
    expect(result.content).toContain("?artifact=another-view");
  });

  it("explains when the server is not running", async () => {
    const workspace = createWireframeTools(store).find(
      (tool) => tool.name === "workspace",
    )!;

    const result = await workspace.execute({});
    expect(result.metadata).toEqual({
      ok: false,
      reason: "workspace-unavailable",
    });
    expect(result.content).toContain("bun run build");
  });
});

describe("wireframe_status", () => {
  it("lists artifacts with revision, board, annotation and approval state", async () => {
    await seedAttachedArtifact();

    const result = await tool("status").execute({});

    expect(result.content).toContain("## Wireframe artifacts");
    expect(result.content).toContain(
      "- settings-api-keys · rev-001 · board attached · current-ui none · 1 open / 1 resolved annotation · 0 agent feedback · not approved",
    );
    expect(result.metadata).toMatchObject({
      artifacts: [
        {
          artifactId: "settings-api-keys",
          revisionId: "rev-001",
          boardStatus: "attached",
          open: 1,
          resolved: 1,
          approved: false,
        },
      ],
    });
  });

  it("reports an empty workspace", async () => {
    const result = await tool("status").execute({});

    expect(result.content).toContain("No wireframe artifacts");
    expect(result.metadata).toEqual({ artifacts: [] });
  });
});

describe("wireframe_review", () => {
  it("turns open annotations into the revision prompt", async () => {
    await seedAttachedArtifact();

    const result = await tool("review").execute({
      artifactId: "settings-api-keys",
    });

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
      boardStatus: "attached",
      kind: "proposal",
      open: 1,
      resolved: 1,
      approved: false,
      current: true,
      reviewSubmittedAt: null,
      reviewSubmittedBy: null,
    });
  });

  it("marks a submitted review delivered and includes it in the prompt", async () => {
    await seedAttachedArtifact();
    const submitted = await store.submitReview(
      "settings-api-keys",
      "rev-001",
      "Ada",
    );
    expect(submitted.manifest.reviewSubmissions?.[0]?.deliveredAt).toBeUndefined();

    const result = await tool("review").execute({
      artifactId: "settings-api-keys",
    });

    expect(result.content).toContain("Review submitted by Ada at");
    expect(result.metadata).toMatchObject({
      reviewSubmittedBy: "Ada",
      reviewSubmittedAt: expect.any(String),
    });

    const manifest = await store.readManifest("settings-api-keys");
    expect(manifest.reviewSubmissions?.[0]?.deliveredAt).toBeDefined();
  });

  it("requires an artifact id and surfaces unknown artifacts", async () => {
    await seedAttachedArtifact();

    const missing = await tool("review").execute({});
    expect(missing.metadata).toEqual({
      ok: false,
      reason: "missing-artifact-id",
    });
    expect(missing.content).toContain("wireframe_status");

    await expect(
      tool("review").execute({ artifactId: "does-not-exist" }),
    ).rejects.toThrow(/Unknown artifact "does-not-exist"/);
  });
});

describe("wireframe_generate", () => {
  it("creates a pending artifact from a valid document", async () => {
    const document = createSettingsApiKeysDocument();

    const result = await tool("generate").execute({ document });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      boardStatus: "pending",
      screens: 2,
    });
    expect(result.content).toContain("Generated settings-api-keys at rev-001.");
    expect(result.content).toContain("board pending");
    expect(result.content).toContain("open the wireframe workspace");

    const revision = await store.readRevision("settings-api-keys", "rev-001");
    expect(revision.boardStatus).toBe("pending");
    expect(revision.board).toBeNull();
  });

  it("returns readable validation errors without writing an artifact", async () => {
    const result = await tool("generate").execute({
      document: { schemaVersion: 1, id: "broken", title: "Broken", screens: [] },
    });

    expect(result.metadata).toEqual({
      ok: false,
      reason: "invalid-document",
    });
    expect(result.content).toContain("The semantic document is invalid:");
    expect(result.content).toContain("screens");
    expect(await store.listArtifacts()).toEqual([]);
  });

  it("records the generating session on the revision", async () => {
    const generate = tool("generate");
    await generate.execute(
      { document: createSettingsApiKeysDocument() },
      { sessionID: "ses_creator" },
    );

    const revision = await store.readRevision("settings-api-keys", "rev-001");
    expect(revision.entry.createdBySession).toBe("ses_creator");

    const submitted = await store.submitReview(
      "settings-api-keys",
      "rev-001",
      "Ada",
    );
    expect(submitted.manifest.reviewSubmissions?.[0]?.submittedBy).toBe("Ada");
  });

  it("accepts a JSON string document", async () => {
    const result = await tool("generate").execute({
      document: JSON.stringify(createSettingsApiKeysDocument()),
    });

    expect(result.metadata).toMatchObject({ ok: true, revisionId: "rev-001" });
  });

  it("refuses to overwrite an existing artifact", async () => {
    await tool("generate").execute({ document: createSettingsApiKeysDocument() });
    const again = await tool("generate").execute({
      document: createSettingsApiKeysDocument(),
    });

    expect(again.metadata).toMatchObject({
      ok: false,
      reason: "artifact-exists",
      artifactId: "settings-api-keys",
    });
    expect(again.content).toContain("wireframe_revise");
  });
});

describe("wireframe_revise", () => {
  it("creates a pending revision with a semantic diff", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await store.saveAnnotations(
      document.id,
      "rev-001",
      addAnnotation(
        createAnnotationDocument({
          artifactId: document.id,
          revisionId: "rev-001",
        }),
        {
          id: "ann-001",
          kind: "pin",
          target: { screenId: "api-keys" },
          rect: { x: 112, y: 212, width: 24, height: 24 },
          body: "Rename the action.",
        },
      ),
    );

    const result = await tool("revise").execute({
      document: withButtonLabel(document, "Add key"),
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: "settings-api-keys",
      revisionId: "rev-002",
      basedOn: "rev-001",
      boardStatus: "pending",
      diff: {
        elements: { added: [], removed: [], changed: ["create-key"] },
      },
    });
    expect(result.content).toContain("Created rev-002");
    expect(result.content).toContain("Elements: ~1 changed");
    expect(result.content).toContain("Previous revision has 1 open annotation");

    const manifest = await store.readManifest(document.id);
    expect(manifest.currentRevision).toBe("rev-002");
    const previous = await store.readRevision(document.id, "rev-001");
    expect(previous.document.screens[0]?.title).toBe("API Keys");
  });

  it("labels the diff against a captured baseline", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("capture").execute({ document });

    const result = await tool("revise").execute({
      document: withButtonLabel(document, "Add key"),
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      revisionId: "rev-002",
      basedOn: "rev-001",
      boardStatus: "pending",
    });
    expect(result.content).toContain("Semantic diff vs current UI:");
    expect(result.content).toContain("~ create-key");
  });

  it("refuses a no-op revision and unknown artifacts", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });

    const noop = await tool("revise").execute({ document });
    expect(noop.metadata).toMatchObject({
      ok: false,
      reason: "no-semantic-changes",
    });

    const unknown = await tool("revise").execute({
      artifactId: "missing",
      document: { ...document, id: "missing" },
    });
    expect(unknown.metadata).toMatchObject({
      ok: false,
      reason: "unknown-artifact",
    });

    const mismatch = await tool("revise").execute({
      artifactId: "other",
      document,
    });
    expect(mismatch.metadata).toMatchObject({
      ok: false,
      reason: "artifact-mismatch",
    });
  });
});

describe("wireframe_discard", () => {
  it("discards a revision and falls back to the previous current", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await store.addDocumentRevision(document.id, {
      document: withButtonLabel(document, "Add key"),
    });
    await store.addDocumentRevision(document.id, {
      document: withButtonLabel(document, "Add key"),
    });

    const result = await tool("discard").execute({
      artifactId: document.id,
      revisionId: "rev-003",
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-003",
      currentRevision: "rev-002",
    });
    const manifest = await store.readManifest(document.id);
    expect(manifest.currentRevision).toBe("rev-002");
    expect(
      manifest.revisions.find((entry) => entry.id === "rev-003")?.discarded,
    ).toBe(true);

    const again = await tool("discard").execute({
      artifactId: document.id,
      revisionId: "rev-003",
    });
    expect(again.metadata).toMatchObject({
      ok: true,
      alreadyDiscarded: true,
    });
  });

  it("refuses approved revisions and the only active revision", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await attach(store, document.id, "rev-001");
    await store.approveCurrentRevision(document.id);

    const approved = await tool("discard").execute({
      artifactId: document.id,
      revisionId: "rev-001",
    });
    expect(approved.metadata).toMatchObject({
      ok: false,
      reason: "approved",
    });

    const single = createSettingsApiKeysDocument();
    single.id = "single-revision";
    await tool("generate").execute({ document: single });
    const only = await tool("discard").execute({
      artifactId: "single-revision",
      revisionId: "rev-001",
    });
    expect(only.metadata).toMatchObject({
      ok: false,
      reason: "only-active-revision",
    });

    const unknown = await tool("discard").execute({
      artifactId: "settings-api-keys",
      revisionId: "rev-404",
    });
    expect(unknown.metadata).toMatchObject({
      ok: false,
      reason: "unknown-revision",
    });
  });
});

describe("wireframe_implement", () => {
  it("requires approval, an attached board and resolved notes", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await attach(store, document.id, "rev-001");

    const unapproved = await tool("implement").execute({
      artifactId: document.id,
    });
    expect(unapproved.metadata).toMatchObject({
      ok: false,
      reason: "not-approved",
    });
    expect(unapproved.content).toContain("wireframe_approve");

    await store.approveCurrentRevision(document.id);

    await store.saveAnnotations(
      document.id,
      "rev-001",
      addAnnotation(
        createAnnotationDocument({
          artifactId: document.id,
          revisionId: "rev-001",
        }),
        {
          id: "ann-001",
          kind: "pin",
          target: { screenId: "api-keys" },
          rect: { x: 112, y: 212, width: 24, height: 24 },
          body: "Use sentence case.",
        },
      ),
    );

    const open = await tool("implement").execute({
      artifactId: document.id,
    });
    expect(open.metadata).toMatchObject({
      ok: false,
      reason: "open-annotations",
      open: 1,
    });
    expect(open.content).toContain("ann-001");
  });

  it("returns the implementation brief for a clean approved revision", async () => {
    const document = await seedAttachedArtifact();
    const revision = await store.readRevision(document.id, "rev-001");
    const resolved = resolveAnnotation(
      revision.annotations,
      "ann-001",
      { now: () => new Date("2026-11-20T12:00:00.000Z") },
    );
    await store.saveAnnotations(document.id, "rev-001", resolved);
    await store.approveRevision(document.id, "rev-001", "reviewer");

    const result = await tool("implement").execute({
      artifactId: document.id,
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-001",
      approvedBy: "reviewer",
      screens: 2,
      resolvedAnnotations: 2,
    });
    expect(result.content).toContain(
      "## Implementation brief — settings-api-keys @ rev-001",
    );
    expect(result.content).toContain('"API Keys" (`api-keys`) 1280×900 desktop');
    expect(result.content).toContain(
      `${store.artifactDir(document.id)}/revisions/rev-001/document.json`,
    );
    expect(result.content).toContain("Implement this approved revision.");
    expect(result.content).toContain("wireframe_complete");
  });

  it("includes the change set relative to a captured baseline", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("capture").execute({ document });
    await tool("revise").execute({
      document: withButtonLabel(document, "Add key"),
    });
    await attach(store, document.id, "rev-002");
    await store.approveRevision(document.id, "rev-002", "reviewer");

    const result = await tool("implement").execute({
      artifactId: document.id,
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      revisionId: "rev-002",
      basedOn: "rev-001",
    });
    expect(result.content).toContain("Changes to implement vs current UI:");
    expect(result.content).toContain("~ create-key");
  });

  it("refuses historical revisions and missing artifact ids", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await attach(store, document.id, "rev-001");
    await store.approveCurrentRevision(document.id);
    await tool("revise").execute({
      document: withButtonLabel(document, "Add key"),
    });

    const stale = await tool("implement").execute({
      artifactId: document.id,
      revisionId: "rev-001",
    });
    expect(stale.metadata).toMatchObject({
      ok: false,
      reason: "stale-revision",
      currentRevision: "rev-002",
    });

    const missing = await tool("implement").execute({});
    expect(missing.metadata).toEqual({
      ok: false,
      reason: "missing-artifact-id",
    });
  });
});

describe("wireframe_feedback", () => {
  it("adds, lists and resolves agent feedback without blocking implementation", async () => {
    const document = createSettingsApiKeysDocument();
    await store.createArtifact({
      document,
      board: feedbackBoard(document.id, "rev-001"),
      mapping: mappingPayload(document.id, "rev-001"),
    });

    const added = await tool("feedback").execute({
      artifactId: document.id,
      elementIds: ["create-key"],
      kind: "pin",
      body: "Should this stay destructive?",
      author: "review agent",
    });
    expect(added.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-001",
      feedbackId: "ann-001",
      kind: "pin",
      screenId: "api-keys",
      elementIds: ["create-key"],
      rect: { x: 100, y: 200, width: 24, height: 24 },
      source: "agent",
    });
    expect(added.content).toContain("blue marker");

    const stored = await store.readCurrentRevision(document.id);
    expect(stored.annotations.annotations[0]).toMatchObject({
      id: "ann-001",
      source: "agent",
      author: "review agent",
      status: "open",
      target: {
        screenId: "api-keys",
        wireframeElementIds: ["create-key"],
      },
    });

    const listed = await tool("feedback").execute({
      artifactId: document.id,
      action: "list",
    });
    expect(listed.content).toContain("ann-001");
    expect(listed.content).toContain("Should this stay destructive?");

    // Agent feedback is not a reviewer note, so it does not block the review
    // prompt or implementation.
    const review = await tool("review").execute({
      artifactId: document.id,
    });
    expect(review.metadata).toMatchObject({ open: 0, resolved: 0 });
    await store.approveCurrentRevision(document.id);
    const implemented = await tool("implement").execute({
      artifactId: document.id,
    });
    expect(implemented.metadata).toMatchObject({ ok: true });

    const resolved = await tool("feedback").execute({
      artifactId: document.id,
      action: "resolve",
      feedbackId: "ann-001",
    });
    expect(resolved.metadata).toMatchObject({
      ok: true,
      status: "resolved",
    });
    const after = await store.readCurrentRevision(document.id);
    expect(after.annotations.annotations[0]?.status).toBe("resolved");
  });

  it("creates an approved suggestion in the implementation brief", async () => {
    const document = createSettingsApiKeysDocument();
    await store.createArtifact({
      document,
      board: feedbackBoard(document.id, "rev-001"),
      mapping: mappingPayload(document.id, "rev-001"),
    });

    const added = await tool("feedback").execute({
      artifactId: document.id,
      action: "suggest",
      elementIds: ["create-key"],
      body: "Choose how the empty state should look.",
      options: ["Keep the current copy", "Use a shorter title"],
      author: "review agent",
    });
    expect(added.metadata).toMatchObject({
      ok: true,
      feedbackId: "ann-001",
      source: "agent",
    });

    const stored = await store.readCurrentRevision(document.id);
    expect(stored.annotations.annotations[0]?.suggestion).toMatchObject({
      options: ["Keep the current copy", "Use a shorter title"],
    });

    const approved = approveSuggestion(stored.annotations, "ann-001", {
      approvedBy: "Ada",
      selectedOption: "Use a shorter title",
    });
    await store.saveAnnotations(document.id, "rev-001", approved);
    await store.approveCurrentRevision(document.id);

    const brief = await tool("implement").execute({
      artifactId: document.id,
    });
    expect(brief.content).toContain("Approved suggestions to implement");
    expect(brief.content).toContain("Use a shorter title");
    expect(brief.content).toContain("Approved by Ada");
  });

  it("replies to a reviewer thread and includes the reply in the review prompt", async () => {
    const document = await seedAttachedArtifact();

    const replied = await tool("feedback").execute({
      artifactId: document.id,
      action: "reply",
      annotationId: "ann-001",
      body: "Updated the label in the latest revision.",
      author: "review agent",
    });
    expect(replied.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-001",
      annotationId: "ann-001",
      replyId: "rep-001",
      source: "agent",
    });

    const stored = await store.readCurrentRevision(document.id);
    expect(stored.annotations.annotations[0]?.replies).toEqual([
      expect.objectContaining({
        id: "rep-001",
        body: "Updated the label in the latest revision.",
        source: "agent",
        author: "review agent",
      }),
    ]);

    const review = await tool("review").execute({
      artifactId: document.id,
    });
    expect(review.content).toContain("↳ review agent:");
    expect(review.content).toContain("Updated the label");

    const listed = await tool("feedback").execute({
      artifactId: document.id,
      action: "list",
    });
    expect(listed.content).toContain("ann-001 · reviewer");
    expect(listed.content).toContain("↳ review agent:");

    const unknown = await tool("feedback").execute({
      artifactId: document.id,
      action: "reply",
      annotationId: "ann-999",
      body: "Hello?",
    });
    expect(unknown.metadata).toMatchObject({
      ok: false,
      reason: "unknown-annotation",
    });
  });

  it("requires a known target and a body", async () => {
    const document = await seedAttachedArtifact();
    const missingTarget = await tool("feedback").execute({
      artifactId: document.id,
      body: "Question?",
    });
    expect(missingTarget.metadata).toMatchObject({
      ok: false,
      reason: "missing-target",
    });

    const missingBody = await tool("feedback").execute({
      artifactId: document.id,
      elementIds: ["create-key"],
    });
    expect(missingBody.metadata).toMatchObject({
      ok: false,
      reason: "missing-body",
    });

    const unknown = await tool("feedback").execute({
      artifactId: document.id,
      elementIds: ["not-on-board"],
      body: "Question?",
    });
    expect(unknown.metadata).toMatchObject({
      ok: false,
      reason: "unknown-elements",
    });
  });
});

describe("wireframe_complete", () => {
  it("marks an approved revision as the current UI", async () => {
    const document = await seedAttachedArtifact();

    const unapproved = await tool("complete").execute({
      artifactId: document.id,
    });
    expect(unapproved.metadata).toMatchObject({
      ok: false,
      reason: "not-approved",
    });

    await store.approveRevision(document.id, "rev-001", "reviewer");
    const result = await tool("complete").execute({
      artifactId: document.id,
      revisionId: "rev-001",
      markedBy: "build-agent",
    });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-001",
      currentUiRevision: "rev-001",
      markedBy: "build-agent",
    });
    expect(result.content).toContain("current UI");

    const manifest = await store.readManifest(document.id);
    expect(manifest.currentUi).toMatchObject({
      revisionId: "rev-001",
      markedBy: "build-agent",
    });
  });
});

describe("wireframe_capture", () => {
  it("creates a baseline artifact and refuses approval for it", async () => {
    const document = createSettingsApiKeysDocument();

    const result = await tool("capture").execute({ document });

    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: "settings-api-keys",
      revisionId: "rev-001",
      kind: "baseline",
      boardStatus: "pending",
    });
    expect(result.content).toContain("baseline");
    expect(result.content).toContain("wireframe_revise");

    const revision = await store.readRevision("settings-api-keys", "rev-001");
    expect(revision.revisionKind).toBe("baseline");

    const approval = await tool("approve").execute({
      artifactId: "settings-api-keys",
    });
    expect(approval.metadata).toMatchObject({
      ok: false,
      reason: "baseline-not-approvable",
    });
  });

  it("captures a baseline for an existing artifact and refuses a no-op", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({
      document: withButtonLabel(document, "Add key"),
    });

    const capture = await tool("capture").execute({ document });
    expect(capture.metadata).toMatchObject({
      ok: true,
      revisionId: "rev-002",
      kind: "baseline",
      basedOn: "rev-001",
    });
    expect(capture.content).toContain("baseline, based on rev-001");

    const noop = await tool("capture").execute({ document });
    expect(noop.metadata).toMatchObject({
      ok: false,
      reason: "no-semantic-changes",
    });
  });
});

describe("wireframe_approve", () => {
  it("refuses a revision without a rendered board", async () => {
    await tool("generate").execute({ document: createSettingsApiKeysDocument() });

    const result = await tool("approve").execute({
      artifactId: "settings-api-keys",
    });

    expect(result.metadata).toMatchObject({
      ok: false,
      reason: "board-pending",
      revisionId: "rev-001",
    });
    expect(result.content).toContain("no rendered board");
  });

  it("approves the current revision and invalidates it on revise", async () => {
    const document = createSettingsApiKeysDocument();
    await tool("generate").execute({ document });
    await attach(store, document.id, "rev-001");

    const result = await tool("approve").execute({
      artifactId: document.id,
      approvedBy: "reviewer",
    });
    expect(result.metadata).toMatchObject({
      ok: true,
      artifactId: document.id,
      revisionId: "rev-001",
      approvedBy: "reviewer",
    });
    expect(await store.isCurrentRevisionApproved(document.id)).toBe(true);

    await tool("revise").execute({
      document: withButtonLabel(document, "Add key"),
    });
    expect(await store.isCurrentRevisionApproved(document.id)).toBe(false);

    const stale = await tool("approve").execute({
      artifactId: document.id,
      revisionId: "rev-001",
    });
    expect(stale.metadata).toMatchObject({
      ok: false,
      reason: "stale-revision",
      currentRevision: "rev-002",
    });

    const status = await tool("status").execute({});
    expect(status.content).toContain("rev-002 · board pending");
    expect(status.content).toContain("not approved");
  });

  it("requires an artifact id", async () => {
    const result = await tool("approve").execute({});
    expect(result.metadata).toEqual({
      ok: false,
      reason: "missing-artifact-id",
    });
  });
});
