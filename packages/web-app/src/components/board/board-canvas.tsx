import { useCallback, useMemo } from "react";
import { Excalidraw, THEME } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { getSemanticRef, type SemanticRef } from "@wireframer/board-adapter";
import "@excalidraw/excalidraw/index.css";

export interface BoardCanvasProps {
  /** Objects of the revision being reviewed. Excalidraw owns them after mount. */
  initialElements: readonly OrderedExcalidrawElement[];
  revisionId: string;
  onApiReady: (api: ExcalidrawImperativeAPI) => void;
  onSelectionChange: (ref: SemanticRef | null) => void;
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
      appState: { theme: THEME.LIGHT },
    }),
    [initialElements, revisionId],
  );

  const handleChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState) => {
      onSceneChange?.(elements);
      const selectedIds = Object.keys(appState.selectedElementIds ?? {});
      if (selectedIds.length === 0) {
        onSelectionChange(null);
        return;
      }
      const selected = elements.find((element) =>
        selectedIds.includes(element.id),
      );
      onSelectionChange(selected ? (getSemanticRef(selected) ?? null) : null);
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
