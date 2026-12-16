import { LinkedText } from "@/components/ui/LinkedText";
import { availabilityMeta } from "@/lib/constants";
import type { ArticleAvailability } from "@/lib/types";

export function AvailabilityMark({
  availability,
  labelled = false,
  place = "",
}: {
  availability: ArticleAvailability | null;
  /** Mostra anche la scritta, oltre al pallino. */
  labelled?: boolean;
  place?: string;
}) {
  const meta = availabilityMeta(availability);
  const label = meta?.label ?? "Disponibilità da indicare";
  return (
    <span className="inline-flex max-w-full items-center gap-2 align-middle">
      <span
        className={`availability-dot inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
          meta ? meta.dot : "bg-transparent ring-1 ring-slate-500"
        }`}
        title={label}
        aria-hidden="true"
      />
      <span className={labelled ? "text-slate-100" : "sr-only"}>{label}</span>
      {labelled && place ? (
        <span className="text-slate-400">
          <LinkedText text={place} />
        </span>
      ) : null}
    </span>
  );
}
