"use client";

import { useEffect, useState } from "react";
import { describeDatabaseUsage, readDatabaseUsageBytes, type DatabaseUsage } from "@/lib/database-usage";
import type { SyncStatus as SyncState } from "@/lib/sync-status";
import { syncLabel } from "@/lib/sync-status";

const DOT: Record<SyncState, string> = {
  synced: "bg-emerald-400",
  online: "bg-sky-400",
  queued: "bg-amber-400",
};

export function SyncStatus({ status, pendingCount }: { status: SyncState; pendingCount: number }) {
  const label = syncLabel(status);
  const usage = useDatabaseUsage(status);
  const detail =
    status === "queued" && pendingCount > 0
      ? `${label}. ${pendingCount === 1 ? "1 modifica" : `${pendingCount} modifiche`} in attesa.`
      : label;
  const title = usage ? `${detail}. ${usage.title}` : detail;
  return (
    <p
      className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-slate-300"
      role="status"
      aria-live="polite"
      title={title}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[status]}`} aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
      {usage ? (
        <span className={usage.percent >= 95 ? "font-semibold text-rose-300" : "font-semibold text-slate-100"}>
          {" · "}
          {usage.percentLabel}
        </span>
      ) : null}
    </p>
  );
}

function useDatabaseUsage(status: SyncState): DatabaseUsage | null {
  const [bytes, setBytes] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await readDatabaseUsageBytes();
        if (!cancelled && next != null) setBytes(next);
      } catch {
        // La scritta di sincronizzazione resta anche se la dimensione non arriva.
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [status]);

  return bytes == null ? null : describeDatabaseUsage(bytes);
}
