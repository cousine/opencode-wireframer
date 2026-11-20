import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Annotation } from "@wireframer/annotation-engine";

export interface AnnotationCardProps {
  annotation: Annotation;
  /** 1-based position in the current list, shown as the board marker number. */
  index: number;
  onToggleStatus: (annotationId: string) => void;
}

export function AnnotationCard({
  annotation,
  index,
  onToggleStatus,
}: AnnotationCardProps) {
  const target = annotation.target.wireframeElementId
    ? `on ${annotation.target.wireframeElementId}`
    : "on the screen";
  const resolved = annotation.status === "resolved";

  return (
    <article
      className="space-y-1.5 rounded-md border p-2 text-xs"
      data-annotation-id={annotation.id}
    >
      <div className="flex items-center gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full border bg-amber-100 text-[10px] font-semibold text-amber-900">
          {index}
        </span>
        <code className="truncate font-mono text-[11px]">{annotation.id}</code>
        <Badge variant="outline" className="ml-auto shrink-0">
          {annotation.kind}
        </Badge>
      </div>
      <p className={resolved ? "text-muted-foreground line-through" : ""}>
        {annotation.body}
      </p>
      <p className="text-[10px] text-muted-foreground">
        {annotation.target.screenId} · {target}
        {annotation.author ? ` · ${annotation.author}` : ""}
      </p>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-2 text-[11px]"
        onClick={() => onToggleStatus(annotation.id)}
      >
        {resolved ? "Reopen" : "Resolve"}
      </Button>
    </article>
  );
}
