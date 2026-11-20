import { Badge } from "@/components/ui/badge";
import type { StatusMessage } from "@/hooks/use-workspace";

export interface StatusLineProps {
  status: StatusMessage;
  variant: "outline" | "secondary" | "destructive";
}

export function StatusLine({ status, variant }: StatusLineProps) {
  return (
    <div className="flex items-start gap-2">
      <Badge variant={variant} className="mt-0.5 shrink-0 uppercase">
        {status.kind}
      </Badge>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {status.message}
      </p>
    </div>
  );
}
