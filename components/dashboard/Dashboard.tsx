"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ShipmentCard } from "@/components/dashboard/ShipmentCard";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EuropeanDateInput } from "@/components/ui/EuropeanDateInput";
import { IconPlus, IconSearch } from "@/components/ui/icons";
import { inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { STATUSES } from "@/lib/constants";
import { DEFAULT_QUERY, SORT_OPTIONS, isQueryActive, queryShipments } from "@/lib/query";
import { plural } from "@/lib/utils";
import { StorageQuotaError } from "@/lib/storage";
import type { ShipmentQuery } from "@/lib/types";

export function Dashboard() {
  const { shipments, ready, corrupt, syncStatus, canWrite, restoreSeed } = useShipments();
  const toast = useToast();
  const [query, setQuery] = useState<ShipmentQuery>(DEFAULT_QUERY);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const visible = useMemo(() => queryShipments(shipments, query), [shipments, query]);
  const filtersOn = isQueryActive(query);
  const datesInverted = Boolean(query.from && query.to && query.from > query.to);

  function patch(partial: Partial<ShipmentQuery>) {
    setQuery((current) => ({ ...current, ...partial }));
  }

  async function restore() {
    try {
      await restoreSeed();
      setConfirmRestore(false);
      setQuery(DEFAULT_QUERY);
      toast.success("Dati di esempio ripristinati.");
    } catch (error) {
      toast.error(
        error instanceof StorageQuotaError
          ? "Spazio insufficiente per ripristinare gli esempi."
          : "Ripristino non riuscito.",
      );
    }
  }

  if (!ready) return <DashboardSkeleton />;

  if (corrupt) {
    return (
      <p className="mx-auto max-w-6xl px-4 py-16 text-sm text-slate-300">
        Il registro non è disponibile finché non ripristini i dati.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <section className="hero rounded-3xl px-5 py-7 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              Registro condiviso
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Spedizioni <span className="text-gradient">in uscita</span>
            </h1>
            <p className="mt-3 max-w-xl text-base text-slate-300">
              {plural(shipments.length, "spedizione salvata", "spedizioni salvate")} nel registro condiviso.
            </p>
          </div>
          {canWrite ? (
            <Link href="/spedizioni/nuova" className={buttonClass("primary", "md", "px-5")}>
              <IconPlus className="h-4 w-4" />
              Nuova Spedizione
            </Link>
          ) : (
            <button
              type="button"
              className={buttonClass("primary", "md", "px-5")}
              disabled
              title="Non disponibile senza rete e senza coda locale."
            >
              <IconPlus className="h-4 w-4" />
              Nuova Spedizione
            </button>
          )}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STATUSES.map((status) => {
            const count = shipments.filter((shipment) => shipment.status === status.id).length;
            const selected = query.status === status.id;
            return (
              <button
                key={status.id}
                type="button"
                aria-pressed={selected}
                onClick={() => patch({ status: selected ? "tutti" : status.id })}
                className="stat-card"
                title={status.description}
              >
                <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  <span className={`h-2 w-2 rounded-full ${status.dot}`} aria-hidden="true" />
                  {status.label}
                </span>
                <span className="mt-1 block font-display text-3xl font-bold tracking-tight text-white">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="surface mt-6 grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-12">
        <label className="block sm:col-span-2 lg:col-span-4">
          <span className="mb-1 block text-xs text-slate-400">Cerca</span>
          <span className="relative block">
            <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={query.text}
              onChange={(event) => patch({ text: event.target.value })}
              placeholder="Progetto, cliente, corriere, articolo…"
              className={`${inputClass()} pl-9`}
            />
          </span>
        </label>
        <label className="block lg:col-span-3">
          <span className="mb-1 block text-xs text-slate-400">Stato</span>
          <select
            value={query.status}
            onChange={(event) => patch({ status: event.target.value as ShipmentQuery["status"] })}
            className={inputClass()}
          >
            <option value="tutti">Tutti gli stati</option>
            {STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2 lg:col-span-5">
          <span className="mb-1 block text-xs text-slate-400">Ordina per</span>
          <select
            value={query.sort}
            onChange={(event) => patch({ sort: event.target.value as ShipmentQuery["sort"] })}
            className={inputClass()}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block lg:col-span-6">
          <span className="mb-1 block text-xs text-slate-400">Dal</span>
          <EuropeanDateInput
            id="filtro-dal"
            value={query.from}
            invalid={datesInverted}
            revertInvalid
            onChange={(next) => {
              if (next === "" || /^\d{4}-\d{2}-\d{2}$/.test(next)) patch({ from: next });
            }}
          />
        </label>
        <label className="block lg:col-span-6">
          <span className="mb-1 block text-xs text-slate-400">Al</span>
          <EuropeanDateInput
            id="filtro-al"
            value={query.to}
            invalid={datesInverted}
            revertInvalid
            onChange={(next) => {
              if (next === "" || /^\d{4}-\d{2}-\d{2}$/.test(next)) patch({ to: next });
            }}
          />
        </label>
      </div>
      {datesInverted ? (
        <p className="mt-2 text-xs text-rose-300" role="alert">
          La data «Dal» è successiva alla data «Al».
        </p>
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-3 text-sm text-slate-400">
        <p>
          <span className="mr-2 font-display text-lg font-semibold text-white">Elenco</span>
          {filtersOn
            ? `${visible.length} di ${shipments.length}`
            : plural(visible.length, "scheda", "schede")}
        </p>
        {filtersOn ? (
          <Button size="sm" variant="secondary" onClick={() => setQuery(DEFAULT_QUERY)}>
            Azzera filtri
          </Button>
        ) : null}
      </div>

      {shipments.length === 0 ? (
        <EmptyRegistry onRestore={() => setConfirmRestore(true)} disabled={!canWrite} />
      ) : visible.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-600 px-6 py-14 text-center">
          <p className="font-display text-lg text-white">Nessuna spedizione corrisponde ai filtri</p>
          <p className="mt-1 text-sm text-slate-400">Prova con un altro cliente, stato o intervallo di date.</p>
          <Button className="mt-4" variant="secondary" onClick={() => setQuery(DEFAULT_QUERY)}>
            Azzera filtri
          </Button>
        </div>
      ) : (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((shipment) => (
            <li key={shipment.id}>
              <ShipmentCard shipment={shipment} />
            </li>
          ))}
        </ul>
      )}

      <p className="no-print mt-10 text-xs text-slate-500">
        {syncStatus === "queued"
          ? "Le modifiche restano in coda su questo browser e partono al ritorno della rete."
          : "Tutti gli accessi vedono le stesse spedizioni. Gli altri dispositivi si aggiornano da soli."}
      </p>

      <ConfirmDialog
        open={confirmRestore}
        title="Ripristinare i dati di esempio?"
        message="Le spedizioni attuali del registro condiviso saranno sostituite dalle tre schede di esempio."
        confirmLabel="Ripristina"
        danger
        onClose={() => setConfirmRestore(false)}
        onConfirm={restore}
      />
    </div>
  );
}

function EmptyRegistry({ onRestore, disabled }: { onRestore: () => void; disabled: boolean }) {
  return (
    <div className="mt-8 rounded-2xl border border-dashed border-slate-600 px-6 py-16 text-center">
      <p className="font-display text-xl text-white">Nessuna spedizione in archivio</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        Crea il primo carico in uscita oppure ricarica gli esempi per vedere come è organizzata una scheda.
      </p>
      <div className="mt-5 flex justify-center">
        <Button variant="secondary" onClick={onRestore} disabled={disabled}>
          Carica dati di esempio
        </Button>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="h-56 animate-pulse rounded-3xl bg-slate-800/70" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-52 animate-pulse rounded-2xl bg-slate-800/80" />
        ))}
      </div>
    </div>
  );
}
