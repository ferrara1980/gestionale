import { STORAGE_KEY } from "@/lib/constants";
import { decodeRegistry, StorageCorruptError, StorageUnavailableError } from "@/lib/storage";
import type { Shipment } from "@/lib/types";

export const MIGRATED_KEY = "gcm.v1.migrated";

export type LocalRegistry =
  | { kind: "absent"; shipments: Shipment[] }
  | { kind: "empty"; shipments: Shipment[] }
  | { kind: "data"; shipments: Shipment[] }
  | { kind: "corrupt"; shipments: Shipment[] };

export function readLocalRegistry(): LocalRegistry {
  if (typeof window === "undefined" || !window.localStorage) return { kind: "absent", shipments: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw == null) return { kind: "absent", shipments: [] };
    const decoded = decodeRegistry(raw);
    if (decoded.envelope.shipments.length === 0) return { kind: "empty", shipments: [] };
    return { kind: "data", shipments: decoded.envelope.shipments };
  } catch (error) {
    if (error instanceof StorageUnavailableError) return { kind: "absent", shipments: [] };
    if (error instanceof StorageCorruptError) return { kind: "corrupt", shipments: [] };
    return { kind: "corrupt", shipments: [] };
  }
}

/**
 * Si importa solo se il registro condiviso è vuoto. Se contiene già spedizioni,
 * la copia locale si marca migrata e non torna più, nemmeno dopo uno svuotamento.
 */
export function shouldImportLocal(local: LocalRegistry, remoteCount: number): boolean {
  return remoteCount === 0 && local.kind === "data";
}

export function markLocalMigrated(userId: string, count: number): void {
  const store = window.localStorage;
  store.removeItem(STORAGE_KEY);
  store.setItem(
    MIGRATED_KEY,
    JSON.stringify({ userId, count, at: new Date().toISOString() }),
  );
}

const toastClaims = new Set<string>();

export function claimMigrationToast(userId: string): boolean {
  const key = `gcm.migrate.toast.${userId}`;
  if (toastClaims.has(key)) return false;
  try {
    if (window.sessionStorage.getItem(key)) {
      toastClaims.add(key);
      return false;
    }
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Senza sessionStorage il messaggio può comparire una volta per caricamento.
  }
  toastClaims.add(key);
  return true;
}

export function expectMigrationToast(userId: string): void {
  try {
    window.sessionStorage.setItem(`gcm.migrate.pending.${userId}`, "1");
  } catch {
    // Senza sessionStorage il messaggio di migrazione può mancare.
  }
}

export function takeMigrationToast(userId: string): boolean {
  const key = `gcm.migrate.pending.${userId}`;
  let pending = false;
  try {
    pending = window.sessionStorage.getItem(key) === "1";
    if (pending) window.sessionStorage.removeItem(key);
  } catch {
    pending = false;
  }
  if (!pending) return false;
  return claimMigrationToast(userId);
}

export function releaseMigrationToast(userId: string): void {
  const key = `gcm.migrate.toast.${userId}`;
  toastClaims.delete(key);
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Il prossimo accesso può riproporre il messaggio.
  }
}
