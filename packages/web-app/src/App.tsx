import { AppTopBar } from "@/components/workspace/app-top-bar";
import { BoardCanvas } from "@/components/board/board-canvas";
import { ToastViewport } from "@/components/ui/toast";
import { ReviewPanel } from "@/components/workspace/review-panel";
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

  const buildHint =
    workspace.source === "fixture"
      ? "Load an artifact revision to build it."
      : workspace.viewedDiscarded
        ? "Discarded revisions cannot be built."
        : !workspace.isCurrentRevision
          ? "Switch to the current revision to build it."
          : workspace.isCurrentUi
            ? "This revision is already the current UI; there is nothing to build."
            : !workspace.approved
              ? "Approve this revision before building."
              : workspace.agentState?.status === "working"
                ? "Wait for the agent to finish its current run before building."
                : null;

  const reviewSubmitHint =
    workspace.source === "fixture"
      ? "Load an artifact revision to submit a review."
      : workspace.viewedDiscarded
        ? "Discarded revisions cannot be submitted."
        : workspace.annotationCounts.open === 0 &&
            !workspace.hasReviewerReplies &&
            !workspace.hasApprovedSuggestions
          ? "Add or reopen a note, reply to a thread, or approve a suggestion before submitting."
          : workspace.agentState?.status === "working"
            ? "Wait for the agent to finish its current run before submitting."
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
      <AppTopBar
        canRestore={workspace.canRestore}
        annotationsVisible={workspace.annotationsVisible}
        annotateMode={workspace.annotateMode}
        onReloadRevision={workspace.reloadRevision}
        onSaveSnapshot={workspace.saveSnapshot}
        onRestoreSnapshot={workspace.restoreSnapshot}
        onToggleAnnotations={workspace.toggleAnnotations}
        onToggleAnnotate={workspace.toggleAnnotateMode}
      />
      <main className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 bg-white">
          <BoardCanvas
            initialElements={workspace.initialElements}
            revisionId={workspace.revisionId}
            highlightSemanticId={workspace.highlightedSemanticId}
            onApiReady={workspace.connectApi}
            onSelectionChange={workspace.handleSelectionChange}
            onAnnotationSelect={workspace.focusAnnotationInSidebar}
            onAnnotationBringToFront={workspace.bringAnnotationForward}
            annotateMode={workspace.annotateMode}
            onInlineAnnotation={workspace.addInlineAnnotation}
            onSceneChange={workspace.syncSceneMapping}
          />
        </div>
        <ReviewPanel
          artifactId={workspace.document.id}
          artifacts={workspace.artifacts}
          title={workspace.document.title}
          revisionId={workspace.revisionId}
          source={workspace.source}
          isCurrentRevision={workspace.isCurrentRevision}
          isCurrentUi={workspace.isCurrentUi}
          approved={workspace.approved}
          mode={workspace.mode}
          annotations={workspace.annotations}
          annotationCounts={workspace.annotationCounts}
          promptPreview={workspace.promptPreview}
          mapping={workspace.mapping}
          snapshot={workspace.snapshotPreview}
          selectedRefs={workspace.selectedRefs}
          highlightedSemanticId={workspace.highlightedSemanticId}
          focusedAnnotationId={workspace.focusedAnnotationId}
          annotationFlash={workspace.annotationFlash}
          unsubmittedAnnotationCount={workspace.unsubmittedAnnotationCount}
          onHighlightMapping={workspace.highlightMapping}
          onSelectMapping={workspace.focusSemanticElement}
          onFocusAnnotation={workspace.focusAnnotationOnBoard}
          onReplyAnnotation={workspace.replyToAnnotation}
          onApproveSuggestion={workspace.approveAgentSuggestion}
          revisions={workspace.history}
          viewedRevisionId={workspace.reviewedRevisionId}
          canApprove={workspace.canApprove}
          approving={workspace.approving}
          approvalHint={approvalHint}
          canDisapprove={workspace.canDisapprove}
          disapproving={workspace.disapproving}
          onDisapproveRevision={workspace.disapproveCurrent}
          canBuild={workspace.canBuild}
          building={workspace.building}
          buildHint={buildHint}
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
          agentCatalog={workspace.agentCatalog}
          switchingAgent={workspace.switchingAgent}
          reconnectingAgent={workspace.reconnectingAgent}
          interruptingAgent={workspace.interruptingAgent}
          onSwitchAgent={workspace.switchWorkspaceAgent}
          onSwitchModel={workspace.switchWorkspaceModel}
          onReconnectAgent={workspace.reconnectAgent}
          onInterruptAgent={workspace.interruptAgent}
          reviewer={workspace.reviewer}
          onReviewerChange={workspace.setReviewer}
          onSelectArtifact={workspace.selectArtifact}
          onToggleMode={workspace.toggleMode}
          onSelectRevision={workspace.selectRevision}
          onApproveRevision={workspace.approveCurrent}
          onBuildRevision={workspace.buildRevision}
          onDiscardRevision={workspace.discardViewedRevision}
          onToggleAnnotation={workspace.toggleAnnotationStatus}
          onUpdateAnnotation={workspace.updateAnnotationNote}
          onDeleteAnnotation={workspace.deleteAnnotationNote}
          onAddAnnotation={workspace.addAnnotationNote}
          onCopyPrompt={workspace.copyPrompt}
        />
      </main>
      <p
        data-testid="status-message"
        className="sr-only"
        role="status"
        aria-live="polite"
      >
        {workspace.status.kind === "idle" ? "" : workspace.status.message}
      </p>
      <ToastViewport
        toasts={workspace.toasts}
        onDismiss={workspace.dismissToast}
        paused={workspace.toastPaused}
        timerEpoch={workspace.toastEpoch}
      />
    </div>
  );
}
