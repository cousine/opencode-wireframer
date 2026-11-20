import { useState } from "react";
import {
  Archive,
  Boxes,
  GitBranch,
  ListTree,
  MessageSquare,
  MousePointer2,
} from "lucide-react";
import type { MappingTreeNode } from "@/lib/mapping-tree";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Annotation } from "@wireframer/annotation-engine";
import type { SemanticRef } from "@wireframer/board-adapter";
import type { AgentState, RevisionSummary } from "@wireframer/core";
import { AnnotationComposer } from "./annotation-composer";
import { AnnotationsPanel } from "./annotations-panel";
import { DocumentSummary, type DocumentSummaryScreen } from "./document-summary";
import { AgentCard } from "./agent-card";
import { RevisionHistory } from "./revision-history";
import { SectionHeading } from "./section-heading";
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
  mapping: MappingTreeNode[];
  snapshot: string | null;
  selectedRefs: SemanticRef[];
  highlightedSemanticId: string | null;
  onHighlightMapping: (semanticId: string | null) => void;
  onSelectMapping: (semanticId: string) => void;
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  canDiscard: boolean;
  discarding: boolean;
  discardHint: string | null;
  diffText: string | null;
  diffLabel: string;
  canSubmitReview: boolean;
  submittingReview: boolean;
  reviewSubmitHint: string | null;
  onSubmitReview: () => void;
  agentState: AgentState | null;
  interruptingAgent: boolean;
  onInterruptAgent: () => void;
  reviewer: string;
  onReviewerChange: (value: string) => void;
  onSelectRevision: (revisionId: string) => void;
  onApproveRevision: () => void;
  onDiscardRevision: () => void;
  onToggleAnnotation: (annotationId: string) => void;
  onUpdateAnnotation: (annotationId: string, body: string) => void;
  onDeleteAnnotation: (annotationId: string) => void;
  onAddAnnotation: (body: string, kind: "pin" | "area") => void;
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
  selectedRefs,
  highlightedSemanticId,
  onHighlightMapping,
  onSelectMapping,
  revisions,
  viewedRevisionId,
  canApprove,
  approving,
  approvalHint,
  canDiscard,
  discarding,
  discardHint,
  diffText,
  diffLabel,
  canSubmitReview,
  submittingReview,
  reviewSubmitHint,
  onSubmitReview,
  agentState,
  interruptingAgent,
  onInterruptAgent,
  reviewer,
  onReviewerChange,
  onSelectRevision,
  onApproveRevision,
  onDiscardRevision,
  onToggleAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAddAnnotation,
  onCopyPrompt,
}: ReviewPanelProps) {
  const [tab, setTab] = useState("review");
  const selectedTarget =
    selectedRefs.length === 0
      ? null
      : selectedRefs.length === 1
        ? `${selectedRefs[0]?.wireframeElementId ?? selectedRefs[0]?.screenId}${
            selectedRefs[0]?.primitive
              ? ` · ${selectedRefs[0].primitive}`
              : ""
          }`
        : `${selectedRefs.length} elements`;

  return (
    <aside className="flex w-[21.5rem] shrink-0 flex-col border-l bg-muted/80">
      <header className="shrink-0 space-y-2 border-b bg-background/80 p-4">
        <SectionHeading icon={Boxes}>Artifact</SectionHeading>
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
        <AgentCard
          state={agentState}
          interrupting={interruptingAgent}
          onInterrupt={onInterruptAgent}
          canSubmitReview={canSubmitReview}
          submittingReview={submittingReview}
          reviewSubmitHint={reviewSubmitHint}
          onSubmitReview={onSubmitReview}
        />
      </header>

      <Tabs
        value={tab}
        onValueChange={setTab}
        className="flex min-h-0 flex-1 flex-col p-3"
      >
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="review">
            <MessageSquare aria-hidden />
            Review
          </TabsTrigger>
          <TabsTrigger value="revisions">
            <GitBranch aria-hidden />
            Revisions
          </TabsTrigger>
          <TabsTrigger value="mapping">
            <ListTree aria-hidden />
            Mapping
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="review"
          className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
        >
          <section className="space-y-2">
            <SectionHeading icon={MousePointer2}>Selected target</SectionHeading>
            {selectedRefs.length === 1 ? (
              <div className="space-y-1 rounded-md border bg-card p-2 text-xs shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {selectedRefs[0]?.primitive}
                  </Badge>
                  <code className="font-mono">
                    {selectedRefs[0]?.wireframeElementId}
                  </code>
                </div>
                <p className="text-muted-foreground">
                  screen {selectedRefs[0]?.screenId} ·{" "}
                  {selectedRefs[0]?.revisionId} · {selectedRefs[0]?.role}
                </p>
              </div>
            ) : selectedRefs.length > 1 ? (
              <div className="space-y-1 rounded-md border bg-card p-2 text-xs shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {selectedRefs.length} elements
                  </Badge>
                </div>
                <code className="block break-words font-mono text-[11px]">
                  {selectedRefs
                    .map((ref) => ref.wireframeElementId ?? ref.screenId)
                    .join(", ")}
                </code>
                <p className="text-muted-foreground">
                  {[...new Set(selectedRefs.map((ref) => ref.screenId))].join(
                    ", ",
                  )}{" "}
                  · {selectedRefs[0]?.revisionId}
                </p>
              </div>
            ) : (
              <p className="rounded-md border border-dashed bg-card/60 p-2 text-xs text-muted-foreground">
                Select one or more objects on the canvas to resolve their
                semantic ids.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <SectionHeading icon={MessageSquare}>Annotations</SectionHeading>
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
        </TabsContent>

        <TabsContent
          value="revisions"
          className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1"
        >
          <RevisionHistory
            revisions={revisions}
            viewedRevisionId={viewedRevisionId}
            canApprove={canApprove}
            approving={approving}
            approvalHint={approvalHint}
            canDiscard={canDiscard}
            discarding={discarding}
            discardHint={discardHint}
            diffText={diffText}
            diffLabel={diffLabel}
            reviewer={reviewer}
            onReviewerChange={onReviewerChange}
            onSelect={onSelectRevision}
            onApprove={onApproveRevision}
            onDiscard={onDiscardRevision}
          />
        </TabsContent>

        <TabsContent
          value="mapping"
          className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
        >
          <section className="space-y-2">
            <SectionHeading icon={ListTree}>Semantic id mapping</SectionHeading>
            <SemanticMappingTable
              rows={mapping}
              highlightedSemanticId={highlightedSemanticId}
              onHighlight={onHighlightMapping}
              onSelect={(semanticId) => {
                onSelectMapping(semanticId);
                setTab("review");
              }}
            />
          </section>

          <section className="space-y-2">
            <SectionHeading icon={Archive}>Persisted snapshot</SectionHeading>
            <SnapshotPreview snapshot={snapshot} />
          </section>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
