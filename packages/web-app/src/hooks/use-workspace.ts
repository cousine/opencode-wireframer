import { useCallback, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  annotationStats,
  formatAnnotationsForPrompt,
  reopenAnnotation,
  resolveAnnotation,
  type Annotation,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  getSemanticRef,
  indexBySemanticId,
  isAnnotationElement,
  renderWireframeDocument,
  replaceBoardAnnotations,
  restoreBoard,
  serializeBoard,
  type SemanticRef,
} from "@wireframer/board-adapter";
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

function hasStoredSnapshot(): boolean {
  try {
    return localStorage.getItem(SNAPSHOT_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Board state for the review workspace.
 *
 * The semantic document is the source of truth: the board is always produced
 * by rendering a document revision. User edits live in the board snapshot and
 * are only carried forward into the next revision deliberately.
 */
export function useWorkspaceBoard() {
  const document = useMemo(() => createSettingsApiKeysDocument(), []);
  const rendered = useMemo(
    () =>
      renderWireframeDocument({
        document,
        artifactId: document.id,
        revisionId: WORKSPACE_REVISION_ID,
      }),
    [document],
  );
  const [annotationDocument, setAnnotationDocument] =
    useState<AnnotationDocument>(() => createSeededAnnotations(document.id));

  const boardElements = useMemo(
    () =>
      replaceBoardAnnotations(
        rendered.elements,
        annotationDocument.annotations,
      ),
    [rendered.elements, annotationDocument.annotations],
  );

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [status, setStatus] = useState<StatusMessage>({
    kind: "idle",
    message: `Rendered ${rendered.mapping.entries.length} semantic objects for ${document.id} at ${WORKSPACE_REVISION_ID}.`,
  });
  const [locked, setLocked] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);
  const [mapping, setMapping] = useState<WorkspaceMappingRow[]>(() =>
    toMappingRows(rendered.elements),
  );
  const [selectedRef, setSelectedRef] = useState<SemanticRef | null>(null);
  const [canRestore, setCanRestore] = useState(hasStoredSnapshot);
  const mappingSignature = useRef(
    toMappingRows(rendered.elements)
      .map((row) => `${row.semanticId}:${row.objectCount}`)
      .join("|"),
  );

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

  const connectApi = useCallback((next: ExcalidrawImperativeAPI) => {
    // The scene may still be empty here: Excalidraw applies `initialData`
    // after handing over the API. The board reports its real content through
    // `syncSceneMapping` once it has committed the initial elements.
    setApi(next);
  }, []);

  const syncSceneMapping = useCallback(
    (elements: readonly OrderedExcalidrawElement[]) => {
      const rows = toMappingRows(elements);
      const signature = rows
        .map((row) => `${row.semanticId}:${row.objectCount}`)
        .join("|");
      if (signature === mappingSignature.current) {
        return;
      }
      mappingSignature.current = signature;
      setMapping(rows);
    },
    [],
  );

  const reloadRevision = useCallback(() => {
    if (!api) {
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
    setLocked(false);
    setSelectedRef(null);
    setMapping(toMappingRows(rendered.elements));
    setStatus({
      kind: "success",
      message: `Reloaded ${document.id} ${WORKSPACE_REVISION_ID}: ${elements.length} board objects.`,
    });
  }, [api, annotationDocument.annotations, document.id, rendered.elements]);

  const saveSnapshot = useCallback(() => {
    if (!api) {
      return;
    }
    try {
      const elements = api.getSceneElements();
      const snapshot = serializeBoard({
        elements,
        artifactId: document.id,
        revisionId: WORKSPACE_REVISION_ID,
      });
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, snapshot);
      setSnapshotPreview(snapshot);
      setMapping(toMappingRows(elements));
      setCanRestore(true);
      setStatus({
        kind: "success",
        message: `Snapshot saved (${elements.length} objects). Semantic ids and groups preserved.`,
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: `Save failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }, [api, document.id]);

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
      setSnapshotPreview(raw);
      setMapping(toMappingRows(restored.elements));
      setStatus({
        kind: "success",
        message: `Restored revision ${restored.revisionId} (${restored.elements.length} objects) from the saved snapshot.`,
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: `Restore failed: ${error instanceof Error ? error.message : String(error)}`,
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
      setStatus({
        kind: "success",
        message:
          annotation.status === "open"
            ? `Resolved ${annotationId}. It no longer appears in the revision prompt.`
            : `Reopened ${annotationId}. It is part of the revision prompt again.`,
      });
    },
    [annotationDocument, api],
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
          message: `Copy failed: ${error instanceof Error ? error.message : String(error)}`,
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
    revisionId: WORKSPACE_REVISION_ID,
    connectApi,
    syncSceneMapping,
    reloadRevision,
    saveSnapshot,
    restoreSnapshot,
    toggleLock,
    handleSelectionChange,
    toggleAnnotationStatus,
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
