export type SyncStatus = "online" | "queued" | "synced";

export function syncLabel(status: SyncStatus): string {
  if (status === "queued") return "Offline – modifiche in coda";
  if (status === "synced") return "Sincronizzato";
  return "Online";
}
