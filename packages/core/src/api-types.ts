import type { AnnotationDocument } from "@wireframer/annotation-engine";
import type {
  ArtifactManifest,
  SemanticObjectMapping,
  WireframeDiff,
  WireframeDocument,
} from "@wireframer/shared";

/** Summary row for the workspace artifact list. */
export interface ArtifactSummary {
  artifactId: string;
  title: string;
  currentRevision: string;
  revisions: number;
  boardStatus: "pending" | "attached";
  open: number;
  resolved: number;
  approved: boolean;
  updatedAt: string;
}

/** One row in the revision history panel. */
export interface RevisionSummary {
  id: string;
  createdAt: string;
  boardStatus: "pending" | "attached";
  basedOn?: string;
  current: boolean;
  approved: boolean;
  /** This is the revision the running app currently implements. */
  currentUi: boolean;
  open: number;
  resolved: number;
  kind: "baseline" | "proposal";
  discarded: boolean;
}

/** Live agent/session state for the revision creator. */
export interface AgentState {
  connected: boolean;
  sessionId: string | null;
  agent: string | null;
  model: string | null;
  status: "ready" | "working" | "unknown";
  busySince?: string;
}

/** Agents/models available to the revision's session. */
export interface AgentCatalog {
  agents: string[];
  models: string[];
}

/** Cheap snapshot used by the workspace to detect agent updates. */
export interface ArtifactState {
  artifactId: string;
  currentRevision: string;
  revisionCount: number;
  boardStatus: "pending" | "attached";
  approvedRevisionId: string | null;
  currentUiRevision: string | null;
  /** Latest external agent annotation change across revisions. */
  annotationsVersion: string | null;
  updatedAt: string;
}

/** Semantic diff between a revision and its base. */
export interface RevisionDiff {
  from: string | null;
  fromKind: "baseline" | "proposal" | null;
  to: string;
  text: string;
  diff: WireframeDiff | null;
}

/** Everything the workspace needs to render one revision. */
export interface ArtifactPayload {
  manifest: ArtifactManifest;
  revision: {
    id: string;
    boardStatus: "pending" | "attached";
    kind: "baseline" | "proposal";
    discarded: boolean;
    basedOn?: string;
    createdBySession?: string;
  };
  document: WireframeDocument;
  annotations: AnnotationDocument;
  board: string | null;
  mapping: SemanticObjectMapping | null;
}
