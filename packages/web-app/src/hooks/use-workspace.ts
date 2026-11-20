import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  addAnnotation,
  annotationStats,
  formatAnnotationsForPrompt,
  reopenAnnotation,
  resolveAnnotation,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";
import {
  createSettingsApiKeysDocument,
  type WireframeDocument,
} from "@wireframer/shared";
import {
  ANNOTATION_BADGE_SIZE,
  findBySemanticId,
  getSemanticRef,
  indexBySemanticId,
  isAnnotationElement,
  renderWireframeDocument,
  replaceBoardAnnotations,
  restoreBoard,
  serializeBoard,
  type SemanticRef,
} from "@wireframer/board-adapter";
import {
  listArtifacts,
  loadArtifact,
  saveArtifactAnnotations,
  saveArtifactBoard,
  type ArtifactPayload,
} from "@/lib/artifacts-api";
import { createSeededAnnotations } from "./seed-annotations";

export const SNAPSHOT_STORAGE_KEY = "wireframer.workspace.snapshot";
export const WORKSPACE_REVISION_ID = "rev-001";

export interface StatusMessage {
  kind: "idle" | "success" | "error";
  message: string;
}

export interface WorkspaceMappingRow {
  semanticId: string;
  screenId: string;
  primitive: string;
  objectCount: number;
  types: string[];
}

function toMappingRows(
  elements: readonly OrderedExcalidrawElement[],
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
 * The semantic document is the source of truth. When the dev bridge exposes an
 * artifact, the workspace loads its current revision, renders the board and
 * writes it back; otherwise it falls back to the reference fixture so the UI
 * can be used standalone.
 */
export function useWorkspaceBoard() {
  const fixture = useMemo(() => createSettingsApiKeysDocument(), []);
  const [document, setDocument] = useState<WireframeDocument>(fixture);
  const [remote, setRemote] = useState<ArtifactPayload | null>(null);
  const [loadedElements, setLoadedElements] =
    useState<OrderedExcalidrawElement[] | null>(null);
  const [annotationDocument, setAnnotationDocument] =
    useState<AnnotationDocument>(() => createSeededAnnotations(fixture.id));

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
  const boardElements = useMemo(
    () =>
      replaceBoardAnnotations(
        loadedElements ?? rendered.elements,
        annotationDocument.annotations,
      ),
    [loadedElements, rendered.elements, annotationDocument.annotations],
  );

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [status, setStatus] = useState<StatusMessage>({
    kind: "idle",
    message: `Rendered ${rendered.mapping.entries.length} semantic objects for ${fixture.id} at ${WORKSPACE_REVISION_ID}.`,
  });
  const [locked, setLocked] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);
  const [mapping, setMapping] = useState<WorkspaceMappingRow[]>(() =>
    toMappingRows(rendered.elements),
  );
  const [selectedRef, setSelectedRef] = useState<SemanticRef | null>(null);
  const [canRestore, setCanRestore] = useState(hasStoredSnapshot);
  const signatureRef = useRef(mappingSignature(toMappingRows(rendered.elements)));
  const mountedRemoteRef = useRef<string | null>(null);
  const attachAttemptRef = useRef<string | null>(null);

  const annotations = useMemo(
    () =>
      [...annotationDocument.annotations].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    [annotationDocument.annotations],
  );
  const annotationCounts = useMemo(
    () => annotationStats(annotationDocument),
    [annotationDocument],
  );
  const promptPreview = useMemo(
    () => formatAnnotationsForPrompt(annotationDocument, { document }),
    [annotationDocument, document],
  );

  const applyPayload = useCallback((payload: ArtifactPayload) => {
    mountedRemoteRef.current = null;
    attachAttemptRef.current = null;
    setRemote(payload);
    setDocument(payload.document);
    setAnnotationDocument(payload.annotations);

    if (payload.board) {
      const restored = restoreBoard(payload.board);
      setLoadedElements(restored.elements);
      const rows = toMappingRows(restored.elements);
      setMapping(rows);
      signatureRef.current = mappingSignature(rows);
    } else {
      setLoadedElements(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const artifacts = await listArtifacts();
        const requested = new URLSearchParams(window.location.search).get(
          "artifact",
        );
        const target = requested
          ? artifacts.find((artifact) => artifact.artifactId === requested) ??
            artifacts[0]
          : artifacts[0];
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
      } catch {
        // No dev bridge or no artifacts: keep working on the fixture.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyPayload]);

  const connectApi = useCallback((next: ExcalidrawImperativeAPI) => {
    // The scene may still be empty here: Excalidraw applies `initialData`
    // after handing over the API. The board reports its real content through
    // `syncSceneMapping` once it has committed the initial elements.
    setApi(next);
  }, []);

  const syncSceneMapping = useCallback(
    (elements: readonly OrderedExcalidrawElement[]) => {
      const rows = toMappingRows(elements);
      const signature = mappingSignature(rows);
      if (signature === signatureRef.current) {
        return;
      }
      signatureRef.current = signature;
      setMapping(rows);
    },
    [],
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
    const rows = toMappingRows(boardElements);
    setMapping(rows);
    signatureRef.current = mappingSignature(rows);
  }, [api, remote, boardElements]);

  // A revision generated by the agent has no board until the browser renders
  // it. Attach once per revision so approval becomes possible.
  useEffect(() => {
    if (!api || !remote || remote.revision.boardStatus !== "pending") {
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
        setStatus({
          kind: "success",
          message: `Rendered and attached the board for ${remote.revision.id}. Approval is now possible.`,
        });
      } catch (error) {
        setStatus({
          kind: "error",
          message: `Attaching the board failed: ${errorMessage(error)}`,
        });
      }
    })();
  }, [api, remote, boardElements, rendered.mapping]);

  const persistAnnotations = useCallback(
    async (next: AnnotationDocument) => {
      if (!remote) {
        return;
      }
      try {
        await saveArtifactAnnotations(
          remote.manifest.artifactId,
          remote.revision.id,
          next,
        );
      } catch (error) {
        setStatus({
          kind: "error",
          message: `Saving annotations failed: ${errorMessage(error)}`,
        });
      }
    },
    [remote],
  );

  const reloadRevision = useCallback(() => {
    if (!api) {
      return;
    }
    setLocked(false);
    setSelectedRef(null);

    if (remote) {
      void (async () => {
        try {
          const payload = await loadArtifact(remote.manifest.artifactId);
          applyPayload(payload);
          setStatus({
            kind: "success",
            message: `Reloaded ${payload.manifest.artifactId} ${payload.revision.id} from the artifact store.`,
          });
        } catch (error) {
          setStatus({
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
    setMapping(toMappingRows(rendered.elements));
    setStatus({
      kind: "success",
      message: `Reloaded ${document.id} ${WORKSPACE_REVISION_ID}: ${elements.length} board objects.`,
    });
  }, [
    api,
    applyPayload,
    annotationDocument.annotations,
    document.id,
    remote,
    rendered.elements,
  ]);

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
      setMapping(toMappingRows(elements));
      setCanRestore(true);

      if (!remote) {
        setStatus({
          kind: "success",
          message: `Snapshot saved locally (${elements.length} objects). Start the dev bridge to persist it in the artifact store.`,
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
          setStatus({
            kind: "success",
            message: `Board saved to the artifact store for ${remote.revision.id} (${elements.length} objects).`,
          });
        })
        .catch((error: unknown) => {
          setStatus({
            kind: "error",
            message: `Board save failed: ${errorMessage(error)}`,
          });
        });
    } catch (error) {
      setStatus({
        kind: "error",
        message: `Save failed: ${errorMessage(error)}`,
      });
    }
  }, [api, document.id, remote, rendered.mapping, revisionId]);

  const restoreSnapshot = useCallback(() => {
    if (!api) {
      return;
    }
    try {
      const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      if (!raw) {
        setStatus({ kind: "error", message: "No saved snapshot found." });
        return;
      }
      const restored = restoreBoard(raw);
      api.updateScene({
        elements: restored.elements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      setLoadedElements(restored.elements);
      setSnapshotPreview(raw);
      setMapping(toMappingRows(restored.elements));
      setStatus({
        kind: "success",
        message: `Restored revision ${restored.revisionId} (${restored.elements.length} objects) from the local snapshot.`,
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: `Restore failed: ${errorMessage(error)}`,
      });
    }
  }, [api]);

  const toggleLock = useCallback(() => {
    if (!api) {
      return;
    }
    const nextLocked = !locked;
    const elements = api.getSceneElements().map((element) => ({
      ...element,
      // Review mode protects the wireframe, not the reviewer's own notes:
      // annotations stay editable so they can be repositioned.
      locked: isAnnotationElement(element) ? false : nextLocked,
    }));
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setLocked(nextLocked);
    setStatus({
      kind: "success",
      message: nextLocked
        ? "Review mode: wireframe objects locked. Annotations stay editable."
        : "Edit mode: wireframe objects unlocked.",
    });
  }, [api, locked]);

  const handleSelectionChange = useCallback((ref: SemanticRef | null) => {
    setSelectedRef(ref);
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

      setAnnotationDocument(next);
      if (api) {
        api.updateScene({
          elements: replaceBoardAnnotations(
            api.getSceneElements(),
            next.annotations,
          ),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
      }
      void persistAnnotations(next);
      setStatus({
        kind: "success",
        message:
          annotation.status === "open"
            ? `Resolved ${annotationId}. It no longer appears in the revision prompt.`
            : `Reopened ${annotationId}. It is part of the revision prompt again.`,
      });
    },
    [annotationDocument, api, persistAnnotations],
  );

  const addAnnotationNote = useCallback(
    (body: string) => {
      if (!selectedRef) {
        return;
      }
      const elements = api?.getSceneElements() ?? boardElements;
      const anchor = selectedRef.wireframeElementId
        ? findBySemanticId(elements, selectedRef.wireframeElementId)[0]
        : undefined;
      const rect = anchor
        ? {
            x: anchor.x,
            y: anchor.y,
            width: ANNOTATION_BADGE_SIZE,
            height: ANNOTATION_BADGE_SIZE,
          }
        : { x: 80, y: 80, width: ANNOTATION_BADGE_SIZE, height: ANNOTATION_BADGE_SIZE };

      const next = addAnnotation(annotationDocument, {
        kind: "pin",
        target: {
          screenId: selectedRef.screenId,
          ...(selectedRef.wireframeElementId
            ? { wireframeElementId: selectedRef.wireframeElementId }
            : {}),
        },
        rect,
        body,
        author: "reviewer",
      });

      setAnnotationDocument(next);
      if (api) {
        api.updateScene({
          elements: replaceBoardAnnotations(elements, next.annotations),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
      }
      void persistAnnotations(next);
      setStatus({
        kind: "success",
        message: `Added ${next.annotations[next.annotations.length - 1]?.id} on ${
          selectedRef.wireframeElementId ?? selectedRef.screenId
        }.`,
      });
    },
    [
      annotationDocument,
      api,
      boardElements,
      persistAnnotations,
      selectedRef,
    ],
  );

  const copyPrompt = useCallback(() => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(promptPreview);
        setStatus({
          kind: "success",
          message: `Copied the revision prompt for ${annotationCounts.open} open annotations.`,
        });
      } catch (error) {
        setStatus({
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
    source: remote ? ("artifact" as const) : ("fixture" as const),
    boardStatus: remote ? remote.revision.boardStatus : ("local" as const),
    connectApi,
    syncSceneMapping,
    reloadRevision,
    saveSnapshot,
    restoreSnapshot,
    toggleLock,
    handleSelectionChange,
    toggleAnnotationStatus,
    addAnnotationNote,
    copyPrompt,
    annotations,
    annotationCounts,
    promptPreview,
    status,
    statusVariant,
    locked,
    snapshotPreview,
    mapping,
    selectedRef,
    canRestore,
    initialElements: boardElements,
  };
}
