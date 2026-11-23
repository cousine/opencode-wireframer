import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MappingTreeNode } from "@/lib/mapping-tree";
import { cn } from "@/lib/utils";

export interface SemanticMappingTableProps {
  rows: MappingTreeNode[];
  /** Persistent row for the canvas selection. */
  selectedSemanticId?: string | null;
  /** Temporary row for the current hover/focus preview. */
  highlightedSemanticId?: string | null;
  onHighlight?: (semanticId: string | null) => void;
  onSelect?: (semanticId: string) => void;
}

export function SemanticMappingTable({
  rows,
  selectedSemanticId,
  highlightedSemanticId,
  onHighlight,
  onSelect,
}: SemanticMappingTableProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const parentIds = useMemo(() => {
    const ids: string[] = [];
    const walk = (nodes: MappingTreeNode[]) => {
      for (const node of nodes) {
        if (node.children.length > 0) {
          ids.push(node.semanticId);
          walk(node.children);
        }
      }
    };
    walk(rows);
    return ids;
  }, [rows]);
  const allCollapsed =
    parentIds.length > 0 && parentIds.every((id) => collapsed.has(id));
  const allExpanded = parentIds.every((id) => !collapsed.has(id));

  const toggle = (semanticId: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(semanticId)) {
        next.delete(semanticId);
      } else {
        next.add(semanticId);
      }
      return next;
    });
  };

  const renderNodes = (
    nodes: MappingTreeNode[],
    depth: number,
  ): ReactNode =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isCollapsed = collapsed.has(node.semanticId);
      const highlighted = highlightedSemanticId === node.semanticId;
      const selected = selectedSemanticId === node.semanticId;

      return (
        <Fragment key={node.semanticId}>
          <tr
            tabIndex={onSelect ? 0 : undefined}
            aria-label={
              onSelect ? `Select ${node.semanticId} on the canvas` : undefined
            }
            data-selected={selected ? "true" : undefined}
            data-highlighted={highlighted ? "true" : undefined}
            onMouseEnter={() => onHighlight?.(node.semanticId)}
            onMouseLeave={() => onHighlight?.(null)}
            onFocus={() => onHighlight?.(node.semanticId)}
            onBlur={() => onHighlight?.(null)}
            onClick={() => onSelect?.(node.semanticId)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect?.(node.semanticId);
              }
            }}
            className={cn(
              "border-t align-top transition-colors",
              onSelect &&
                "cursor-pointer outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
              selected && "bg-brand-secondary-soft",
              highlighted && !selected && "bg-brand-secondary-soft/60",
              highlighted && selected && "bg-brand-secondary-soft",
            )}
          >
            <td
              className="py-1.5 pr-2"
              style={{ paddingLeft: `${8 + depth * 14}px` }}
            >
              <span className="flex items-center gap-1">
                {hasChildren ? (
                  <button
                    type="button"
                    aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${node.semanticId}`}
                    aria-expanded={!isCollapsed}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle(node.semanticId);
                    }}
                    onKeyDown={(event) => event.stopPropagation()}
                    className="flex size-4 shrink-0 items-center justify-center rounded-sm border text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <Plus className="size-3" aria-hidden />
                    ) : (
                      <Minus className="size-3" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="inline-block size-4 shrink-0" />
                )}
                <Crosshair
                  className="size-3 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <code className="font-mono">{node.semanticId}</code>
              </span>
              <p className="mt-0.5 pl-5 text-[10px] text-muted-foreground">
                {node.screenId}
              </p>
            </td>
            <td className="px-2 py-1.5">
              <span className="flex items-baseline gap-1.5">
                <span className="text-muted-foreground">{node.primitive}</span>
                <span className="tabular-nums">{node.objectCount}</span>
              </span>
              <p className="text-[10px] text-muted-foreground">
                {node.types.join(", ")}
              </p>
            </td>
          </tr>
          {hasChildren && !isCollapsed
            ? renderNodes(node.children, depth + 1)
            : null}
        </Fragment>
      );
    });

  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No semantic objects on the board yet.
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex justify-end gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[10px]"
          onClick={() => setCollapsed(new Set())}
          disabled={allExpanded}
        >
          <Plus />
          Expand all
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-[10px]"
          onClick={() => setCollapsed(new Set(parentIds))}
          disabled={allCollapsed}
        >
          <Minus />
          Collapse all
        </Button>
      </div>
      <div className="overflow-hidden rounded-md border bg-card shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 font-medium">Semantic id</th>
              <th className="px-2 py-1.5 font-medium">Objects</th>
            </tr>
          </thead>
          <tbody>{renderNodes(rows, 0)}</tbody>
        </table>
      </div>
    </div>
  );
}
