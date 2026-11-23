import { randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  parseArtifactManifest,
  parseSemanticObjectMapping,
  parseWireframeDocument,
  serializeSemanticObjectMapping,
  serializeWireframeDocument,
  type ApprovalRecord,
  type ArtifactManifest,
  type RevisionEntry,
  type SemanticObjectMapping,
  type WireframeDocument,
} from "@wireframer/shared";
import {
  createAnnotationDocument,
  parseAnnotationDocument,
  serializeAnnotationDocument,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";

/**
 * Artifact layout under the workspace root:
 *
 * ```
 * .opencode/wireframes/<artifactId>/
 *   manifest.json
 *   revisions/rev-001/document.json
 *   revisions/rev-001/board.json       (once attached)
 *   revisions/rev-001/mapping.json     (once attached)
 *   revisions/rev-001/annotations.json
 * ```
 *
 * Revision content is immutable: a new revision always gets a new directory.
 * A revision created by the agent starts without a board (`pending`) because
 * Excalidraw needs a browser canvas; the workspace renders and attaches it.
 * Annotations and the attached board are mutable review state for that
 * revision, while the semantic document never changes in place.
 */

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const REVISION_SEGMENT = /^rev-(\d{3,})$/;

export type BoardStatus = "pending" | "attached";

export interface ArtifactStoreOptions {
  /** Directory that holds one folder per artifact. */
  rootDir: string;
  /** Injectable clock so tests can produce stable timestamps. */
  now?: () => Date;
  /** How long to wait for a cross-process lock before failing. */
  lockTimeoutMs?: number;
  /** A lock directory older than this is considered abandoned. */
  lockStaleMs?: number;
}

export interface RevisionPayload {
  document: WireframeDocument;
  /** Serialized `wireframer-board` snapshot. */
  board: string;
  mapping: SemanticObjectMapping;
}

export interface CreateArtifactInput extends RevisionPayload {
  title?: string;
}

export interface CreateDocumentArtifactInput {
  document: WireframeDocument;
  title?: string;
  revisionKind?: "baseline" | "proposal";
  createdBySession?: string;
}

export interface AddDocumentRevisionInput {
  document: WireframeDocument;
  /** Defaults to the artifact's current revision. */
  basedOn?: string;
  revisionKind?: "baseline" | "proposal";
  createdBySession?: string;
}

export interface AttachBoardInput {
  board: string;
  mapping: SemanticObjectMapping;
}

export interface StoredRevision {
  entry: RevisionEntry;
  document: WireframeDocument;
  /** Null while the revision is pending a browser render. */
  board: string | null;
  /** Null while the revision is pending a browser render. */
  mapping: SemanticObjectMapping | null;
  annotations: AnnotationDocument;
  boardStatus: BoardStatus;
  revisionKind: "baseline" | "proposal";
}

export interface AddedRevision {
  manifest: ArtifactManifest;
  revision: RevisionEntry;
}

/** Entries without a kind are proposals. */
export function revisionKindOf(entry: RevisionEntry): "baseline" | "proposal" {
  return entry.revisionKind ?? "proposal";
}

/** Legacy entries without the field are attached when they have board files. */
export function boardStatusOf(entry: RevisionEntry): BoardStatus {
  if (entry.boardStatus) {
    return entry.boardStatus;
  }
  return entry.boardFile && entry.mappingFile ? "attached" : "pending";
}

function assertSegment(name: string, value: string): void {
  if (!SAFE_SEGMENT.test(value)) {
    throw new Error(
      `Invalid ${name} "${value}": expected letters, digits, dot, underscore or dash`,
    );
  }
}

function assertRevisionId(value: string): void {
  if (!REVISION_SEGMENT.test(value)) {
    throw new Error(`Invalid revision id "${value}": expected rev-NNN`);
  }
}

function nextRevisionId(manifest: ArtifactManifest): string {
  const highest = manifest.revisions.reduce((max, entry) => {
    const match = REVISION_SEGMENT.exec(entry.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `rev-${String(highest + 1).padStart(3, "0")}`;
}

function assertDocumentBelongsTo(
  document: WireframeDocument,
  artifactId: string,
): void {
  if (document.id !== artifactId) {
    throw new Error(
      `Document id "${document.id}" does not match artifact "${artifactId}"`,
    );
  }
}

function assertBoardSnapshot(
  board: string,
  artifactId: string,
  revisionId: string,
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(board);
  } catch {
    throw new Error("Board payload is not valid JSON");
  }
  const snapshot = parsed as {
    type?: unknown;
    version?: unknown;
    artifactId?: unknown;
    revisionId?: unknown;
  };
  if (snapshot.type !== "wireframer-board") {
    throw new Error("Board payload is not a wireframer board snapshot");
  }
  if (snapshot.version !== 1) {
    throw new Error(
      `Unsupported board snapshot version: ${String(snapshot.version)}`,
    );
  }
  if (snapshot.artifactId !== artifactId) {
    throw new Error(
      `Board payload belongs to artifact "${String(snapshot.artifactId)}", not "${artifactId}"`,
    );
  }
  if (snapshot.revisionId !== revisionId) {
    throw new Error(
      `Board payload belongs to revision "${String(snapshot.revisionId)}", not "${revisionId}"`,
    );
  }
}

function validateBoardAndMapping(
  artifactId: string,
  revisionId: string,
  input: AttachBoardInput,
): { board: string; mapping: SemanticObjectMapping } {
  const mapping = parseSemanticObjectMapping(input.mapping);
  assertBoardSnapshot(input.board, artifactId, revisionId);
  if (mapping.artifactId !== artifactId) {
    throw new Error(
      `Mapping belongs to artifact "${mapping.artifactId}", not "${artifactId}"`,
    );
  }
  if (mapping.revisionId !== revisionId) {
    throw new Error(
      `Mapping belongs to revision "${mapping.revisionId}", not "${revisionId}"`,
    );
  }
  return { board: input.board, mapping };
}

/** Writes a file through a temporary sibling so readers never see partial JSON. */
async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp-${randomUUID()}`;
  await writeFile(temporary, content, "utf8");
  await rename(temporary, filePath);
}

/**
 * Cross-process mutual exclusion for one artifact.
 *
 * Each process has its own `ArtifactStore` (the plugin server and the workspace
 * bridge are separate), so an in-memory queue is not enough: two writers could
 * read the same manifest and allocate the same revision id. `mkdir` is atomic
 * on every supported filesystem, so the lock is a directory that is created to
 * acquire and removed to release. Abandoned locks from crashed processes are
 * reclaimed after `staleMs`.
 */
async function acquireFileLock(
  lockPath: string,
  options: { timeoutMs: number; staleMs: number },
): Promise<void> {
  const deadline = Date.now() + options.timeoutMs;
  await mkdir(dirname(lockPath), { recursive: true });

  for (;;) {
    try {
      await mkdir(lockPath);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }

      try {
        const info = await stat(lockPath);
        if (Date.now() - info.mtimeMs > options.staleMs) {
          await rm(lockPath, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }

      if (Date.now() > deadline) {
        throw new Error(
          `Timed out waiting for artifact lock: ${lockPath}`,
        );
      }
      await delay(25);
    }
  }
}

async function readJson(filePath: string): Promise<unknown> {
  const raw = await readFile(filePath, "utf8");
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Corrupt JSON file: ${filePath}`);
  }
}

export class ArtifactStore {
  readonly rootDir: string;
  private readonly now: () => Date;
  private readonly lockTimeoutMs: number;
  private readonly lockStaleMs: number;
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(options: ArtifactStoreOptions) {
    this.rootDir = resolve(options.rootDir);
    this.now = options.now ?? (() => new Date());
    this.lockTimeoutMs = options.lockTimeoutMs ?? 10_000;
    this.lockStaleMs = options.lockStaleMs ?? 30_000;
  }

  /** Serializes artifact mutations within this process, then across processes. */
  private withLock<T>(artifactId: string, task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const lockPath = join(this.rootDir, ".locks", `${artifactId}.lock`);
      await acquireFileLock(lockPath, {
        timeoutMs: this.lockTimeoutMs,
        staleMs: this.lockStaleMs,
      });
      try {
        return await task();
      } finally {
        await rm(lockPath, { recursive: true, force: true });
      }
    };

    const previous = this.locks.get(artifactId) ?? Promise.resolve();
    const next = previous.then(run, run);
    this.locks.set(
      artifactId,
      next.catch(() => undefined),
    );
    return next;
  }

  artifactDir(artifactId: string): string {
    assertSegment("artifact id", artifactId);
    const directory = resolve(this.rootDir, artifactId);
    if (
      directory !== join(this.rootDir, artifactId) ||
      !directory.startsWith(this.rootDir + sep)
    ) {
      throw new Error(`Artifact path escapes the store: ${artifactId}`);
    }
    return directory;
  }

  async listArtifacts(): Promise<string[]> {
    try {
      const entries = await readdir(this.rootDir, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && SAFE_SEGMENT.test(entry.name))
        .map((entry) => entry.name)
        .sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }

  async readManifest(artifactId: string): Promise<ArtifactManifest> {
    const directory = this.artifactDir(artifactId);
    let parsed: unknown;
    try {
      parsed = await readJson(join(directory, "manifest.json"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new Error(`Unknown artifact "${artifactId}"`);
      }
      throw error;
    }
    const manifest = parseArtifactManifest(parsed);
    if (manifest.artifactId !== artifactId) {
      throw new Error(
        `Manifest belongs to artifact "${manifest.artifactId}", not "${artifactId}"`,
      );
    }
    return manifest;
  }

  /** Creates an artifact whose first revision already has a board. */
  async createArtifact(input: CreateArtifactInput): Promise<ArtifactManifest> {
    const document = parseWireframeDocument(input.document);
    const artifactId = document.id;
    return this.createArtifactWith(artifactId, {
      document,
      title: input.title,
      board: input.board,
      mapping: input.mapping,
    });
  }

  /**
   * Creates an artifact from a semantic document alone. The first revision is
   * pending until the workspace renders and attaches its board.
   */
  async createDocumentArtifact(
    input: CreateDocumentArtifactInput,
  ): Promise<ArtifactManifest> {
    const document = parseWireframeDocument(input.document);
    return this.createArtifactWith(document.id, {
      document,
      title: input.title,
      revisionKind: input.revisionKind,
      createdBySession: input.createdBySession,
    });
  }

  /** Adds a revision with a board already attached. */
  async addRevision(
    artifactId: string,
    input: RevisionPayload,
  ): Promise<AddedRevision> {
    const document = parseWireframeDocument(input.document);
    return this.addRevisionWith(artifactId, {
      document,
      board: input.board,
      mapping: input.mapping,
    });
  }

  /** Adds a pending revision generated from a semantic document. */
  async addDocumentRevision(
    artifactId: string,
    input: AddDocumentRevisionInput,
  ): Promise<AddedRevision> {
    const document = parseWireframeDocument(input.document);
    return this.addRevisionWith(artifactId, {
      document,
      basedOn: input.basedOn,
      revisionKind: input.revisionKind,
      createdBySession: input.createdBySession,
    });
  }

  /**
   * Stores the rendered board and semantic mapping for a revision.
   *
   * Called by the browser workspace once it has rendered the revision. Safe to
   * call again after visual edits: the board is the authoritative record of
   * the user's view, while the semantic document stays untouched.
   */
  async attachBoard(
    artifactId: string,
    revisionId: string,
    input: AttachBoardInput,
  ): Promise<AddedRevision> {
    const { board, mapping } = validateBoardAndMapping(
      artifactId,
      revisionId,
      input,
    );

    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const index = manifest.revisions.findIndex(
        (entry) => entry.id === revisionId,
      );
      const existing = manifest.revisions[index];
      if (!existing) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }

      const paths = this.revisionPaths(revisionId);
      const entry: RevisionEntry = {
        ...existing,
        boardFile: existing.boardFile ?? paths.boardFile,
        mappingFile: existing.mappingFile ?? paths.mappingFile,
        boardStatus: "attached",
      };

      const directory = this.artifactDir(artifactId);
      await writeFileAtomic(join(directory, entry.boardFile!), board);
      await writeFileAtomic(
        join(directory, entry.mappingFile!),
        `${serializeSemanticObjectMapping(mapping)}\n`,
      );

      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: this.now().toISOString(),
        revisions: manifest.revisions.map((item, itemIndex) =>
          itemIndex === index ? entry : item,
        ),
      };
      await writeFileAtomic(
        join(directory, "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return { manifest: updated, revision: entry };
    });
  }

  async readRevision(
    artifactId: string,
    revisionId: string,
  ): Promise<StoredRevision> {
    const manifest = await this.readManifest(artifactId);
    const entry = manifest.revisions.find((item) => item.id === revisionId);
    if (!entry) {
      throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
    }
    return this.readRevisionEntry(artifactId, entry);
  }

  async readCurrentRevision(artifactId: string): Promise<StoredRevision> {
    const manifest = await this.readManifest(artifactId);
    const entry = manifest.revisions.find(
      (item) => item.id === manifest.currentRevision,
    );
    if (!entry) {
      throw new Error(
        `Manifest of "${artifactId}" points at missing revision "${manifest.currentRevision}"`,
      );
    }
    return this.readRevisionEntry(artifactId, entry);
  }

  /**
   * Records approval for a revision. A revision without an attached board
   * cannot be approved: the reviewer has not seen it yet. Adding a later
   * revision changes `currentRevision`, so the approval no longer covers the
   * current content.
   */
  async approveRevision(
    artifactId: string,
    revisionId: string,
    approvedBy?: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const entry = manifest.revisions.find((item) => item.id === revisionId);
      if (!entry) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      if (entry.discarded) {
        throw new Error(
          `Revision "${revisionId}" was discarded and cannot be approved`,
        );
      }
      if (revisionKindOf(entry) === "baseline") {
        throw new Error(
          `Revision "${revisionId}" is a baseline capture of the existing UI and cannot be approved; capture is for comparison`,
        );
      }
      if (boardStatusOf(entry) === "pending") {
        throw new Error(
          `Revision "${revisionId}" has no rendered board yet; open the workspace and render it before approving`,
        );
      }
      if (manifest.approvals.some((item) => item.revisionId === revisionId)) {
        return manifest;
      }

      const approval: ApprovalRecord = {
        revisionId,
        approvedAt: this.now().toISOString(),
        ...(approvedBy ? { approvedBy } : {}),
      };
      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: approval.approvedAt,
        approvals: [...manifest.approvals, approval],
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /** Approves the artifact's current revision. */
  async approveCurrentRevision(
    artifactId: string,
    approvedBy?: string,
  ): Promise<ArtifactManifest> {
    const manifest = await this.readManifest(artifactId);
    return this.approveRevision(
      artifactId,
      manifest.currentRevision,
      approvedBy,
    );
  }

  /**
   * Removes the approval record for a revision. Built revisions stay locked:
   * a revision that is already the current UI cannot be disapproved.
   */
  async disapproveRevision(
    artifactId: string,
    revisionId: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      if (!manifest.revisions.some((item) => item.id === revisionId)) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      if (manifest.currentUi?.revisionId === revisionId) {
        throw new Error(
          `Revision "${revisionId}" is the current UI and cannot be disapproved`,
        );
      }
      const approvals = manifest.approvals.filter(
        (approval) => approval.revisionId !== revisionId,
      );
      if (approvals.length === manifest.approvals.length) {
        return manifest;
      }
      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: this.now().toISOString(),
        approvals,
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /**
   * Records which revision the running app implements. The agent calls this
   * after applying an approved revision, so the workspace can distinguish the
   * newest proposal (`current`) from what users actually see (`current-ui`).
   */
  async markCurrentUi(
    artifactId: string,
    revisionId: string,
    markedBy?: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const entry = manifest.revisions.find((item) => item.id === revisionId);
      if (!entry) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      if (entry.discarded) {
        throw new Error(
          `Revision "${revisionId}" was discarded and cannot be the current UI`,
        );
      }
      if (
        !manifest.approvals.some(
          (approval) => approval.revisionId === revisionId,
        )
      ) {
        throw new Error(
          `Revision "${revisionId}" is not approved and cannot be marked as the current UI`,
        );
      }

      const markedAt = this.now().toISOString();
      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: markedAt,
        currentUi: {
          revisionId,
          markedAt,
          ...(markedBy ? { markedBy } : {}),
        },
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /**
   * Re-binds a revision to a live session after its original session was
   * closed. Only the revision entry changes; board and annotations are kept.
   */
  async rebindRevisionSession(
    artifactId: string,
    revisionId: string,
    createdBySession: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const index = manifest.revisions.findIndex(
        (entry) => entry.id === revisionId,
      );
      const existing = manifest.revisions[index];
      if (!existing) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      if (existing.createdBySession === createdBySession) {
        return manifest;
      }

      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: this.now().toISOString(),
        revisions: manifest.revisions.map((entry, entryIndex) =>
          entryIndex === index ? { ...entry, createdBySession } : entry,
        ),
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /**
   * Records that the reviewer handed the current revision's annotations back
   * to the agent. Delivery is optional (a workspace may run without a live
   * session); the submission stays in the manifest either way.
   */
  async submitReview(
    artifactId: string,
    revisionId: string,
    submittedBy?: string,
  ): Promise<{ manifest: ArtifactManifest; submittedAt: string }> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      if (!manifest.revisions.some((entry) => entry.id === revisionId)) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }

      const submittedAt = this.now().toISOString();
      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: submittedAt,
        reviewSubmissions: [
          ...(manifest.reviewSubmissions ?? []),
          {
            revisionId,
            submittedAt,
            ...(submittedBy ? { submittedBy } : {}),
          },
        ],
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return { manifest: updated, submittedAt };
    });
  }

  /** Marks the latest submission for a revision as delivered to a session. */
  async markReviewDelivered(
    artifactId: string,
    revisionId: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const submissions = manifest.reviewSubmissions ?? [];
      let index = -1;
      for (let itemIndex = submissions.length - 1; itemIndex >= 0; itemIndex -= 1) {
        const submission = submissions[itemIndex];
        if (submission?.revisionId === revisionId && !submission.deliveredAt) {
          index = itemIndex;
          break;
        }
      }
      if (index === -1) {
        return manifest;
      }

      const deliveredAt = this.now().toISOString();
      const updatedSubmissions = submissions.map((submission, itemIndex) =>
        itemIndex === index ? { ...submission, deliveredAt } : submission,
      );
      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: deliveredAt,
        reviewSubmissions: updatedSubmissions,
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /** True when the current revision has an approval record. */
  async isCurrentRevisionApproved(artifactId: string): Promise<boolean> {
    const manifest = await this.readManifest(artifactId);
    return manifest.approvals.some(
      (approval) => approval.revisionId === manifest.currentRevision,
    );
  }

  /**
   * Discards a revision without deleting it. Files stay for audit; the
   * revision cannot be approved or implemented, and if it was current the
   * artifact falls back to its baseline or the latest remaining revision.
   */
  async discardRevision(
    artifactId: string,
    revisionId: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const entry = manifest.revisions.find((item) => item.id === revisionId);
      if (!entry) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      if (entry.discarded) {
        return manifest;
      }
      if (
        manifest.approvals.some(
          (approval) => approval.revisionId === revisionId,
        )
      ) {
        throw new Error(
          `Revision "${revisionId}" is approved and cannot be discarded`,
        );
      }

      const active = manifest.revisions.filter((item) => !item.discarded);
      if (active.length <= 1) {
        throw new Error(
          `Cannot discard "${revisionId}": it is the only active revision`,
        );
      }

      const discardedAt = this.now().toISOString();
      const discardedEntry: RevisionEntry = {
        ...entry,
        discarded: true,
        discardedAt,
      };

      let currentRevision = manifest.currentRevision;
      if (currentRevision === revisionId) {
        const basedOn = entry.basedOn
          ? active.find(
              (item) => item.id === entry.basedOn && item.id !== revisionId,
            )
          : undefined;
        const fallback = basedOn ?? active.filter((item) => item.id !== revisionId).at(-1);
        if (!fallback) {
          throw new Error(
            `Cannot discard "${revisionId}": no replacement revision exists`,
          );
        }
        currentRevision = fallback.id;
      }

      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: discardedAt,
        currentRevision,
        revisions: manifest.revisions.map((item) =>
          item.id === revisionId ? discardedEntry : item,
        ),
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return updated;
    });
  }

  /**
   * Saves review annotations for one revision.
   *
   * Unlike the semantic document, annotations are mutable: reviewers add and
   * resolve notes while a revision is under review. They are always scoped to
   * exactly one revision, so the next revision starts clean.
   */
  async saveAnnotations(
    artifactId: string,
    revisionId: string,
    annotations: AnnotationDocument,
    options?: { external?: boolean },
  ): Promise<AnnotationDocument> {
    const parsed = parseAnnotationDocument(annotations);
    if (parsed.artifactId !== artifactId) {
      throw new Error(
        `Annotation document belongs to artifact "${parsed.artifactId}", not "${artifactId}"`,
      );
    }
    if (parsed.revisionId !== revisionId) {
      throw new Error(
        `Annotation document belongs to revision "${parsed.revisionId}", not "${revisionId}"`,
      );
    }

    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const entry = manifest.revisions.find((item) => item.id === revisionId);
      if (!entry) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
      }
      const annotationsPath = join(
        this.artifactDir(artifactId),
        entry.annotationsFile,
      );
      const serialized = `${serializeAnnotationDocument(parsed)}\n`;
      let existing: string | null = null;
      try {
        existing = await readFile(annotationsPath, "utf8");
      } catch {
        existing = null;
      }
      if (existing !== serialized) {
        await writeFileAtomic(annotationsPath, serialized);
      }
      if (options?.external) {
        const updatedAt = this.now().toISOString();
        const updated: ArtifactManifest = {
          ...manifest,
          updatedAt,
          revisions: manifest.revisions.map((item) =>
            item.id === revisionId
              ? { ...item, annotationsUpdatedAt: updatedAt }
              : item,
          ),
        };
        await writeFileAtomic(
          join(this.artifactDir(artifactId), "manifest.json"),
          `${JSON.stringify(updated, null, 2)}\n`,
        );
      }
      return parsed;
    });
  }

  private async createArtifactWith(
    artifactId: string,
    input: {
      document: WireframeDocument;
      title?: string;
      revisionKind?: "baseline" | "proposal";
      createdBySession?: string;
      board?: string;
      mapping?: SemanticObjectMapping;
    },
  ): Promise<ArtifactManifest> {
    const directory = this.artifactDir(artifactId);
    assertDocumentBelongsTo(input.document, artifactId);

    if (await this.exists(directory)) {
      throw new Error(`Artifact "${artifactId}" already exists`);
    }

    return this.withLock(artifactId, async () => {
      if (await this.exists(directory)) {
        throw new Error(`Artifact "${artifactId}" already exists`);
      }

      const revisionId = "rev-001";
      const timestamp = this.now().toISOString();
      const revision = await this.createRevision({
        artifactId,
        revisionId,
        document: input.document,
        timestamp,
        ...(input.revisionKind ? { revisionKind: input.revisionKind } : {}),
        ...(input.createdBySession
          ? { createdBySession: input.createdBySession }
          : {}),
        ...(input.board && input.mapping
          ? { board: input.board, mapping: input.mapping }
          : {}),
      });

      const manifest: ArtifactManifest = {
        schemaVersion: 1,
        artifactId,
        title: input.title ?? input.document.title,
        createdAt: timestamp,
        updatedAt: timestamp,
        currentRevision: revisionId,
        revisions: [revision],
        approvals: [],
      };
      await writeFileAtomic(
        join(directory, "manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
      );
      return manifest;
    });
  }

  private async addRevisionWith(
    artifactId: string,
    input: {
      document: WireframeDocument;
      board?: string;
      mapping?: SemanticObjectMapping;
      basedOn?: string;
      revisionKind?: "baseline" | "proposal";
      createdBySession?: string;
    },
  ): Promise<AddedRevision> {
    assertDocumentBelongsTo(input.document, artifactId);

    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const revisionId = nextRevisionId(manifest);
      const timestamp = this.now().toISOString();
      const basedOn = input.basedOn ?? manifest.currentRevision;

      if (!manifest.revisions.some((entry) => entry.id === basedOn)) {
        throw new Error(
          `Cannot base revision on unknown revision "${basedOn}" of "${artifactId}"`,
        );
      }

      const revision = await this.createRevision({
        artifactId,
        revisionId,
        document: input.document,
        timestamp,
        basedOn,
        ...(input.revisionKind ? { revisionKind: input.revisionKind } : {}),
        ...(input.createdBySession
          ? { createdBySession: input.createdBySession }
          : {}),
        ...(input.board && input.mapping
          ? { board: input.board, mapping: input.mapping }
          : {}),
      });

      const updated: ArtifactManifest = {
        ...manifest,
        updatedAt: timestamp,
        currentRevision: revisionId,
        revisions: [...manifest.revisions, revision],
      };
      await writeFileAtomic(
        join(this.artifactDir(artifactId), "manifest.json"),
        `${JSON.stringify(updated, null, 2)}\n`,
      );
      return { manifest: updated, revision };
    });
  }

  private revisionPaths(revisionId: string): {
    semanticFile: string;
    boardFile: string;
    mappingFile: string;
    annotationsFile: string;
  } {
    const relative = (...parts: string[]) =>
      ["revisions", revisionId, ...parts].join("/");
    return {
      semanticFile: relative("document.json"),
      boardFile: relative("board.json"),
      mappingFile: relative("mapping.json"),
      annotationsFile: relative("annotations.json"),
    };
  }

  private async createRevision(input: {
    artifactId: string;
    revisionId: string;
    document: WireframeDocument;
    timestamp: string;
    basedOn?: string;
    revisionKind?: "baseline" | "proposal";
    createdBySession?: string;
    board?: string;
    mapping?: SemanticObjectMapping;
  }): Promise<RevisionEntry> {
    const { artifactId, revisionId } = input;
    assertRevisionId(revisionId);

    const paths = this.revisionPaths(revisionId);
    const entry: RevisionEntry = {
      id: revisionId,
      createdAt: input.timestamp,
      semanticFile: paths.semanticFile,
      annotationsFile: paths.annotationsFile,
      boardStatus: input.board ? "attached" : "pending",
      ...(input.board && input.mapping
        ? { boardFile: paths.boardFile, mappingFile: paths.mappingFile }
        : {}),
      ...(input.basedOn ? { basedOn: input.basedOn } : {}),
      ...(input.revisionKind ? { revisionKind: input.revisionKind } : {}),
      ...(input.createdBySession
        ? { createdBySession: input.createdBySession }
        : {}),
      annotationsUpdatedAt: input.timestamp,
    };

    const directory = this.artifactDir(artifactId);
    await writeFileAtomic(
      join(directory, entry.semanticFile),
      `${serializeWireframeDocument(input.document)}\n`,
    );
    await writeFileAtomic(
      join(directory, entry.annotationsFile),
      `${serializeAnnotationDocument(
        createAnnotationDocument({ artifactId, revisionId }),
      )}\n`,
    );

    if (input.board && input.mapping) {
      const { board, mapping } = validateBoardAndMapping(
        artifactId,
        revisionId,
        { board: input.board, mapping: input.mapping },
      );
      await writeFileAtomic(join(directory, entry.boardFile!), board);
      await writeFileAtomic(
        join(directory, entry.mappingFile!),
        `${serializeSemanticObjectMapping(mapping)}\n`,
      );
    }

    return entry;
  }

  private async readRevisionEntry(
    artifactId: string,
    entry: RevisionEntry,
  ): Promise<StoredRevision> {
    const directory = this.artifactDir(artifactId);
    const document = parseWireframeDocument(
      await readJson(join(directory, entry.semanticFile)),
    );
    const annotations = parseAnnotationDocument(
      await readJson(join(directory, entry.annotationsFile)),
    );

    const status = boardStatusOf(entry);
    if (status === "pending") {
      return {
        entry,
        document,
        annotations,
        board: null,
        mapping: null,
        boardStatus: "pending",
        revisionKind: revisionKindOf(entry),
      };
    }

    if (!entry.boardFile || !entry.mappingFile) {
      throw new Error(
        `Revision "${entry.id}" is marked attached but has no board files`,
      );
    }

    const mapping = parseSemanticObjectMapping(
      await readJson(join(directory, entry.mappingFile)),
    );
    const board = await readFile(join(directory, entry.boardFile), "utf8");
    assertBoardSnapshot(board, artifactId, entry.id);
    return {
      entry,
      document,
      annotations,
      board,
      mapping,
      boardStatus: "attached",
      revisionKind: revisionKindOf(entry),
    };
  }

  private async exists(path: string): Promise<boolean> {
    try {
      await stat(path);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }
      throw error;
    }
  }
}

/** Convenience helper for the default workspace location. */
export function defaultWireframesRoot(workspaceDir: string): string {
  return join(workspaceDir, ".opencode", "wireframes");
}
