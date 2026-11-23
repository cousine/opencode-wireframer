export interface ToastMessage {
  id: string;
  kind: "success" | "error" | "info";
  message: string;
}
