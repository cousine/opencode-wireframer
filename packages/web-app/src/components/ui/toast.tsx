import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ToastMessage } from "@/lib/toast";
import { cn } from "@/lib/utils";

export interface ToastViewportProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
} as const;

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-80 flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            data-testid="toast"
            className={cn(
              "pointer-events-auto flex items-start gap-2 rounded-lg border bg-card p-3 text-xs shadow-lg",
              toast.kind === "error" && "border-destructive/40",
              toast.kind === "success" && "border-emerald-300/70",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "mt-0.5 size-4 shrink-0",
                toast.kind === "error" && "text-destructive",
                toast.kind === "success" && "text-emerald-700",
                toast.kind === "info" && "text-muted-foreground",
              )}
            />
            <p className="min-w-0 flex-1 leading-relaxed">{toast.message}</p>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-5 shrink-0"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
            >
              <X />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
