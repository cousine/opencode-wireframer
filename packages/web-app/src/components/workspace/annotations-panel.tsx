import { ClipboardCopy, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Annotation } from "@wireframer/annotation-engine";
import { AnnotationCard } from "./annotation-card";

export interface AnnotationsPanelProps {
  annotations: Annotation[];
  stats: { total: number; open: number; resolved: number };
  prompt: string;
  onToggleStatus: (annotationId: string) => void;
  onUpdateBody: (annotationId: string, body: string) => void;
  onDelete: (annotationId: string) => void;
  onCopyPrompt: () => void;
}

export function AnnotationsPanel({
  annotations,
  stats,
  prompt,
  onToggleStatus,
  onUpdateBody,
  onDelete,
  onCopyPrompt,
}: AnnotationsPanelProps) {
  return (
    <div className="space-y-2">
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

      {annotations.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No annotations for this revision yet.
        </p>
      ) : (
        <div className="space-y-2">
          {annotations.map((annotation, index) => (
            <AnnotationCard
              key={annotation.id}
              annotation={annotation}
              index={index + 1}
              onToggleStatus={onToggleStatus}
              onUpdateBody={onUpdateBody}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      <details className="rounded-md border bg-card p-2 shadow-xs">
        <summary className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <FileText className="size-3" aria-hidden />
          Revision prompt
        </summary>
        <pre
          data-testid="annotation-prompt"
          className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-[10px] leading-relaxed"
        >
          {prompt}
        </pre>
      </details>
    </div>
  );
}
