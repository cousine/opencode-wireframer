import { Monitor } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** Shared current-ui marker used by the artifact card and revision list. */
export function CurrentUiChip() {
  return (
    <Badge
      variant="outline"
      className="border-blue-200 bg-blue-50 text-blue-700"
    >
      <Monitor aria-hidden />
      current-ui
    </Badge>
  );
}
