import { Badge } from "@/components/ui/badge";

export function AppHeader() {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-4">
      <div className="flex size-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
        W
      </div>
      <h1 className="text-sm font-semibold tracking-tight">Wireframer</h1>
      <Badge variant="outline" className="text-muted-foreground">
        Milestone 0 · Excalidraw proof of concept
      </Badge>
      <span className="ml-auto hidden truncate text-xs text-muted-foreground lg:block">
        Local review workspace · not connected to OpenCode yet
      </span>
    </header>
  );
}
