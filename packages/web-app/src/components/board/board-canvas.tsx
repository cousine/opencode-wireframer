import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Excalidraw,
  THEME,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  getAnnotationRef,
  type SemanticRef,
} from "@wireframer/board-adapter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  semanticTargetAtPoint,
  semanticTargetsInRect,
  type InlineAnnotationInput,
  type SemanticTarget,
} from "@/lib/annotation-tool";
import {
  selectedSemanticRefs,
  selectionArea,
  selectionBounds,
  semanticHighlightFrame,
  toContainerFrame,
  type HighlightFrame,
} from "@/lib/selection";
import "@excalidraw/excalidraw/index.css";

interface OverlayPoint {
  clientX: number;
  clientY: number;
  sceneX: number;
  sceneY: number;
}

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
  /** Enables the canvas annotate overlay and inline note composer. */
  annotateMode?: boolean;
  onInlineAnnotation?: (input: InlineAnnotationInput) => void;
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
  annotateMode = false,
  onInlineAnnotation,
  onSceneChange,
}: BoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [highlightFrame, setHighlightFrame] = useState<HighlightFrame | null>(
    null,
  );
  const [dragStart, setDragStart] = useState<OverlayPoint | null>(null);
  const dragStartRef = useRef<OverlayPoint | null>(null);
  const [pendingAnnotation, setPendingAnnotation] = useState<{
    targets: SemanticTarget[];
    kind: "pin" | "area";
    left: number;
    top: number;
  } | null>(null);
  const [inlineKind, setInlineKind] = useState<"pin" | "area">("pin");
  const [noteDraft, setNoteDraft] = useState("");
  const [dragFrame, setDragFrame] = useState<HighlightFrame | null>(null);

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

  // Excalidraw can paint once with a stale canvas size/bitmap when the flex
  // layout or fonts settle after the first frame. A refresh (and a resize
  // observer for later layout changes) forces a sharp redraw without requiring
  // the user to zoom.
  useEffect(() => {
    if (!api) {
      return;
    }
    const container = containerRef.current;
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => api.refresh());
    };

    refresh();
    const observer = new ResizeObserver(refresh);
    if (container) {
      observer.observe(container);
    }
    void document.fonts?.ready.then(refresh).catch(() => {});

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [api]);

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

  useEffect(() => {
    if (!annotateMode) {
      setDragStart(null);
      setDragFrame(null);
      setPendingAnnotation(null);
      setNoteDraft("");
    }
  }, [annotateMode]);

  const overlayPoint = useCallback(
    (event: ReactPointerEvent<HTMLElement>): OverlayPoint | null => {
      if (!api) {
        return null;
      }
      const scene = viewportCoordsToSceneCoords(
        { clientX: event.clientX, clientY: event.clientY },
        api.getAppState(),
      );
      return {
        clientX: event.clientX,
        clientY: event.clientY,
        sceneX: scene.x,
        sceneY: scene.y,
      };
    },
    [api],
  );

  const dragFrameFor = useCallback(
    (start: OverlayPoint, current: OverlayPoint): HighlightFrame | null => {
      const container = containerRef.current;
      if (!container) {
        return null;
      }
      const rect = container.getBoundingClientRect();
      return {
        left: Math.min(start.clientX, current.clientX) - rect.left,
        top: Math.min(start.clientY, current.clientY) - rect.top,
        width: Math.abs(current.clientX - start.clientX),
        height: Math.abs(current.clientY - start.clientY),
      };
    },
    [],
  );

  const handleAnnotatePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!annotateMode || !api) {
        return;
      }
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = overlayPoint(event);
      if (!point) {
        return;
      }
      setPendingAnnotation(null);
      setNoteDraft("");
      dragStartRef.current = point;
      setDragStart(point);
      setDragFrame(dragFrameFor(point, point));
    },
    [annotateMode, api, dragFrameFor, overlayPoint],
  );

  const handleAnnotatePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current) {
        return;
      }
      const point = overlayPoint(event);
      if (!point) {
        return;
      }
      setDragFrame(dragFrameFor(dragStartRef.current, point));
    },
    [dragFrameFor, dragStart, overlayPoint],
  );

  const finishAnnotateDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current || !api) {
        return;
      }
      const point = overlayPoint(event);
      const start = dragStartRef.current;
      dragStartRef.current = null;
      setDragStart(null);
      setDragFrame(null);
      if (!point) {
        return;
      }
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }

      const distance = Math.hypot(
        point.clientX - start.clientX,
        point.clientY - start.clientY,
      );
      const elements = api.getSceneElements();
      let targets: SemanticTarget[] = [];
      let kind: "pin" | "area" = "pin";

      if (distance < 5) {
        const target = semanticTargetAtPoint(elements, {
          x: point.sceneX,
          y: point.sceneY,
        });
        if (target) {
          targets = [target];
        }
      } else {
        kind = "area";
        targets = semanticTargetsInRect(elements, {
          x: Math.min(start.sceneX, point.sceneX),
          y: Math.min(start.sceneY, point.sceneY),
          width: Math.abs(point.sceneX - start.sceneX),
          height: Math.abs(point.sceneY - start.sceneY),
        });
      }

      if (targets.length === 0) {
        return;
      }
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const left = Math.min(
        Math.max(8, point.clientX - rect.left + 8),
        Math.max(8, rect.width - 300),
      );
      const top = Math.min(
        Math.max(8, point.clientY - rect.top + 8),
        Math.max(8, rect.height - 210),
      );
      setPendingAnnotation({ targets, kind, left, top });
      setInlineKind(kind);
      setNoteDraft("");
    },
    [api, overlayPoint],
  );

  const submitInlineAnnotation = useCallback(() => {
    if (
      !pendingAnnotation ||
      !api ||
      !onInlineAnnotation ||
      noteDraft.trim().length === 0
    ) {
      return;
    }
    const elements = api.getSceneElements();
    const byScreen = new Map<string, string[]>();
    for (const target of pendingAnnotation.targets) {
      const bucket = byScreen.get(target.screenId) ?? [];
      bucket.push(...target.elementIds);
      byScreen.set(target.screenId, bucket);
    }
    const targets = [...byScreen.entries()].map(([screenId, elementIds]) => ({
      screenId,
      elementIds: [...new Set(elementIds)],
      rect:
        inlineKind === "area"
          ? selectionArea(elements, elementIds)
          : selectionBounds(elements, elementIds),
    }));
    onInlineAnnotation({
      kind: inlineKind,
      body: noteDraft.trim(),
      targets,
    });
    setPendingAnnotation(null);
    setNoteDraft("");
  }, [api, inlineKind, noteDraft, onInlineAnnotation, pendingAnnotation]);

  const cancelAnnotateDrag = useCallback(() => {
    dragStartRef.current = null;
    setDragStart(null);
    setDragFrame(null);
  }, []);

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
      className="relative h-full w-full overflow-hidden"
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
          className="pointer-events-none absolute z-10 rounded-sm border-2 border-brand-secondary bg-brand-secondary/10 shadow-[0_0_0_1px_rgba(255,255,255,0.8)]"
          style={{
            left: `${highlightFrame.left}px`,
            top: `${highlightFrame.top}px`,
            width: `${highlightFrame.width}px`,
            height: `${highlightFrame.height}px`,
          }}
        />
      ) : null}
      {annotateMode ? (
        <div
          data-testid="annotate-overlay"
          className="absolute inset-0 z-30 cursor-crosshair touch-none"
          onPointerDown={handleAnnotatePointerDown}
          onPointerMove={handleAnnotatePointerMove}
          onPointerUp={finishAnnotateDrag}
          onPointerCancel={cancelAnnotateDrag}
        >
          {dragFrame && dragFrame.width > 1 && dragFrame.height > 1 ? (
            <div
              aria-hidden
              className="pointer-events-none absolute rounded-sm border-2 border-dashed border-primary bg-primary/10"
              style={{
                left: `${dragFrame.left}px`,
                top: `${dragFrame.top}px`,
                width: `${dragFrame.width}px`,
                height: `${dragFrame.height}px`,
              }}
            />
          ) : null}

          {pendingAnnotation ? (
            <div
              data-testid="inline-annotation"
              className="absolute z-40 w-72 space-y-1.5 rounded-lg border bg-card p-2 shadow-xl"
              style={{
                left: `${pendingAnnotation.left}px`,
                top: `${pendingAnnotation.top}px`,
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                New annotation · {pendingAnnotation.targets.length} target
                {pendingAnnotation.targets.length === 1 ? "" : "s"}
              </p>
              <p className="truncate text-[10px] text-muted-foreground">
                {pendingAnnotation.targets
                  .flatMap((target) => target.elementIds)
                  .join(", ")}
              </p>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={inlineKind === "pin" ? "secondary" : "ghost"}
                  className="h-6 flex-1 px-2 text-[11px]"
                  onClick={() => setInlineKind("pin")}
                >
                  Pin
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={inlineKind === "area" ? "secondary" : "ghost"}
                  className="h-6 flex-1 px-2 text-[11px]"
                  onClick={() => setInlineKind("area")}
                >
                  Area
                </Button>
              </div>
              <Textarea
                autoFocus
                aria-label="Canvas annotation note"
                value={noteDraft}
                onChange={(event) => setNoteDraft(event.target.value)}
                placeholder="What should change?"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setPendingAnnotation(null);
                    setNoteDraft("");
                  } else if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.preventDefault();
                    submitInlineAnnotation();
                  }
                }}
              />
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    setPendingAnnotation(null);
                    setNoteDraft("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  disabled={noteDraft.trim().length === 0}
                  onClick={submitInlineAnnotation}
                >
                  Add note
                </Button>
              </div>
            </div>
          ) : (
            <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground shadow-md">
              Click an element or drag an area to annotate
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
