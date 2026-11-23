import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Archive,
  Bot,
  Boxes,
  ListTree,
  Loader2,
  MessageSquare,
  MousePointer2,
} from "lucide-react";
import type { MappingTreeNode } from "@/lib/mapping-tree";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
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
import { ReviewSubmission } from "./review-submission";
import { SectionHeading } from "./section-heading";
import { SemanticMappingTable } from "./semantic-mapping-table";
import { SnapshotPreview } from "./snapshot-preview";
import { cn } from "@/lib/utils";

export interface ReviewPanelProps {
  artifactId: string;
  artifacts: ArtifactSummary[];
  title: string;
  revisionId: string;
  source: "fixture" | "artifact";
  isCurrentRevision: boolean;
  isCurrentUi: boolean;
  approved: boolean;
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
  unsubmittedAnnotationCount: number;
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
  canDisapprove: boolean;
  disapproving: boolean;
  onDisapproveRevision: () => void;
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

type SidebarGroup = "artifact" | "agent" | "review";

export const SIDEBAR_MIN_WIDTH = 300;
export const SIDEBAR_MAX_WIDTH = 560;
export const SIDEBAR_WIDTH_STORAGE_KEY = "wireframer.sidebar-width";
const SIDEBAR_DEFAULT_WIDTH = 344;

function clampSidebarWidth(value: number): number {
  return Math.min(
    SIDEBAR_MAX_WIDTH,
    Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)),
  );
}

function readSidebarWidth(): number {
  try {
    const stored = Number(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));
    return Number.isFinite(stored) && stored > 0
      ? clampSidebarWidth(stored)
      : SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

export function ReviewPanel({
  artifactId,
  artifacts,
  title,
  revisionId,
  source,
  isCurrentRevision,
  isCurrentUi,
  approved,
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
  unsubmittedAnnotationCount,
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
  canDisapprove,
  disapproving,
  onDisapproveRevision,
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
  const [group, setGroup] = useState<SidebarGroup>("review");
  const [tab, setTab] = useState("review");
  const [sidebarWidth, setSidebarWidth] = useState(readSidebarWidth);
  const sidebarWidthRef = useRef(sidebarWidth);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const reviewBadge =
    group === "review" ? 0 : Math.max(0, unsubmittedAnnotationCount);

  useEffect(() => {
    if (focusedAnnotationId) {
      setGroup("review");
      setTab("review");
    }
  }, [annotationFlash, focusedAnnotationId]);

  const updateSidebarWidth = (next: number) => {
    const clamped = clampSidebarWidth(next);
    sidebarWidthRef.current = clamped;
    setSidebarWidth(clamped);
    return clamped;
  };

  const persistSidebarWidth = (next: number) => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(next));
    } catch {
      // Preference storage is optional.
    }
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    resizeRef.current = {
      startX: event.clientX,
      startWidth: sidebarWidthRef.current,
    };
  };

  const moveResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = resizeRef.current;
    if (!drag) {
      return;
    }
    updateSidebarWidth(drag.startWidth + (drag.startX - event.clientX));
  };

  const endResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) {
      return;
    }
    resizeRef.current = null;
    if (typeof event.currentTarget.releasePointerCapture === "function") {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    persistSidebarWidth(sidebarWidthRef.current);
  };

  const resizeFromKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === "ArrowLeft") {
      next = sidebarWidthRef.current + 16;
    } else if (event.key === "ArrowRight") {
      next = sidebarWidthRef.current - 16;
    } else if (event.key === "Home") {
      next = SIDEBAR_MIN_WIDTH;
    } else if (event.key === "End") {
      next = SIDEBAR_MAX_WIDTH;
    }
    if (next === null) {
      return;
    }
    event.preventDefault();
    persistSidebarWidth(updateSidebarWidth(next));
  };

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

  const agentWorking = agentState?.status === "working";
  const selectedMappingId =
    selectedRefs.length === 1
      ? (selectedRefs[0]?.wireframeElementId ?? selectedRefs[0]?.screenId ?? null)
      : null;

  const artifactGroup = (
    <ArtifactPanel
      artifactId={artifactId}
      artifacts={artifacts}
      title={title}
      revisionId={revisionId}
      source={source}
      isCurrentRevision={isCurrentRevision}
      isCurrentUi={isCurrentUi}
      approved={approved}
      mode={mode}
      canApprove={canApprove}
      approving={approving}
      approvalHint={approvalHint}
      canDisapprove={canDisapprove}
      disapproving={disapproving}
      onDisapprove={onDisapproveRevision}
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
  );

  const agentGroup = (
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
  );

  const reviewGroup = (
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs
        value={tab}
        onValueChange={setTab}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="grid w-full shrink-0 grid-cols-2">
          <TabsTrigger value="review">
            <MessageSquare aria-hidden />
            Review
          </TabsTrigger>
          <TabsTrigger value="mapping">
            <ListTree aria-hidden />
            Elements
          </TabsTrigger>
        </TabsList>

        {tab === "review" ? (
          <div
            data-testid="pinned-review-submission"
            className="shrink-0 pt-2"
          >
            <ReviewSubmission
              canSubmit={canSubmitReview}
              submitting={submittingReview}
              hint={reviewSubmitHint}
              onSubmit={onSubmitReview}
            />
          </div>
        ) : null}

        <TabsContent
          value="review"
          forceMount
          hidden={tab !== "review"}
          className="mt-2 min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-1"
        >
          <section className="space-y-2">
            <SectionHeading
              icon={MousePointer2}
              iconClassName="text-brand-secondary"
            >
              Selected target
            </SectionHeading>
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
            <SectionHeading
              icon={MessageSquare}
              iconClassName="text-brand-secondary"
            >
              Annotations
            </SectionHeading>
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

        <TabsContent
          value="mapping"
          forceMount
          hidden={tab !== "mapping"}
          className="mt-2 min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-1"
        >
          <section className="space-y-2">
            <SectionHeading icon={ListTree} iconClassName="text-brand">
              Semantic id mapping
            </SectionHeading>
            <SemanticMappingTable
              rows={mapping}
              selectedSemanticId={selectedMappingId}
              highlightedSemanticId={highlightedSemanticId}
              onHighlight={onHighlightMapping}
              onSelect={(semanticId) => {
                onSelectMapping(semanticId);
                setTab("review");
              }}
            />
          </section>

          <section className="space-y-2">
            <SectionHeading icon={Archive} iconClassName="text-slate-500">
              Persisted snapshot
            </SectionHeading>
            <SnapshotPreview snapshot={snapshot} />
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );

  return (
    <aside
      data-testid="sidebar-panel"
      className="flex shrink-0 bg-gray-100"
      style={{ width: sidebarWidth }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={sidebarWidth}
        tabIndex={0}
        data-testid="sidebar-resize-handle"
        className="group flex w-1 shrink-0 cursor-col-resize touch-none select-none items-center justify-center bg-gray-300 outline-none transition-colors hover:bg-gray-400 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
        onPointerDown={startResize}
        onPointerMove={moveResize}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onKeyDown={resizeFromKeyboard}
      >
        <span className="pointer-events-none h-10 w-0.5 rounded-full bg-gray-400 shadow-sm" />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col p-3">
          {group === "artifact" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {artifactGroup}
            </div>
          ) : null}
          {group === "agent" ? (
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
              {agentGroup}
            </div>
          ) : null}
          <div
            hidden={group !== "review"}
            className={cn(
              "min-h-0 flex-1 flex-col",
              group === "review" ? "flex" : "hidden",
            )}
          >
            {reviewGroup}
          </div>
        </div>
      </div>

      <nav
        aria-label="Sidebar groups"
        className="flex w-[52px] shrink-0 flex-col items-center gap-2 border-l bg-gray-200 p-2"
      >
        <div className="relative">
          <Tooltip content="Agent" align="end">
            <Button
              type="button"
              size="icon"
              variant={group === "agent" ? "secondary" : "ghost"}
              className={
                group === "agent"
                  ? "border border-brand bg-brand text-primary-foreground hover:bg-brand-hover"
                  : "text-brand hover:bg-brand-primary/10"
              }
              aria-label="Agent"
              aria-pressed={group === "agent"}
              onClick={() => setGroup("agent")}
            >
              <Bot />
            </Button>
          </Tooltip>
          {agentWorking ? (
            <span
              data-testid="agent-progress"
              role="status"
              aria-label="Agent working"
              className="absolute -right-0.5 -top-0.5 flex size-3.5 items-center justify-center rounded-full bg-gray-200"
            >
              <Loader2 className="size-3 animate-spin text-primary" aria-hidden />
            </span>
          ) : null}
        </div>
        <Tooltip content="Artifact & revisions" align="end">
          <Button
            type="button"
            size="icon"
            variant={group === "artifact" ? "secondary" : "ghost"}
            className={
              group === "artifact"
                ? "border border-brand bg-brand text-primary-foreground hover:bg-brand-hover"
                : "text-brand hover:bg-brand-primary/10"
            }
            aria-label="Artifact and revisions"
            aria-pressed={group === "artifact"}
            onClick={() => setGroup("artifact")}
          >
            <Boxes />
          </Button>
        </Tooltip>
        <div className="relative">
          <Tooltip content="Review & mapping" align="end">
            <Button
              type="button"
              size="icon"
              variant={group === "review" ? "secondary" : "ghost"}
              className={
                group === "review"
                  ? "border border-brand bg-brand text-primary-foreground hover:bg-brand-hover"
                  : "text-brand hover:bg-brand-primary/10"
              }
              aria-label="Review and mapping"
              aria-pressed={group === "review"}
              onClick={() => setGroup("review")}
            >
              <MessageSquare />
            </Button>
          </Tooltip>
          {reviewBadge > 0 ? (
            <span
              data-testid="review-badge"
              className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-secondary px-1 text-[10px] font-semibold leading-none text-brand"
            >
              {reviewBadge > 9 ? "9+" : reviewBadge}
            </span>
          ) : null}
        </div>
      </nav>
    </aside>
  );
}
