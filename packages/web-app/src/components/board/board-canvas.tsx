import { useCallback, useMemo } from "react";
import { Excalidraw, THEME } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { SemanticRef } from "@wireframer/board-adapter";
import { selectedSemanticRefs } from "@/lib/selection";
import "@excalidraw/excalidraw/index.css";

export interface BoardCanvasProps {
  /** Objects of the revision being reviewed. Excalidraw owns them after mount. */
  initialElements: readonly OrderedExcalidrawElement[];
  revisionId: string;
  onApiReady: (api: ExcalidrawImperativeAPI) => void;
  onSelectionChange: (refs: SemanticRef[]) => void;
  onSceneChange?: (elements: readonly OrderedExcalidrawElement[]) => void;
}

export function BoardCanvas({
  initialElements,
  revisionId,
  onApiReady,
  onSelectionChange,
  onSceneChange,
}: BoardCanvasProps) {
  const initialData = useMemo(
    () => ({
      elements: initialElements,
      appState: { theme: THEME.LIGHT, viewBackgroundColor: "#f7f8fa" },
    }),
    [initialElements, revisionId],
  );

  const handleChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState) => {
      onSceneChange?.(elements);
      const selectedIds = Object.keys(appState.selectedElementIds ?? {});
      onSelectionChange(selectedSemanticRefs(elements, selectedIds));
    },
    [onSceneChange, onSelectionChange],
  );

  return (
    <div className="h-full w-full" data-testid="board-canvas">
      <Excalidraw
        excalidrawAPI={onApiReady}
        initialData={initialData}
        theme={THEME.LIGHT}
        onChange={handleChange}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
          },
        }}
      />
    </div>
  );
}
