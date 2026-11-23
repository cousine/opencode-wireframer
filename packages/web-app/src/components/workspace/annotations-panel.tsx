import { useEffect, useRef, useState } from "react";
import { Bot, ClipboardCopy, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  annotationSource,
  type Annotation,
} from "@wireframer/annotation-engine";
import { AnnotationCard } from "./annotation-card";

export interface AnnotationsPanelProps {
  annotations: Annotation[];
  stats: { total: number; open: number; resolved: number };
  prompt: string;
  focusedAnnotationId: string | null;
  flashNonce: number;
  reviewer: string;
  onReply: (annotationId: string, body: string) => void;
  onApproveSuggestion: (
    annotationId: string,
    selectedOption?: string,
  ) => void;
  onToggleStatus: (annotationId: string) => void;
  onUpdateBody: (annotationId: string, body: string) => void;
  onDelete: (annotationId: string) => void;
  onFocusAnnotation: (annotationId: string) => void;
  onCopyPrompt: () => void;
}

export function AnnotationsPanel({
  annotations,
  stats,
  prompt,
  focusedAnnotationId,
  flashNonce,
  reviewer,
  onReply,
  onApproveSuggestion,
  onToggleStatus,
  onUpdateBody,
  onDelete,
  onFocusAnnotation,
  onCopyPrompt,
}: AnnotationsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [flashingId, setFlashingId] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);

  useEffect(() => {
    if (!focusedAnnotationId) {
      return;
    }
    const target = panelRef.current?.querySelector<HTMLElement>(
      `[data-annotation-id="${focusedAnnotationId}"]`,
    );
    if (typeof target?.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    setFlashingId(focusedAnnotationId);
    const timer = setTimeout(() => setFlashingId(null), 1200);
    return () => clearTimeout(timer);
  }, [flashNonce, focusedAnnotationId]);
  const agentNotes = annotations.filter(
    (annotation) => annotationSource(annotation) === "agent",
  );
  const reviewNotes = annotations.filter(
    (annotation) => annotationSource(annotation) !== "agent",
  );
  const agentOpen = agentNotes.filter(
    (annotation) => annotation.status === "open",
  ).length;
  const indexOf = (annotationId: string) =>
    annotations.findIndex((annotation) => annotation.id === annotationId) + 1;

  return (
    <div ref={panelRef} className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span data-testid="annotation-stats">
          {stats.open} open · {stats.resolved} resolved
        </span>
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-2 text-[11px]"
          onClick={onCopyPrompt}
          disabled={stats.open === 0}
        >
          <ClipboardCopy />
          Copy prompt
        </Button>
      </div>

      {agentNotes.length > 0 ? (
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            <Bot className="size-3" aria-hidden />
            Agent feedback · {agentOpen} open
          </div>
          {agentNotes.map((annotation) => (
            <AnnotationCard
              key={annotation.id}
              annotation={annotation}
              index={indexOf(annotation.id)}
              flashing={flashingId === annotation.id}
              onSelect={onFocusAnnotation}
              reviewer={reviewer}
              onReply={onReply}
              onApproveSuggestion={onApproveSuggestion}
              onToggleStatus={onToggleStatus}
              onUpdateBody={onUpdateBody}
              onDelete={onDelete}
            />
          ))}
        </section>
      ) : null}

      {reviewNotes.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No annotations for this revision yet.
        </p>
      ) : (
        <div className="space-y-2">
          {reviewNotes.map((annotation) => (
            <AnnotationCard
              key={annotation.id}
              annotation={annotation}
              index={indexOf(annotation.id)}
              flashing={flashingId === annotation.id}
              onSelect={onFocusAnnotation}
              reviewer={reviewer}
              onReply={onReply}
              onApproveSuggestion={onApproveSuggestion}
              onToggleStatus={onToggleStatus}
              onUpdateBody={onUpdateBody}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="w-full justify-start border border-brand-secondary bg-brand-secondary-soft text-brand hover:bg-brand-secondary-soft-hover"
        onClick={() => setPromptOpen(true)}
      >
        <FileText />
        Revision prompt
      </Button>

      <Dialog
        open={promptOpen}
        onClose={() => setPromptOpen(false)}
        title="Revision prompt"
        description="What the agent will address"
        footer={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCopyPrompt}
              disabled={stats.open === 0}
            >
              <ClipboardCopy />
              Copy prompt
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setPromptOpen(false)}
            >
              Close
            </Button>
          </>
        }
      >
        <pre
          data-testid="annotation-prompt"
          className="whitespace-pre-wrap text-[11px] leading-relaxed"
        >
          {prompt}
        </pre>
      </Dialog>
    </div>
  );
}
