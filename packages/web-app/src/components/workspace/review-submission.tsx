import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";

export const DEFAULT_REVIEW_SUBMIT_HINT =
  "Sends the open notes to the agent session. Without a live session they are saved for wireframe_review.";

export interface ReviewSubmissionProps {
  canSubmit: boolean;
  submitting: boolean;
  hint?: string | null;
  onSubmit: () => void;
}

export function ReviewSubmission({
  canSubmit,
  submitting,
  hint,
  onSubmit,
}: ReviewSubmissionProps) {
  return (
    <div className="space-y-1.5 border-t pt-2">
      <Button
        size="sm"
        className="w-full"
        onClick={onSubmit}
        disabled={!canSubmit || submitting}
      >
        {submitting ? <Loader2 className="animate-spin" /> : <Send />}
        {submitting ? "Submitting…" : "Submit review to agent"}
      </Button>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        {hint ?? DEFAULT_REVIEW_SUBMIT_HINT}
      </p>
    </div>
  );
}
