import { useState } from "react";
import { MousePointer2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export interface AnnotationComposerProps {
  /** Human-readable selected target, or null when nothing is selected. */
  target: string | null;
  onSubmit: (body: string) => void;
}

export function AnnotationComposer({ target, onSubmit }: AnnotationComposerProps) {
  const [body, setBody] = useState("");
  const trimmed = body.trim();

  const submit = () => {
    if (!target || trimmed.length === 0) {
      return;
    }
    onSubmit(trimmed);
    setBody("");
  };

  return (
    <div className="space-y-1.5 rounded-md border bg-card p-2 shadow-xs">
      <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <MousePointer2 className="size-3" aria-hidden />
        {target ? `Target: ${target}` : "Select an element to add a note."}
      </p>
      <Textarea
        aria-label="Annotation note"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="What should change?"
        disabled={!target}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <Button
        size="sm"
        className="h-6 px-2 text-[11px]"
        onClick={submit}
        disabled={!target || trimmed.length === 0}
      >
        <Plus />
        Add note
      </Button>
    </div>
  );
}
