import { parseAnnotationDocument } from "@wireframer/annotation-engine";
import { ArtifactStore } from "@wireframer/core";
import { parseSemanticObjectMapping } from "@wireframer/shared";
import type {
  ArtifactPayload,
  ArtifactSummary,
} from "../src/lib/artifact-types";

/**
 * Artifact operations used by the browser workspace.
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
      const resolved = revision.annotations.annotations.filter(
        (annotation) => annotation.status === "resolved",
      ).length;
      summaries.push({
        artifactId,
        title: manifest.title,
        currentRevision: manifest.currentRevision,
        revisions: manifest.revisions.length,
        boardStatus: revision.boardStatus,
        open: revision.annotations.annotations.length - resolved,
        resolved,
        approved: manifest.approvals.some(
          (approval) => approval.revisionId === manifest.currentRevision,
        ),
      });
    }
    return summaries;
  }

  async read(artifactId: string): Promise<ArtifactPayload> {
    const manifest = await this.store.readManifest(artifactId);
    const revision = await this.store.readCurrentRevision(artifactId);
    return {
      manifest,
      revision: {
        id: revision.entry.id,
        boardStatus: revision.boardStatus,
        ...(revision.entry.basedOn ? { basedOn: revision.entry.basedOn } : {}),
      },
      document: revision.document,
      annotations: revision.annotations,
      board: revision.board,
      mapping: revision.mapping,
    };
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
}
