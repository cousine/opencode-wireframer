import { useCallback, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  getSemanticRef,
  indexBySemanticId,
  renderWireframeDocument,
  restoreBoard,
  serializeBoard,
  type SemanticRef,
} from "@wireframer/board-adapter";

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
    api.updateScene({
      elements: rendered.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setLocked(false);
    setSelectedRef(null);
    setMapping(toMappingRows(rendered.elements));
    setStatus({
      kind: "success",
      message: `Reloaded ${document.id} ${WORKSPACE_REVISION_ID}: ${rendered.elements.length} board objects.`,
    });
  }, [api, document.id, rendered.elements]);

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
      locked: nextLocked,
    }));
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setLocked(nextLocked);
    setStatus({
      kind: "success",
      message: nextLocked
        ? "Review mode: wireframe objects locked. Annotations no longer move them."
        : "Edit mode: wireframe objects unlocked.",
    });
  }, [api, locked]);

  const handleSelectionChange = useCallback((ref: SemanticRef | null) => {
    setSelectedRef(ref);
  }, []);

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
    status,
    statusVariant,
    locked,
    snapshotPreview,
    mapping,
    selectedRef,
    canRestore,
    initialElements: rendered.elements,
  };
}
