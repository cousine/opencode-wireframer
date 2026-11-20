/**
 * Grayscale palette used by every generated wireframe object.
 *
 * Wireframes deliberately avoid brand colour: the board must read as a
 * structure proposal, not as a finished design.
 */
export const WIREFRAME_PALETTE = {
  ink: "#111827",
  inkMuted: "#6b7280",
  line: "#d1d5db",
  lineStrong: "#9ca3af",
  surface: "#ffffff",
  surfaceMuted: "#f3f4f6",
  fill: "#e5e7eb",
  transparent: "transparent",
  /** Review annotations are the one place colour is allowed. */
  annotation: "#b45309",
  annotationFill: "#fef3c7",
  annotationMuted: "#9ca3af",
  /** Agent feedback uses a distinct blue so it reads apart from review notes. */
  agentAnnotation: "#2563eb",
  agentAnnotationFill: "#dbeafe",
} as const;
