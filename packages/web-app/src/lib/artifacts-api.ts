import type { AnnotationDocument } from "@wireframer/annotation-engine";
import type { SemanticObjectMapping } from "@wireframer/shared";
import type {
  AgentCatalog,
  AgentState,
  ArtifactPayload,
  ArtifactState,
  ArtifactSummary,
  RevisionDiff,
  RevisionSummary,
} from "@wireframer/core";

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

export async function loadArtifactState(
  artifactId: string,
): Promise<ArtifactState> {
  return request<ArtifactState>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/state`,
  );
}

export async function listRevisions(
  artifactId: string,
): Promise<RevisionSummary[]> {
  const payload = await request<{ revisions: RevisionSummary[] }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions`,
  );
  return payload.revisions;
}

export async function loadRevision(
  artifactId: string,
  revisionId: string,
): Promise<ArtifactPayload> {
  return request<ArtifactPayload>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}`,
  );
}

export async function loadRevisionDiff(
  artifactId: string,
  revisionId: string,
  fromRevisionId?: string,
): Promise<RevisionDiff> {
  const query = fromRevisionId
    ? `?from=${encodeURIComponent(fromRevisionId)}`
    : "";
  return request<RevisionDiff>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/diff${query}`,
  );
}

export interface ReviewSubmissionResult {
  delivered: boolean;
  submittedAt: string;
}

export async function loadAgentState(
  artifactId: string,
  revisionId: string,
): Promise<AgentState> {
  return request<AgentState>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent`,
  );
}

/** Keeps the hosted server aware that a workspace tab is still open. */
export async function heartbeatWorkspace(): Promise<boolean> {
  const response = await fetch("/api/wireframes/heartbeat", {
    method: "POST",
  });
  return response.ok;
}

/** Best-effort disconnect when the tab is closed or navigated away. */
export async function disconnectWorkspace(): Promise<void> {
  try {
    await fetch("/api/wireframes/disconnect", {
      method: "POST",
      keepalive: true,
    });
  } catch {
    // The page is going away; there is nothing else to do.
  }
}

export async function loadAgentCatalog(
  artifactId: string,
  revisionId: string,
): Promise<AgentCatalog> {
  return request<AgentCatalog>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/catalog`,
  );
}

export async function switchAgent(
  artifactId: string,
  revisionId: string,
  agent: string,
): Promise<boolean> {
  const result = await request<{ switched: boolean }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/switch`,
    { method: "POST", body: JSON.stringify({ agent }) },
  );
  return result.switched;
}

export async function switchModel(
  artifactId: string,
  revisionId: string,
  model: string,
): Promise<boolean> {
  const result = await request<{ switched: boolean }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/model`,
    { method: "POST", body: JSON.stringify({ model }) },
  );
  return result.switched;
}

export async function buildApprovedRevision(
  artifactId: string,
  revisionId: string,
): Promise<boolean> {
  const result = await request<{ delivered: boolean }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/build`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return result.delivered;
}

export async function reconnectAgentSession(
  artifactId: string,
  revisionId: string,
): Promise<AgentState> {
  return request<AgentState>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/reconnect`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function interruptAgentSession(
  artifactId: string,
  revisionId: string,
): Promise<{ interrupted: boolean }> {
  return request<{ interrupted: boolean }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/agent/interrupt`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function submitReviewForRevision(
  artifactId: string,
  revisionId: string,
  submittedBy?: string,
): Promise<ReviewSubmissionResult> {
  return request<ReviewSubmissionResult>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/submit-review`,
    {
      method: "POST",
      body: JSON.stringify(submittedBy ? { submittedBy } : {}),
    },
  );
}

export async function discardRevision(
  artifactId: string,
  revisionId: string,
): Promise<void> {
  await request<{ ok: true }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/discard`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export async function approveRevision(
  artifactId: string,
  revisionId: string,
  approvedBy?: string,
): Promise<void> {
  await request<{ ok: true }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify(approvedBy ? { approvedBy } : {}),
    },
  );
}

export async function disapproveRevision(
  artifactId: string,
  revisionId: string,
): Promise<void> {
  await request<{ ok: true }>(
    `/api/wireframes/${encodeURIComponent(artifactId)}/revisions/${encodeURIComponent(revisionId)}/disapprove`,
    { method: "POST", body: JSON.stringify({}) },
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
