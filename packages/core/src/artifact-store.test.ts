import { mkdtemp, readdir, readFile, mkdir, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createAnnotationDocument,
  addAnnotation,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";
import {
  createSettingsApiKeysDocument,
  parseArtifactManifest,
  type WireframeDocument,
} from "@wireframer/shared";
import { ArtifactStore, defaultWireframesRoot } from "./artifact-store";

let rootDir: string;
let clock: number;

function makeStore(): ArtifactStore {
  clock = 0;
  return new ArtifactStore({
    rootDir,
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)),
  });
}

function boardPayload(artifactId: string, revisionId: string): string {
  return JSON.stringify({
    type: "wireframer-board",
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    artifactId,
    revisionId,
    elements: [],
    appState: {},
    files: {},
  });
}

function mappingPayload(artifactId: string, revisionId: string) {
  return {
    schemaVersion: 1 as const,
    artifactId,
    revisionId,
    generatedAt: "2026-01-01T00:00:00.000Z",
    screens: [{ screenId: "api-keys", frameObjectId: "wf-frame-api-keys" }],
    entries: [
      {
        semanticId: "page-header",
        screenId: "api-keys",
        primitive: "header",
        objectIds: ["wf-text-page-header"],
      },
    ],
  };
}

function payload(
  document: WireframeDocument,
  revisionId: string,
): { document: WireframeDocument; board: string; mapping: ReturnType<typeof mappingPayload> } {
  return {
    document,
    board: boardPayload(document.id, revisionId),
    mapping: mappingPayload(document.id, revisionId),
  };
}

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), "wireframer-store-"));
});

afterEach(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

describe("artifact store", () => {
  it("creates an artifact with an initial immutable revision", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();

    const manifest = await store.createArtifact(payload(document, "rev-001"));

    expect(manifest.artifactId).toBe("settings-api-keys");
    expect(manifest.title).toBe("API Key Management");
    expect(manifest.currentRevision).toBe("rev-001");
    expect(manifest.revisions).toHaveLength(1);
    expect(manifest.revisions[0]?.semanticFile).toBe(
      "revisions/rev-001/document.json",
    );

    const files = await readdir(join(rootDir, "settings-api-keys", "revisions", "rev-001"));
    expect(files.sort()).toEqual([
      "annotations.json",
      "board.json",
      "document.json",
      "mapping.json",
    ]);

    const stored = await store.readRevision("settings-api-keys", "rev-001");
    expect(stored.document).toEqual(document);
    expect(stored.boardStatus).toBe("attached");
    expect(stored.mapping?.entries[0]?.semanticId).toBe("page-header");
    expect(JSON.parse(stored.board!).revisionId).toBe("rev-001");
    expect(stored.annotations).toEqual(
      createAnnotationDocument({
        artifactId: "settings-api-keys",
        revisionId: "rev-001",
      }),
    );

    const manifestOnDisk = parseArtifactManifest(
      JSON.parse(
        await readFile(
          join(rootDir, "settings-api-keys", "manifest.json"),
          "utf8",
        ),
      ),
    );
    expect(manifestOnDisk).toEqual(manifest);
  });

  it("adds new revisions without touching previous ones", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));

    const revised: WireframeDocument = {
      ...document,
      title: "API Key Management v2",
      metadata: { revisionNote: "second pass" },
    };
    const added = await store.addRevision("settings-api-keys", payload(revised, "rev-002"));

    expect(added.revision.id).toBe("rev-002");
    expect(added.manifest.currentRevision).toBe("rev-002");
    expect(added.manifest.revisions.map((entry) => entry.id)).toEqual([
      "rev-001",
      "rev-002",
    ]);

    const first = await store.readRevision("settings-api-keys", "rev-001");
    const second = await store.readRevision("settings-api-keys", "rev-002");
    expect(first.document.title).toBe("API Key Management");
    expect(second.document.title).toBe("API Key Management v2");
    expect(second.document.metadata).toEqual({ revisionNote: "second pass" });
  });

  it("invalidates approval when a new revision is added", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));

    let manifest = await store.approveRevision("settings-api-keys", "rev-001", "reviewer");
    expect(manifest.approvals).toHaveLength(1);
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(true);

    manifest = await store.approveRevision("settings-api-keys", "rev-001");
    expect(manifest.approvals).toHaveLength(1);

    await store.addRevision("settings-api-keys", payload(document, "rev-002"));
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(false);

    await store.approveRevision("settings-api-keys", "rev-002", "reviewer");
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(true);
  });

  it("saves review annotations per revision and keeps metadata immutable", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));
    await store.addRevision("settings-api-keys", {
      ...payload(document, "rev-002"),
      document: { ...document, title: "API Key Management v2" },
    });

    const annotated: AnnotationDocument = addAnnotation(
      createAnnotationDocument({
        artifactId: "settings-api-keys",
        revisionId: "rev-002",
      }),
      {
        kind: "pin",
        target: { screenId: "api-keys", wireframeElementId: "create-key" },
        rect: { x: 132, y: 296, width: 24, height: 24 },
        body: "Use sentence case for the button label.",
      },
      { now: () => new Date("2026-11-20T10:00:00.000Z") },
    );

    const saved = await store.saveAnnotations(
      "settings-api-keys",
      "rev-002",
      annotated,
    );
    expect(saved.annotations[0]?.id).toBe("ann-001");

    const second = await store.readRevision("settings-api-keys", "rev-002");
    expect(second.annotations).toEqual(saved);
    expect(second.document.title).toBe("API Key Management v2");

    const first = await store.readRevision("settings-api-keys", "rev-001");
    expect(first.annotations.annotations).toEqual([]);

    await expect(
      store.saveAnnotations("settings-api-keys", "rev-001", annotated),
    ).rejects.toThrow(/belongs to revision/);
    await expect(
      store.saveAnnotations(
        "missing",
        "rev-002",
        addAnnotation(
          createAnnotationDocument({
            artifactId: "missing",
            revisionId: "rev-002",
          }),
          {
            kind: "pin",
            target: { screenId: "api-keys" },
            rect: { x: 0, y: 0, width: 16, height: 16 },
            body: "Note for a missing artifact.",
          },
        ),
      ),
    ).rejects.toThrow(/Unknown artifact/);
    await expect(
      store.saveAnnotations(
        "settings-api-keys",
        "rev-404",
        createAnnotationDocument({
          artifactId: "settings-api-keys",
          revisionId: "rev-404",
        }),
      ),
    ).rejects.toThrow(/Unknown revision "rev-404"/);
  });

  it("rejects payloads generated for a different artifact or revision", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));

    await expect(
      store.addRevision("settings-api-keys", {
        document: { ...document, id: "another-artifact" },
        board: boardPayload("another-artifact", "rev-002"),
        mapping: mappingPayload("another-artifact", "rev-002"),
      }),
    ).rejects.toThrow(/belongs to artifact|does not match artifact/);

    await expect(
      store.addRevision("settings-api-keys", {
        ...payload(document, "rev-001"),
      }),
    ).rejects.toThrow(/belongs to revision "rev-001", not "rev-002"/);

    await expect(
      store.addRevision("settings-api-keys", {
        document,
        board: boardPayload("settings-api-keys", "rev-002"),
        mapping: mappingPayload("settings-api-keys", "rev-001"),
      }),
    ).rejects.toThrow(/Mapping belongs to revision/);

    await expect(
      store.addRevision("settings-api-keys", {
        document,
        board: '{"type":"something-else"}',
        mapping: mappingPayload("settings-api-keys", "rev-002"),
      }),
    ).rejects.toThrow(/not a wireframer board snapshot/);
  });

  it("refuses path traversal and unknown artifacts", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));

    expect(() => store.artifactDir("../escape")).toThrow(/Invalid artifact id/);
    expect(() => store.artifactDir("a/b")).toThrow(/Invalid artifact id/);
    await expect(store.readManifest("missing")).rejects.toThrow(
      /Unknown artifact "missing"/,
    );
    await expect(
      store.readRevision("settings-api-keys", "rev-999"),
    ).rejects.toThrow(/Unknown revision/);

    expect(await store.listArtifacts()).toEqual(["settings-api-keys"]);
  });

  it("does not create duplicate artifacts and leaves no temporary files", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createArtifact(payload(document, "rev-001"));

    await expect(
      store.createArtifact(payload(document, "rev-001")),
    ).rejects.toThrow(/already exists/);

    for (const directory of [
      join(rootDir, "settings-api-keys"),
      join(rootDir, "settings-api-keys", "revisions", "rev-001"),
    ]) {
      const entries = await readdir(directory);
      expect(entries.filter((entry) => entry.includes(".tmp-"))).toEqual([]);
    }
  });

  it("creates a pending revision from a document and attaches the board later", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();

    let manifest = await store.createDocumentArtifact({ document });
    expect(manifest.currentRevision).toBe("rev-001");

    let revision = await store.readRevision("settings-api-keys", "rev-001");
    expect(revision.boardStatus).toBe("pending");
    expect(revision.board).toBeNull();
    expect(revision.mapping).toBeNull();
    expect(revision.entry.boardFile).toBeUndefined();

    const files = await readdir(
      join(rootDir, "settings-api-keys", "revisions", "rev-001"),
    );
    expect(files.sort()).toEqual(["annotations.json", "document.json"]);

    const attached = await store.attachBoard(
      "settings-api-keys",
      "rev-001",
      {
        board: boardPayload("settings-api-keys", "rev-001"),
        mapping: mappingPayload("settings-api-keys", "rev-001"),
      },
    );
    expect(attached.revision.boardStatus).toBe("attached");
    manifest = await store.readManifest("settings-api-keys");
    expect(manifest.revisions[0]?.boardFile).toBe(
      "revisions/rev-001/board.json",
    );

    revision = await store.readRevision("settings-api-keys", "rev-001");
    expect(revision.boardStatus).toBe("attached");
    expect(revision.board).toContain('"rev-001"');
    expect(revision.mapping?.artifactId).toBe("settings-api-keys");
  });

  it("adds pending revisions based on the current revision", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });

    const revised = {
      ...document,
      title: "API Key Management v2",
      metadata: { change: "renamed button" },
    };
    const added = await store.addDocumentRevision("settings-api-keys", {
      document: revised,
    });

    expect(added.revision.id).toBe("rev-002");
    expect(added.revision.boardStatus).toBe("pending");
    expect(added.revision.basedOn).toBe("rev-001");
    expect(added.manifest.currentRevision).toBe("rev-002");

    const stored = await store.readRevision("settings-api-keys", "rev-002");
    expect(stored.document.title).toBe("API Key Management v2");
    expect(stored.board).toBeNull();

    await expect(
      store.addDocumentRevision("settings-api-keys", {
        document: revised,
        basedOn: "rev-404",
      }),
    ).rejects.toThrow(/unknown revision "rev-404"/);
  });

  it("bumps the annotation version only for external writes", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    const created = await store.createDocumentArtifact({ document });
    const version = created.revisions[0]?.annotationsUpdatedAt;
    expect(version).toBeTruthy();

    const annotations = addAnnotation(
      createAnnotationDocument({
        artifactId: document.id,
        revisionId: "rev-001",
      }),
      {
        kind: "pin",
        target: { screenId: "api-keys", wireframeElementId: "create-key" },
        rect: { x: 1, y: 2, width: 24, height: 24 },
        body: "Local edit",
      },
    );
    await store.saveAnnotations(document.id, "rev-001", annotations);
    expect(
      (await store.readManifest(document.id)).revisions[0]
        ?.annotationsUpdatedAt,
    ).toBe(version);

    await store.saveAnnotations(document.id, "rev-001", annotations, {
      external: true,
    });
    const updated = await store.readManifest(document.id);
    expect(updated.revisions[0]?.annotationsUpdatedAt).not.toBe(version);
    expect(updated.updatedAt).toBe(updated.revisions[0]?.annotationsUpdatedAt);
  });

  it("records review submissions and marks them delivered", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });

    await expect(
      store.submitReview("settings-api-keys", "rev-002", "reviewer"),
    ).rejects.toThrow(/Unknown revision/);

    await store.addDocumentRevision(document.id, { document });
    const { manifest, submittedAt } = await store.submitReview(
      "settings-api-keys",
      "rev-001",
      "reviewer",
    );
    expect(manifest.reviewSubmissions).toEqual([
      {
        revisionId: "rev-001",
        submittedAt,
        submittedBy: "reviewer",
      },
    ]);
    expect(manifest.currentRevision).toBe("rev-002");

    const delivered = await store.markReviewDelivered(
      "settings-api-keys",
      "rev-001",
    );
    expect(delivered.reviewSubmissions?.[0]?.deliveredAt).toBeDefined();
    expect(delivered.reviewSubmissions?.[0]?.submittedBy).toBe("reviewer");

    const again = await store.markReviewDelivered(
      "settings-api-keys",
      "rev-001",
    );
    expect(again.reviewSubmissions?.[0]?.deliveredAt).toBe(
      delivered.reviewSubmissions?.[0]?.deliveredAt,
    );
  });

  it("only approves revisions with an attached board, and revising invalidates approval", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });

    await expect(
      store.approveCurrentRevision("settings-api-keys"),
    ).rejects.toThrow(/has no rendered board yet/);

    await store.attachBoard("settings-api-keys", "rev-001", {
      board: boardPayload("settings-api-keys", "rev-001"),
      mapping: mappingPayload("settings-api-keys", "rev-001"),
    });

    const approved = await store.approveCurrentRevision(
      "settings-api-keys",
      "reviewer",
    );
    expect(approved.approvals).toHaveLength(1);
    expect(approved.approvals[0]?.approvedBy).toBe("reviewer");
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(
      true,
    );

    await store.addDocumentRevision("settings-api-keys", { document });
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(
      false,
    );

    await store.attachBoard("settings-api-keys", "rev-002", {
      board: boardPayload("settings-api-keys", "rev-002"),
      mapping: mappingPayload("settings-api-keys", "rev-002"),
    });
    await store.approveCurrentRevision("settings-api-keys");
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(
      true,
    );
  });

  it("withdraws approval until the revision is built", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });
    await store.attachBoard("settings-api-keys", "rev-001", {
      board: boardPayload("settings-api-keys", "rev-001"),
      mapping: mappingPayload("settings-api-keys", "rev-001"),
    });
    await store.approveCurrentRevision("settings-api-keys", "reviewer");

    const withdrawn = await store.disapproveRevision(
      "settings-api-keys",
      "rev-001",
    );
    expect(withdrawn.approvals).toHaveLength(0);
    expect(await store.isCurrentRevisionApproved("settings-api-keys")).toBe(
      false,
    );

    await store.approveCurrentRevision("settings-api-keys", "reviewer");
    await store.markCurrentUi("settings-api-keys", "rev-001", "build-agent");

    await expect(
      store.disapproveRevision("settings-api-keys", "rev-001"),
    ).rejects.toThrow(/current UI and cannot be disapproved/);
  });

  it("marks an approved revision as the current UI and re-binds sessions", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({
      document,
      createdBySession: "ses_old",
    });
    await store.attachBoard("settings-api-keys", "rev-001", {
      board: boardPayload("settings-api-keys", "rev-001"),
      mapping: mappingPayload("settings-api-keys", "rev-001"),
    });

    await expect(
      store.markCurrentUi("settings-api-keys", "rev-001"),
    ).rejects.toThrow(/not approved/);

    await store.approveCurrentRevision("settings-api-keys", "reviewer");

    const marked = await store.markCurrentUi(
      "settings-api-keys",
      "rev-001",
      "build-agent",
    );
    expect(marked.currentUi).toMatchObject({
      revisionId: "rev-001",
      markedBy: "build-agent",
    });

    // A later revision keeps the built mark on the revision that shipped.
    await store.addDocumentRevision("settings-api-keys", { document });
    const reloaded = await store.readManifest("settings-api-keys");
    expect(reloaded.currentRevision).toBe("rev-002");
    expect(reloaded.currentUi?.revisionId).toBe("rev-001");

    const rebound = await store.rebindRevisionSession(
      "settings-api-keys",
      "rev-001",
      "ses_new",
    );
    expect(rebound.revisions[0]?.createdBySession).toBe("ses_new");
    expect((await store.readRevision("settings-api-keys", "rev-001")).entry.createdBySession).toBe(
      "ses_new",
    );

    await expect(
      store.markCurrentUi("settings-api-keys", "rev-999"),
    ).rejects.toThrow(/Unknown revision/);
  });

  it("rejects boards attached to the wrong artifact or revision", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });

    await expect(
      store.attachBoard("settings-api-keys", "rev-001", {
        board: boardPayload("another-artifact", "rev-001"),
        mapping: mappingPayload("another-artifact", "rev-001"),
      }),
    ).rejects.toThrow(/belongs to artifact/);

    await expect(
      store.attachBoard("settings-api-keys", "rev-001", {
        board: boardPayload("settings-api-keys", "rev-002"),
        mapping: mappingPayload("settings-api-keys", "rev-002"),
      }),
    ).rejects.toThrow(/belongs to revision/);

    await expect(
      store.attachBoard("settings-api-keys", "rev-001", {
        board: boardPayload("settings-api-keys", "rev-001"),
        mapping: mappingPayload("settings-api-keys", "rev-002"),
      }),
    ).rejects.toThrow(/Mapping belongs to revision/);
  });

  it("serializes writes across store instances with a filesystem lock", async () => {
    const document = createSettingsApiKeysDocument();
    const first = makeStore();
    const second = new ArtifactStore({ rootDir });
    await first.createDocumentArtifact({ document });

    const [a, b] = await Promise.all([
      first.addDocumentRevision(document.id, {
        document: { ...document, metadata: { step: 2 } },
      }),
      second.addDocumentRevision(document.id, {
        document: { ...document, metadata: { step: 3 } },
      }),
    ]);

    expect([a.revision.id, b.revision.id].sort()).toEqual([
      "rev-002",
      "rev-003",
    ]);
    const manifest = await first.readManifest(document.id);
    expect(manifest.revisions.map((entry) => entry.id)).toEqual([
      "rev-001",
      "rev-002",
      "rev-003",
    ]);
    expect(manifest.currentRevision).toBe("rev-003");
  });

  it("reclaims stale locks and times out on a fresh one", async () => {
    const document = createSettingsApiKeysDocument();
    const store = makeStore();
    await store.createDocumentArtifact({ document });

    const lockPath = join(
      rootDir,
      ".locks",
      `${document.id}.lock`,
    );
    await mkdir(lockPath, { recursive: true });
    const old = new Date(Date.now() - 5_000);
    await utimes(lockPath, old, old);

    const staleAware = new ArtifactStore({ rootDir, lockStaleMs: 100 });
    const added = await staleAware.addDocumentRevision(document.id, {
      document,
    });
    expect(added.revision.id).toBe("rev-002");

    await mkdir(lockPath, { recursive: true });
    const impatient = new ArtifactStore({
      rootDir,
      lockTimeoutMs: 60,
      lockStaleMs: 60_000,
    });
    await expect(
      impatient.addDocumentRevision(document.id, { document }),
    ).rejects.toThrow(/Timed out waiting for artifact lock/);
  });

  it("discards revisions, falls back current and blocks approval", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });
    await store.addDocumentRevision(document.id, { document });
    await store.addDocumentRevision(document.id, { document });

    // Discarding the current revision falls back to the latest remaining one.
    const manifest = await store.discardRevision(
      "settings-api-keys",
      "rev-003",
    );
    expect(manifest.currentRevision).toBe("rev-002");
    expect(
      manifest.revisions.find((entry) => entry.id === "rev-003")?.discarded,
    ).toBe(true);

    const discarded = await store.readRevision("settings-api-keys", "rev-003");
    expect(discarded.entry.discarded).toBe(true);
    expect(discarded.document.title).toBe(document.title);

    // Discarding a non-current revision keeps the current pointer.
    const afterRev1 = await store.discardRevision(
      "settings-api-keys",
      "rev-001",
    );
    expect(afterRev1.currentRevision).toBe("rev-002");

    await expect(
      store.approveRevision("settings-api-keys", "rev-003"),
    ).rejects.toThrow(/discarded and cannot be approved/);

    // Approved revisions are protected.
    await store.attachBoard("settings-api-keys", "rev-002", {
      board: boardPayload("settings-api-keys", "rev-002"),
      mapping: mappingPayload("settings-api-keys", "rev-002"),
    });
    await store.approveRevision("settings-api-keys", "rev-002");
    await expect(
      store.discardRevision("settings-api-keys", "rev-002"),
    ).rejects.toThrow(/approved and cannot be discarded/);
  });

  it("refuses to discard the only active revision", async () => {
    const store = makeStore();
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({ document });

    await expect(
      store.discardRevision("settings-api-keys", "rev-001"),
    ).rejects.toThrow(/only active revision/);
    await expect(
      store.discardRevision("settings-api-keys", "rev-404"),
    ).rejects.toThrow(/Unknown revision/);
  });

  it("resolves the default workspace layout", () => {
    expect(defaultWireframesRoot("/repo")).toBe(
      join("/repo", ".opencode", "wireframes"),
    );
  });
});
