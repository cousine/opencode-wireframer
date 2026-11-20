import { Badge } from "@/components/ui/badge";

export interface DocumentSummaryScreen {
  id: string;
  title: string;
  width: number;
  height: number;
  device?: string;
}

export interface DocumentSummaryProps {
  artifactId: string;
  title: string;
  revisionId: string;
  source: "fixture" | "artifact";
  boardStatus: "pending" | "attached" | "local";
  locked: boolean;
  screens: DocumentSummaryScreen[];
}

const BOARD_LABEL: Record<DocumentSummaryProps["boardStatus"], string> = {
  pending: "board pending",
  attached: "board attached",
  local: "local only",
};

export function DocumentSummary({
  artifactId,
  title,
  revisionId,
  source,
  boardStatus,
  locked,
  screens,
}: DocumentSummaryProps) {
  return (
    <div className="space-y-2 rounded-md border bg-card p-2 text-xs shadow-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" data-testid="viewed-revision">
          {revisionId}
        </Badge>
        <Badge variant={boardStatus === "attached" ? "default" : "outline"}>
          {BOARD_LABEL[boardStatus]}
        </Badge>
        <Badge variant={locked ? "default" : "outline"}>
          {locked ? "review mode" : "edit mode"}
        </Badge>
      </div>
      <p className="font-medium">{title}</p>
      <code className="block font-mono text-muted-foreground">{artifactId}</code>
      <p className="text-[10px] text-muted-foreground">
        source: {source === "artifact" ? "artifact store" : "reference fixture"}
      </p>
      <ul className="space-y-1 border-t pt-2">
        {screens.map((screen) => (
          <li key={screen.id} className="flex items-baseline justify-between gap-2">
            <span className="truncate">{screen.title}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {screen.width}×{screen.height}
              {screen.device ? ` · ${screen.device}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
