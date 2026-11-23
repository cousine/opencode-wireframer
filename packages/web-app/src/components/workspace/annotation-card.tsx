import { useState } from "react";
import {
  Bot,
  Check,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  /** Reviewer name recorded on replies. */
  reviewer: string;
  onReply: (annotationId: string, body: string) => void;
  onApproveSuggestion: (
    annotationId: string,
    selectedOption?: string,
  ) => void;
  onToggleStatus: (annotationId: string) => void;
  onUpdateBody: (annotationId: string, body: string) => void;
  onDelete: (annotationId: string) => void;
}

export function AnnotationCard({
  annotation,
  index,
  flashing = false,
  onSelect,
  reviewer,
  onReply,
  onApproveSuggestion,
  onToggleStatus,
  onUpdateBody,
  onDelete,
}: AnnotationCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(annotation.body);
  const [replying, setReplying] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const suggestion = annotation.suggestion;
  const [selectedOption, setSelectedOption] = useState(
    suggestion?.selectedOption ?? "",
  );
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
  const replies = annotation.replies ?? [];
  const replyAuthor = reviewer.trim() || "reviewer";

  const submitReply = () => {
    const body = replyDraft.trim();
    if (!body) {
      return;
    }
    onReply(annotation.id, body);
    setReplyDraft("");
    setReplying(false);
  };

  return (
    <article
      className={cn(
        "space-y-1.5 rounded-md border border-l-2 bg-card p-2 text-xs shadow-xs",
        isAgent ? "border-l-blue-400" : "border-l-brand-secondary",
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
              ? "flex size-5 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-[10px] font-semibold text-blue-900"
              : "flex size-5 shrink-0 items-center justify-center rounded-full border border-brand-secondary bg-brand-secondary-soft text-[10px] font-semibold text-brand"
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
        {suggestion ? (
          <Badge
            variant="outline"
            className="shrink-0 border-blue-300 text-blue-700"
          >
            <Sparkles aria-hidden />
            suggestion
          </Badge>
        ) : null}
        {replies.length > 0 ? (
          <Badge variant="outline" className="shrink-0">
            <MessageSquare aria-hidden />
            {replies.length}
          </Badge>
        ) : null}
        <Badge
          variant="outline"
          className={isAgent ? "shrink-0" : "shrink-0"}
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

      {suggestion ? (
        <div className="space-y-1.5 rounded-md border border-blue-200 bg-blue-50/60 p-2">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            <Sparkles className="size-3" aria-hidden />
            {suggestion.approved
              ? "Suggestion approved"
              : "Agent suggestion"}
          </div>
          {suggestion.options.length > 0 ? (
            <div className="space-y-1">
              {suggestion.options.map((option) => (
                <label
                  key={option}
                  className="flex cursor-pointer items-start gap-1.5 text-[11px]"
                >
                  <input
                    type="radio"
                    name={`suggestion-${annotation.id}`}
                    value={option}
                    checked={selectedOption === option}
                    disabled={suggestion.approved === true}
                    onChange={() => setSelectedOption(option)}
                    className="mt-0.5 accent-blue-600"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          ) : null}
          {suggestion.approved ? (
            <p className="text-[10px] text-blue-900">
              {suggestion.selectedOption
                ? `Selected: ${suggestion.selectedOption}`
                : "Approved as proposed"}
              {suggestion.approvedBy
                ? ` · ${suggestion.approvedBy}`
                : ""}
            </p>
          ) : (
            <Button
              size="sm"
              className="h-6 px-2 text-[11px]"
              disabled={
                suggestion.options.length > 0 && selectedOption.length === 0
              }
              onClick={() =>
                onApproveSuggestion(
                  annotation.id,
                  selectedOption || undefined,
                )
              }
            >
              <Check />
              Approve suggestion
            </Button>
          )}
        </div>
      ) : null}

      {replies.length > 0 ? (
        <div className="space-y-1 rounded-md bg-muted/40 p-1.5">
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <MessageSquare className="size-3" aria-hidden />
            {replies.length} repl{replies.length === 1 ? "y" : "ies"}
          </div>
          {replies.map((reply) => {
            const source = reply.source ?? "reviewer";
            const agent = source === "agent";
            return (
              <div
                key={reply.id}
                className={
                  agent
                    ? "rounded-md border border-blue-200 bg-blue-50/60 px-1.5 py-1"
                    : "rounded-md border border-brand-secondary/50 bg-brand-secondary-soft/60 px-1.5 py-1"
                }
              >
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="font-medium">
                    {reply.author ?? source}
                  </span>
                  <span
                    className={
                      agent ? "text-blue-700" : "text-brand"
                    }
                  >
                    {source}
                  </span>
                  <span className="ml-auto text-muted-foreground">
                    {new Date(reply.createdAt).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-[11px]">{reply.body}</p>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="ghost"
          className={
            isAgent
              ? "h-6 px-2 text-[11px] text-blue-700 hover:bg-blue-50"
              : "h-6 px-2 text-[11px] text-emerald-700 hover:bg-emerald-50"
          }
          onClick={() => onToggleStatus(annotation.id)}
        >
          {resolved ? <RotateCcw /> : <Check />}
          {resolved ? "Reopen" : isAgent ? "Dismiss" : "Resolve"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px] text-brand hover:bg-brand-primary/10"
          onClick={() => {
            setReplyDraft("");
            setReplying(true);
          }}
        >
          <MessageSquare />
          Reply
        </Button>
        {!isAgent ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[11px] text-brand hover:bg-brand-primary/10"
            onClick={() => {
              setDraft(annotation.body);
              setEditing(true);
            }}
          >
            <Pencil />
            Edit
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[11px] text-red-700 hover:bg-red-50"
          onClick={() => onDelete(annotation.id)}
        >
          <Trash2 />
          Delete
        </Button>
      </div>

      {replying ? (
        <div className="space-y-1.5 border-t pt-1.5">
          <Input
            autoFocus
            aria-label={`Reply to ${annotation.id}`}
            value={replyDraft}
            placeholder={`Reply as ${replyAuthor}…`}
            onChange={(event) => setReplyDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submitReply();
              } else if (event.key === "Escape") {
                event.preventDefault();
                setReplyDraft("");
                setReplying(false);
              }
            }}
          />
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setReplyDraft("");
                setReplying(false);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-6 px-2 text-[11px]"
              disabled={replyDraft.trim().length === 0}
              onClick={submitReply}
            >
              <Send />
              Send
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
