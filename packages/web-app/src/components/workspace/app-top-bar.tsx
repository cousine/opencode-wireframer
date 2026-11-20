import { History, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

export interface AppTopBarProps {
  canRestore: boolean;
  onReloadRevision: () => void;
  onSaveSnapshot: () => void;
  onRestoreSnapshot: () => void;
}

const HINTS = {
  reload: "Reload revision — re-render the current revision from the artifact store.",
  save: "Save snapshot — persist the board for the current revision.",
  restore: "Restore snapshot — load the saved board for this revision.",
} as const;

export function AppTopBar({
  canRestore,
  onReloadRevision,
  onSaveSnapshot,
  onRestoreSnapshot,
}: AppTopBarProps) {
  return (
    <header className="flex h-[52px] shrink-0 items-center gap-6 border-b bg-background px-4">
      <div className="flex items-center gap-3">
        <div className="flex size-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
          W
        </div>
        <h1 className="text-sm font-semibold tracking-tight">Wireframer</h1>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <Tooltip content={HINTS.reload}>
          <Button
            size="sm"
            variant="secondary"
            onClick={onReloadRevision}
          >
            <RotateCcw />
            Reload revision
          </Button>
        </Tooltip>
        <Tooltip content={HINTS.save}>
          <Button size="sm" variant="outline" onClick={onSaveSnapshot}>
            <Save />
            Save snapshot
          </Button>
        </Tooltip>
        <Tooltip content={HINTS.restore} align="end">
          <Button
            size="sm"
            variant="outline"
            onClick={onRestoreSnapshot}
            disabled={!canRestore}
          >
            <History />
            Restore snapshot
          </Button>
        </Tooltip>
      </div>
    </header>
  );
}
