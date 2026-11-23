import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArchiveX,
  Clock,
  GitCompare,
  Hammer,
  Loader2,
  Monitor,
  Radio,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RevisionSummary } from "@wireframer/core";

export interface RevisionHistoryProps {
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canDiscard: boolean;
  discarding: boolean;
  discardHint: string | null;
  diffText: string | null;
  diffLabel: string;
  onSelect: (revisionId: string) => void;
  onDiscard: () => void;
}

export function RevisionHistory({
  revisions,
  viewedRevisionId,
  canDiscard,
  discarding,
  discardHint,
  diffText,
  diffLabel,
  onSelect,
  onDiscard,
}: RevisionHistoryProps) {
  const [confirming, setConfirming] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirming(false);
  }, [viewedRevisionId]);

  useEffect(() => {
    const target = listRef.current?.querySelector<HTMLElement>(
      `[data-revision-id="${viewedRevisionId}"]`,
    );
    if (typeof target?.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [revisions.length, viewedRevisionId]);

  return (
    <div
      data-testid="revision-history-card"
      className="flex h-full min-h-0 flex-col gap-2 overflow-hidden rounded-lg border bg-card p-3 shadow-xs"
    >
      <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-muted-foreground">
        <Radio className="size-3 text-emerald-600" aria-hidden />
        Auto-reload on
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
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
                  data-revision-id={revision.id}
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
                      <Badge variant="secondary">latest</Badge>
                    ) : null}
                    {revision.kind === "baseline" ? (
                      <Badge variant="outline">
                        <Monitor aria-hidden />
                        current UI
                      </Badge>
                    ) : null}
                    {revision.currentUi ? (
                      <Badge variant="outline">
                        <Hammer aria-hidden />
                        current-ui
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
      </div>

      <Button
        size="sm"
        variant="outline"
        className={cn(
          "w-full shrink-0",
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
        <details className="shrink-0 rounded-md border bg-muted/30 p-2">
          <summary className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <GitCompare className="size-3" aria-hidden />
            {diffLabel}
          </summary>
          <pre
            data-testid="revision-diff"
            className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap text-[10px] leading-relaxed"
          >
            {diffText}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
