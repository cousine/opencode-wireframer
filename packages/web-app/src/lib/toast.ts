export const TOAST_DURATION_MS = 8000;
export const TOAST_EXIT_MS = 180;

export interface ToastMessage {
  id: string;
  kind: "success" | "error" | "info";
  message: string;
  closing?: boolean;
}
