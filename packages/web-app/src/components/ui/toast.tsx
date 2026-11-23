import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  TOAST_DURATION_MS,
  type ToastMessage,
} from "@/lib/toast";
import { cn } from "@/lib/utils";

export interface ToastViewportProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  /** True when the page is not focused/visible and timers are paused. */
  paused: boolean;
  /** Changes whenever focus returns, restarting the progress bars. */
  timerEpoch: number;
}

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
} as const;

export function ToastViewport({
  toasts,
  onDismiss,
  paused,
  timerEpoch,
}: ToastViewportProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-4 z-[100] flex w-80 flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            data-testid="toast"
            className={cn(
              "pointer-events-none relative overflow-hidden rounded-lg border border-white/15 bg-neutral-900 px-3 py-2.5 text-white shadow-2xl ring-1 ring-black/20 toast-in",
              toast.kind === "error" && "border-red-400/50",
              toast.kind === "success" && "border-emerald-400/50",
              toast.closing && "toast-out",
            )}
          >
            <div className="flex items-start gap-2">
              <Icon
                aria-hidden
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  toast.kind === "error" && "text-red-400",
                  toast.kind === "success" && "text-emerald-400",
                  toast.kind === "info" && "text-sky-300",
                )}
              />
              <p className="min-w-0 flex-1 text-xs leading-relaxed">
                {toast.message}
              </p>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="pointer-events-auto size-5 shrink-0 text-white/70 hover:bg-white/10 hover:text-white"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(toast.id)}
              >
                <X />
              </Button>
            </div>
            {!toast.closing ? (
              <div
                key={`${toast.id}-${timerEpoch}`}
                aria-hidden
                data-testid="toast-progress"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-white/60"
                style={{
                  animation: `toast-progress ${TOAST_DURATION_MS}ms linear forwards`,
                  animationPlayState: paused ? "paused" : "running",
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
