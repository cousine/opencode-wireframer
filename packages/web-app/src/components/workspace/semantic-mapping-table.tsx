import type { WorkspaceMappingRow } from "@/hooks/use-workspace";

export interface SemanticMappingTableProps {
  rows: WorkspaceMappingRow[];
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
            <tr key={row.semanticId} className="border-t align-top">
              <td className="px-2 py-1.5">
                <code className="font-mono">{row.semanticId}</code>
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
