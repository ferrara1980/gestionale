import type { Shipment } from "@/lib/types";

export const OFFLINE_KEY = "gcm.offline.v1";

export interface OfflineQueue {
  version: 1;
  userId: string;
  shipments: Shipment[];
  upserts: string[];
  deletes: string[];
  fileDeletes: string[];
  replaceAll: boolean;
}

interface OfflineFile {
  version: 1;
  users: Record<string, OfflineQueue>;
}

function emptyQueue(userId: string): OfflineQueue {
  return {
    version: 1,
    userId,
    shipments: [],
    upserts: [],
    deletes: [],
    fileDeletes: [],
    replaceAll: false,
  };
}

export function queueHasWork(queue: OfflineQueue | null): boolean {
  if (!queue) return false;
  return queue.replaceAll || queue.upserts.length > 0 || queue.deletes.length > 0 || queue.fileDeletes.length > 0;
}

export function localStorageWorks(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  const probe = "gcm.offline.probe";
  try {
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function readFile(): OfflineFile {
  if (typeof window === "undefined") return { version: 1, users: {} };
  try {
    const raw = window.localStorage.getItem(OFFLINE_KEY);
    if (!raw) return { version: 1, users: {} };
    const parsed = JSON.parse(raw) as Partial<OfflineFile>;
    if (!parsed || parsed.version !== 1 || !parsed.users || typeof parsed.users !== "object") {
      return { version: 1, users: {} };
    }
    return { version: 1, users: parsed.users };
  } catch {
    return { version: 1, users: {} };
  }
}

function writeFile(file: OfflineFile): void {
  window.localStorage.setItem(OFFLINE_KEY, JSON.stringify(file));
}

export function readQueue(userId: string): OfflineQueue | null {
  const queue = readFile().users[userId];
  if (!queue || queue.version !== 1 || queue.userId !== userId || !Array.isArray(queue.shipments)) {
    return null;
  }
  return {
    ...emptyQueue(userId),
    ...queue,
    upserts: Array.isArray(queue.upserts) ? queue.upserts : [],
    deletes: Array.isArray(queue.deletes) ? queue.deletes : [],
    fileDeletes: Array.isArray(queue.fileDeletes) ? queue.fileDeletes : [],
    replaceAll: Boolean(queue.replaceAll),
  };
}

function saveQueue(queue: OfflineQueue): void {
  const file = readFile();
  if (!queueHasWork(queue)) {
    delete file.users[queue.userId];
  } else {
    file.users[queue.userId] = queue;
  }
  writeFile(file);
}

export function rememberUpsert(userId: string, shipments: Shipment[], id: string): OfflineQueue {
  const current = readQueue(userId) ?? emptyQueue(userId);
  const next: OfflineQueue = {
    ...current,
    shipments,
    deletes: current.deletes.filter((item) => item !== id),
    upserts: current.upserts.includes(id) ? current.upserts : [...current.upserts, id],
  };
  saveQueue(next);
  return next;
}

export function rememberDelete(userId: string, shipments: Shipment[], id: string): OfflineQueue {
  const current = readQueue(userId) ?? emptyQueue(userId);
  const next: OfflineQueue = {
    ...current,
    shipments,
    upserts: current.upserts.filter((item) => item !== id),
    deletes: current.deletes.includes(id) ? current.deletes : [...current.deletes, id],
  };
  saveQueue(next);
  return next;
}

export function rememberReplace(userId: string, shipments: Shipment[]): OfflineQueue {
  const current = readQueue(userId) ?? emptyQueue(userId);
  const next: OfflineQueue = {
    ...current,
    shipments,
    upserts: [],
    deletes: [],
    replaceAll: true,
  };
  saveQueue(next);
  return next;
}

export function rememberFileDelete(userId: string, id: string): void {
  const current = readQueue(userId) ?? emptyQueue(userId);
  if (current.fileDeletes.includes(id)) return;
  saveQueue({ ...current, fileDeletes: [...current.fileDeletes, id] });
}

export function clearQueue(userId: string): void {
  const file = readFile();
  delete file.users[userId];
  writeFile(file);
}

/** Il remoto resta sotto le modifiche locali non ancora inviate. */
export function overlayQueue(remote: Shipment[], queue: OfflineQueue | null): Shipment[] {
  if (!queue || !queueHasWork(queue)) return remote;
  if (queue.replaceAll) return queue.shipments;
  const deleted = new Set(queue.deletes);
  const pending = new Set(queue.upserts);
  const byId = new Map<string, Shipment>();
  for (const shipment of remote) {
    if (!deleted.has(shipment.id)) byId.set(shipment.id, shipment);
  }
  for (const shipment of queue.shipments) {
    if (deleted.has(shipment.id)) continue;
    if (pending.has(shipment.id)) byId.set(shipment.id, shipment);
  }
  const seen = new Set<string>();
  const ordered: Shipment[] = [];
  for (const shipment of queue.shipments) {
    if (!pending.has(shipment.id) || !byId.has(shipment.id) || seen.has(shipment.id)) continue;
    ordered.push(byId.get(shipment.id)!);
    seen.add(shipment.id);
  }
  for (const shipment of remote) {
    if (!byId.has(shipment.id) || seen.has(shipment.id)) continue;
    ordered.push(byId.get(shipment.id)!);
    seen.add(shipment.id);
  }
  for (const shipment of byId.values()) {
    if (seen.has(shipment.id)) continue;
    ordered.push(shipment);
  }
  return ordered;
}
