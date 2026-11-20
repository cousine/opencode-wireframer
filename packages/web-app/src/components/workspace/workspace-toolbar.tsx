import { History, Lock, RotateCcw, Save, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface WorkspaceToolbarProps {
  locked: boolean;
  canRestore: boolean;
  onReloadRevision: () => void;
  onSaveSnapshot: () => void;
  onRestoreSnapshot: () => void;
  onToggleLock: () => void;
}

export function WorkspaceToolbar({
  locked,
  canRestore,
  onReloadRevision,
  onSaveSnapshot,
  onRestoreSnapshot,
  onToggleLock,
}: WorkspaceToolbarProps) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
      <Button size="sm" variant="secondary" onClick={onReloadRevision}>
        <RotateCcw />
        Reload revision
      </Button>
      <Button size="sm" variant="outline" onClick={onSaveSnapshot}>
        <Save />
        Save snapshot
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={onRestoreSnapshot}
        disabled={!canRestore}
      >
        <History />
        Restore snapshot
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="ml-auto"
        onClick={onToggleLock}
      >
        {locked ? <Unlock /> : <Lock />}
        {locked ? "Unlock wireframe" : "Lock wireframe (review mode)"}
      </Button>
    </div>
  );
}
