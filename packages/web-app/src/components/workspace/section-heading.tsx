import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SectionHeadingProps {
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
  iconClassName?: string;
}

export function SectionHeading({
  icon: Icon,
  children,
  className,
  iconClassName,
}: SectionHeadingProps) {
  return (
    <h2
      className={cn(
        "flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground/60",
        className,
      )}
    >
      <Icon
        className={cn("size-3.5 shrink-0", iconClassName)}
        aria-hidden
      />
      {children}
    </h2>
  );
}
