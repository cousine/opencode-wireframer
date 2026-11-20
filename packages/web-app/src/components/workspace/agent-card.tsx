import { Bot, CheckCircle2, Loader2, Square } from "lucide-react";
import type { AgentState } from "@wireframer/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReviewSubmission } from "./review-submission";

export interface AgentCardProps {
  state: AgentState | null;
  interrupting: boolean;
  onInterrupt: () => void;
  canSubmitReview: boolean;
  submittingReview: boolean;
  reviewSubmitHint: string | null;
  onSubmitReview: () => void;
}

export function AgentCard({
  state,
  interrupting,
  onInterrupt,
  canSubmitReview,
  submittingReview,
  reviewSubmitHint,
  onSubmitReview,
}: AgentCardProps) {
  const connected = state?.connected === true;
  const working = state?.status === "working";
  const agent = connected ? (state?.agent ?? "default") : "No agent session";
  const model = connected ? (state?.model ?? "model unknown") : null;

  return (
    <div className="space-y-2 rounded-lg border bg-card p-2.5 shadow-xs">
      <div className="flex items-center gap-1.5">
        <Bot className="size-3.5" aria-hidden />
        <span className="text-[10px] font-semibold uppercase tracking-wide text-foreground/60">
          Agent
        </span>
        <span className="ml-auto">
          {!connected ? (
            <Badge variant="outline">No live session</Badge>
          ) : working ? (
            <Badge variant="secondary">
              <Loader2 className="animate-spin" aria-hidden />
              Working
            </Badge>
          ) : (
            <Badge variant="outline" className="text-emerald-700">
              <CheckCircle2 aria-hidden />
              Ready
            </Badge>
          )}
        </span>
      </div>

      <div className="space-y-0.5">
        <p className="text-xs font-medium">{agent}</p>
        {model ? (
          <p className="truncate text-[10px] text-muted-foreground">{model}</p>
        ) : (
          <p className="text-[10px] text-muted-foreground">
            Open the board from an agent session to see live state.
          </p>
        )}
      </div>

      <Button
        size="sm"
        variant="outline"
        className="w-full"
        onClick={onInterrupt}
        disabled={!working || interrupting}
      >
        {interrupting ? <Loader2 className="animate-spin" /> : <Square />}
        {interrupting ? "Interrupting…" : "Interrupt"}
      </Button>

      <ReviewSubmission
        canSubmit={canSubmitReview}
        submitting={submittingReview}
        hint={reviewSubmitHint}
        onSubmit={onSubmitReview}
      />
    </div>
  );
}
