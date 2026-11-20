import { useState } from "react";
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
    <div className="space-y-1.5 rounded-md border p-2">
      <p className="text-[10px] text-muted-foreground">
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
        Add note
      </Button>
    </div>
  );
}
