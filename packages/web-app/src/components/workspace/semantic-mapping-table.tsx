import { Crosshair } from "lucide-react";
import type { WorkspaceMappingRow } from "@/hooks/use-workspace";
import { cn } from "@/lib/utils";

export interface SemanticMappingTableProps {
  rows: WorkspaceMappingRow[];
  highlightedSemanticId?: string | null;
  onHighlight?: (semanticId: string | null) => void;
  onSelect?: (semanticId: string) => void;
}

export function SemanticMappingTable({
  rows,
  highlightedSemanticId,
  onHighlight,
  onSelect,
}: SemanticMappingTableProps) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No semantic objects on the board yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border bg-card shadow-xs">
      <table className="w-full text-left text-xs">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 font-medium">Semantic id</th>
            <th className="px-2 py-1.5 font-medium">Primitive</th>
            <th className="px-2 py-1.5 font-medium">Objects</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.semanticId}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={
                onSelect
                  ? `Select ${row.semanticId} on the canvas`
                  : undefined
              }
              onMouseEnter={() => onHighlight?.(row.semanticId)}
              onMouseLeave={() => onHighlight?.(null)}
              onFocus={() => onHighlight?.(row.semanticId)}
              onBlur={() => onHighlight?.(null)}
              onClick={() => onSelect?.(row.semanticId)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect?.(row.semanticId);
                }
              }}
              className={cn(
                "border-t align-top transition-colors",
                onSelect &&
                  "cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
                highlightedSemanticId === row.semanticId && "bg-amber-50",
              )}
            >
              <td className="px-2 py-1.5">
                <span className="inline-flex items-center gap-1">
                  <Crosshair
                    className="size-3 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <code className="font-mono">{row.semanticId}</code>
                </span>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {row.screenId}
                </p>
              </td>
              <td className="px-2 py-1.5 text-muted-foreground">
                {row.primitive}
              </td>
              <td className="px-2 py-1.5 tabular-nums">
                {row.objectCount}
                <p className="text-[10px] font-normal text-muted-foreground">
                  {row.types.join(", ")}
                </p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
