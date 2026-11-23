import {
  Bot,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  Square,
} from "lucide-react";
import type { AgentCatalog, AgentState } from "@wireframer/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEFAULT_REVIEW_SUBMIT_HINT } from "./review-submission";
import { SelectField } from "./select-field";

export interface AgentCardProps {
  state: AgentState | null;
  catalog: AgentCatalog | null;
  switching: boolean;
  reconnecting: boolean;
  onSwitchAgent: (agent: string) => void;
  onSwitchModel: (model: string) => void;
  onReconnect: () => void;
  interrupting: boolean;
  onInterrupt: () => void;
  canSubmitReview: boolean;
  submittingReview: boolean;
  reviewSubmitHint: string | null;
  onSubmitReview: () => void;
}

function uniqueOptions(values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const options: Array<{ value: string; label: string }> = [];
  for (const value of values) {
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    options.push({ value, label: value });
  }
  return options;
}

export function AgentCard({
  state,
  catalog,
  switching,
  reconnecting,
  onSwitchAgent,
  onSwitchModel,
  onReconnect,
  interrupting,
  onInterrupt,
  canSubmitReview,
  submittingReview,
  reviewSubmitHint,
  onSubmitReview,
}: AgentCardProps) {
  const connected = state?.connected === true;
  const working = state?.status === "working";
  const agentOptions = uniqueOptions([
    state?.agent,
    ...(catalog?.agents ?? []),
  ]);
  const modelOptions = uniqueOptions([
    state?.model,
    ...(catalog?.models ?? []),
  ]);

  return (
    <div className="shrink-0 space-y-2 rounded-lg border bg-card p-2.5 shadow-xs">
      <div className="flex items-center gap-1.5">
        <Bot className="size-3.5 text-brand" aria-hidden />
        <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-mid">
          Agent
        </span>
        <span className="ml-auto">
          {!connected ? (
            <Badge variant="outline">No live session</Badge>
          ) : working ? (
            <Badge
              variant="secondary"
              className="border-brand-cyan/40 bg-brand-soft text-brand-dark"
            >
              <Loader2 className="animate-spin" aria-hidden />
              Working
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              <CheckCircle2 aria-hidden />
              Ready
            </Badge>
          )}
        </span>
      </div>

      {!connected ? (
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={onReconnect}
          disabled={reconnecting}
        >
          {reconnecting ? (
            <Loader2 className="animate-spin" />
          ) : (
            <RefreshCw />
          )}
          {reconnecting ? "Reconnecting…" : "Reconnect session"}
        </Button>
      ) : null}

      <SelectField
        label="Agent"
        value={state?.agent ?? ""}
        options={agentOptions}
        placeholder="No live session"
        disabled={!connected || switching}
        onChange={onSwitchAgent}
      />
      <SelectField
        label="Model"
        value={state?.model ?? ""}
        options={modelOptions}
        placeholder="No live session"
        disabled={!connected || switching}
        onChange={onSwitchModel}
      />

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={onInterrupt}
          disabled={!working || interrupting}
        >
          {interrupting ? <Loader2 className="animate-spin" /> : <Square />}
          {interrupting ? "Interrupting…" : "Interrupt"}
        </Button>
        <Button
          size="sm"
          className="flex-1"
          onClick={onSubmitReview}
          disabled={!canSubmitReview || submittingReview}
          aria-label="Submit review to agent"
        >
          {submittingReview ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Send />
          )}
          {submittingReview ? "Submitting…" : "Submit review"}
        </Button>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        {reviewSubmitHint ?? DEFAULT_REVIEW_SUBMIT_HINT}
      </p>
    </div>
  );
}
