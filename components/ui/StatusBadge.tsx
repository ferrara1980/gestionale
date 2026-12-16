import { STATUS_BY_ID } from "@/lib/constants";
import type { ShipmentStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: ShipmentStatus }) {
  const meta = STATUS_BY_ID[status];
  return (
    <span
      data-badge
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
