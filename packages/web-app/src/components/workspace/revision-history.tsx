import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArchiveX,
  Clock,
  GitCompare,
  Loader2,
  Monitor,
  Radio,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { RevisionSummary } from "@wireframer/core";

export interface RevisionHistoryProps {
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  canDiscard: boolean;
  discarding: boolean;
  discardHint: string | null;
  diffText: string | null;
  diffLabel: string;
  reviewer: string;
  onReviewerChange: (value: string) => void;
  onSelect: (revisionId: string) => void;
  onApprove: () => void;
  onDiscard: () => void;
}

export function RevisionHistory({
  revisions,
  viewedRevisionId,
  canApprove,
  approving,
  approvalHint,
  canDiscard,
  discarding,
  discardHint,
  diffText,
  diffLabel,
  reviewer,
  onReviewerChange,
  onSelect,
  onApprove,
  onDiscard,
}: RevisionHistoryProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setConfirming(false);
  }, [viewedRevisionId]);

  return (
    <div className="space-y-2 rounded-lg border bg-card p-3 shadow-xs">
      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <Radio className="size-3 text-emerald-600" aria-hidden />
        Auto-reload on
      </div>

      {revisions.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No artifact revisions loaded.
        </p>
      ) : (
        <ul className="space-y-1">
          {revisions.map((revision) => (
            <li key={revision.id}>
              <button
                type="button"
                onClick={() => onSelect(revision.id)}
                className={cn(
                  "w-full rounded-md border px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60",
                  revision.id === viewedRevisionId &&
                    "border-primary bg-muted/60",
                  revision.discarded && "opacity-60",
                )}
              >
                <span className="flex flex-wrap items-center gap-1.5">
                  <code className="font-mono">{revision.id}</code>
                  {revision.current ? (
                    <Badge variant="secondary">current</Badge>
                  ) : null}
                  {revision.kind === "baseline" ? (
                    <Badge variant="outline">
                      <Monitor aria-hidden />
                      current UI
                    </Badge>
                  ) : null}
                  {revision.approved ? (
                    <Badge>
                      <ShieldCheck aria-hidden />
                      approved
                    </Badge>
                  ) : null}
                  {revision.discarded ? (
                    <Badge variant="outline">
                      <ArchiveX aria-hidden />
                      discarded
                    </Badge>
                  ) : null}
                  {revision.boardStatus === "pending" ? (
                    <Badge variant="outline">
                      <Clock aria-hidden />
                      pending
                    </Badge>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[10px] text-muted-foreground">
                  {revision.open} open · {revision.resolved} resolved
                  {revision.basedOn ? ` · from ${revision.basedOn}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="block space-y-1">
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <User className="size-3" aria-hidden />
          Reviewer (optional)
        </span>
        <Input
          aria-label="Reviewer name"
          value={reviewer}
          placeholder="Your name"
          onChange={(event) => onReviewerChange(event.target.value)}
        />
      </label>

      <Button
        size="sm"
        className="w-full"
        onClick={onApprove}
        disabled={!canApprove}
      >
        {approving ? "Approving…" : "Approve current revision"}
      </Button>
      {!canApprove && approvalHint ? (
        <p className="text-[10px] text-muted-foreground">{approvalHint}</p>
      ) : null}

      <Button
        size="sm"
        variant="outline"
        className={cn(
          "w-full",
          confirming && "border-destructive text-destructive",
        )}
        onClick={() => {
          if (!confirming) {
            setConfirming(true);
            return;
          }
          setConfirming(false);
          onDiscard();
        }}
        disabled={!canDiscard || discarding}
      >
        {discarding ? <Loader2 className="animate-spin" /> : null}
        {!discarding && confirming ? <AlertTriangle /> : null}
        {!discarding && !confirming ? <Trash2 /> : null}
        {discarding
          ? "Discarding…"
          : confirming
            ? "Confirm discard"
            : "Discard revision"}
      </Button>
      {!canDiscard && discardHint ? (
        <p className="text-[10px] text-muted-foreground">{discardHint}</p>
      ) : null}

      {diffText ? (
        <details className="rounded-md border bg-muted/30 p-2">
          <summary className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <GitCompare className="size-3" aria-hidden />
            {diffLabel}
          </summary>
          <pre
            data-testid="revision-diff"
            className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[10px] leading-relaxed"
          >
            {diffText}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
