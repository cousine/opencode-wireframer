import { AppHeader } from "@/components/workspace/app-header";
import { BoardCanvas } from "@/components/board/board-canvas";
import { ReviewPanel } from "@/components/workspace/review-panel";
import { WorkspaceToolbar } from "@/components/workspace/workspace-toolbar";
import { useWorkspaceBoard } from "@/hooks/use-workspace";

export function App() {
  const workspace = useWorkspaceBoard();

  const approvalHint =
    workspace.source === "fixture"
      ? "Load an artifact revision to approve it."
      : workspace.viewedDiscarded
        ? "This revision was discarded and cannot be approved."
        : workspace.viewedKind === "baseline"
          ? "Baseline captures are for comparison and cannot be approved."
          : !workspace.isCurrentRevision
            ? "Historical revision selected. Switch to the current revision to approve."
            : workspace.boardStatus === "pending"
              ? "The board must be rendered before this revision can be approved."
              : workspace.approved
                ? "This revision is already approved."
                : null;

  const reviewSubmitHint =
    workspace.source === "fixture"
      ? "Load an artifact revision to submit a review."
      : workspace.viewedDiscarded
        ? "Discarded revisions cannot be submitted."
        : workspace.annotationCounts.open === 0
          ? "Add or reopen a note before submitting."
          : null;

  const discardHint =
    workspace.source === "fixture"
      ? "Load an artifact revision to discard it."
      : workspace.viewedDiscarded
        ? "This revision is already discarded."
        : workspace.approved
          ? "Approved revisions cannot be discarded."
          : !workspace.canDiscard
            ? "At least one active revision must remain."
            : null;

  return (
    <div className="flex h-full flex-col bg-muted/30">
      <AppHeader />
      <WorkspaceToolbar
        locked={workspace.locked}
        canRestore={workspace.canRestore}
        onReloadRevision={workspace.reloadRevision}
        onSaveSnapshot={workspace.saveSnapshot}
        onRestoreSnapshot={workspace.restoreSnapshot}
        onToggleLock={workspace.toggleLock}
      />
      <main className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 bg-white">
          <BoardCanvas
            initialElements={workspace.initialElements}
            revisionId={workspace.revisionId}
            highlightSemanticId={workspace.highlightedSemanticId}
            onApiReady={workspace.connectApi}
            onSelectionChange={workspace.handleSelectionChange}
            onSceneChange={workspace.syncSceneMapping}
          />
        </div>
        <ReviewPanel
          status={workspace.status}
          statusVariant={workspace.statusVariant}
          artifactId={workspace.document.id}
          title={workspace.document.title}
          revisionId={workspace.revisionId}
          source={workspace.source}
          boardStatus={workspace.boardStatus}
          locked={workspace.locked}
          screens={workspace.document.screens.map((screen) => ({
            id: screen.id,
            title: screen.title,
            width: screen.viewport.width,
            height: screen.viewport.height,
            device: screen.viewport.device,
          }))}
          annotations={workspace.annotations}
          annotationCounts={workspace.annotationCounts}
          promptPreview={workspace.promptPreview}
          mapping={workspace.mapping}
          snapshot={workspace.snapshotPreview}
          selectedRefs={workspace.selectedRefs}
          highlightedSemanticId={workspace.highlightedSemanticId}
          onHighlightMapping={workspace.highlightMapping}
          onSelectMapping={workspace.focusSemanticElement}
          revisions={workspace.history}
          viewedRevisionId={workspace.reviewedRevisionId}
          canApprove={workspace.canApprove}
          approving={workspace.approving}
          approvalHint={approvalHint}
          canDiscard={workspace.canDiscard}
          discarding={workspace.discarding}
          discardHint={discardHint}
          diffText={workspace.diffText}
          diffLabel={
            workspace.diffFromKind === "baseline"
              ? "Changes vs current UI"
              : "Changes in this revision"
          }
          canSubmitReview={workspace.canSubmitReview}
          submittingReview={workspace.submittingReview}
          reviewSubmitHint={reviewSubmitHint}
          onSubmitReview={workspace.submitReview}
          agentState={workspace.agentState}
          interruptingAgent={workspace.interruptingAgent}
          onInterruptAgent={workspace.interruptAgent}
          reviewer={workspace.reviewer}
          onReviewerChange={workspace.setReviewer}
          onSelectRevision={workspace.selectRevision}
          onApproveRevision={workspace.approveCurrent}
          onDiscardRevision={workspace.discardViewedRevision}
          onToggleAnnotation={workspace.toggleAnnotationStatus}
          onUpdateAnnotation={workspace.updateAnnotationNote}
          onDeleteAnnotation={workspace.deleteAnnotationNote}
          onAddAnnotation={workspace.addAnnotationNote}
          onCopyPrompt={workspace.copyPrompt}
        />
      </main>
    </div>
  );
}
