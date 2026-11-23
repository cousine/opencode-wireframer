import {
  annotationSource,
  formatAnnotationsForPrompt,
  parseAnnotationDocument,
} from "@wireframer/annotation-engine";
import {
  diffWireframeDocuments,
  formatDocumentDiff,
  parseSemanticObjectMapping,
  type ArtifactManifest,
} from "@wireframer/shared";
import type {
  ArtifactPayload,
  ArtifactState,
  ArtifactSummary,
  RevisionDiff,
  RevisionSummary,
} from "./api-types";
import {
  ArtifactStore,
  boardStatusOf,
  revisionKindOf,
  type StoredRevision,
} from "./artifact-store";

/**
 * Artifact operations shared by the development bridge and the workspace
 * server hosted by the plugin.
 *
 * Excalidraw needs a canvas, so the server only generates semantic documents.
 * The workspace renders the board and writes it back through this service.
 */
export class ArtifactService {
  constructor(readonly store: ArtifactStore) {}

  async list(): Promise<ArtifactSummary[]> {
    const summaries: ArtifactSummary[] = [];
    for (const artifactId of await this.store.listArtifacts()) {
      const manifest = await this.store.readManifest(artifactId);
      const revision = await this.store.readCurrentRevision(artifactId);
      const reviewAnnotations = revision.annotations.annotations.filter(
        (annotation) => annotationSource(annotation) === "reviewer",
      );
      const resolved = reviewAnnotations.filter(
        (annotation) => annotation.status === "resolved",
      ).length;
      summaries.push({
        artifactId,
        title: manifest.title,
        currentRevision: manifest.currentRevision,
        revisions: manifest.revisions.length,
        boardStatus: revision.boardStatus,
        open: reviewAnnotations.length - resolved,
        resolved,
        approved: manifest.approvals.some(
          (approval) => approval.revisionId === manifest.currentRevision,
        ),
        updatedAt: manifest.updatedAt,
      });
    }
    return summaries;
  }

  async state(artifactId: string): Promise<ArtifactState> {
    const manifest = await this.store.readManifest(artifactId);
    const entry = manifest.revisions.find(
      (item) => item.id === manifest.currentRevision,
    );
    if (!entry) {
      throw new Error(
        `Manifest of "${artifactId}" points at missing revision "${manifest.currentRevision}"`,
      );
    }
    const approved = manifest.approvals.some(
      (approval) => approval.revisionId === manifest.currentRevision,
    );
    const annotationsVersion = manifest.revisions.reduce(
      (latest, revision) =>
        revision.annotationsUpdatedAt &&
        revision.annotationsUpdatedAt > latest
          ? revision.annotationsUpdatedAt
          : latest,
      "",
    );
    return {
      artifactId,
      currentRevision: manifest.currentRevision,
      revisionCount: manifest.revisions.length,
      boardStatus: boardStatusOf(entry),
      approvedRevisionId: approved ? manifest.currentRevision : null,
      currentUiRevision: manifest.currentUi?.revisionId ?? null,
      annotationsVersion: annotationsVersion || null,
      updatedAt: manifest.updatedAt,
    };
  }

  async read(artifactId: string): Promise<ArtifactPayload> {
    const manifest = await this.store.readManifest(artifactId);
    const revision = await this.store.readCurrentRevision(artifactId);
    return this.payload(manifest, revision);
  }

  async readRevision(
    artifactId: string,
    revisionId: string,
  ): Promise<ArtifactPayload> {
    const manifest = await this.store.readManifest(artifactId);
    const revision = await this.store.readRevision(artifactId, revisionId);
    return this.payload(manifest, revision);
  }

  async listRevisions(artifactId: string): Promise<RevisionSummary[]> {
    const manifest = await this.store.readManifest(artifactId);
    const summaries: RevisionSummary[] = [];

    for (const entry of manifest.revisions) {
      const revision = await this.store.readRevision(artifactId, entry.id);
      const reviewAnnotations = revision.annotations.annotations.filter(
        (annotation) => annotationSource(annotation) === "reviewer",
      );
      const resolved = reviewAnnotations.filter(
        (annotation) => annotation.status === "resolved",
      ).length;
      summaries.push({
        id: entry.id,
        createdAt: entry.createdAt,
        boardStatus: revision.boardStatus,
        ...(entry.basedOn ? { basedOn: entry.basedOn } : {}),
        current: entry.id === manifest.currentRevision,
        approved: manifest.approvals.some(
          (approval) => approval.revisionId === entry.id,
        ),
        currentUi: manifest.currentUi?.revisionId === entry.id,
        open: reviewAnnotations.length - resolved,
        resolved,
        kind: revisionKindOf(entry),
        discarded: entry.discarded === true,
      });
    }
    return summaries;
  }

  async sessionForRevision(
    artifactId: string,
    revisionId: string,
  ): Promise<string | null> {
    const manifest = await this.store.readManifest(artifactId);
    const entry = manifest.revisions.find((item) => item.id === revisionId);
    if (!entry) {
      throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
    }
    return entry.createdBySession ?? null;
  }

  async approve(
    artifactId: string,
    revisionId: string,
    approvedBy?: string,
  ): Promise<void> {
    const manifest = await this.store.readManifest(artifactId);
    if (revisionId !== manifest.currentRevision) {
      throw new Error(
        `Only the current revision can be approved (${manifest.currentRevision}).`,
      );
    }
    await this.store.approveRevision(artifactId, revisionId, approvedBy);
  }

  async disapprove(artifactId: string, revisionId: string): Promise<void> {
    const manifest = await this.store.readManifest(artifactId);
    if (revisionId !== manifest.currentRevision) {
      throw new Error(
        `Only the current revision can be disapproved (${manifest.currentRevision}).`,
      );
    }
    await this.store.disapproveRevision(artifactId, revisionId);
  }

  async diff(
    artifactId: string,
    revisionId: string,
    fromRevisionId?: string,
  ): Promise<RevisionDiff> {
    return this.buildDiff(artifactId, revisionId, fromRevisionId);
  }

  async discard(artifactId: string, revisionId: string): Promise<void> {
    await this.store.discardRevision(artifactId, revisionId);
  }

  async submitReview(
    artifactId: string,
    revisionId: string,
    submittedBy?: string,
  ): Promise<{
    prompt: string;
    submittedAt: string;
    submittedBy?: string;
    createdBySession?: string;
  }> {
    const revision = await this.store.readRevision(artifactId, revisionId);
    const prompt = formatAnnotationsForPrompt(revision.annotations, {
      document: revision.document,
    });
    const { submittedAt } = await this.store.submitReview(
      artifactId,
      revisionId,
      submittedBy,
    );
    return {
      prompt,
      submittedAt,
      ...(submittedBy ? { submittedBy } : {}),
      ...(revision.entry.createdBySession
        ? { createdBySession: revision.entry.createdBySession }
        : {}),
    };
  }

  async markReviewDelivered(
    artifactId: string,
    revisionId: string,
  ): Promise<void> {
    await this.store.markReviewDelivered(artifactId, revisionId);
  }

  async saveAnnotations(
    artifactId: string,
    revisionId: string,
    body: unknown,
  ): Promise<void> {
    await this.store.saveAnnotations(
      artifactId,
      revisionId,
      parseAnnotationDocument(body),
    );
  }

  async saveBoard(
    artifactId: string,
    revisionId: string,
    body: unknown,
  ): Promise<void> {
    const payload = body as { board?: unknown; mapping?: unknown };
    if (typeof payload?.board !== "string" || payload.mapping === undefined) {
      throw new Error("Expected { board: string, mapping: object }");
    }
    await this.store.attachBoard(artifactId, revisionId, {
      board: payload.board,
      mapping: parseSemanticObjectMapping(payload.mapping),
    });
  }

  private payload(
    manifest: ArtifactManifest,
    revision: StoredRevision,
  ): ArtifactPayload {
    return {
      manifest,
      revision: {
        id: revision.entry.id,
        boardStatus: revision.boardStatus,
        kind: revision.revisionKind,
        discarded: revision.entry.discarded === true,
        ...(revision.entry.basedOn ? { basedOn: revision.entry.basedOn } : {}),
        ...(revision.entry.createdBySession
          ? { createdBySession: revision.entry.createdBySession }
          : {}),
      },
      document: revision.document,
      annotations: revision.annotations,
      board: revision.board,
      mapping: revision.mapping,
    };
  }

  private async buildDiff(
    artifactId: string,
    revisionId: string,
    fromRevisionId?: string,
  ): Promise<RevisionDiff> {
    const manifest = await this.store.readManifest(artifactId);
    const index = manifest.revisions.findIndex(
      (entry) => entry.id === revisionId,
    );
    const target = manifest.revisions[index];
    if (!target) {
      throw new Error(`Unknown revision "${revisionId}" for "${artifactId}"`);
    }

    const from =
      fromRevisionId ??
      target.basedOn ??
      (index > 0 ? manifest.revisions[index - 1]?.id : undefined);
    if (!from) {
      return {
        from: null,
        fromKind: null,
        to: revisionId,
        text: "Initial revision — nothing to compare.",
        diff: null,
      };
    }

    const fromEntry = manifest.revisions.find((entry) => entry.id === from);

    const [before, after] = await Promise.all([
      this.store.readRevision(artifactId, from),
      this.store.readRevision(artifactId, revisionId),
    ]);
    const diff = diffWireframeDocuments(before.document, after.document);

    return {
      from,
      fromKind: fromEntry ? revisionKindOf(fromEntry) : null,
      to: revisionId,
      text: formatDocumentDiff(diff),
      diff,
    };
  }
}
