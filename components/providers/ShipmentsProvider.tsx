"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { promoteExpiredShipments } from "@/lib/auto-delivery";
import { saveErrorMessage } from "@/lib/auth-message";
import { isNetworkError } from "@/lib/network-error";
import {
  clearQueue,
  localStorageWorks,
  overlayQueue,
  queueHasWork,
  readQueue,
  rememberDelete,
  rememberFileDelete,
  rememberReplace,
  rememberUpsert,
  OFFLINE_KEY,
  type OfflineQueue,
} from "@/lib/offline-queue";
import {
  claimMigrationToast,
  expectMigrationToast,
  markLocalMigrated,
  readLocalRegistry,
  releaseMigrationToast,
  shouldImportLocal,
  takeMigrationToast,
} from "@/lib/migration";
import { createSeedEnvelope } from "@/lib/seed";
import { StorageUnavailableError } from "@/lib/storage";
import { deleteQueuedFiles, deleteStoredAttachment } from "@/lib/supabase/files";
import { getSupabase } from "@/lib/supabase/browser";
import { rowToShipment, type ShipmentRow } from "@/lib/supabase/rows";
import {
  deleteShipment,
  getShipments,
  replaceShipments,
  upsertShipment,
} from "@/lib/supabase/shipments";
import { syncLabel, type SyncStatus } from "@/lib/sync-status";
import type { Shipment } from "@/lib/types";
import { detachInlineFiles } from "@/lib/upload-attachment";
import { useToast } from "@/components/ui/ToastProvider";

interface ShipmentsApi {
  shipments: Shipment[];
  ready: boolean;
  corrupt: boolean;
  syncStatus: SyncStatus;
  syncLabel: string;
  pendingCount: number;
  canWrite: boolean;
  banner: string | null;
  create: (draft: Shipment) => Promise<Shipment>;
  update: (draft: Shipment) => Promise<Shipment>;
  remove: (id: string) => Promise<void>;
  replaceAll: (shipments: Shipment[]) => Promise<void>;
  restoreSeed: () => Promise<void>;
}

const ShipmentsContext = createContext<ShipmentsApi | null>(null);

function browserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

function pendingOf(queue: OfflineQueue | null): number {
  if (!queue || !queueHasWork(queue)) return 0;
  if (queue.replaceAll) return Math.max(queue.shipments.length, 1);
  return queue.upserts.length + queue.deletes.length + queue.fileDeletes.length;
}

function rememberDiff(userId: string, previous: Shipment[], next: Shipment[]): OfflineQueue {
  const nextIds = new Set(next.map((shipment) => shipment.id));
  const previousById = new Map(previous.map((shipment) => [shipment.id, shipment]));
  for (const shipment of previous) {
    if (!nextIds.has(shipment.id)) rememberDelete(userId, next, shipment.id);
  }
  for (const shipment of next) {
    const old = previousById.get(shipment.id);
    if (!old || JSON.stringify(old) !== JSON.stringify(shipment)) {
      rememberUpsert(userId, next, shipment.id);
    }
  }
  return readQueue(userId) ?? {
    version: 1,
    userId,
    shipments: next,
    upserts: [],
    deletes: [],
    fileDeletes: [],
    replaceAll: false,
  };
}

export function ShipmentsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const toast = useToast();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [ready, setReady] = useState(false);
  const [corrupt, setCorrupt] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(browserOnline() ? "online" : "queued");
  const [pendingCount, setPendingCount] = useState(0);
  const [storageOk, setStorageOk] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const snapshotRef = useRef<Shipment[]>([]);
  const savingRef = useRef(false);
  const loadedRef = useRef(false);
  const bootRef = useRef<() => Promise<void>>(async () => {});
  const userRef = useRef(userId);
  userRef.current = userId;

  const apply = useCallback((next: Shipment[], queue: OfflineQueue | null) => {
    snapshotRef.current = next;
    setShipments(next);
    const pending = pendingOf(queue);
    setPendingCount(pending);
    if (!browserOnline() || pending > 0) setSyncStatus("queued");
    else setSyncStatus("synced");
    setCorrupt(false);
  }, []);

  const flush = useCallback(async () => {
    if (savingRef.current || !browserOnline()) {
      if (!browserOnline()) setSyncStatus("queued");
      return;
    }
    const queue = readQueue(userRef.current);
    if (!queueHasWork(queue) || !queue) {
      setPendingCount(0);
      setSyncStatus("synced");
      return;
    }
    savingRef.current = true;
    setSyncStatus("online");
    try {
      let saved: Shipment[];
      if (queue.replaceAll) {
        saved = await replaceShipments(await detachInlineFiles(queue.shipments));
      } else {
        for (const id of queue.deletes) await deleteShipment(id);
        for (const id of queue.upserts) {
          const shipment = queue.shipments.find((item) => item.id === id);
          if (!shipment) continue;
          const [prepared] = await detachInlineFiles([shipment]);
          await upsertShipment(prepared);
        }
        saved = await getShipments();
      }
      await deleteQueuedFiles(userRef.current, queue.fileDeletes);
      clearQueue(userRef.current);
      if (takeMigrationToast(userRef.current)) {
        const local = readLocalRegistry();
        try {
          markLocalMigrated(userRef.current, local.shipments.length);
        } catch {
          // La copia locale resta finché il browser non permette di cancellarla.
        }
        toast.success("Dati migrati correttamente");
      }
      apply(saved, null);
      setBanner(null);
    } catch (error) {
      if (isNetworkError(error)) {
        setSyncStatus("queued");
        return;
      }
      releaseMigrationToast(userRef.current);
      setBanner(saveErrorMessage(error));
      setSyncStatus("queued");
    } finally {
      savingRef.current = false;
    }
  }, [apply, toast]);

  const commit = useCallback(
    async (next: Shipment[], mode: "diff" | "replace") => {
      const previous = snapshotRef.current;
      const queueFirst = !browserOnline() || queueHasWork(readQueue(userId));
      if (queueFirst) {
        if (!localStorageWorks()) {
          setBanner("Rete assente e la coda locale non è disponibile.");
          setSyncStatus("queued");
          throw new StorageUnavailableError();
        }
        const queue = mode === "replace" ? rememberReplace(userId, next) : rememberDiff(userId, previous, next);
        apply(next, queue);
        if (browserOnline()) void flush();
        return;
      }

      savingRef.current = true;
      setSyncStatus("online");
      try {
        if (mode === "replace") {
          apply(await replaceShipments(await detachInlineFiles(next)), null);
        } else {
          const nextIds = new Set(next.map((shipment) => shipment.id));
          for (const shipment of previous) {
            if (!nextIds.has(shipment.id)) await deleteShipment(shipment.id);
          }
          const savedById = new Map<string, Shipment>();
          for (const shipment of next) {
            const old = previous.find((item) => item.id === shipment.id);
            if (old && JSON.stringify(old) === JSON.stringify(shipment)) continue;
            const [prepared] = await detachInlineFiles([shipment]);
            savedById.set(shipment.id, await upsertShipment(prepared));
          }
          apply(
            next.map((shipment) => savedById.get(shipment.id) ?? shipment),
            null,
          );
        }
        setBanner(null);
      } catch (error) {
        if (isNetworkError(error) && localStorageWorks()) {
          const queue = mode === "replace" ? rememberReplace(userId, next) : rememberDiff(userId, previous, next);
          apply(next, queue);
          return;
        }
        setBanner(saveErrorMessage(error));
        setSyncStatus(browserOnline() ? "synced" : "queued");
        throw error;
      } finally {
        savingRef.current = false;
      }
    },
    [apply, flush, userId],
  );

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setShipments([]);
    setBanner(null);
    setCorrupt(false);
    setStorageOk(localStorageWorks());
    snapshotRef.current = [];
    loadedRef.current = false;

    async function boot() {
      const queue = readQueue(userId);
      const local = readLocalRegistry();
      if (local.kind === "corrupt") {
        setBanner("La copia locale non è leggibile e non è stata migrata.");
      }
      try {
        const remote = await getShipments();
        if (cancelled) return;
        loadedRef.current = true;
        if (shouldImportLocal(local, remote.length)) {
          try {
            const saved = await replaceShipments(await detachInlineFiles(local.shipments));
            if (cancelled) return;
            markLocalMigrated(userId, local.shipments.length);
            if (claimMigrationToast(userId)) toast.success("Dati migrati correttamente");
            apply(saved, null);
            return;
          } catch (error) {
            if (!isNetworkError(error)) {
              setBanner(saveErrorMessage(error));
              apply(local.shipments, null);
              return;
            }
            if (!localStorageWorks()) {
              setBanner("Rete assente e la coda locale non è disponibile.");
              setCorrupt(true);
              return;
            }
            expectMigrationToast(userId);
            const queued = rememberReplace(userId, local.shipments);
            apply(local.shipments, queued);
            return;
          }
        }
        if ((local.kind === "data" || local.kind === "empty") && remote.length > 0) {
          try {
            markLocalMigrated(userId, local.shipments.length);
          } catch {
            // La copia resta finché il browser non permette di marcarla.
          }
        }
        const merged = overlayQueue(remote, queue);
        apply(merged, queue);
        if (queueHasWork(queue)) void flush();
      } catch (error) {
        if (cancelled) return;
        if (!isNetworkError(error)) {
          setBanner(saveErrorMessage(error));
          if (local.kind === "corrupt") setCorrupt(true);
          return;
        }
        const fallback = queue && queue.shipments.length > 0
          ? queue.shipments
          : local.kind === "data"
            ? local.shipments
            : null;
        if (!fallback) {
          if (local.kind === "corrupt") setCorrupt(true);
          else setBanner("Rete assente. Nessuna copia locale da mostrare.");
          setSyncStatus("queued");
          return;
        }
        apply(fallback, queue);
        setSyncStatus("queued");
        setBanner("Rete non disponibile. Mostro la copia locale finché il registro non risponde.");
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    bootRef.current = boot;
    void boot();
    return () => {
      cancelled = true;
    };
  }, [apply, flush, toast, userId]);

  useEffect(() => {
    if (!ready) return;
    const supabase = getSupabase();
    const channel = supabase
      .channel("shipments")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shipments" },
        (payload) => {
          if (savingRef.current) return;
          const queue = readQueue(userId);
          const record = payload as unknown as { eventType?: string; new?: ShipmentRow; old?: { id?: string } };
          if (record.eventType === "DELETE") {
            const id = record.old?.id ?? "";
            if (!id || queue?.replaceAll || queue?.deletes.includes(id) || queue?.upserts.includes(id)) return;
            const next = snapshotRef.current.filter((shipment) => shipment.id !== id);
            apply(next, queue);
            return;
          }
          const row = record.new;
          if (!row?.id) return;
          if (queue?.replaceAll || queue?.upserts.includes(row.id) || queue?.deletes.includes(row.id)) return;
          let shipment: Shipment;
          try {
            shipment = rowToShipment(row);
          } catch {
            return;
          }
          const exists = snapshotRef.current.some((item) => item.id === shipment.id);
          const next = exists
            ? snapshotRef.current.map((item) => (item.id === shipment.id ? shipment : item))
            : [shipment, ...snapshotRef.current];
          apply(next, queue);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [apply, ready, userId]);

  useEffect(() => {
    const onOnline = () => {
      void (async () => {
        if (!loadedRef.current) await bootRef.current();
        await flush();
      })();
    };
    const onOffline = () => setSyncStatus("queued");
    const onStorage = (event: StorageEvent) => {
      if (event.key !== OFFLINE_KEY || savingRef.current) return;
      const queue = readQueue(userId);
      if (!queue) return;
      apply(queue.shipments, queue);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("storage", onStorage);
    const timer = window.setInterval(() => {
      if (queueHasWork(readQueue(userId))) void flush();
    }, 15_000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(timer);
    };
  }, [apply, flush, userId]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    async function tick() {
      if (cancelled || savingRef.current) return;
      const promoted = promoteExpiredShipments(snapshotRef.current);
      if (!promoted.changed) return;
      try {
        await commit(promoted.shipments, "diff");
      } catch {
        // Il controllo successivo riprova. Lo stato resta Spedito finché il salvataggio non riesce.
      }
    }
    void tick();
    const timer = window.setInterval(() => void tick(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [commit, ready, shipments]);

  const create = useCallback(
    async (draft: Shipment) => {
      const now = new Date().toISOString();
      const saved: Shipment = { ...draft, createdAt: draft.createdAt || now, updatedAt: now };
      await commit([saved, ...snapshotRef.current], "diff");
      return snapshotRef.current.find((shipment) => shipment.id === saved.id) ?? saved;
    },
    [commit],
  );

  const update = useCallback(
    async (draft: Shipment) => {
      const saved: Shipment = { ...draft, updatedAt: new Date().toISOString() };
      if (!snapshotRef.current.some((shipment) => shipment.id === saved.id)) {
        throw new Error("Spedizione non trovata");
      }
      await commit(
        snapshotRef.current.map((shipment) => (shipment.id === saved.id ? saved : shipment)),
        "diff",
      );
      return snapshotRef.current.find((shipment) => shipment.id === saved.id) ?? saved;
    },
    [commit],
  );

  const remove = useCallback(
    async (id: string) => {
      const shipment = snapshotRef.current.find((item) => item.id === id);
      await commit(
        snapshotRef.current.filter((item) => item.id !== id),
        "diff",
      );
      if (shipment) {
        for (const file of shipment.files) {
          try {
            await deleteStoredAttachment(file.id);
          } catch {
            rememberFileDelete(userId, file.id);
          }
        }
      }
      if (queueHasWork(readQueue(userId))) void flush();
    },
    [commit, flush, userId],
  );

  const replaceAll = useCallback(
    async (next: Shipment[]) => {
      await commit(next, "replace");
    },
    [commit],
  );

  const restoreSeed = useCallback(async () => {
    await commit(createSeedEnvelope().shipments, "replace");
    setCorrupt(false);
  }, [commit]);

  const canWrite = ready && !corrupt && (syncStatus !== "queued" || storageOk);
  const value = useMemo<ShipmentsApi>(
    () => ({
      shipments,
      ready,
      corrupt,
      syncStatus,
      syncLabel: syncLabel(syncStatus),
      pendingCount,
      canWrite,
      banner,
      create,
      update,
      remove,
      replaceAll,
      restoreSeed,
    }),
    [
      shipments,
      ready,
      corrupt,
      syncStatus,
      pendingCount,
      canWrite,
      banner,
      create,
      update,
      remove,
      replaceAll,
      restoreSeed,
    ],
  );

  return <ShipmentsContext.Provider value={value}>{children}</ShipmentsContext.Provider>;
}

export function useShipments(): ShipmentsApi {
  const context = useContext(ShipmentsContext);
  if (!context) throw new Error("useShipments deve essere usato dentro ShipmentsProvider");
  return context;
}
