import { AppHeader } from "@/components/poc/app-header";
import { BoardCanvas } from "@/components/board/board-canvas";
import { PocToolbar } from "@/components/poc/poc-toolbar";
import { ReviewPanel } from "@/components/poc/review-panel";
import { useBoardPoc } from "@/hooks/use-board-poc";

export function App() {
  const poc = useBoardPoc();

  return (
    <div className="flex h-full flex-col bg-muted/30">
      <AppHeader />
      <PocToolbar
        locked={poc.locked}
        canRestore={poc.canRestore}
        onLoadSample={poc.loadSample}
        onSaveSnapshot={poc.saveSnapshot}
        onRestoreSnapshot={poc.restoreSnapshot}
        onToggleLock={poc.toggleLock}
        onClearBoard={poc.clearBoard}
      />
      <main className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 border-r bg-white">
          <BoardCanvas
            onApiReady={poc.connectApi}
            onSelectionChange={poc.handleSelectionChange}
          />
        </div>
        <ReviewPanel
          status={poc.status}
          statusVariant={poc.statusVariant}
          mapping={poc.mapping}
          snapshot={poc.snapshotPreview}
          selectedRef={poc.selectedRef}
        />
      </main>
    </div>
  );
}
