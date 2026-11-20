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
  locked: boolean;
  screens: DocumentSummaryScreen[];
}

export function DocumentSummary({
  artifactId,
  title,
  revisionId,
  locked,
  screens,
}: DocumentSummaryProps) {
  return (
    <div className="space-y-2 rounded-md border p-2 text-xs">
      <div className="flex items-center gap-2">
        <Badge variant="secondary">{revisionId}</Badge>
        <Badge variant={locked ? "default" : "outline"}>
          {locked ? "review mode" : "edit mode"}
        </Badge>
      </div>
      <p className="font-medium">{title}</p>
      <code className="block font-mono text-muted-foreground">{artifactId}</code>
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
