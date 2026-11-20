import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/**
 * Semantic identity attached to every board object produced by the adapter.
 *
 * Excalidraw object ids are runtime details and are never used as domain
 * identifiers. This metadata travels inside the element's `customData` so it
 * survives serialization, restoration and user edits.
 */
export interface SemanticRef {
  /** Stable wireframe element id from the semantic document. */
  wireframeElementId: string;
  /** Screen the element belongs to. */
  screenId: string;
  /** Revision that produced the element. */
  revisionId: string;
  /** What the object represents on the board. */
  role: "wireframe" | "annotation" | "reference";
  /** Wireframe primitive name, e.g. "button" or "frame". */
  primitive?: string;
}

/** Snapshot payload persisted to `.opencode/wireframes/<id>/board/rev-NNN.json`. */
export interface BoardSnapshot {
  type: "wireframer-board";
  version: 1;
  createdAt: string;
  artifactId: string;
  revisionId: string;
  elements: readonly OrderedExcalidrawElement[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

/** Minimal app-state slice required to persist a board. */
export interface BoardAppStateSlice {
  viewBackgroundColor?: string;
  gridSize?: number;
}

/**
 * Composable board content used by the proof of concept. Mirrors the kind of
 * objects the wireframe adapter will create in Milestone 1.
 */
export interface PocSceneOptions {
  artifactId?: string;
  screenId?: string;
  revisionId?: string;
}
