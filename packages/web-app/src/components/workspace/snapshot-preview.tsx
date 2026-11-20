export interface SnapshotPreviewProps {
  snapshot: string | null;
}

const PREVIEW_LIMIT = 1600;

export function SnapshotPreview({ snapshot }: SnapshotPreviewProps) {
  if (!snapshot) {
    return (
      <p className="text-xs text-muted-foreground">
        Serialize the board to inspect the persisted snapshot.
      </p>
    );
  }

  const truncated = snapshot.length > PREVIEW_LIMIT;
  const shown = truncated ? `${snapshot.slice(0, PREVIEW_LIMIT)}\n…` : snapshot;

  return (
    <pre className="max-h-56 overflow-auto rounded-md border bg-card p-2 text-[10px] leading-relaxed shadow-xs">
      {shown}
    </pre>
  );
}
