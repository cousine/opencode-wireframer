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
