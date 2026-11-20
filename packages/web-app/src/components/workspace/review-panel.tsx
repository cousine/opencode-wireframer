import type { WorkspaceMappingRow } from "@/hooks/use-workspace";
import { Badge } from "@/components/ui/badge";
import type { Annotation } from "@wireframer/annotation-engine";
import type { SemanticRef } from "@wireframer/board-adapter";
import type { RevisionSummary } from "@wireframer/core";
import { AnnotationComposer } from "./annotation-composer";
import { AnnotationsPanel } from "./annotations-panel";
import { DocumentSummary, type DocumentSummaryScreen } from "./document-summary";
import { RevisionHistory } from "./revision-history";
import { SemanticMappingTable } from "./semantic-mapping-table";
import { SnapshotPreview } from "./snapshot-preview";
import { StatusLine } from "./status-line";

export interface ReviewPanelProps {
  status: { kind: "idle" | "success" | "error"; message: string };
  statusVariant: "outline" | "secondary" | "destructive";
  artifactId: string;
  title: string;
  revisionId: string;
  source: "fixture" | "artifact";
  boardStatus: "pending" | "attached" | "local";
  locked: boolean;
  screens: DocumentSummaryScreen[];
  annotations: Annotation[];
  annotationCounts: { total: number; open: number; resolved: number };
  promptPreview: string;
  mapping: WorkspaceMappingRow[];
  snapshot: string | null;
  selectedRef: SemanticRef | null;
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  diffText: string | null;
  diffLabel: string;
  reviewer: string;
  onReviewerChange: (value: string) => void;
  onSelectRevision: (revisionId: string) => void;
  onApproveRevision: () => void;
  onToggleAnnotation: (annotationId: string) => void;
  onUpdateAnnotation: (annotationId: string, body: string) => void;
  onDeleteAnnotation: (annotationId: string) => void;
  onAddAnnotation: (body: string) => void;
  onCopyPrompt: () => void;
}

export function ReviewPanel({
  status,
  statusVariant,
  artifactId,
  title,
  revisionId,
  source,
  boardStatus,
  locked,
  screens,
  annotations,
  annotationCounts,
  promptPreview,
  mapping,
  snapshot,
  selectedRef,
  revisions,
  viewedRevisionId,
  canApprove,
  approving,
  approvalHint,
  diffText,
  diffLabel,
  reviewer,
  onReviewerChange,
  onSelectRevision,
  onApproveRevision,
  onToggleAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAddAnnotation,
  onCopyPrompt,
}: ReviewPanelProps) {
  const selectedTarget = selectedRef
    ? `${selectedRef.wireframeElementId ?? selectedRef.screenId}${
        selectedRef.primitive ? ` · ${selectedRef.primitive}` : ""
      }`
    : null;

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-5 overflow-y-auto bg-background p-4">
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Artifact
        </h2>
        <DocumentSummary
          artifactId={artifactId}
          title={title}
          revisionId={revisionId}
          source={source}
          boardStatus={boardStatus}
          locked={locked}
          screens={screens}
        />
        <StatusLine status={status} variant={statusVariant} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Revisions
        </h2>
        <RevisionHistory
          revisions={revisions}
          viewedRevisionId={viewedRevisionId}
          canApprove={canApprove}
          approving={approving}
          approvalHint={approvalHint}
          diffText={diffText}
          diffLabel={diffLabel}
          reviewer={reviewer}
          onReviewerChange={onReviewerChange}
          onSelect={onSelectRevision}
          onApprove={onApproveRevision}
        />
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Selected target
        </h2>
        {selectedRef ? (
          <div className="space-y-1 rounded-md border p-2 text-xs">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{selectedRef.primitive}</Badge>
              <code className="font-mono">{selectedRef.wireframeElementId}</code>
            </div>
            <p className="text-muted-foreground">
              screen {selectedRef.screenId} · {selectedRef.revisionId} ·{" "}
              {selectedRef.role}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Select an object on the canvas to resolve its semantic id.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Annotations
        </h2>
        <AnnotationComposer
          target={selectedTarget}
          onSubmit={onAddAnnotation}
        />
        <AnnotationsPanel
          annotations={annotations}
          stats={annotationCounts}
          prompt={promptPreview}
          onToggleStatus={onToggleAnnotation}
          onUpdateBody={onUpdateAnnotation}
          onDelete={onDeleteAnnotation}
          onCopyPrompt={onCopyPrompt}
        />
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Semantic id mapping
        </h2>
        <SemanticMappingTable rows={mapping} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Persisted snapshot
        </h2>
        <SnapshotPreview snapshot={snapshot} />
      </section>
    </aside>
  );
}
