import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  addAnnotation,
  addReply,
  agentFeedback,
  approveSuggestion,
  annotationStats,
  formatAnnotationsForPrompt,
  hasApprovedSuggestion,
  hasReviewerReply,
  removeAnnotation,
  reopenAnnotation,
  resolveAnnotation,
  updateAnnotationBody,
  updateAnnotationRects,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";
import {
  createSettingsApiKeysDocument,
  type SemanticObjectMapping,
  type WireframeDocument,
} from "@wireframer/shared";
import {
  extractAnnotationsWithGeometry,
  findBySemanticId,
  getAnnotationRef,
  getSemanticRef,
  indexBySemanticId,
  isAnnotationElement,
  renderWireframeDocument,
  replaceBoardAnnotations,
  restoreBoard,
  serializeBoard,
  type SemanticRef,
} from "@wireframer/board-adapter";
import { bringAnnotationToFront } from "@/lib/annotation-focus";
import type { InlineAnnotationInput } from "@/lib/annotation-tool";
import {
  TOAST_DURATION_MS,
  TOAST_EXIT_MS,
  type ToastMessage,
} from "@/lib/toast";
import { selectionArea, selectionBounds } from "@/lib/selection";
import {
  approveRevision as approveArtifactRevision,
  buildApprovedRevision,
  disapproveRevision as disapproveArtifactRevision,
  discardRevision as discardArtifactRevision,
  disconnectWorkspace,
  heartbeatWorkspace,
  interruptAgentSession,
  listArtifacts,
  loadAgentCatalog,
  loadAgentState,
  listRevisions,
  loadArtifact,
  loadArtifactState,
  loadRevision,
  loadRevisionDiff,
  reconnectAgentSession,
  saveArtifactAnnotations,
  saveArtifactBoard,
  submitReviewForRevision,
  switchAgent as switchAgentSession,
  switchModel as switchModelSession,
} from "@/lib/artifacts-api";
import type {
  AgentCatalog,
  AgentState,
  ArtifactPayload,
  ArtifactSummary,
  RevisionSummary,
} from "@wireframer/core";
import { createSeededAnnotations } from "./seed-annotations";
import {
  buildMappingTree,
  buildSemanticParentLookup,
  type MappingTreeNode,
  type WorkspaceMappingRow,
} from "@/lib/mapping-tree";

export const SNAPSHOT_STORAGE_KEY = "wireframer.workspace.snapshot";
export const WORKSPACE_REVISION_ID = "rev-001";
export const REVIEWER_STORAGE_KEY = "wireframer.reviewer";
export const SELECTED_ARTIFACT_STORAGE_KEY = "wireframer.selected-artifact";
const AUTOSAVE_DELAY_MS = 800;

export interface StatusMessage {
  kind: "idle" | "success" | "error";
  message: string;
}

function toMappingRows(
  elements: readonly OrderedExcalidrawElement[],
  parents: Map<string, string | null>,
): WorkspaceMappingRow[] {
  const rows: WorkspaceMappingRow[] = [];

  for (const [semanticId, objects] of indexBySemanticId(elements)) {
    const first = objects[0];
    const ref = first ? getSemanticRef(first) : undefined;
    rows.push({
      semanticId,
      screenId: ref?.screenId ?? "",
      primitive: ref?.primitive ?? "unknown",
      objectCount: objects.length,
      types: [...new Set(objects.map((object) => object.type))].sort(),
      parentId: parents.get(semanticId) ?? null,
    });
  }

  return rows;
}

function mappingSignature(rows: WorkspaceMappingRow[]): string {
  return rows.map((row) => `${row.semanticId}:${row.objectCount}`).join("|");
}

function hasStoredSnapshot(): boolean {
  try {
    return localStorage.getItem(SNAPSHOT_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Board state for the review workspace.
 *
 * When the artifact API is available the workspace loads the requested
 * revision, renders and attaches its board, and persists review changes. It
 * falls back to the reference fixture without a bridge.
 */
export function useWorkspaceBoard() {
  const fixture = useMemo(() => createSettingsApiKeysDocument(), []);
  const [document, setDocument] = useState<WireframeDocument>(fixture);
  const [remote, setRemote] = useState<ArtifactPayload | null>(null);
  const [loadedElements, setLoadedElements] =
    useState<OrderedExcalidrawElement[] | null>(null);
  const [annotationDocument, setAnnotationDocument] =
    useState<AnnotationDocument>(() => createSeededAnnotations(fixture.id));
  const [history, setHistory] = useState<RevisionSummary[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactSummary[]>([]);
  const [diffText, setDiffText] = useState<string | null>(null);
  const [diffFromKind, setDiffFromKind] = useState<
    "baseline" | "proposal" | null
  >(null);
  const [approving, setApproving] = useState(false);
  const [disapproving, setDisapproving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [agentState, setAgentState] = useState<AgentState | null>(null);
  const [agentCatalog, setAgentCatalog] = useState<AgentCatalog | null>(null);
  const [interruptingAgent, setInterruptingAgent] = useState(false);
  const [reconnectingAgent, setReconnectingAgent] = useState(false);
  const [switchingAgent, setSwitchingAgent] = useState(false);
  const [building, setBuilding] = useState(false);
  const [reviewer, setReviewerState] = useState(() => {
    try {
      return localStorage.getItem(REVIEWER_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });

  const reviewerRef = useRef(reviewer);

  const setReviewer = useCallback((value: string) => {
    reviewerRef.current = value;
    setReviewerState(value);
    try {
      localStorage.setItem(REVIEWER_STORAGE_KEY, value);
    } catch {
      // Preference storage is optional.
    }
  }, []);

  const revisionId = remote?.revision.id ?? WORKSPACE_REVISION_ID;
  const rendered = useMemo(
    () =>
      renderWireframeDocument({
        document,
        artifactId: document.id,
        revisionId,
      }),
    [document, revisionId],
  );
  const baseElements = useMemo(
    () =>
      (loadedElements ?? rendered.elements).filter(
        (element) => getAnnotationRef(element) === undefined,
      ),
    [loadedElements, rendered.elements],
  );
  const [annotationsVisible, setAnnotationsVisible] = useState(true);
  const annotationsVisibleRef = useRef(true);
  const [annotateMode, setAnnotateMode] = useState(false);
  const annotateModeRef = useRef(false);
  const boardElements = useMemo(
    () =>
      annotationsVisible
        ? replaceBoardAnnotations(
            baseElements,
            annotationDocument.annotations,
          )
        : baseElements,
    [annotationsVisible, baseElements, annotationDocument.annotations],
  );

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [status, setStatus] = useState<StatusMessage>({
    kind: "idle",
    message: `Rendered ${rendered.mapping.entries.length} semantic objects for ${fixture.id} at ${WORKSPACE_REVISION_ID}.`,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pageFocused, setPageFocused] = useState(() => {
    if (typeof globalThis.document === "undefined") {
      return false;
    }
    return (
      globalThis.document.hasFocus() &&
      globalThis.document.visibilityState === "visible"
    );
  });
  const [toastEpoch, setToastEpoch] = useState(0);
  const autoDismissTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const removalTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const toastCounterRef = useRef(0);

  const pushToast = useCallback(
    (kind: "success" | "error" | "info", message: string) => {
      const id = `toast-${Date.now()}-${toastCounterRef.current++}`;
      setToasts((current) => [...current.slice(-4), { id, kind, message }]);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    const autoTimer = autoDismissTimersRef.current.get(id);
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoDismissTimersRef.current.delete(id);
    }
    if (removalTimersRef.current.has(id)) {
      return;
    }
    setToasts((current) =>
      current.map((toast) =>
        toast.id === id ? { ...toast, closing: true } : toast,
      ),
    );
    removalTimersRef.current.set(
      id,
      setTimeout(() => {
        removalTimersRef.current.delete(id);
        setToasts((current) =>
          current.filter((toast) => toast.id !== id),
        );
      }, TOAST_EXIT_MS),
    );
  }, []);

  const notify = useCallback(
    (next: StatusMessage) => {
      pushToast(
        next.kind === "error"
          ? "error"
          : next.kind === "success"
            ? "success"
            : "info",
        next.message,
      );
    },
    [pushToast],
  );
  const announce = useCallback(
    (next: StatusMessage) => {
      setStatus(next);
      notify(next);
    },
    [notify],
  );
  const [locked, setLocked] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);
  const parentLookup = useMemo(
    () => buildSemanticParentLookup(document),
    [document],
  );
  const [mapping, setMapping] = useState<MappingTreeNode[]>(() =>
    buildMappingTree(toMappingRows(rendered.elements, parentLookup)),
  );
  const [selectedRefs, setSelectedRefs] = useState<SemanticRef[]>([]);
  const [highlightedSemanticId, setHighlightedSemanticId] = useState<
    string | null
  >(null);
  const [focusedAnnotationId, setFocusedAnnotationId] = useState<string | null>(
    null,
  );
  const [annotationFlash, setAnnotationFlash] = useState(0);
  const selectedRef = selectedRefs[0] ?? null;
  const [canRestore, setCanRestore] = useState(hasStoredSnapshot);
  const signatureRef = useRef(
    mappingSignature(toMappingRows(rendered.elements, parentLookup)),
  );
  const mountedRemoteRef = useRef<string | null>(null);
  const attachAttemptRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestSceneRef = useRef<readonly OrderedExcalidrawElement[] | null>(null);
  const lastRevisionKeyRef = useRef("");
  const lastAnnotationsVersionRef = useRef<string | null>(null);
  const latestRef = useRef<{
    api: ExcalidrawImperativeAPI | null;
    remote: ArtifactPayload | null;
    annotations: AnnotationDocument;
    mapping: SemanticObjectMapping;
  }>({
    api: null,
    remote: null,
    annotations: annotationDocument,
    mapping: rendered.mapping,
  });
  latestRef.current = {
    api,
    remote,
    annotations: annotationDocument,
    mapping: rendered.mapping,
  };

  const annotations = useMemo(
    () =>
      [...annotationDocument.annotations].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    [annotationDocument.annotations],
  );
  const annotationCounts = useMemo(
    () => annotationStats(annotationDocument, { source: "reviewer" }),
    [annotationDocument],
  );
  const feedbackAnnotations = useMemo(
    () => agentFeedback(annotationDocument),
    [annotationDocument],
  );
  const feedbackCounts = useMemo(
    () => annotationStats(annotationDocument, { source: "agent" }),
    [annotationDocument],
  );
  const hasReviewerReplies = useMemo(
    () =>
      annotationDocument.annotations.some((annotation) =>
        hasReviewerReply(annotation),
      ),
    [annotationDocument],
  );
  const hasApprovedSuggestions = useMemo(
    () =>
      annotationDocument.annotations.some((annotation) =>
        hasApprovedSuggestion(annotation),
      ),
    [annotationDocument],
  );
  const promptPreview = useMemo(
    () => formatAnnotationsForPrompt(annotationDocument, { document }),
    [annotationDocument, document],
  );

  const lastReviewSubmittedAt = useMemo(() => {
    if (!remote) {
      return null;
    }
    return (remote.manifest.reviewSubmissions ?? [])
      .filter((submission) => submission.revisionId === remote.revision.id)
      .reduce<string | null>(
        (latest, submission) =>
          !latest || submission.submittedAt > latest
            ? submission.submittedAt
            : latest,
        null,
      );
  }, [remote]);

  const unsubmittedAnnotationCount = useMemo(() => {
    return annotationDocument.annotations.filter((annotation) => {
      if (annotation.status === "open") {
        if (!lastReviewSubmittedAt) {
          return true;
        }
        return (
          annotation.createdAt > lastReviewSubmittedAt ||
          (annotation.updatedAt ?? "") > lastReviewSubmittedAt
        );
      }
      if (
        (annotation.replies ?? []).some(
          (reply) =>
            (reply.source ?? "reviewer") === "reviewer" &&
            (!lastReviewSubmittedAt ||
              reply.createdAt > lastReviewSubmittedAt),
        )
      ) {
        return true;
      }
      return (
        annotation.suggestion?.approved === true &&
        (!lastReviewSubmittedAt ||
          (annotation.suggestion.approvedAt ?? "") > lastReviewSubmittedAt)
      );
    }).length;
  }, [annotationDocument.annotations, lastReviewSubmittedAt]);

  const reviewedRevisionId = remote?.revision.id ?? null;
  const isCurrentRevision = remote
    ? remote.revision.id === remote.manifest.currentRevision
    : false;
  const approved = remote
    ? remote.manifest.approvals.some(
        (approval) => approval.revisionId === remote.revision.id,
      )
    : false;
  const viewedDiscarded = remote?.revision.discarded === true;
  const isCurrentUi = remote
    ? remote.manifest.currentUi?.revisionId === remote.revision.id
    : false;
  const canApprove =
    !!remote &&
    isCurrentRevision &&
    remote.revision.boardStatus === "attached" &&
    remote.revision.kind === "proposal" &&
    !viewedDiscarded &&
    !approved &&
    !approving;
  const canDisapprove =
    !!remote &&
    isCurrentRevision &&
    remote.revision.boardStatus === "attached" &&
    remote.revision.kind === "proposal" &&
    !viewedDiscarded &&
    approved &&
    !isCurrentUi &&
    !disapproving;
  const canBuild =
    !!remote &&
    isCurrentRevision &&
    approved &&
    !isCurrentUi &&
    !viewedDiscarded &&
    agentState?.status !== "working" &&
    !building;
  const activeRevisionCount = history.filter(
    (revision) => !revision.discarded,
  ).length;
  const canDiscard =
    !!remote &&
    !viewedDiscarded &&
    !approved &&
    activeRevisionCount > 1;
  const canSubmitReview =
    !!remote &&
    (annotationCounts.open > 0 ||
      hasReviewerReplies ||
      hasApprovedSuggestions) &&
    agentState?.status !== "working" &&
    !submittingReview;

  const persistAnnotations = useCallback(
    async (next: AnnotationDocument, target: ArtifactPayload | null) => {
      if (!target) {
        return;
      }
      try {
        await saveArtifactAnnotations(
          target.manifest.artifactId,
          target.revision.id,
          next,
        );
      } catch (error) {
        notify({
          kind: "error",
          message: `Saving annotations failed: ${errorMessage(error)}`,
        });
      }
    },
    [],
  );

  const applyAnnotations = useCallback(
    (next: AnnotationDocument, message: string) => {
      setAnnotationDocument(next);
      latestRef.current.annotations = next;
      const currentApi = latestRef.current.api;
      if (currentApi) {
        const base = currentApi
          .getSceneElements()
          .filter((element) => getAnnotationRef(element) === undefined);
        currentApi.updateScene({
          elements: annotationsVisibleRef.current
            ? replaceBoardAnnotations(base, next.annotations)
            : base,
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
      }
      void persistAnnotations(next, latestRef.current.remote);
      announce({ kind: "success", message });
    },
    [persistAnnotations],
  );

  const refreshHistory = useCallback(async (artifactId: string) => {
    try {
      setHistory(await listRevisions(artifactId));
    } catch {
      setHistory([]);
    }
  }, []);

  const refreshDiff = useCallback(
    async (artifactId: string, revision: string) => {
      try {
        const diff = await loadRevisionDiff(artifactId, revision);
        setDiffText(diff.text);
        setDiffFromKind(diff.fromKind);
      } catch {
        setDiffText(null);
        setDiffFromKind(null);
      }
    },
    [],
  );

  const applyPayload = useCallback((payload: ArtifactPayload) => {
    mountedRemoteRef.current = null;
    attachAttemptRef.current = null;
    try {
      localStorage.setItem(
        SELECTED_ARTIFACT_STORAGE_KEY,
        payload.manifest.artifactId,
      );
      const url = new URL(window.location.href);
      if (url.searchParams.get("artifact") !== payload.manifest.artifactId) {
        url.searchParams.set("artifact", payload.manifest.artifactId);
        window.history.replaceState({}, "", url);
      }
    } catch {
      // Preference storage and URL updates are best-effort.
    }
    setRemote(payload);
    setDocument(payload.document);
    setAnnotationDocument(payload.annotations);
    setDiffText(null);
    setDiffFromKind(null);
    const annotationsVersion = payload.manifest.revisions.reduce(
      (latest, revision) =>
        revision.annotationsUpdatedAt &&
        revision.annotationsUpdatedAt > latest
          ? revision.annotationsUpdatedAt
          : latest,
      "",
    );
    lastRevisionKeyRef.current = `${payload.manifest.currentRevision}:${payload.manifest.revisions.length}:${payload.manifest.currentUi?.revisionId ?? ""}`;
    lastAnnotationsVersionRef.current = annotationsVersion || null;

    if (payload.board) {
      const restored = restoreBoard(payload.board);
      setLoadedElements(restored.elements);
      const rows = toMappingRows(restored.elements, parentLookup);
      setMapping(buildMappingTree(rows));
      signatureRef.current = mappingSignature(rows);
    } else {
      setLoadedElements(null);
    }
  }, []);

  const pollInFlightRef = useRef(false);

  const pollForUpdates = useCallback(async () => {
    if (
      typeof globalThis.document !== "undefined" &&
      globalThis.document.visibilityState === "hidden"
    ) {
      return;
    }
    if (pollInFlightRef.current) {
      return;
    }
    pollInFlightRef.current = true;

    try {
      const current = latestRef.current.remote;
      if (!current) {
        const available = await listArtifacts();
        setArtifacts(available);
        const first = available[0];
        if (!first) {
          return;
        }
        const payload = await loadArtifact(first.artifactId);
        applyPayload(payload);
        void refreshHistory(first.artifactId);
        void refreshDiff(first.artifactId, payload.revision.id);
        notify({
          kind: "success",
          message: `New artifact ${first.artifactId} ${payload.revision.id} loaded automatically.`,
        });
        return;
      }

      const state = await loadArtifactState(current.manifest.artifactId);
      const revisionKey = `${state.currentRevision}:${state.revisionCount}:${state.currentUiRevision ?? ""}`;
      const annotationsVersion = state.annotationsVersion ?? null;
      const revisionChanged =
        revisionKey !== lastRevisionKeyRef.current;
      const annotationsChanged =
        annotationsVersion !== lastAnnotationsVersionRef.current;
      if (!revisionChanged && !annotationsChanged) {
        return;
      }

      const followingCurrent =
        current.revision.id === current.manifest.currentRevision;

      if (!revisionChanged && annotationsChanged) {
        const payload = followingCurrent
          ? await loadArtifact(current.manifest.artifactId)
          : await loadRevision(
              current.manifest.artifactId,
              current.revision.id,
            );
        applyPayload(payload);
        await refreshHistory(current.manifest.artifactId);
        notify({
          kind: "success",
          message: `Annotations for ${payload.revision.id} updated automatically.`,
        });
        return;
      }

      lastRevisionKeyRef.current = revisionKey;
      lastAnnotationsVersionRef.current = annotationsVersion;

      if (!followingCurrent) {
        // The reviewer is inspecting an older revision. Keep it on screen and
        // only refresh the history so the new revision is selectable.
        await refreshHistory(current.manifest.artifactId);
        notify({
          kind: "success",
          message: `New revision ${state.currentRevision} is available. Switch to it when you are ready.`,
        });
        return;
      }

      const payload = await loadArtifact(current.manifest.artifactId);
      applyPayload(payload);
      await refreshHistory(current.manifest.artifactId);
      void refreshDiff(current.manifest.artifactId, payload.revision.id);
      notify({
        kind: "success",
        message: `New revision ${payload.revision.id} loaded automatically.`,
      });
    } catch {
      // The artifact API may be temporarily unavailable; retry next tick.
    } finally {
      pollInFlightRef.current = false;
    }
  }, [applyPayload, refreshDiff, refreshHistory]);


  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const available = await listArtifacts();
        if (!cancelled) {
          setArtifacts(available);
        }
        const requested = new URLSearchParams(window.location.search).get(
          "artifact",
        );
        let saved: string | null = null;
        try {
          saved = localStorage.getItem(SELECTED_ARTIFACT_STORAGE_KEY);
        } catch {
          saved = null;
        }
        const target = requested
          ? available.find((artifact) => artifact.artifactId === requested) ??
            available[0]
          : saved
            ? available.find((artifact) => artifact.artifactId === saved) ??
              available[0]
            : available[0];
        if (cancelled || !target) {
          return;
        }
        const payload = await loadArtifact(target.artifactId);
        if (cancelled) {
          return;
        }
        applyPayload(payload);
        setStatus({
          kind: "success",
          message: `Loaded ${payload.manifest.artifactId} ${payload.revision.id} from the artifact store (board ${payload.revision.boardStatus}).`,
        });
        void refreshHistory(payload.manifest.artifactId);
        void refreshDiff(payload.manifest.artifactId, payload.revision.id);
      } catch {
        // No artifact API or no artifacts: keep working on the fixture.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyPayload, refreshDiff, refreshHistory]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const updateFocus = () => {
      setPageFocused(
        globalThis.document.hasFocus() &&
          globalThis.document.visibilityState === "visible",
      );
    };
    updateFocus();
    window.addEventListener("focus", updateFocus);
    window.addEventListener("blur", updateFocus);
    globalThis.document.addEventListener("visibilitychange", updateFocus);
    return () => {
      window.removeEventListener("focus", updateFocus);
      window.removeEventListener("blur", updateFocus);
      globalThis.document.removeEventListener(
        "visibilitychange",
        updateFocus,
      );
    };
  }, []);

  const previousFocusedRef = useRef(pageFocused);
  useEffect(() => {
    if (pageFocused && !previousFocusedRef.current) {
      setToastEpoch((value) => value + 1);
    }
    previousFocusedRef.current = pageFocused;
  }, [pageFocused]);

  useEffect(() => {
    const timers = autoDismissTimersRef.current;
    if (!pageFocused) {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      return;
    }

    for (const toast of toasts) {
      if (toast.closing) {
        continue;
      }
      if (!timers.has(toast.id)) {
        timers.set(
          toast.id,
          setTimeout(() => {
            timers.delete(toast.id);
            dismissToast(toast.id);
          }, TOAST_DURATION_MS),
        );
      }
    }
    for (const [id, timer] of timers) {
      if (!toasts.some((toast) => toast.id === id && !toast.closing)) {
        clearTimeout(timer);
        timers.delete(id);
      }
    }
  }, [dismissToast, pageFocused, toasts]);

  useEffect(() => {
    return () => {
      for (const timer of autoDismissTimersRef.current.values()) {
        clearTimeout(timer);
      }
      autoDismissTimersRef.current.clear();
      for (const timer of removalTimersRef.current.values()) {
        clearTimeout(timer);
      }
      removalTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ping = () => {
      if (!cancelled) {
        void heartbeatWorkspace().catch(() => {});
      }
    };
    ping();
    const timer = setInterval(ping, 5000);
    const onFocus = () => ping();
    const onVisibility = () => ping();
    const onPageHide = () => {
      void disconnectWorkspace();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    globalThis.document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      globalThis.document.removeEventListener(
        "visibilitychange",
        onVisibility,
      );
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      void pollForUpdates();
    }, 3000);
    return () => clearInterval(timer);
  }, [pollForUpdates]);

  useEffect(() => {
    if (!remote) {
      setAgentState(null);
      return;
    }
    let cancelled = false;
    const artifactId = remote.manifest.artifactId;
    const revisionId = remote.revision.id;

    const refresh = () => {
      void loadAgentState(artifactId, revisionId)
        .then((state) => {
          if (!cancelled) {
            setAgentState(state);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setAgentState(null);
          }
        });
    };

    refresh();
    const timer = setInterval(() => {
      if (
        typeof globalThis.document !== "undefined" &&
        globalThis.document.visibilityState !== "hidden"
      ) {
        refresh();
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [remote]);

  useEffect(() => {
    if (!remote) {
      setAgentCatalog(null);
      return;
    }
    let cancelled = false;
    void loadAgentCatalog(remote.manifest.artifactId, remote.revision.id)
      .then((catalog) => {
        if (!cancelled) {
          setAgentCatalog(catalog);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAgentCatalog(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [remote]);

  const autosave = useCallback(() => {
    const current = latestRef.current;
    const target = current.remote;
    const currentApi = current.api;
    if (!target || !currentApi) {
      return;
    }
    if (target.revision.id !== target.manifest.currentRevision) {
      return;
    }
    if (target.revision.boardStatus !== "attached") {
      return;
    }

    const elements = latestSceneRef.current;
    if (!elements) {
      return;
    }

    const moved = extractAnnotationsWithGeometry(elements);
    const rects = new Map(moved.map((annotation) => [annotation.id, annotation.rect]));
    const nextAnnotations = updateAnnotationRects(current.annotations, rects);
    if (nextAnnotations !== current.annotations) {
      setAnnotationDocument(nextAnnotations);
      latestRef.current.annotations = nextAnnotations;
      void persistAnnotations(nextAnnotations, target);
    }

    try {
      const board = serializeBoard({
        elements,
        artifactId: target.manifest.artifactId,
        revisionId: target.revision.id,
      });
      void saveArtifactBoard(
        target.manifest.artifactId,
        target.revision.id,
        board,
        current.mapping,
      ).catch((error: unknown) => {
        notify({
          kind: "error",
          message: `Autosave failed: ${errorMessage(error)}`,
        });
      });
    } catch (error) {
      notify({
        kind: "error",
        message: `Autosave failed: ${errorMessage(error)}`,
      });
    }
  }, [persistAnnotations]);

  const connectApi = useCallback((next: ExcalidrawImperativeAPI) => {
    // The scene may still be empty here: Excalidraw applies `initialData`
    // after handing over the API. The board reports its real content through
    // `syncSceneMapping` once it has committed the initial elements.
    setApi(next);
  }, []);

  const syncSceneMapping = useCallback(
    (elements: readonly OrderedExcalidrawElement[]) => {
      latestSceneRef.current = elements;
      const rows = toMappingRows(elements, parentLookup);
      const signature = mappingSignature(rows);
      if (signature !== signatureRef.current) {
        signatureRef.current = signature;
        setMapping(buildMappingTree(rows));
      }

      if (!latestRef.current.remote) {
        return;
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        autosave();
      }, AUTOSAVE_DELAY_MS);
    },
    [autosave],
  );

  // Replace the fixture scene once an artifact revision arrives.
  useEffect(() => {
    if (!api || !remote) {
      return;
    }
    const key = `${remote.manifest.artifactId}:${remote.revision.id}`;
    if (mountedRemoteRef.current === key) {
      return;
    }
    mountedRemoteRef.current = key;
    api.updateScene({
      elements: boardElements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    const rows = toMappingRows(boardElements, parentLookup);
    setMapping(buildMappingTree(rows));
    signatureRef.current = mappingSignature(rows);
  }, [api, parentLookup, remote, boardElements]);

  // A revision generated by the agent has no board until the browser renders
  // it. Attach once per current revision so approval becomes possible.
  useEffect(() => {
    if (!api || !remote || remote.revision.boardStatus !== "pending") {
      return;
    }
    if (remote.revision.id !== remote.manifest.currentRevision) {
      return;
    }
    const key = `${remote.manifest.artifactId}:${remote.revision.id}`;
    if (attachAttemptRef.current === key) {
      return;
    }
    attachAttemptRef.current = key;

    void (async () => {
      try {
        const board = serializeBoard({
          elements: boardElements,
          artifactId: remote.manifest.artifactId,
          revisionId: remote.revision.id,
        });
        await saveArtifactBoard(
          remote.manifest.artifactId,
          remote.revision.id,
          board,
          rendered.mapping,
        );
        setRemote((current) =>
          current
            ? {
                ...current,
                revision: { ...current.revision, boardStatus: "attached" },
              }
            : current,
        );
        notify({
          kind: "success",
          message: `Rendered and attached the board for ${remote.revision.id}. Approval is now possible.`,
        });
        void refreshHistory(remote.manifest.artifactId);
      } catch (error) {
        notify({
          kind: "error",
          message: `Attaching the board failed: ${errorMessage(error)}`,
        });
      }
    })();
  }, [api, remote, boardElements, rendered.mapping, refreshHistory]);

  const reloadRevision = useCallback(() => {
    if (!api) {
      return;
    }
    setLocked(false);
    setSelectedRefs([]);

    if (remote) {
      void (async () => {
        try {
          const payload = await loadArtifact(remote.manifest.artifactId);
          applyPayload(payload);
          void refreshHistory(payload.manifest.artifactId);
          void refreshDiff(payload.manifest.artifactId, payload.revision.id);
          announce({
            kind: "success",
            message: `Reloaded ${payload.manifest.artifactId} ${payload.revision.id} from the artifact store.`,
          });
        } catch (error) {
          notify({
            kind: "error",
            message: `Reload failed: ${errorMessage(error)}`,
          });
        }
      })();
      return;
    }

    const elements = replaceBoardAnnotations(
      rendered.elements,
      annotationDocument.annotations,
    );
    api.updateScene({
      elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setLoadedElements(null);
    setMapping(
      buildMappingTree(
        toMappingRows(rendered.elements, parentLookup),
      ),
    );
    announce({
      kind: "success",
      message: `Reloaded ${document.id} ${WORKSPACE_REVISION_ID}: ${elements.length} board objects.`,
    });
  }, [
    api,
    applyPayload,
    annotationDocument.annotations,
    document.id,
    remote,
    refreshDiff,
    refreshHistory,
    rendered.elements,
    parentLookup,
  ]);

  const selectRevision = useCallback(
    (targetRevisionId: string) => {
      if (!remote) {
        return;
      }
      if (targetRevisionId === remote.revision.id) {
        return;
      }
      const artifactId = remote.manifest.artifactId;
      void (async () => {
        try {
          const payload = await loadRevision(artifactId, targetRevisionId);
          applyPayload(payload);
          void refreshDiff(artifactId, targetRevisionId);
          announce({
            kind: "success",
            message: `Viewing ${targetRevisionId}${
              payload.revision.id === payload.manifest.currentRevision
                ? " (current)"
                : " (historical)"
            } · board ${payload.revision.boardStatus}.`,
          });
        } catch (error) {
          notify({
            kind: "error",
            message: `Loading revision failed: ${errorMessage(error)}`,
          });
        }
      })();
    },
    [applyPayload, refreshDiff, remote],
  );

  const selectArtifact = useCallback(
    (targetArtifactId: string) => {
      if (!targetArtifactId) {
        return;
      }
      if (remote?.manifest.artifactId === targetArtifactId) {
        return;
      }

      void (async () => {
        try {
          const payload = await loadArtifact(targetArtifactId);
          applyPayload(payload);
          const url = new URL(window.location.href);
          url.searchParams.set("artifact", targetArtifactId);
          window.history.replaceState({}, "", url);
          void refreshHistory(targetArtifactId);
          void refreshDiff(targetArtifactId, payload.revision.id);
          try {
            setArtifacts(await listArtifacts());
          } catch {
            // Keep the current selector list when the refresh fails.
          }
          announce({
            kind: "success",
            message: `Switched to ${targetArtifactId} ${payload.revision.id} · board ${payload.revision.boardStatus}.`,
          });
        } catch (error) {
          notify({
            kind: "error",
            message: `Loading artifact failed: ${errorMessage(error)}`,
          });
        }
      })();
    },
    [applyPayload, refreshDiff, refreshHistory, remote],
  );

  const approveCurrent = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    setApproving(true);
    const artifactId = current.manifest.artifactId;
    const targetRevisionId = current.revision.id;

    void (async () => {
      try {
        const approvedBy = reviewerRef.current.trim();
        await approveArtifactRevision(
          artifactId,
          targetRevisionId,
          approvedBy.length > 0 ? approvedBy : undefined,
        );
        const payload = await loadArtifact(artifactId);
        applyPayload(payload);
        await refreshHistory(artifactId);
        void refreshDiff(artifactId, targetRevisionId);
        notify({
          kind: "success",
          message: `Approved ${artifactId} at ${targetRevisionId}. The next revision will require a new approval.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Approval failed: ${errorMessage(error)}`,
        });
      } finally {
        setApproving(false);
      }
    })();
  }, [applyPayload, refreshHistory]);

  const disapproveCurrent = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    setDisapproving(true);
    const artifactId = current.manifest.artifactId;
    const targetRevisionId = current.revision.id;

    void (async () => {
      try {
        await disapproveArtifactRevision(artifactId, targetRevisionId);
        const payload = await loadArtifact(artifactId);
        applyPayload(payload);
        await refreshHistory(artifactId);
        void refreshDiff(artifactId, targetRevisionId);
        notify({
          kind: "success",
          message: `Withdrew approval for ${artifactId} at ${targetRevisionId}. The revision is editable again.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Removing approval failed: ${errorMessage(error)}`,
        });
      } finally {
        setDisapproving(false);
      }
    })();
  }, [applyPayload, refreshHistory]);

  const discardViewedRevision = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setDiscarding(true);

    void (async () => {
      try {
        await discardArtifactRevision(artifactId, revisionId);
        const payload = await loadArtifact(artifactId);
        applyPayload(payload);
        await refreshHistory(artifactId);
        void refreshDiff(artifactId, payload.revision.id);
        notify({
          kind: "success",
          message: `Discarded ${revisionId}. Current revision is ${payload.revision.id}.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Discard failed: ${errorMessage(error)}`,
        });
      } finally {
        setDiscarding(false);
      }
    })();
  }, [applyPayload, refreshDiff, refreshHistory]);

  const interruptAgent = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setInterruptingAgent(true);

    void (async () => {
      try {
        const result = await interruptAgentSession(artifactId, revisionId);
        announce({
          kind: "success",
          message: result.interrupted
            ? "Interrupted the agent's current run."
            : "There is no active agent run to interrupt.",
        });
        setAgentState(await loadAgentState(artifactId, revisionId));
      } catch (error) {
        notify({
          kind: "error",
          message: `Interrupt failed: ${errorMessage(error)}`,
        });
      } finally {
        setInterruptingAgent(false);
      }
    })();
  }, []);

  const reconnectAgent = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setReconnectingAgent(true);

    void (async () => {
      try {
        const state = await reconnectAgentSession(artifactId, revisionId);
        setAgentState(state);
        announce({
          kind: state.connected ? "success" : "error",
          message: state.connected
            ? `Reconnected to session ${state.sessionId ?? "unknown"}.`
            : "No live session was found to reconnect. Start a session and use a wireframe tool first.",
        });
        if (state.connected && state.sessionId) {
          setRemote((current) =>
            current
              ? {
                  ...current,
                  revision: {
                    ...current.revision,
                    createdBySession: state.sessionId!,
                  },
                }
              : current,
          );
        }
      } catch (error) {
        notify({
          kind: "error",
          message: `Reconnect failed: ${errorMessage(error)}`,
        });
      } finally {
        setReconnectingAgent(false);
      }
    })();
  }, []);

  const switchWorkspaceAgent = useCallback((agent: string) => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setSwitchingAgent(true);

    void (async () => {
      try {
        const switched = await switchAgentSession(
          artifactId,
          revisionId,
          agent,
        );
        setAgentState(await loadAgentState(artifactId, revisionId));
        announce({
          kind: switched ? "success" : "error",
          message: switched
            ? `Agent switched to ${agent}.`
            : `The agent could not be switched to ${agent}.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Agent switch failed: ${errorMessage(error)}`,
        });
      } finally {
        setSwitchingAgent(false);
      }
    })();
  }, []);

  const switchWorkspaceModel = useCallback((model: string) => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setSwitchingAgent(true);

    void (async () => {
      try {
        const switched = await switchModelSession(
          artifactId,
          revisionId,
          model,
        );
        setAgentState(await loadAgentState(artifactId, revisionId));
        announce({
          kind: switched ? "success" : "error",
          message: switched
            ? `Model switched to ${model}.`
            : `The model could not be switched to ${model}.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Model switch failed: ${errorMessage(error)}`,
        });
      } finally {
        setSwitchingAgent(false);
      }
    })();
  }, []);

  const buildRevision = useCallback(() => {
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    if (!canBuild) {
      notify({
        kind: "error",
        message: isCurrentUi
          ? "This revision is already the current UI; there is nothing to build."
          : "Build is only available for the approved current revision.",
      });
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    setBuilding(true);

    void (async () => {
      try {
        const delivered = await buildApprovedRevision(artifactId, revisionId);
        setAgentState(await loadAgentState(artifactId, revisionId));
        notify({
          kind: delivered ? "success" : "error",
          message: delivered
            ? `Build started for ${artifactId} ${revisionId} with the build agent.`
            : "The build could not be started. Check that the revision is approved and an agent session is available.",
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Build failed: ${errorMessage(error)}`,
        });
      } finally {
        setBuilding(false);
      }
    })();
  }, [canBuild, isCurrentUi]);

  const submitReview = useCallback(() => {
    if (!canSubmitReview) {
      announce({
        kind: "error",
        message:
          agentState?.status === "working"
            ? "Wait for the agent to finish its current run before submitting."
            : "Add or reopen a note, reply to a thread, or approve a suggestion before submitting.",
      });
      return;
    }
    const current = latestRef.current.remote;
    if (!current) {
      return;
    }
    const artifactId = current.manifest.artifactId;
    const revisionId = current.revision.id;
    const submittedBy = reviewerRef.current.trim();
    setSubmittingReview(true);

    void (async () => {
      try {
        const result = await submitReviewForRevision(
          artifactId,
          revisionId,
          submittedBy.length > 0 ? submittedBy : undefined,
        );
        notify({
          kind: "success",
          message: result.delivered
            ? `Review submitted to the agent session for ${revisionId}.`
            : `Review saved for ${revisionId}. The agent can read it with wireframe_review.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Review submission failed: ${errorMessage(error)}`,
        });
      } finally {
        setSubmittingReview(false);
      }
    })();
  }, [agentState?.status, canSubmitReview]);

  const saveSnapshot = useCallback(() => {
    if (!api) {
      return;
    }
    try {
      const elements = api.getSceneElements();
      const snapshot = serializeBoard({
        elements,
        artifactId: document.id,
        revisionId,
      });
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, snapshot);
      setSnapshotPreview(snapshot);
      setMapping(
        buildMappingTree(toMappingRows(elements, parentLookup)),
      );
      setCanRestore(true);

      if (!remote) {
        announce({
          kind: "success",
          message: `Snapshot saved locally (${elements.length} objects). Start the artifact API to persist it.`,
        });
        return;
      }

      void saveArtifactBoard(
        remote.manifest.artifactId,
        remote.revision.id,
        snapshot,
        rendered.mapping,
      )
        .then(() => {
          setRemote((current) =>
            current
              ? {
                  ...current,
                  revision: { ...current.revision, boardStatus: "attached" },
                }
              : current,
          );
          announce({
            kind: "success",
            message: `Board saved to the artifact store for ${remote.revision.id} (${elements.length} objects).`,
          });
        })
        .catch((error: unknown) => {
          notify({
            kind: "error",
            message: `Board save failed: ${errorMessage(error)}`,
          });
        });
    } catch (error) {
      notify({
        kind: "error",
        message: `Save failed: ${errorMessage(error)}`,
      });
    }
  }, [api, document.id, parentLookup, remote, rendered.mapping, revisionId]);

  const restoreSnapshot = useCallback(() => {
    if (!api) {
      return;
    }
    try {
      const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      if (!raw) {
        announce({ kind: "error", message: "No saved snapshot found." });
        return;
      }
      const restored = restoreBoard(raw);
      api.updateScene({
        elements: restored.elements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      setLoadedElements(restored.elements);
      setSnapshotPreview(raw);
      setMapping(
        buildMappingTree(toMappingRows(restored.elements, parentLookup)),
      );
      announce({
        kind: "success",
        message: `Restored revision ${restored.revisionId} (${restored.elements.length} objects) from the local snapshot.`,
      });
    } catch (error) {
      notify({
        kind: "error",
        message: `Restore failed: ${errorMessage(error)}`,
      });
    }
  }, [api, parentLookup]);

  const toggleLock = useCallback(() => {
    if (!api) {
      return;
    }
    const nextLocked = !locked;
    const elements = api.getSceneElements().map((element) => ({
      ...element,
      // Review mode protects the wireframe, not the reviewer's own notes.
      locked: isAnnotationElement(element) ? false : nextLocked,
    }));
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setLocked(nextLocked);
    announce({
      kind: "success",
      message: nextLocked
        ? "Review mode: wireframe objects locked. Annotations stay editable."
        : "Edit mode: wireframe objects unlocked.",
    });
  }, [api, locked]);

  const handleSelectionChange = useCallback((refs: SemanticRef[]) => {
    setSelectedRefs(refs);
  }, []);

  const highlightMapping = useCallback((semanticId: string | null) => {
    setHighlightedSemanticId(semanticId);
  }, []);

  const focusAnnotationInSidebar = useCallback((annotationId: string) => {
    setFocusedAnnotationId(annotationId);
    setAnnotationFlash((value) => value + 1);
  }, []);

  const bringAnnotationForward = useCallback((annotationId: string) => {
    const currentApi = latestRef.current.api;
    if (!currentApi) {
      return;
    }
    const focus = bringAnnotationToFront(
      currentApi.getSceneElements(),
      annotationId,
    );
    if (focus.selected.length === 0) {
      return;
    }
    currentApi.updateScene({
      elements: focus.elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, []);

  const toggleAnnotations = useCallback(() => {
    const next = !annotationsVisibleRef.current;
    annotationsVisibleRef.current = next;
    setAnnotationsVisible(next);

    const currentApi = latestRef.current.api;
    if (currentApi) {
      const base = currentApi
        .getSceneElements()
        .filter((element) => getAnnotationRef(element) === undefined);
      currentApi.updateScene({
        elements: next
          ? replaceBoardAnnotations(base, latestRef.current.annotations.annotations)
          : base,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    }
    announce({
      kind: "success",
      message: next
        ? "Annotations shown on the canvas."
        : "Annotations hidden on the canvas. Notes remain in the sidebar.",
    });
  }, []);

  const toggleAnnotateMode = useCallback(() => {
    const next = !annotateModeRef.current;
    annotateModeRef.current = next;
    setAnnotateMode(next);
    if (next && !annotationsVisibleRef.current) {
      toggleAnnotations();
    }
    setStatus({
      kind: "success",
      message: next
        ? "Annotate mode on. Click an element or drag an area to add a note."
        : "Annotate mode off.",
    });
  }, [toggleAnnotations]);

  const focusAnnotationOnBoard = useCallback((annotationId: string) => {
    if (!annotationsVisibleRef.current) {
      announce({
        kind: "error",
        message: "Annotations are hidden. Show them to focus this note.",
      });
      return;
    }
    const currentApi = latestRef.current.api;
    if (!currentApi) {
      return;
    }
    const focus = bringAnnotationToFront(
      currentApi.getSceneElements(),
      annotationId,
    );
    if (focus.selected.length === 0) {
      announce({
        kind: "error",
        message: `Annotation ${annotationId} is not on the board.`,
      });
      return;
    }

    currentApi.updateScene({
      elements: focus.elements,
      appState: {
        selectedElementIds: Object.fromEntries(
          focus.selected.map((element) => [element.id, true]),
        ),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    currentApi.scrollToContent(focus.selected, {
      fitToContent: false,
      animate: true,
      duration: 300,
    });
    announce({
      kind: "success",
      message: `Focused ${annotationId} on the board.`,
    });
  }, []);

  const focusSemanticElement = useCallback((semanticId: string) => {
    const currentApi = latestRef.current.api;
    if (!currentApi) {
      return;
    }
    const objects = findBySemanticId(
      currentApi.getSceneElements(),
      semanticId,
    );
    if (objects.length === 0) {
      return;
    }

    currentApi.updateScene({
      appState: {
        selectedElementIds: Object.fromEntries(
          objects.map((object) => [object.id, true]),
        ),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    currentApi.scrollToContent(objects, {
      fitToContent: false,
      animate: true,
      duration: 300,
    });

    const refs: SemanticRef[] = [];
    const seen = new Set<string>();
    for (const object of objects) {
      const ref = getSemanticRef(object);
      if (!ref) {
        continue;
      }
      const key = `${ref.screenId}:${ref.wireframeElementId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      refs.push(ref);
    }
    if (refs.length > 0) {
      setSelectedRefs(refs);
    }

    setHighlightedSemanticId(null);
    announce({
      kind: "success",
      message: `Selected ${semanticId} on the canvas.`,
    });
  }, []);

  const toggleAnnotationStatus = useCallback(
    (annotationId: string) => {
      const annotation = annotationDocument.annotations.find(
        (item) => item.id === annotationId,
      );
      if (!annotation) {
        return;
      }

      const next =
        annotation.status === "open"
          ? resolveAnnotation(annotationDocument, annotationId)
          : reopenAnnotation(annotationDocument, annotationId);

      applyAnnotations(
        next,
        annotation.status === "open"
          ? `Resolved ${annotationId}. It no longer appears in the revision prompt.`
          : `Reopened ${annotationId}. It is part of the revision prompt again.`,
      );
    },
    [annotationDocument, applyAnnotations],
  );

  const updateAnnotationNote = useCallback(
    (annotationId: string, body: string) => {
      const next = updateAnnotationBody(annotationDocument, annotationId, body);
      applyAnnotations(next, `Updated ${annotationId}.`);
    },
    [annotationDocument, applyAnnotations],
  );

  const deleteAnnotationNote = useCallback(
    (annotationId: string) => {
      const next = removeAnnotation(annotationDocument, annotationId);
      applyAnnotations(next, `Deleted ${annotationId}.`);
    },
    [annotationDocument, applyAnnotations],
  );

  const addAnnotationNote = useCallback(
    (body: string, kind: "pin" | "area" = "pin") => {
      if (selectedRefs.length === 0) {
        return;
      }
      const elements = api?.getSceneElements() ?? boardElements;
      const groups = new Map<string, SemanticRef[]>();
      for (const ref of selectedRefs) {
        const bucket = groups.get(ref.screenId);
        if (bucket) {
          bucket.push(ref);
        } else {
          groups.set(ref.screenId, [ref]);
        }
      }

      let next = annotationDocument;
      const added: string[] = [];

      for (const [screenId, refs] of groups) {
        const elementIds = [
          ...new Set(
            refs
              .map((ref) => ref.wireframeElementId)
              .filter((id): id is string => !!id),
          ),
        ];
        if (elementIds.length === 0) {
          continue;
        }
        next = addAnnotation(next, {
          kind,
          target: { screenId, wireframeElementIds: elementIds },
          rect:
            kind === "area"
              ? selectionArea(elements, elementIds)
              : selectionBounds(elements, elementIds),
          body,
          author: "reviewer",
        });
        const created = next.annotations[next.annotations.length - 1];
        if (created) {
          added.push(created.id);
        }
      }

      if (added.length === 0) {
        return;
      }

      applyAnnotations(
        next,
        `Added ${kind === "area" ? "an area" : "a pin"} note ${added.join(", ")} on ${
          selectedRefs.length
        } element${selectedRefs.length === 1 ? "" : "s"}.`,
      );
    },
    [
      annotationDocument,
      api,
      applyAnnotations,
      boardElements,
      selectedRefs,
    ],
  );

  const approveAgentSuggestion = useCallback(
    (annotationId: string, selectedOption?: string) => {
      const approvedBy = reviewerRef.current.trim() || "reviewer";
      const next = approveSuggestion(annotationDocument, annotationId, {
        approvedBy,
        ...(selectedOption ? { selectedOption } : {}),
      });
      applyAnnotations(
        next,
        `Approved suggestion ${annotationId}${
          selectedOption ? `: ${selectedOption}` : ""
        }.`,
      );
    },
    [annotationDocument, applyAnnotations],
  );

  const replyToAnnotation = useCallback(
    (annotationId: string, body: string) => {
      const author = reviewerRef.current.trim() || "reviewer";
      const next = addReply(annotationDocument, annotationId, {
        body,
        author,
        source: "reviewer",
      });
      applyAnnotations(next, `Replied to ${annotationId}.`);
    },
    [annotationDocument, applyAnnotations],
  );

  const addInlineAnnotation = useCallback(
    (input: InlineAnnotationInput) => {
      let next = annotationDocument;
      const added: string[] = [];
      for (const target of input.targets) {
        if (target.elementIds.length === 0) {
          continue;
        }
        next = addAnnotation(next, {
          kind: input.kind,
          target: {
            screenId: target.screenId,
            wireframeElementIds: target.elementIds,
          },
          rect: target.rect,
          body: input.body,
          author: "reviewer",
        });
        const created = next.annotations[next.annotations.length - 1];
        if (created) {
          added.push(created.id);
        }
      }
      if (added.length === 0) {
        return;
      }
      applyAnnotations(
        next,
        `Added ${input.kind === "area" ? "an area" : "a pin"} note ${added.join(", ")} from the canvas.`,
      );
    },
    [annotationDocument, applyAnnotations],
  );

  const copyPrompt = useCallback(() => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(promptPreview);
        announce({
          kind: "success",
          message: `Copied the revision prompt for ${annotationCounts.open} open annotations.`,
        });
      } catch (error) {
        notify({
          kind: "error",
          message: `Copy failed: ${errorMessage(error)}`,
        });
      }
    })();
  }, [annotationCounts.open, promptPreview]);

  const statusVariant = useMemo(() => {
    if (status.kind === "error") return "destructive" as const;
    if (status.kind === "success") return "secondary" as const;
    return "outline" as const;
  }, [status.kind]);

  return {
    document,
    revisionId,
    reviewedRevisionId,
    isCurrentRevision,
    isCurrentUi,
    approved,
    canApprove,
    approving,
    canDisapprove,
    disapproving,
    disapproveCurrent,
    unsubmittedAnnotationCount,
    canBuild,
    building,
    buildRevision,
    artifacts,
    selectArtifact,
    agentCatalog,
    switchingAgent,
    reconnectingAgent,
    reconnectAgent,
    switchWorkspaceAgent,
    switchWorkspaceModel,
    discarding,
    submittingReview,
    canSubmitReview,
    agentState,
    interruptingAgent,
    interruptAgent,
    canDiscard,
    viewedDiscarded,
    viewedKind: remote?.revision.kind ?? null,
    reviewer,
    setReviewer,
    history,
    diffText,
    diffFromKind,
    source: remote ? ("artifact" as const) : ("fixture" as const),
    boardStatus: remote ? remote.revision.boardStatus : ("local" as const),
    connectApi,
    syncSceneMapping,
    reloadRevision,
    selectRevision,
    approveCurrent,
    discardViewedRevision,
    submitReview,
    saveSnapshot,
    restoreSnapshot,
    toggleLock,
    toggleMode: toggleLock,
    mode: locked ? ("review" as const) : ("edit" as const),
    handleSelectionChange,
    focusedAnnotationId,
    annotationFlash,
    focusAnnotationInSidebar,
    focusAnnotationOnBoard,
    bringAnnotationForward,
    annotationsVisible,
    toggleAnnotations,
    annotateMode,
    toggleAnnotateMode,
    addInlineAnnotation,
    replyToAnnotation,
    approveAgentSuggestion,
    toggleAnnotationStatus,
    updateAnnotationNote,
    deleteAnnotationNote,
    addAnnotationNote,
    copyPrompt,
    annotations,
    annotationCounts,
    feedbackAnnotations,
    feedbackCounts,
    hasReviewerReplies,
    hasApprovedSuggestions,
    promptPreview,
    status,
    statusVariant,
    toasts,
    dismissToast,
    toastPaused: !pageFocused,
    toastEpoch,
    locked,
    snapshotPreview,
    mapping,
    selectedRef,
    selectedRefs,
    highlightedSemanticId,
    highlightMapping,
    focusSemanticElement,
    canRestore,
    initialElements: boardElements,
  };
}
