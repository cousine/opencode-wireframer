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

const TONES = {
  success: {
    toast: "border-emerald-300 bg-emerald-50 text-emerald-950 ring-emerald-200/60",
    icon: "text-emerald-600",
    dismiss: "text-emerald-700/70 hover:bg-emerald-200/40 hover:text-emerald-900",
    progress: "bg-emerald-500/60",
  },
  error: {
    toast: "border-red-300 bg-red-50 text-red-950 ring-red-200/60",
    icon: "text-red-600",
    dismiss: "text-red-700/70 hover:bg-red-200/40 hover:text-red-900",
    progress: "bg-red-500/60",
  },
  info: {
    toast: "border-brand-cyan/50 bg-brand-soft text-brand-dark ring-brand-cyan/30",
    icon: "text-brand-cyan",
    dismiss: "text-brand-dark/70 hover:bg-brand-cyan/10 hover:text-brand-dark",
    progress: "bg-brand-cyan/60",
  },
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
        const tone = TONES[toast.kind];
        return (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            data-testid="toast"
            className={cn(
              "pointer-events-none relative overflow-hidden rounded-lg border px-3 py-2.5 shadow-lg ring-1 toast-in",
              tone.toast,
              toast.closing && "toast-out",
            )}
          >
            <div className="flex items-start gap-2">
              <Icon
                aria-hidden
                className={cn("mt-0.5 size-4 shrink-0", tone.icon)}
              />
              <p className="min-w-0 flex-1 text-xs leading-relaxed">
                {toast.message}
              </p>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className={cn(
                  "pointer-events-auto size-5 shrink-0",
                  tone.dismiss,
                )}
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
                className={cn(
                  "absolute inset-x-0 bottom-0 h-0.5",
                  tone.progress,
                )}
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
