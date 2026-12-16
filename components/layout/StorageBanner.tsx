"use client";

import { useState } from "react";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { StorageQuotaError } from "@/lib/storage";

export function StorageBanner() {
  const { ready, corrupt, banner, syncStatus, pendingCount, canWrite, restoreSeed } = useShipments();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);

  if (!ready) return null;

  async function confirmRestore() {
    try {
      await restoreSeed();
      setConfirm(false);
      toast.success("Dati di esempio ripristinati.");
    } catch (error) {
      toast.error(
        error instanceof StorageQuotaError
          ? "Spazio insufficiente per ripristinare gli esempi."
          : "Ripristino non riuscito.",
      );
    }
  }

  if (corrupt) {
    return (
      <div className="no-print border-b border-rose-400/40 bg-rose-950/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-rose-100">
            I dati locali non sono leggibili e il database non risponde. Puoi ripristinare gli esempi
            quando la scrittura è di nuovo possibile.
          </p>
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)} disabled={!canWrite}>
            Ripristina esempi
          </Button>
        </div>
        <ConfirmDialog
          open={confirm}
          title="Ripristinare i dati di esempio?"
          message="Il contenuto attuale del registro, se ancora presente, sarà sostituito dalle tre spedizioni di esempio."
          confirmLabel="Ripristina"
          danger
          onClose={() => setConfirm(false)}
          onConfirm={confirmRestore}
        />
      </div>
    );
  }

  if (banner) {
    return (
      <div className="no-print border-b border-rose-400/40 bg-rose-950/80">
        <p className="mx-auto max-w-6xl px-4 py-3 text-sm text-rose-100" role="alert">
          {banner}
        </p>
      </div>
    );
  }

  if (syncStatus === "queued") {
    return (
      <div className="no-print border-b border-amber-400/30 bg-amber-950/70">
        <p className="mx-auto max-w-6xl px-4 py-3 text-sm text-amber-100" role="status">
          {pendingCount > 0
            ? "Offline – modifiche in coda. Restano su questo browser e partono al ritorno della rete."
            : "Connessione assente. Nessuna modifica in attesa."}
        </p>
      </div>
    );
  }

  return null;
}
