import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SectionHeadingProps {
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}

export function SectionHeading({
  icon: Icon,
  children,
  className,
}: SectionHeadingProps) {
  return (
    <h2
      className={cn(
        "flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {children}
    </h2>
  );
}
