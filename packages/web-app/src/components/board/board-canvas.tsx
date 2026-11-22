import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw, THEME } from "@excalidraw/excalidraw";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  getAnnotationRef,
  type SemanticRef,
} from "@wireframer/board-adapter";
import {
  selectedSemanticRefs,
  semanticHighlightFrame,
  toContainerFrame,
  type HighlightFrame,
} from "@/lib/selection";
import "@excalidraw/excalidraw/index.css";

export interface BoardCanvasProps {
  /** Objects of the revision being reviewed. Excalidraw owns them after mount. */
  initialElements: readonly OrderedExcalidrawElement[];
  revisionId: string;
  /** Semantic element to outline; set by hovering the mapping table. */
  highlightSemanticId?: string | null;
  onApiReady: (api: ExcalidrawImperativeAPI) => void;
  onSelectionChange: (refs: SemanticRef[]) => void;
  /** Fired when the user clicks an annotation marker or its comment. */
  onAnnotationSelect?: (annotationId: string) => void;
  /** Brings an annotation above the wireframe without moving the viewport. */
  onAnnotationBringToFront?: (annotationId: string) => void;
  onSceneChange?: (elements: readonly OrderedExcalidrawElement[]) => void;
}

function sameFrame(a: HighlightFrame | null, b: HighlightFrame | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

export function BoardCanvas({
  initialElements,
  revisionId,
  highlightSemanticId,
  onApiReady,
  onSelectionChange,
  onAnnotationSelect,
  onAnnotationBringToFront,
  onSceneChange,
}: BoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [highlightFrame, setHighlightFrame] = useState<HighlightFrame | null>(
    null,
  );

  const initialData = useMemo(
    () => ({
      elements: initialElements,
      appState: { theme: THEME.LIGHT, viewBackgroundColor: "#f7f8fa" },
    }),
    [initialElements, revisionId],
  );

  const updateHighlight = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
      semanticId: string | null | undefined,
    ) => {
      const pageFrame = semanticId
        ? semanticHighlightFrame(elements, appState, semanticId)
        : null;
      const container = containerRef.current;
      const frame =
        pageFrame && container
          ? toContainerFrame(pageFrame, container.getBoundingClientRect())
          : pageFrame;
      setHighlightFrame((current) => (sameFrame(current, frame) ? current : frame));
    },
    [],
  );

  const handleApiReady = useCallback(
    (next: ExcalidrawImperativeAPI) => {
      setApi(next);
      onApiReady(next);
    },
    [onApiReady],
  );

  useEffect(() => {
    if (!api) {
      return;
    }
    updateHighlight(
      api.getSceneElements(),
      api.getAppState(),
      highlightSemanticId,
    );
  }, [api, highlightSemanticId, updateHighlight]);

  const handleChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState) => {
      onSceneChange?.(elements);
      const selectedIds = Object.keys(appState.selectedElementIds ?? {});
      onSelectionChange(selectedSemanticRefs(elements, selectedIds));
      updateHighlight(elements, appState, highlightSemanticId);
    },
    [highlightSemanticId, onSceneChange, onSelectionChange, updateHighlight],
  );

  const handlePointerUp = useCallback(() => {
    if (!api || !onAnnotationSelect) {
      return;
    }
    const appState = api.getAppState();
    const selected = new Set(
      Object.keys(appState.selectedElementIds ?? {}),
    );
    if (selected.size === 0) {
      return;
    }
    for (const element of api.getSceneElements()) {
      if (!selected.has(element.id)) {
        continue;
      }
      const ref = getAnnotationRef(element);
      if (ref) {
        onAnnotationBringToFront?.(ref.annotationId);
        onAnnotationSelect(ref.annotationId);
        return;
      }
    }
  }, [api, onAnnotationBringToFront, onAnnotationSelect]);

  const handleScrollChange = useCallback(() => {
    if (api && highlightSemanticId) {
      updateHighlight(
        api.getSceneElements(),
        api.getAppState(),
        highlightSemanticId,
      );
    }
  }, [api, highlightSemanticId, updateHighlight]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full"
      data-testid="board-canvas"
    >
      <Excalidraw
        excalidrawAPI={handleApiReady}
        initialData={initialData}
        theme={THEME.LIGHT}
        onChange={handleChange}
        onPointerUp={handlePointerUp}
        onScrollChange={handleScrollChange}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
          },
        }}
      />
      {highlightFrame ? (
        <div
          data-testid="mapping-highlight"
          aria-hidden
          className="pointer-events-none absolute z-10 rounded-sm border-2 border-amber-500 bg-amber-400/10 shadow-[0_0_0_1px_rgba(255,255,255,0.8)]"
          style={{
            left: `${highlightFrame.left}px`,
            top: `${highlightFrame.top}px`,
            width: `${highlightFrame.width}px`,
            height: `${highlightFrame.height}px`,
          }}
        />
      ) : null}
    </div>
  );
}
