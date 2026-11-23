import {
  CheckCircle2,
  Hammer,
  Loader2,
  Lock,
  ShieldCheck,
  ShieldOff,
  Unlock,
} from "lucide-react";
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
  isCurrentUi: boolean;
  approved: boolean;
  mode: "edit" | "review";
  canApprove: boolean;
  approving: boolean;
  approvalHint: string | null;
  canDisapprove: boolean;
  disapproving: boolean;
  onDisapprove: () => void;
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

export function ArtifactCard({
  artifactId,
  artifacts,
  title,
  revisionId,
  source,
  isCurrentRevision,
  isCurrentUi,
  approved,
  mode,
  canApprove,
  approving,
  approvalHint,
  canDisapprove,
  disapproving,
  onDisapprove,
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
        ? "latest"
        : "historical";
  const reviewMode = mode === "review";
  const showDisapprove =
    approved && isCurrentRevision && !isCurrentUi && source === "artifact";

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
          variant={isCurrentRevision ? "secondary" : "outline"}
          className={
            isCurrentRevision
              ? "bg-brand-secondary-soft text-brand"
              : undefined
          }
          data-testid="artifact-current-state"
        >
          {stateLabel}
        </Badge>
        {isCurrentUi ? (
          <Badge
            variant="outline"
            className="border-emerald-300 bg-emerald-50 text-emerald-700"
          >
            <Hammer aria-hidden />
            current-ui
          </Badge>
        ) : null}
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

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          className={
            showDisapprove
              ? "h-8 min-w-0 flex-1 border border-red-200 bg-red-50 px-2 text-[11px] text-red-700 hover:bg-red-100"
              : "h-8 min-w-0 flex-1 border border-emerald-200 bg-emerald-50 px-2 text-[11px] text-emerald-700 hover:bg-emerald-100"
          }
          onClick={showDisapprove ? onDisapprove : onApprove}
          disabled={showDisapprove ? !canDisapprove : !canApprove}
        >
          {showDisapprove ? (
            disapproving ? (
              <Loader2 className="animate-spin" />
            ) : (
              <ShieldOff />
            )
          ) : approving ? (
            <CheckCircle2 className="animate-pulse" />
          ) : (
            <ShieldCheck />
          )}
          {showDisapprove
            ? disapproving
              ? "Withdrawing…"
              : "Disapprove revision"
            : approving
              ? "Approving…"
              : "Approve revision"}
        </Button>
        <Button
          size="sm"
          className="h-8 min-w-0 flex-1 px-2 text-[11px]"
          onClick={onBuild}
          disabled={!canBuild}
          title={
            canBuild
              ? "Switch to the build agent and implement the approved revision."
              : (buildHint ?? "Build requires an approved current revision.")
          }
        >
          <Hammer />
          {building ? "Starting build…" : "Build revision"}
        </Button>
      </div>
      {showDisapprove ? (
        <p className="text-[10px] text-muted-foreground">
          Approved but not built · click to withdraw approval.
        </p>
      ) : !canApprove && approvalHint ? (
        <p className="text-[10px] text-muted-foreground">{approvalHint}</p>
      ) : null}
      {!canBuild && buildHint ? (
        <p className="text-[10px] text-muted-foreground">{buildHint}</p>
      ) : null}
    </div>
  );
}
