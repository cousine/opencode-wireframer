import {
  FilePlus2,
  History,
  Lock,
  Save,
  Trash2,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PocToolbarProps {
  locked: boolean;
  canRestore: boolean;
  onLoadSample: () => void;
  onSaveSnapshot: () => void;
  onRestoreSnapshot: () => void;
  onToggleLock: () => void;
  onClearBoard: () => void;
}

export function PocToolbar({
  locked,
  canRestore,
  onLoadSample,
  onSaveSnapshot,
  onRestoreSnapshot,
  onToggleLock,
  onClearBoard,
}: PocToolbarProps) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
      <Button size="sm" variant="secondary" onClick={onLoadSample}>
        <FilePlus2 />
        Load sample scene
      </Button>
      <Button size="sm" variant="outline" onClick={onSaveSnapshot}>
        <Save />
        Serialize board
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
      <Button size="sm" variant="outline" onClick={onToggleLock}>
        {locked ? <Unlock /> : <Lock />}
        {locked ? "Unlock wireframe" : "Lock wireframe (review mode)"}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="ml-auto text-muted-foreground"
        onClick={onClearBoard}
      >
        <Trash2 />
        Clear board
      </Button>
    </div>
  );
}
