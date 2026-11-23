import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArchiveX,
  ClipboardCopy,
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
import { Dialog } from "@/components/ui/dialog";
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
  const [diffOpen, setDiffOpen] = useState(false);
  const [copied, setCopied] = useState(false);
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
                      <Badge
                        variant="secondary"
                        className="bg-brand-secondary-soft text-brand"
                      >
                        latest
                      </Badge>
                    ) : null}
                    {revision.kind === "baseline" ? (
                      <Badge
                        variant="outline"
                        className="border-blue-200 text-blue-700"
                      >
                        <Monitor aria-hidden />
                        current UI
                      </Badge>
                    ) : null}
                    {revision.currentUi ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700"
                      >
                        <Hammer aria-hidden />
                        current-ui
                      </Badge>
                    ) : null}
                    {revision.approved ? (
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                        <ShieldCheck aria-hidden />
                        approved
                      </Badge>
                    ) : null}
                    {revision.discarded ? (
                      <Badge
                        variant="outline"
                        className="border-slate-300 text-slate-600"
                      >
                        <ArchiveX aria-hidden />
                        discarded
                      </Badge>
                    ) : null}
                    {revision.boardStatus === "pending" ? (
                      <Badge
                        variant="outline"
                        className="border-brand-secondary/50 bg-brand-secondary-soft text-brand"
                      >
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
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="w-full shrink-0 justify-start text-brand hover:bg-brand-secondary-soft"
          onClick={() => setDiffOpen(true)}
        >
          <GitCompare />
          {diffLabel}
        </Button>
      ) : null}

      <Dialog
        open={diffOpen}
        onClose={() => setDiffOpen(false)}
        title={diffLabel}
        description="Semantic diff for this revision"
        footer={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (!diffText) {
                  return;
                }
                void navigator.clipboard?.writeText(diffText).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            >
              <ClipboardCopy />
              {copied ? "Copied" : "Copy diff"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setDiffOpen(false)}
            >
              Close
            </Button>
          </>
        }
      >
        <pre
          data-testid="revision-diff"
          className="whitespace-pre-wrap text-[11px] leading-relaxed"
        >
          {diffText}
        </pre>
      </Dialog>
    </div>
  );
}
