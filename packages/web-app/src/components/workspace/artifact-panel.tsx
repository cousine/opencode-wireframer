import { useState } from "react";
import { Boxes, GitBranch } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RevisionSummary } from "@wireframer/core";
import { ArtifactCard, type ArtifactCardProps } from "./artifact-card";
import { RevisionHistory } from "./revision-history";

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
  const [tab, setTab] = useState("artifact");

  return (
    <Tabs value={tab} onValueChange={setTab} className="shrink-0 gap-1.5">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="artifact">
          <Boxes aria-hidden />
          Artifact
        </TabsTrigger>
        <TabsTrigger value="revisions">
          <GitBranch aria-hidden />
          Revisions
        </TabsTrigger>
      </TabsList>

      <TabsContent value="artifact">
        <ArtifactCard {...card} />
      </TabsContent>

      <TabsContent value="revisions">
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
      </TabsContent>
    </Tabs>
  );
}
