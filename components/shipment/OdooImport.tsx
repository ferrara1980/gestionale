"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import {
  parseOdooOrderDraft,
  type OdooCustomerHit,
  type OdooOrderDraft,
  type OdooOrderHit,
} from "@/lib/odoo-import";
import { accessToken } from "@/lib/supabase/browser";

interface OdooImportProps {
  disabled: boolean;
  onImported: (order: OdooOrderDraft) => void;
}

async function postOdoo(body: unknown): Promise<unknown> {
  const token = await accessToken();
  if (!token) throw new Error("Accesso richiesto.");
  let response: Response;
  try {
    response = await fetch("/api/odoo", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Odoo non risponde. Riprova.");
  }
  let payload: { error?: unknown } = {};
  try {
    payload = (await response.json()) as { error?: unknown };
  } catch {
    if (!response.ok) throw new Error("Odoo non risponde. Riprova.");
  }
  if (!response.ok) {
    throw new Error(typeof payload.error === "string" ? payload.error : "Odoo non risponde. Riprova.");
  }
  return payload;
}

function hitList<T>(value: unknown, key: string): T[] {
  if (!value || typeof value !== "object") return [];
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) ? (list as T[]) : [];
}

/** Ricerca un cliente Odoo e porta un suo ordine nella bozza aperta. */
export function OdooImport({ disabled, onImported }: OdooImportProps) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [queryError, setQueryError] = useState("");
  const [customers, setCustomers] = useState<OdooCustomerHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [orders, setOrders] = useState<OdooOrderHit[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [busy, setBusy] = useState<"cerca" | "ordini" | "importa" | null>(null);

  async function search() {
    const text = query.trim();
    if (text.length < 2) {
      setQueryError("Scrivi almeno 2 caratteri.");
      return;
    }
    setQueryError("");
    setBusy("cerca");
    setPartnerId(null);
    setOrders([]);
    setOrdersLoaded(false);
    try {
      const payload = await postOdoo({ action: "clienti", query: text });
      setCustomers(hitList<OdooCustomerHit>(payload, "clienti").slice(0, 12));
      setSearched(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Odoo non risponde. Riprova.");
    } finally {
      setBusy(null);
    }
  }

  async function openCustomer(id: number) {
    setPartnerId(id);
    setOrders([]);
    setOrdersLoaded(false);
    setBusy("ordini");
    try {
      const payload = await postOdoo({ action: "ordini", partnerId: id });
      setOrders(hitList<OdooOrderHit>(payload, "ordini").slice(0, 15));
      setOrdersLoaded(true);
    } catch (error) {
      setPartnerId(null);
      toast.error(error instanceof Error ? error.message : "Odoo non risponde. Riprova.");
    } finally {
      setBusy(null);
    }
  }

  async function importOrder(id: number) {
    setBusy("importa");
    try {
      const payload = await postOdoo({ action: "ordine", orderId: id });
      const record =
        payload && typeof payload === "object" ? (payload as { ordine?: unknown }).ordine : null;
      const order = parseOdooOrderDraft(record);
      if (!order) {
        toast.error("Odoo non risponde. Riprova.");
        return;
      }
      onImported(order);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Odoo non risponde. Riprova.");
    } finally {
      setBusy(null);
    }
  }

  const selected = customers.find((customer) => customer.id === partnerId) ?? null;

  return (
    <div
      className="mt-4 rounded-xl border border-dashed border-slate-600 p-4"
      data-odoo-panel=""
      title={disabled ? "Non disponibile senza rete e senza coda locale." : undefined}
    >
      <p className="text-sm font-medium text-slate-100">Importa da Odoo</p>
      <p className="mt-1 max-w-xl text-sm text-slate-400">
        Cerca un cliente e scegli un ordine. Nome, indirizzi e articoli restano in bozza finché non salvi.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1">
          <Field label="Cliente Odoo" htmlFor="odoo-cliente" error={queryError}>
            <input
              id="odoo-cliente"
              value={query}
              disabled={disabled || busy != null}
              aria-invalid={Boolean(queryError)}
              placeholder="Nome o email"
              autoComplete="off"
              className={inputClass(Boolean(queryError))}
              onChange={(event) => {
                setQuery(event.target.value);
                if (queryError) setQueryError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!disabled && !busy) void search();
                }
              }}
            />
          </Field>
        </div>
        <Button size="sm" className="sm:mb-0.5" disabled={disabled || busy != null} onClick={() => void search()}>
          {busy === "cerca" ? "Ricerca…" : "Cerca"}
        </Button>
      </div>
      {searched && customers.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Nessun cliente trovato.</p>
      ) : null}
      {customers.length > 0 ? (
        <ul className="mt-3 space-y-2" aria-label="Clienti Odoo">
          {customers.map((customer) => {
            const detail = [customer.city, customer.email].filter(Boolean).join(" · ");
            const pressed = customer.id === partnerId;
            return (
              <li key={customer.id}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  disabled={disabled || busy != null}
                  onClick={() => void openCustomer(customer.id)}
                  className={`flex w-full flex-col rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-50 ${
                    pressed ? "border-blue-400 ring-2 ring-blue-200" : "border-slate-600 hover:border-blue-400"
                  }`}
                >
                  <span className="font-medium text-slate-100">{customer.name}</span>
                  {detail ? <span className="text-slate-400">{detail}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {selected && ordersLoaded && orders.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Nessun ordine per questo cliente.</p>
      ) : null}
      {selected && orders.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-slate-100">Ordini di {selected.name}</p>
          {orders.length === 15 ? (
            <p className="mt-1 text-sm text-slate-400">Mostro gli ultimi 15 ordini.</p>
          ) : null}
          <ul className="mt-2 space-y-2" aria-label="Ordini Odoo">
            {orders.map((order) => {
              const detail = [order.date, order.state, order.reference ? `Rif. ${order.reference}` : ""]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-600 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100">{order.name}</p>
                    {detail ? <p className="text-sm text-slate-400">{detail}</p> : null}
                  </div>
                  <Button
                    size="sm"
                    disabled={disabled || busy != null}
                    onClick={() => void importOrder(order.id)}
                  >
                    {busy === "importa" ? "Importazione…" : "Importa"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {busy === "ordini" ? <p className="mt-3 text-sm text-slate-400">Caricamento ordini…</p> : null}
    </div>
  );
}
