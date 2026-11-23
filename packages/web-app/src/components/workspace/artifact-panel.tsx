import { Boxes, GitBranch } from "lucide-react";
import type { RevisionSummary } from "@wireframer/core";
import { ArtifactCard, type ArtifactCardProps } from "./artifact-card";
import { RevisionHistory } from "./revision-history";
import { SectionHeading } from "./section-heading";

export interface ArtifactPanelProps extends ArtifactCardProps {
  revisions: RevisionSummary[];
  viewedRevisionId: string | null;
  canDiscard: boolean;
  discarding: boolean;
  discardHint: string | null;
  diffText: string | null;
  diffLabel: string;
  onSelectRevision: (revisionId: string) => void;
  onDiscardRevision: () => void;
}

export function ArtifactPanel({
  revisions,
  viewedRevisionId,
  canDiscard,
  discarding,
  discardHint,
  diffText,
  diffLabel,
  onSelectRevision,
  onDiscardRevision,
  ...card
}: ArtifactPanelProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <section className="shrink-0 space-y-1.5">
        <SectionHeading icon={Boxes} iconClassName="text-indigo-600">
          Artifact
        </SectionHeading>
        <ArtifactCard {...card} />
      </section>

      <section className="flex min-h-0 flex-1 flex-col gap-1.5">
        <SectionHeading icon={GitBranch} iconClassName="text-violet-600">
          Revisions
        </SectionHeading>
        <div className="min-h-0 flex-1">
          <RevisionHistory
            revisions={revisions}
            viewedRevisionId={viewedRevisionId}
            canDiscard={canDiscard}
            discarding={discarding}
            discardHint={discardHint}
            diffText={diffText}
            diffLabel={diffLabel}
            onSelect={onSelectRevision}
            onDiscard={onDiscardRevision}
          />
        </div>
      </section>
    </div>
  );
}
