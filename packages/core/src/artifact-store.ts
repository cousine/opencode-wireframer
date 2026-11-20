import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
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
 *   revisions/rev-001/board.json
 *   revisions/rev-001/mapping.json
 *   revisions/rev-001/annotations.json
 * ```
 *
 * Revisions are immutable: a new revision always gets a new directory, so an
 * approval can never silently point at changed content.
 */

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const REVISION_SEGMENT = /^rev-(\d{3,})$/;

export interface ArtifactStoreOptions {
  /** Directory that holds one folder per artifact. */
  rootDir: string;
  /** Injectable clock so tests can produce stable timestamps. */
  now?: () => Date;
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

export interface StoredRevision {
  entry: RevisionEntry;
  document: WireframeDocument;
  board: string;
  mapping: SemanticObjectMapping;
  annotations: AnnotationDocument;
}

export interface AddedRevision {
  manifest: ArtifactManifest;
  revision: RevisionEntry;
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

/** Writes a file through a temporary sibling so readers never see partial JSON. */
async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp-${randomUUID()}`;
  await writeFile(temporary, content, "utf8");
  await rename(temporary, filePath);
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
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(options: ArtifactStoreOptions) {
    this.rootDir = resolve(options.rootDir);
    this.now = options.now ?? (() => new Date());
  }

  /** Runs artifact-scoped mutations one at a time. */
  private withLock<T>(artifactId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(artifactId) ?? Promise.resolve();
    const next = previous.then(task, task);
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

  async createArtifact(input: CreateArtifactInput): Promise<ArtifactManifest> {
    const document = parseWireframeDocument(input.document);
    const artifactId = document.id;
    const directory = this.artifactDir(artifactId);

    if (await this.exists(directory)) {
      throw new Error(`Artifact "${artifactId}" already exists`);
    }

    return this.withLock(artifactId, async () => {
      if (await this.exists(directory)) {
        throw new Error(`Artifact "${artifactId}" already exists`);
      }

      const revisionId = "rev-001";
      const timestamp = this.now().toISOString();
      const revision = await this.writeRevision({
        artifactId,
        revisionId,
        payload: { ...input, document },
        timestamp,
      });

      const manifest: ArtifactManifest = {
        schemaVersion: 1,
        artifactId,
        title: input.title ?? document.title,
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

  async addRevision(
    artifactId: string,
    input: RevisionPayload,
  ): Promise<AddedRevision> {
    const document = parseWireframeDocument(input.document);

    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      const revisionId = nextRevisionId(manifest);
      const timestamp = this.now().toISOString();

      const revision = await this.writeRevision({
        artifactId,
        revisionId,
        payload: { ...input, document },
        timestamp,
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
   * Records approval for a revision. Adding a later revision changes
   * `currentRevision`, so the approval no longer covers the current content.
   */
  async approveRevision(
    artifactId: string,
    revisionId: string,
    approvedBy?: string,
  ): Promise<ArtifactManifest> {
    return this.withLock(artifactId, async () => {
      const manifest = await this.readManifest(artifactId);
      if (!manifest.revisions.some((entry) => entry.id === revisionId)) {
        throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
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

  /** True when the current revision has an approval record. */
  async isCurrentRevisionApproved(artifactId: string): Promise<boolean> {
    const manifest = await this.readManifest(artifactId);
    return manifest.approvals.some(
      (approval) => approval.revisionId === manifest.currentRevision,
    );
  }

  /**
   * Saves review annotations for one revision.
   *
   * Unlike the semantic document, board snapshot and mapping, annotations are
   * mutable: reviewers add and resolve notes while a revision is under review.
   * The revision itself stays immutable, and annotations are always scoped to
   * exactly one revision.
   */
  async saveAnnotations(
    artifactId: string,
    revisionId: string,
    annotations: AnnotationDocument,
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
      await writeFileAtomic(
        join(this.artifactDir(artifactId), entry.annotationsFile),
        `${serializeAnnotationDocument(parsed)}\n`,
      );
      return parsed;
    });
  }

  private async writeRevision(input: {
    artifactId: string;
    revisionId: string;
    payload: RevisionPayload;
    timestamp: string;
  }): Promise<RevisionEntry> {
    const { artifactId, revisionId, payload } = input;
    assertRevisionId(revisionId);

    const document = parseWireframeDocument(payload.document);
    const mapping = parseSemanticObjectMapping(payload.mapping);
    assertBoardSnapshot(payload.board, artifactId, revisionId);
    if (mapping.revisionId !== revisionId) {
      throw new Error(
        `Mapping belongs to revision "${mapping.revisionId}", not "${revisionId}"`,
      );
    }
    if (mapping.artifactId !== artifactId) {
      throw new Error(
        `Mapping belongs to artifact "${mapping.artifactId}", not "${artifactId}"`,
      );
    }

    const relative = (...parts: string[]) =>
      ["revisions", revisionId, ...parts].join("/");
    const entry: RevisionEntry = {
      id: revisionId,
      createdAt: input.timestamp,
      semanticFile: relative("document.json"),
      boardFile: relative("board.json"),
      mappingFile: relative("mapping.json"),
      annotationsFile: relative("annotations.json"),
    };

    const directory = this.artifactDir(artifactId);
    await writeFileAtomic(
      join(directory, entry.semanticFile),
      `${serializeWireframeDocument(document)}\n`,
    );
    await writeFileAtomic(join(directory, entry.boardFile), payload.board);
    await writeFileAtomic(
      join(directory, entry.mappingFile),
      `${serializeSemanticObjectMapping(mapping)}\n`,
    );
    await writeFileAtomic(
      join(directory, entry.annotationsFile),
      `${serializeAnnotationDocument(
        createAnnotationDocument({ artifactId, revisionId }),
      )}\n`,
    );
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
    const mapping = parseSemanticObjectMapping(
      await readJson(join(directory, entry.mappingFile)),
    );
    const annotations = parseAnnotationDocument(
      await readJson(join(directory, entry.annotationsFile)),
    );
    const board = await readFile(join(directory, entry.boardFile), "utf8");
    assertBoardSnapshot(board, artifactId, entry.id);
    return { entry, document, board, mapping, annotations };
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
