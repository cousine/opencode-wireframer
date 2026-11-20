import { useCallback, useMemo, useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  buildPocScene,
  indexBySemanticId,
  restoreBoard,
  serializeBoard,
  type SemanticRef,
} from "@wireframer/board-adapter";

export const SNAPSHOT_STORAGE_KEY = "wireframer.poc.snapshot";

export interface StatusMessage {
  kind: "idle" | "success" | "error";
  message: string;
}

export interface SemanticMappingRow {
  semanticId: string;
  objectCount: number;
  types: string[];
}

function toMappingRows(
  elements: readonly OrderedExcalidrawElement[],
): SemanticMappingRow[] {
  return [...indexBySemanticId(elements).entries()]
    .map(([semanticId, objects]) => ({
      semanticId,
      objectCount: objects.length,
      types: [...new Set(objects.map((object) => object.type))].sort(),
    }))
    .sort((a, b) => a.semanticId.localeCompare(b.semanticId));
}

function hasStoredSnapshot(): boolean {
  try {
    return localStorage.getItem(SNAPSHOT_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * All Milestone 0 board behaviour lives here so the components stay
 * presentational. This is the pattern the review workspace will keep.
 */
export function useBoardPoc() {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [status, setStatus] = useState<StatusMessage>({
    kind: "idle",
    message: "Ready — load the sample scene to begin.",
  });
  const [locked, setLocked] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);
  const [mapping, setMapping] = useState<SemanticMappingRow[]>([]);
  const [selectedRef, setSelectedRef] = useState<SemanticRef | null>(null);
  const [canRestore, setCanRestore] = useState(hasStoredSnapshot);

  const connectApi = useCallback((next: ExcalidrawImperativeAPI) => {
    setApi(next);
    setMapping(toMappingRows(next.getSceneElements()));
  }, []);

  const loadSample = useCallback(() => {
    if (!api) {
      return;
    }
    const elements = buildPocScene({ revisionId: "rev-001" });
    api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setMapping(toMappingRows(elements));
    setStatus({
      kind: "success",
      message: "Sample wireframe created: frame, header, button, table, grouped actions, arrow.",
    });
  }, [api]);

  const saveSnapshot = useCallback(() => {
    if (!api) {
      return;
    }
    try {
      const elements = api.getSceneElements();
      const snapshot = serializeBoard({
        elements,
        artifactId: "poc-artifact",
        revisionId: "rev-001",
      });
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, snapshot);
      setSnapshotPreview(snapshot);
      setMapping(toMappingRows(elements));
      setCanRestore(true);
      setStatus({
        kind: "success",
        message: `Snapshot saved (${elements.length} objects). Custom data and groups preserved.`,
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: `Save failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }, [api]);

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
        message: `Restored revision ${restored.revisionId} (${restored.elements.length} objects) from disk snapshot.`,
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
        ? "Review mode: wireframe objects locked. Annotations can no longer move them."
        : "Edit mode: wireframe objects unlocked.",
    });
  }, [api, locked]);

  const clearBoard = useCallback(() => {
    api?.updateScene({
      elements: [],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setMapping([]);
    setSelectedRef(null);
    setStatus({ kind: "idle", message: "Board cleared." });
  }, [api]);

  const handleSelectionChange = useCallback((ref: SemanticRef | null) => {
    setSelectedRef(ref);
  }, []);

  const statusVariant = useMemo(() => {
    if (status.kind === "error") return "destructive" as const;
    if (status.kind === "success") return "secondary" as const;
    return "outline" as const;
  }, [status.kind]);

  return {
    connectApi,
    loadSample,
    saveSnapshot,
    restoreSnapshot,
    toggleLock,
    clearBoard,
    handleSelectionChange,
    status,
    statusVariant,
    locked,
    snapshotPreview,
    mapping,
    selectedRef,
    canRestore,
  };
}
