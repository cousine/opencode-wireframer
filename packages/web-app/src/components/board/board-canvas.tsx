import { useCallback, useMemo } from "react";
import { Excalidraw, THEME } from "@excalidraw/excalidraw";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { buildPocScene, getSemanticRef, type SemanticRef } from "@wireframer/board-adapter";
import "@excalidraw/excalidraw/index.css";

export interface BoardCanvasProps {
  onApiReady: (api: ExcalidrawImperativeAPI) => void;
  onSelectionChange: (ref: SemanticRef | null) => void;
}

export function BoardCanvas({ onApiReady, onSelectionChange }: BoardCanvasProps) {
  const initialData = useMemo(
    () => ({
      elements: buildPocScene({ revisionId: "rev-001" }),
      appState: { theme: THEME.LIGHT },
    }),
    [],
  );

  const handleChange = useCallback(
    (
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
    ) => {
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
    [onSelectionChange],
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
