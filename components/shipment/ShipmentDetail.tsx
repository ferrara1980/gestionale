"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { ShipmentForm } from "@/components/shipment/ShipmentForm";
import { ShipmentView } from "@/components/shipment/ShipmentView";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconArrowLeft, IconDownload, IconTrash } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import { buildCargoPdf, cargoPdfFilename, downloadPdf } from "@/lib/cargo-pdf";
import { buildSchedaPdf, schedaPdfFilename } from "@/lib/scheda-pdf";
export function ShipmentDetail({ id }: { id: string }) {
  const { ready, corrupt, canWrite, shipments, update, remove } = useShipments();
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  const shipment = shipments.find((item) => item.id === id) ?? null;

  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
  }, [id]);

  useEffect(() => {
    if (!shipment) return;
    const previous = document.title;
    document.title = `${shipment.projectName} · Gestionale Deposito`;
    return () => {
      document.title = previous;
    };
  }, [shipment]);

  if (!ready) return <DetailSkeleton />;

  if (corrupt) {
    return (
      <p className="mx-auto max-w-4xl px-4 py-16 text-sm text-slate-300">
        Il registro non è leggibile. Usa il ripristino nel riquadro in alto.
      </p>
    );
  }

  if (!shipment) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-white">Spedizione non trovata</h1>
        <p className="mt-2 text-sm text-slate-300">
          Questo identificativo non è nel registro condiviso. La spedizione potrebbe essere stata
          eliminata.
        </p>
        <Link href="/" className={`${buttonClass("primary")} mt-6`}>
          Torna all&apos;elenco
        </Link>
      </div>
    );
  }

  async function confirmRemove() {
    try {
      await remove(shipment!.id);
      toast.success(`Spedizione «${shipment!.projectName}» eliminata.`);
      router.push("/");
    } catch {
      toast.error("Eliminazione non riuscita. Riprova.");
      setConfirmDelete(false);
    }
  }

  async function exportCargo() {
    if (!shipment || exporting) return;
    setExporting(true);
    try {
      const bytes = await buildCargoPdf(shipment);
      downloadPdf(bytes, cargoPdfFilename(shipment.projectName));
      toast.success("Esportazione 3D Cargo avviata.");
    } catch {
      toast.error("Esportazione 3D Cargo non riuscita. Riprova.");
    } finally {
      setExporting(false);
    }
  }

  async function exportScheda() {
    if (!shipment || exporting) return;
    setExporting(true);
    try {
      const bytes = await buildSchedaPdf(shipment);
      downloadPdf(bytes, schedaPdfFilename(shipment.projectName));
      toast.success("Esportazione scheda avviata.");
    } catch {
      toast.error("Esportazione scheda non riuscita. Riprova.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div
        className="toolbar no-print sticky z-30 mb-6 px-3 py-2.5 sm:px-4"
        style={{ top: "calc(var(--app-header-height, 4.5rem) + 0.75rem)" }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="back-link">
            <IconArrowLeft className="h-4 w-4" />
            Torna all&apos;elenco
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div ref={setActionSlot} className={editing ? "contents" : "hidden"} />
            {editing ? null : (
              <>
                <Button size="sm" variant="secondary" onClick={() => void exportCargo()} disabled={exporting}>
                  <IconDownload className="h-4 w-4" />
                  Esporta 3D Cargo
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void exportScheda()} disabled={exporting}>
                  <IconDownload className="h-4 w-4" />
                  Esporta scheda
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)} disabled={!canWrite}>
                  Modifica
                </Button>
                <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)} disabled={!canWrite}>
                  <IconTrash className="h-4 w-4" />
                  Elimina
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {editing ? (
        <ShipmentForm
          mode="edit"
          initial={shipment}
          actionSlot={actionSlot}
          onCancel={() => setEditing(false)}
          onSubmit={async (draft) => {
            await update(draft);
            setEditing(false);
            toast.success("Modifiche salvate.");
          }}
        />
      ) : (
        <ShipmentView shipment={shipment} />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Eliminare «${shipment.projectName}»?`}
        message="La scheda, i clienti, gli articoli e gli allegati saranno rimossi da questo browser. L'operazione non si può annullare."
        confirmLabel="Elimina spedizione"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={confirmRemove}
      />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="h-14 animate-pulse rounded-2xl bg-slate-800/70" />
      <div className="h-64 animate-pulse rounded-3xl bg-slate-800/70" />
      <div className="h-48 animate-pulse rounded-3xl bg-slate-800/60" />
    </div>
  );
}
