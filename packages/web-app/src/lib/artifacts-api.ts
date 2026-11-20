import type { AnnotationDocument } from "@wireframer/annotation-engine";
import type {
  ArtifactManifest,
  SemanticObjectMapping,
  WireframeDocument,
} from "@wireframer/shared";

export interface ArtifactSummary {
  artifactId: string;
  title: string;
  currentRevision: string;
  revisions: number;
  boardStatus: "pending" | "attached";
  open: number;
  resolved: number;
  approved: boolean;
}

export interface ArtifactPayload {
  manifest: ArtifactManifest;
  revision: {
    id: string;
    boardStatus: "pending" | "attached";
    basedOn?: string;
  };
  document: WireframeDocument;
  annotations: AnnotationDocument;
  board: string | null;
  mapping: SemanticObjectMapping | null;
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { error?: unknown };
      if (typeof payload.error === "string") {
        message = payload.error;
      }
    } catch {
      // Keep the status message.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function listArtifacts(): Promise<ArtifactSummary[]> {
  const payload = await request<{ artifacts: ArtifactSummary[] }>(
    "/api/wireframes",
  );
  return payload.artifacts;
}

export async function loadArtifact(
  artifactId: string,
): Promise<ArtifactPayload> {
  return request<ArtifactPayload>(
    `/api/wireframes/${encodeURIComponent(artifactId)}`,
  );
}

export async function saveArtifactAnnotations(
  artifactId: string,
  revisionId: string,
  annotations: AnnotationDocument,
): Promise<void> {
  await request<{ ok: true }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/annotations`,
    { method: "PUT", body: JSON.stringify(annotations) },
  );
}

export async function saveArtifactBoard(
  artifactId: string,
  revisionId: string,
  board: string,
  mapping: SemanticObjectMapping,
): Promise<void> {
  await request<{ ok: true }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/board`,
    { method: "PUT", body: JSON.stringify({ board, mapping }) },
  );
}
