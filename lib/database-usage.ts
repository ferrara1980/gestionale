import { getSupabase } from "@/lib/supabase/browser";

/** Quota database del piano Free di questo progetto. */
export const DATABASE_QUOTA_BYTES = 500 * 1024 * 1024;

const amount = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export interface DatabaseUsage {
  percentLabel: string;
  title: string;
  percent: number;
}

export function describeDatabaseUsage(bytes: number): DatabaseUsage {
  const percent = (bytes / DATABASE_QUOTA_BYTES) * 100;
  const digits = percent < 10 ? 1 : 0;
  const percentLabel = `${new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(percent)}%`;
  const title = `Database: ${formatMegabytes(bytes)} su ${formatMegabytes(DATABASE_QUOTA_BYTES)}`;
  return { percentLabel, title, percent };
}

function formatMegabytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 100) return `${Math.round(megabytes)} MB`;
  return `${amount.format(megabytes)} MB`;
}

export async function readDatabaseUsageBytes(): Promise<number | null> {
  const { data, error } = await getSupabase().rpc("database_usage");
  if (error || data == null) return null;
  const bytes = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(bytes) || bytes < 0) return null;
  return bytes;
}
