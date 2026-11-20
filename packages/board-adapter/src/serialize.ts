import { restore, serializeAsJSON } from "@excalidraw/excalidraw";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BoardAppStateSlice, BoardSnapshot } from "./types";

const SNAPSHOT_APP_STATE: BoardAppStateSlice = {
  viewBackgroundColor: "#ffffff",
};

/**
 * Serializes a board to the persisted snapshot format.
 *
 * The snapshot is the authoritative record of the user's visual editing state;
 * the semantic wireframe document remains authoritative for structure.
 */
export function serializeBoard(input: {
  elements: readonly OrderedExcalidrawElement[];
  appState?: BoardAppStateSlice;
  files?: Record<string, unknown>;
  artifactId: string;
  revisionId: string;
  createdAt?: string;
}): string {
  const appState = { ...SNAPSHOT_APP_STATE, ...input.appState };
  const sceneJson = serializeAsJSON(
    input.elements,
    appState,
    (input.files ?? {}) as never,
    "local",
  );

  const scene = JSON.parse(sceneJson) as {
    elements: OrderedExcalidrawElement[];
    appState: Record<string, unknown>;
    files: Record<string, unknown>;
  };

  const snapshot: BoardSnapshot = {
    type: "wireframer-board",
    version: 1,
    createdAt: input.createdAt ?? new Date().toISOString(),
    artifactId: input.artifactId,
    revisionId: input.revisionId,
    elements: scene.elements,
    appState: scene.appState,
    files: scene.files ?? {},
  };

  return JSON.stringify(snapshot, null, 2);
}

export interface RestoredBoard {
  artifactId: string;
  revisionId: string;
  elements: OrderedExcalidrawElement[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

/**
 * Restores a persisted snapshot through Excalidraw's own restoration pipeline,
 * which repairs element defaults and bindings.
 */
export function restoreBoard(snapshotJson: string): RestoredBoard {
  const parsed = JSON.parse(snapshotJson) as Partial<BoardSnapshot>;

  if (parsed.type !== "wireframer-board") {
    throw new Error("Not a wireframer board snapshot");
  }
  if (parsed.version !== 1) {
    throw new Error(`Unsupported board snapshot version: ${String(parsed.version)}`);
  }

  const restored = restore(
    {
      elements: parsed.elements ?? [],
      appState: parsed.appState ?? {},
      files: (parsed.files ?? {}) as BinaryFiles,
    },
    null,
    null,
  );

  return {
    artifactId: parsed.artifactId ?? "",
    revisionId: parsed.revisionId ?? "",
    elements: restored.elements,
    appState: restored.appState,
    files: restored.files,
  };
}
