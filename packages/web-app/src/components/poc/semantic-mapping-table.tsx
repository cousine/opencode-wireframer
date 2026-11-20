import type { SemanticMappingRow } from "@/hooks/use-board-poc";

export interface SemanticMappingTableProps {
  rows: SemanticMappingRow[];
}

export function SemanticMappingTable({ rows }: SemanticMappingTableProps) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No semantic objects on the board yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border">
      <table className="w-full text-left text-xs">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 font-medium">Semantic id</th>
            <th className="px-2 py-1.5 font-medium">Objects</th>
            <th className="px-2 py-1.5 font-medium">Types</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.semanticId} className="border-t">
              <td className="px-2 py-1.5 font-mono">{row.semanticId}</td>
              <td className="px-2 py-1.5 tabular-nums">{row.objectCount}</td>
              <td className="px-2 py-1.5 text-muted-foreground">
                {row.types.join(", ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
