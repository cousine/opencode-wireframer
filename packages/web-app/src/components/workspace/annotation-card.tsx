import { useState } from "react";
import {
  Bot,
  Check,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  annotationSource,
  type Annotation,
} from "@wireframer/annotation-engine";

export interface AnnotationCardProps {
  annotation: Annotation;
  /** 1-based position in the current list, shown as the board marker number. */
  index: number;
  /** The short pulse after navigating here from the board. */
  flashing?: boolean;
  /** Clicking the card focuses the annotation on the board. */
  onSelect?: (annotationId: string) => void;
  onToggleStatus: (annotationId: string) => void;
  onUpdateBody: (annotationId: string, body: string) => void;
  onDelete: (annotationId: string) => void;
}

export function AnnotationCard({
  annotation,
  index,
  flashing = false,
  onSelect,
  onToggleStatus,
  onUpdateBody,
  onDelete,
}: AnnotationCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(annotation.body);
  const targetIds = [
    ...(annotation.target.wireframeElementIds ?? []),
    ...(annotation.target.wireframeElementId
      ? [annotation.target.wireframeElementId]
      : []),
  ].filter((id, index, ids) => ids.indexOf(id) === index);
  const target =
    targetIds.length === 0
      ? "on the screen"
      : targetIds.length <= 3
        ? `on ${targetIds.join(", ")}`
        : `on ${targetIds.length} elements`;
  const resolved = annotation.status === "resolved";
  const isAgent = annotationSource(annotation) === "agent";

  return (
    <article
      className={cn(
        "space-y-1.5 rounded-md border bg-card p-2 text-xs shadow-xs",
        flashing && "annotation-flash",
        onSelect && "cursor-pointer transition-colors hover:border-primary/40",
      )}
      data-annotation-id={annotation.id}
      data-source={isAgent ? "agent" : "reviewer"}
      title={onSelect ? "Click to focus this annotation on the board" : undefined}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button, textarea, input, a")) {
          return;
        }
        onSelect?.(annotation.id);
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className={
            isAgent
              ? "flex size-5 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-100 text-[10px] font-semibold text-blue-900"
              : "flex size-5 shrink-0 items-center justify-center rounded-full border bg-amber-100 text-[10px] font-semibold text-amber-900"
          }
        >
          {index}
        </span>
        <code className="truncate font-mono text-[11px]">{annotation.id}</code>
        {isAgent ? (
          <Badge
            variant="outline"
            className="ml-auto shrink-0 border-blue-300 text-blue-700"
          >
            <Bot aria-hidden />
            agent
          </Badge>
        ) : null}
        <Badge
          variant="outline"
          className={isAgent ? "shrink-0" : "ml-auto shrink-0"}
        >
          {annotation.kind}
        </Badge>
      </div>

      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            aria-label={`Edit note ${annotation.id}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex gap-1">
            <Button
              size="sm"
              className="h-6 px-2 text-[11px]"
              disabled={draft.trim().length === 0}
              onClick={() => {
                onUpdateBody(annotation.id, draft.trim());
                setEditing(false);
              }}
            >
              <Check />
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setDraft(annotation.body);
                setEditing(false);
              }}
            >
              <X />
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <p className={resolved ? "text-muted-foreground line-through" : ""}>
          {annotation.body}
        </p>
      )}

      <p className="text-[10px] text-muted-foreground">
        {annotation.target.screenId} · {target}
        {annotation.author ? ` · ${annotation.author}` : ""}
      </p>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px]"
          onClick={() => onToggleStatus(annotation.id)}
        >
          {resolved ? <RotateCcw /> : <Check />}
          {resolved ? "Reopen" : isAgent ? "Dismiss" : "Resolve"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px]"
          onClick={() => {
            setDraft(annotation.body);
            setEditing(true);
          }}
        >
          <Pencil />
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px] text-muted-foreground"
          onClick={() => onDelete(annotation.id)}
        >
          <Trash2 />
          Delete
        </Button>
      </div>
    </article>
  );
}
