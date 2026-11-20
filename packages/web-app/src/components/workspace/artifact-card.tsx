import { CheckCircle2, Hammer, Lock, ShieldCheck, Unlock } from "lucide-react";
import type { ArtifactSummary } from "@wireframer/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectField } from "./select-field";

export interface ArtifactCardProps {
  artifactId: string;
  artifacts: ArtifactSummary[];
  title: string;
  revisionId: string;
  source: "fixture" | "artifact";
  isCurrentRevision: boolean;
  boardStatus: "pending" | "attached" | "local";
  mode: "edit" | "review";
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  canBuild: boolean;
  building: boolean;
  buildHint: string | null;
  reviewer: string;
  onReviewerChange: (value: string) => void;
  onSelectArtifact: (artifactId: string) => void;
  onToggleMode: () => void;
  onApprove: () => void;
  onBuild: () => void;
}

const BOARD_LABEL: Record<ArtifactCardProps["boardStatus"], string> = {
  pending: "board pending",
  attached: "board attached",
  local: "local only",
};

export function ArtifactCard({
  artifactId,
  artifacts,
  title,
  revisionId,
  source,
  isCurrentRevision,
  boardStatus,
  mode,
  canApprove,
  approving,
  approvalHint,
  canBuild,
  building,
  buildHint,
  reviewer,
  onReviewerChange,
  onSelectArtifact,
  onToggleMode,
  onApprove,
  onBuild,
}: ArtifactCardProps) {
  const artifactOptions = artifacts.map((artifact) => ({
    value: artifact.artifactId,
    label: artifact.artifactId,
  }));
  if (!artifactOptions.some((option) => option.value === artifactId)) {
    artifactOptions.unshift({ value: artifactId, label: artifactId });
  }

  const stateLabel =
    source === "fixture"
      ? "local"
      : isCurrentRevision
        ? "current"
        : "historical";
  const reviewMode = mode === "review";

  return (
    <div className="space-y-2 rounded-md border bg-card p-2.5 text-xs shadow-xs">
      <SelectField
        label="Artifact"
        value={artifactId}
        options={artifactOptions}
        placeholder="Select an artifact"
        onChange={onSelectArtifact}
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" data-testid="viewed-revision">
          {revisionId}
        </Badge>
        <Badge
          variant={isCurrentRevision ? "default" : "outline"}
          data-testid="artifact-current-state"
        >
          {stateLabel}
        </Badge>
        <Badge variant={boardStatus === "attached" ? "default" : "outline"}>
          {BOARD_LABEL[boardStatus]}
        </Badge>
        <Button
          size="sm"
          variant={reviewMode ? "default" : "outline"}
          className="ml-auto h-6 px-2 text-[11px]"
          aria-pressed={reviewMode}
          title={
            reviewMode
              ? "Switch to edit mode: wireframe objects become editable."
              : "Switch to review mode: wireframe objects are locked, notes stay editable."
          }
          onClick={onToggleMode}
        >
          {reviewMode ? <Unlock /> : <Lock />}
          {reviewMode ? "Review mode" : "Edit mode"}
        </Button>
      </div>

      <p className="font-medium">{title}</p>

      <label className="block space-y-1">
        <span className="text-[10px] text-muted-foreground">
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
        variant="secondary"
        className="w-full"
        onClick={onApprove}
        disabled={!canApprove}
      >
        {approving ? (
          <CheckCircle2 className="animate-pulse" />
        ) : (
          <ShieldCheck />
        )}
        {approving ? "Approving…" : "Approve revision"}
      </Button>
      {!canApprove && approvalHint ? (
        <p className="text-[10px] text-muted-foreground">{approvalHint}</p>
      ) : null}

      <Button
        size="sm"
        className="w-full"
        onClick={onBuild}
        disabled={!canBuild}
        title={
          canBuild
            ? "Switch to the build agent and implement the approved revision."
            : (buildHint ?? "Build requires an approved current revision.")
        }
      >
        <Hammer />
        {building ? "Starting build…" : "Build approved revision"}
      </Button>
      {!canBuild && buildHint ? (
        <p className="text-[10px] text-muted-foreground">{buildHint}</p>
      ) : null}
    </div>
  );
}
