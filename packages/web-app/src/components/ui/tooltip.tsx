import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface TooltipProps {
  content: string;
  children: ReactNode;
  /** Align the bubble with the trigger; use `end` near the right edge. */
  align?: "center" | "end";
}

/**
 * CSS-only hover/focus tooltip. It stays in the DOM for accessibility and
 * reveal is driven by the named group, so no timers or portals are needed.
 */
export function Tooltip({ content, children, align = "center" }: TooltipProps) {
  return (
    <span className="group/tooltip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full z-50 mt-2 w-max max-w-64 rounded-md bg-primary px-2 py-1 text-[11px] leading-snug font-normal text-primary-foreground opacity-0 shadow-md transition-opacity group-hover/tooltip:opacity-100 group-has-[:focus-visible]/tooltip:opacity-100",
          align === "end"
            ? "right-0"
            : "left-1/2 -translate-x-1/2",
        )}
      >
        {content}
      </span>
    </span>
  );
}
