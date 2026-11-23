import { useEffect, useState } from "react";
import {
  Archive,
  ListTree,
  MessageSquare,
  MousePointer2,
} from "lucide-react";
import type { MappingTreeNode } from "@/lib/mapping-tree";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Annotation } from "@wireframer/annotation-engine";
import type { SemanticRef } from "@wireframer/board-adapter";
import type {
  AgentCatalog,
  AgentState,
  ArtifactSummary,
  RevisionSummary,
} from "@wireframer/core";
import { AnnotationComposer } from "./annotation-composer";
import { AnnotationsPanel } from "./annotations-panel";
import { ArtifactPanel } from "./artifact-panel";
import { AgentCard } from "./agent-card";
import { SectionHeading } from "./section-heading";
import { SemanticMappingTable } from "./semantic-mapping-table";
import { SnapshotPreview } from "./snapshot-preview";
import { StatusLine } from "./status-line";

export interface ReviewPanelProps {
  status: { kind: "idle" | "success" | "error"; message: string };
  statusVariant: "outline" | "secondary" | "destructive";
  artifactId: string;
  artifacts: ArtifactSummary[];
  title: string;
  revisionId: string;
  source: "fixture" | "artifact";
  isCurrentRevision: boolean;
  isCurrentUi: boolean;
  mode: "edit" | "review";
  annotations: Annotation[];
  annotationCounts: { total: number; open: number; resolved: number };
  promptPreview: string;
  mapping: MappingTreeNode[];
  snapshot: string | null;
  selectedRefs: SemanticRef[];
  highlightedSemanticId: string | null;
  focusedAnnotationId: string | null;
  annotationFlash: number;
  onHighlightMapping: (semanticId: string | null) => void;
  onSelectMapping: (semanticId: string) => void;
  onFocusAnnotation: (annotationId: string) => void;
  onReplyAnnotation: (annotationId: string, body: string) => void;
  onApproveSuggestion: (
    annotationId: string,
    selectedOption?: string,
  ) => void;
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  canBuild: boolean;
  building: boolean;
  buildHint: string | null;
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
  agentCatalog: AgentCatalog | null;
  switchingAgent: boolean;
  reconnectingAgent: boolean;
  interruptingAgent: boolean;
  onSwitchAgent: (agent: string) => void;
  onSwitchModel: (model: string) => void;
  onReconnectAgent: () => void;
  onInterruptAgent: () => void;
  reviewer: string;
  onReviewerChange: (value: string) => void;
  onSelectArtifact: (artifactId: string) => void;
  onToggleMode: () => void;
  onSelectRevision: (revisionId: string) => void;
  onApproveRevision: () => void;
  onBuildRevision: () => void;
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
  artifacts,
  title,
  revisionId,
  source,
  isCurrentRevision,
  isCurrentUi,
  mode,
  annotations,
  annotationCounts,
  promptPreview,
  mapping,
  snapshot,
  selectedRefs,
  highlightedSemanticId,
  focusedAnnotationId,
  annotationFlash,
  onHighlightMapping,
  onSelectMapping,
  onFocusAnnotation,
  onReplyAnnotation,
  onApproveSuggestion,
  revisions,
  viewedRevisionId,
  canApprove,
  approving,
  approvalHint,
  canBuild,
  building,
  buildHint,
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
  agentCatalog,
  switchingAgent,
  reconnectingAgent,
  interruptingAgent,
  onSwitchAgent,
  onSwitchModel,
  onReconnectAgent,
  onInterruptAgent,
  reviewer,
  onReviewerChange,
  onSelectArtifact,
  onToggleMode,
  onSelectRevision,
  onApproveRevision,
  onBuildRevision,
  onDiscardRevision,
  onToggleAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAddAnnotation,
  onCopyPrompt,
}: ReviewPanelProps) {
  const [tab, setTab] = useState("review");

  useEffect(() => {
    if (focusedAnnotationId) {
      setTab("review");
    }
  }, [annotationFlash, focusedAnnotationId]);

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
    <aside className="flex w-[21.5rem] shrink-0 flex-col gap-2 overflow-y-auto border-l bg-muted/80 p-3">
      <ArtifactPanel
        artifactId={artifactId}
        artifacts={artifacts}
        title={title}
        revisionId={revisionId}
        source={source}
        isCurrentRevision={isCurrentRevision}
        isCurrentUi={isCurrentUi}
        mode={mode}
        canApprove={canApprove}
        approving={approving}
        approvalHint={approvalHint}
        canBuild={canBuild}
        building={building}
        buildHint={buildHint}
        reviewer={reviewer}
        onReviewerChange={onReviewerChange}
        onSelectArtifact={onSelectArtifact}
        onToggleMode={onToggleMode}
        onApprove={onApproveRevision}
        onBuild={onBuildRevision}
        revisions={revisions}
        viewedRevisionId={viewedRevisionId}
        canDiscard={canDiscard}
        discarding={discarding}
        discardHint={discardHint}
        diffText={diffText}
        diffLabel={diffLabel}
        onSelectRevision={onSelectRevision}
        onDiscardRevision={onDiscardRevision}
      />

      <AgentCard
        state={agentState}
        catalog={agentCatalog}
        switching={switchingAgent}
        reconnecting={reconnectingAgent}
        onSwitchAgent={onSwitchAgent}
        onSwitchModel={onSwitchModel}
        onReconnect={onReconnectAgent}
        interrupting={interruptingAgent}
        onInterrupt={onInterruptAgent}
        canSubmitReview={canSubmitReview}
        submittingReview={submittingReview}
        reviewSubmitHint={reviewSubmitHint}
        onSubmitReview={onSubmitReview}
      />

      <Tabs value={tab} onValueChange={setTab} className="flex flex-col">
        <TabsList className="grid w-full shrink-0 grid-cols-2">
          <TabsTrigger value="review">
            <MessageSquare aria-hidden />
            Review
          </TabsTrigger>
          <TabsTrigger value="mapping">
            <ListTree aria-hidden />
            Mapping
          </TabsTrigger>
        </TabsList>

        <TabsContent value="review" className="mt-2 space-y-4">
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
              focusedAnnotationId={focusedAnnotationId}
              flashNonce={annotationFlash}
              reviewer={reviewer}
              onReply={onReplyAnnotation}
              onApproveSuggestion={onApproveSuggestion}
              onToggleStatus={onToggleAnnotation}
              onUpdateBody={onUpdateAnnotation}
              onDelete={onDeleteAnnotation}
              onFocusAnnotation={onFocusAnnotation}
              onCopyPrompt={onCopyPrompt}
            />
          </section>
        </TabsContent>

        <TabsContent value="mapping" className="mt-2 space-y-4">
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

      <StatusLine status={status} variant={statusVariant} />
    </aside>
  );
}
