"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AvailabilityMark } from "@/components/shipment/AvailabilityMark";
import { DeliveryCountdown } from "@/components/shipment/DeliveryCountdown";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { FileList } from "@/components/shipment/FileList";
import { OdooImport } from "@/components/shipment/OdooImport";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EuropeanDateInput } from "@/components/ui/EuropeanDateInput";
import { Field, inputClass } from "@/components/ui/Field";
import { IconPlus, IconTrash } from "@/components/ui/icons";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ARTICLE_AVAILABILITY,
  availabilityMeta,
  CARRIER_SUGGESTIONS,
  MAX_FILE_BYTES,
  MAX_FILE_MB,
  STATUSES,
  statusHasTracking,
  UNITS,
} from "@/lib/constants";
import { applyStatus } from "@/lib/auto-delivery";
import { customerTone } from "@/lib/customer-card";
import {
  articleQuantity,
  assignAvailabilityShare,
  assignedQuantity,
  parsePositiveQuantity,
  parseUnitChoice,
  remainingQuantity,
  removeAvailabilityShare,
  updateSharePlace,
} from "@/lib/article-availability";
import { blankArticle, blankCustomer, blankPallet, createId } from "@/lib/factory";
import { applyOdooOrder, type OdooOrderDraft } from "@/lib/odoo-import";
import type { OrderLine } from "@/lib/order-lines";
import { StorageQuotaError, StorageUnavailableError } from "@/lib/storage";
import type { Article, ArticleAvailability, Attachment, Customer, Pallet, Shipment } from "@/lib/types";
import { AttachmentTooBigError, deleteStoredAttachment, uploadAttachmentFile } from "@/lib/upload-attachment";
import { formatQuantity, plural } from "@/lib/utils";
import {
  emptyErrors,
  hasErrors,
  normalizeShipment,
  validateShipment,
  type ValidationErrors,
} from "@/lib/validation";

/** Cliente dell'articolo, oppure merce generale se non è associato. */
function articleBlockKey(article: Article, customers: Customer[]): string {
  return article.customerId && customers.some((customer) => customer.id === article.customerId)
    ? article.customerId
    : "generale";
}

function articleBlockLabel(key: string, customers: Customer[]): string {
  if (key === "generale") return "Merce generale";
  const index = customers.findIndex((customer) => customer.id === key);
  if (index < 0) return "Merce generale";
  return customers[index].name.trim() || `Cliente ${index + 1}`;
}

/** Clienti nell'ordine della scheda, poi la merce generale. Solo i blocchi con articoli. */
function orderedArticleBlocks(customers: Customer[], articles: Article[]): string[] {
  const present = new Set(articles.map((article) => articleBlockKey(article, customers)));
  const keys = customers.map((customer) => customer.id).filter((id) => present.has(id));
  if (present.has("generale")) keys.push("generale");
  return keys;
}

/**
 * Blocco selezionato, solo quando ci sono almeno due associazioni diverse.
 * Una selezione che non ha più articoli torna a «Tutti».
 */
function resolveArticleBlock(customers: Customer[], articles: Article[], selected: string): string {
  const keys = orderedArticleBlocks(customers, articles);
  if (keys.length < 2) return "";
  return keys.includes(selected) ? selected : "";
}

interface ShipmentFormProps {
  mode: "create" | "edit";
  initial: Shipment;
  onCancel: () => void;
  /** Può rifiutare la promise se il server non salva. */
  onSubmit: (shipment: Shipment) => void | Promise<void>;
  /**
   * Se presente, Annulla e Salva in alto finiscono in questo nodo
   * (la barra fissa della scheda) invece che accanto al titolo.
   */
  actionSlot?: HTMLElement | null;
}

export function ShipmentForm({ mode, initial, onCancel, onSubmit, actionSlot }: ShipmentFormProps) {
  const toast = useToast();
  const { canWrite } = useShipments();
  const formId = "scheda";
  const [draft, setDraft] = useState<Shipment>(initial);
  const [errors, setErrors] = useState<ValidationErrors>(emptyErrors());
  const [dirty, setDirty] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<
    { kind: "customer" | "article"; id: string; label: string; linked: boolean } | null
  >(null);
  const [readingFiles, setReadingFiles] = useState(false);
  const [readingOrder, setReadingOrder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [orderCustomerId, setOrderCustomerId] = useState(() =>
    initial.customers.length === 1 ? initial.customers[0].id : "",
  );
  const [bulkAvailability, setBulkAvailability] = useState<"" | ArticleAvailability>("");
  const [bulkPlace, setBulkPlace] = useState("");
  const [bulkUnits, setBulkUnits] = useState("");
  const [bulkCustomer, setBulkCustomer] = useState("");
  const [partialUnits, setPartialUnits] = useState<Record<string, string>>({});
  const [articleBlock, setArticleBlock] = useState("");
  const [pickedArticleIds, setPickedArticleIds] = useState<string[]>([]);
  const [assignCustomer, setAssignCustomer] = useState("");
  const activeBlock = resolveArticleBlock(draft.customers, draft.articles, articleBlock);
  const savedRef = useRef(false);
  const uploadedRef = useRef<string[]>([]);
  /** Disponibilità della riga prima dell'ultimo cambio sull'intera quantità. */
  const availabilityBefore = useRef<
    Record<string, { availability: ArticleAvailability | null; place: string }>
  >({});

  useEffect(() => {
    return () => {
      if (savedRef.current) return;
      for (const id of uploadedRef.current) {
        void deleteStoredAttachment(id);
      }
    };
  }, []);

  function markDirty() {
    setDirty(true);
  }

  function updateCustomer(id: string, partial: Partial<Customer>) {
    markDirty();
    setDraft((current) => ({
      ...current,
      customers: current.customers.map((customer) =>
        customer.id === id ? { ...customer, ...partial } : customer,
      ),
    }));
    setErrors((current) => ({
      ...current,
      customers: undefined,
      customerFields: { ...current.customerFields, [id]: {} },
    }));
  }

  function addCustomer() {
    const customer = blankCustomer();
    markDirty();
    setDraft((current) => ({ ...current, customers: [...current.customers, customer] }));
    window.setTimeout(() => {
      document.getElementById(`${customer.id}-name`)?.focus();
    }, 0);
  }

  function removeCustomer(id: string) {
    const linked = draft.articles.some((article) => article.customerId === id);
    markDirty();
    setDraft((current) => ({
      ...current,
      customers: current.customers.filter((customer) => customer.id !== id),
      articles: current.articles.map((article) =>
        article.customerId === id ? { ...article, customerId: null } : article,
      ),
    }));
    if (linked) {
      toast.info("Gli articoli di quel cliente sono stati spostati nella merce generale.");
    }
  }

  function addPallet(customerId: string) {
    const pallet = blankPallet();
    markDirty();
    setDraft((current) => ({
      ...current,
      customers: current.customers.map((customer) =>
        customer.id === customerId
          ? { ...customer, pallets: [...(customer.pallets ?? []), pallet] }
          : customer,
      ),
    }));
    window.setTimeout(() => {
      document.getElementById(`${pallet.id}-lu`)?.focus();
    }, 0);
  }

  function updatePallet(customerId: string, palletId: string, partial: Partial<Pallet>) {
    markDirty();
    setDraft((current) => ({
      ...current,
      customers: current.customers.map((customer) =>
        customer.id === customerId
          ? {
              ...customer,
              pallets: (customer.pallets ?? []).map((pallet) =>
                pallet.id === palletId ? { ...pallet, ...partial } : pallet,
              ),
            }
          : customer,
      ),
    }));
  }

  function removePallet(customerId: string, palletId: string) {
    markDirty();
    setDraft((current) => ({
      ...current,
      customers: current.customers.map((customer) =>
        customer.id === customerId
          ? { ...customer, pallets: (customer.pallets ?? []).filter((pallet) => pallet.id !== palletId) }
          : customer,
      ),
    }));
  }

  function updateArticle(id: string, partial: Partial<Article>) {
    markDirty();
    setDraft((current) => ({
      ...current,
      articles: current.articles.map((article) =>
        article.id === id ? { ...article, ...partial } : article,
      ),
    }));
    setErrors((current) => ({
      ...current,
      articleFields: { ...current.articleFields, [id]: {} },
    }));
  }

  function addArticle() {
    const customerId =
      activeBlock === "generale"
        ? null
        : activeBlock
          ? activeBlock
          : draft.customers.length === 1
            ? draft.customers[0].id
            : null;
    const article = blankArticle(customerId);
    markDirty();
    setDraft((current) => ({ ...current, articles: [...current.articles, article] }));
    window.setTimeout(() => {
      document.getElementById(`${article.id}-description`)?.focus();
    }, 0);
  }

  function articleAddButton() {
    return (
      <Button size="sm" onClick={addArticle}>
        <IconPlus className="h-4 w-4" />
        Aggiungi articolo
      </Button>
    );
  }

  function applyBulkToArticle(article: Article, units: number | null): { article: Article; shared: boolean; skipped: boolean } {
    const availability = bulkAvailability;
    const place = bulkPlace.trim();
    const customer =
      bulkCustomer === "generale" || draft.customers.some((item) => item.id === bulkCustomer)
        ? bulkCustomer
        : "";
    let next = article;
    if (customer === "generale") next = { ...next, customerId: null };
    else if (customer) next = { ...next, customerId: customer };
    if (!availability && !place) return { article: next, shared: false, skipped: false };
    const status = availability || "deposito";
    const statusPlace = status === "deposito" || status === "fornitore" ? place || article.place : "";
    if (units == null) {
      return {
        article: { ...next, availability: status, place: status === "non_disponibile" ? "" : statusPlace, shares: [] },
        shared: false,
        skipped: false,
      };
    }
    const choice = parseUnitChoice(String(units), article.quantity, assignedQuantity(article.shares ?? []));
    if (choice.kind === "invalid") return { article: next, shared: false, skipped: true };
    const result = assignAvailabilityShare(
      next,
      status,
      statusPlace,
      String(units),
      createId(),
      { availability: article.availability, place: article.place },
    );
    if (!result.ok) return { article: next, shared: false, skipped: true };
    return { article: { ...result.article, customerId: next.customerId }, shared: result.scope === "share", skipped: false };
  }

  function applyBulkArticles() {
    const availability = bulkAvailability;
    const place = bulkPlace.trim();
    const customer =
      bulkCustomer === "generale" || draft.customers.some((item) => item.id === bulkCustomer)
        ? bulkCustomer
        : "";
    if (!availability && !place && !customer) return;
    const units = parsePositiveQuantity(bulkUnits);
    if (units === "invalid") {
      toast.error("Scrivi quante unità, oppure lascia il campo vuoto.");
      return;
    }
    const visible = new Set(visibleArticleIds());
    const chosen = new Set(pickedArticleIds.filter((id) => visible.has(id)));
    if (chosen.size === 0) return;
    let shared = 0;
    let skipped = 0;
    const articles = draft.articles.map((article) => {
      if (!chosen.has(article.id)) return article;
      const applied = applyBulkToArticle(article, units);
      if (applied.shared) shared += 1;
      if (applied.skipped) skipped += 1;
      return applied.article;
    });
    markDirty();
    setDraft((current) => ({ ...current, articles }));
    setBulkUnits("");
    const updated = `Aggiornati ${plural(chosen.size, "articolo", "articoli")} selezionati.`;
    if (skipped > 0) {
      toast.error("Su alcune righe le unità superano quelle ancora da assegnare.");
    }
    toast.success(
      shared > 0 ? `${updated} Le quantità diverse restano sulla stessa riga.` : updated,
    );
  }

  function bulkArticleBar(slot: "alto" | "basso") {
    const chosen = bulkAvailability ? availabilityMeta(bulkAvailability) : null;
    const placeLabel = chosen?.placeLabel ?? (bulkAvailability ? null : "Deposito");
    const customerValue =
      bulkCustomer === "generale" || draft.customers.some((customer) => customer.id === bulkCustomer)
        ? bulkCustomer
        : "";
    const visible = new Set(visibleArticleIds());
    const pickedCount = pickedArticleIds.filter((id) => visible.has(id)).length;
    const canApply = pickedCount > 0 && Boolean(bulkAvailability || bulkPlace.trim() || customerValue);
    return (
      <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/40 p-4">
        <p className="text-sm font-medium text-slate-100">Applica ai selezionati</p>
        <p className="mt-1 text-sm text-slate-400">
          Vale solo per gli articoli con la spunta. I campi su «Non cambiare» restano come sono. Un
          deposito scritto da solo mette queste righe su In deposito. Se indichi le unità, solo quel
          numero prende la disponibilità e resta sulla stessa riga.
        </p>
        <div
          className={`mt-3 grid gap-4 sm:grid-cols-2 lg:items-end ${
            placeLabel
              ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)_7rem_minmax(0,1fr)_auto]"
              : "lg:grid-cols-[minmax(0,1.1fr)_7rem_minmax(0,1fr)_auto]"
          }`}
        >
          <Field label="Disponibilità" htmlFor={`${formId}-bulk-availability-${slot}`}>
            <select
              id={`${formId}-bulk-availability-${slot}`}
              value={bulkAvailability}
              onChange={(event) => {
                const raw = event.target.value;
                const next = ARTICLE_AVAILABILITY.some((item) => item.id === raw)
                  ? (raw as ArticleAvailability)
                  : "";
                setBulkAvailability(next);
                if (next === "non_disponibile") setBulkPlace("");
              }}
              className={inputClass()}
            >
              <option value="">Non cambiare</option>
              {ARTICLE_AVAILABILITY.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          {placeLabel ? (
            <Field
              label={placeLabel}
              htmlFor={`${formId}-bulk-place-${slot}`}
            >
              <input
                id={`${formId}-bulk-place-${slot}`}
                value={bulkPlace}
                placeholder={chosen?.placePlaceholder ?? "Nome del deposito"}
                onChange={(event) => setBulkPlace(event.target.value)}
                className={inputClass()}
              />
            </Field>
          ) : null}
          <Field
            label="Unità"
            htmlFor={`${formId}-bulk-units-${slot}`}
            hint="Vuoto: tutta la quantità."
          >
            <input
              id={`${formId}-bulk-units-${slot}`}
              type="number"
              min="0"
              step="any"
              value={bulkUnits}
              placeholder="Tutte"
              onChange={(event) => setBulkUnits(event.target.value)}
              className={inputClass()}
            />
          </Field>
          <Field label="Associato a" htmlFor={`${formId}-bulk-customer-${slot}`}>
            <select
              id={`${formId}-bulk-customer-${slot}`}
              value={customerValue}
              onChange={(event) => setBulkCustomer(event.target.value)}
              className={inputClass()}
            >
              <option value="">Non cambiare</option>
              <option value="generale">Merce generale</option>
              {draft.customers.map((customer, customerIndex) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name.trim() || `Cliente ${customerIndex + 1}`}
                </option>
              ))}
            </select>
          </Field>
          <Button size="sm" className="lg:mb-0.5" disabled={!canApply} onClick={applyBulkArticles}>
            Applica
          </Button>
        </div>
      </div>
    );
  }

  function removeArticle(id: string) {
    markDirty();
    setPickedArticleIds((current) => current.filter((item) => item !== id));
    setDraft((current) => ({
      ...current,
      articles: current.articles.filter((article) => article.id !== id),
    }));
  }

  function chooseArticleBlock(key: string) {
    setArticleBlock(key);
    setPickedArticleIds([]);
  }

  function importOdooOrder(order: OdooOrderDraft) {
    const placed = applyOdooOrder(draft, order);
    if (placed.already) {
      toast.info("Questo ordine è già nella scheda.");
      if (placed.customerId) chooseArticleBlock(placed.customerId);
      return;
    }
    markDirty();
    setDraft(placed.shipment);
    setErrors((current) => ({
      ...current,
      customers: undefined,
      customerFields: { ...current.customerFields, [placed.customerId]: {} },
    }));
    chooseArticleBlock(placed.customerId);
    const label = order.orderName ? `Ordine ${order.orderName}` : "Ordine";
    if (placed.added === 0) {
      toast.success(`${label} importato nel cliente, senza prodotti. Controlla la scheda prima di salvare.`);
    } else {
      toast.success(
        `${label} importato: ${plural(placed.added, "prodotto aggiunto", "prodotti aggiunti")}. Controlla la scheda prima di salvare.`,
      );
    }
  }

  function visibleArticleIds(): string[] {
    return draft.articles
      .filter((article) => !activeBlock || articleBlockKey(article, draft.customers) === activeBlock)
      .map((article) => article.id);
  }

  function togglePicked(id: string) {
    setPickedArticleIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function pickVisible(select: boolean) {
    const visible = new Set(visibleArticleIds());
    setPickedArticleIds((current) => {
      if (select) return [...new Set([...current, ...visible])];
      return current.filter((id) => !visible.has(id));
    });
  }

  function assignPicked() {
    const customer =
      assignCustomer === "generale" || draft.customers.some((item) => item.id === assignCustomer)
        ? assignCustomer
        : "";
    if (!customer) return;
    const visible = new Set(visibleArticleIds());
    const ids = pickedArticleIds.filter((id) => visible.has(id));
    if (ids.length === 0) return;
    const chosen = new Set(ids);
    markDirty();
    setDraft((current) => ({
      ...current,
      articles: current.articles.map((article) =>
        chosen.has(article.id)
          ? { ...article, customerId: customer === "generale" ? null : customer }
          : article,
      ),
    }));
    setPickedArticleIds((current) => current.filter((id) => !chosen.has(id)));
    const label =
      customer === "generale" ? "Merce generale" : articleBlockLabel(customer, draft.customers);
    toast.success(
      customer === "generale"
        ? `Spostati ${plural(ids.length, "articolo", "articoli")} nella merce generale.`
        : `Associati ${plural(ids.length, "articolo", "articoli")} a ${label}.`,
    );
  }

  function assignSelectionBar(slot: "alto" | "basso") {
    if (draft.customers.length === 0) return null;
    const visible = visibleArticleIds();
    const visibleSet = new Set(visible);
    const pickedVisible = pickedArticleIds.filter((id) => visibleSet.has(id));
    const allVisiblePicked = visible.length > 0 && visible.every((id) => visibleSet.has(id) && pickedVisible.includes(id));
    const assignValue =
      assignCustomer === "generale" || draft.customers.some((customer) => customer.id === assignCustomer)
        ? assignCustomer
        : "";
    const canAssign = pickedVisible.length > 0 && Boolean(assignValue);
    return (
      <div className="mt-4 rounded-xl border border-blue-500/40 bg-slate-950/40 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">Associa i selezionati</p>
            <p className="mt-1 text-sm text-slate-400">
              Spunta i prodotti e scegli il cliente. Gli altri non cambiano.
            </p>
          </div>
          <p className="text-sm font-medium text-slate-200">
            {pickedVisible.length === 0
              ? "Nessun prodotto selezionato"
              : `${pickedVisible.length} ${pickedVisible.length === 1 ? "selezionato" : "selezionati"}`}
          </p>
        </div>
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={() => pickVisible(!allVisiblePicked)}>
            {allVisiblePicked ? "Deseleziona i visibili" : "Seleziona i visibili"}
          </Button>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <Field label="Cliente" htmlFor={`${formId}-assign-customer-${slot}`}>
            <select
              id={`${formId}-assign-customer-${slot}`}
              value={assignValue}
              onChange={(event) => setAssignCustomer(event.target.value)}
              className={inputClass()}
            >
              <option value="">Scegli il cliente</option>
              {draft.customers.map((customer, customerIndex) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name.trim() || `Cliente ${customerIndex + 1}`}
                </option>
              ))}
              <option value="generale">Merce generale</option>
            </select>
          </Field>
          <Button size="sm" className="sm:mb-0.5" disabled={!canAssign} onClick={assignPicked}>
            Associa i selezionati
          </Button>
        </div>
      </div>
    );
  }

  function availabilityFromRaw(raw: string): ArticleAvailability | null {
    return ARTICLE_AVAILABILITY.some((item) => item.id === raw) ? (raw as ArticleAvailability) : null;
  }

  function setAvailability(id: string, raw: string) {
    const availability = availabilityFromRaw(raw);
    const current = draft.articles.find((article) => article.id === id);
    if (current) {
      availabilityBefore.current[id] = { availability: current.availability, place: current.place };
    }
    updateArticle(id, {
      availability,
      ...(availability === "fornitore" || availability === "deposito" ? {} : { place: "" }),
    });
  }

  /**
   * Con la quantità maggiore di 1, un numero di unità più basso resta sulla stessa riga.
   * Il resto tiene la disponibilità di prima.
   */
  function applyPartialUnits(article: Article, rawAvailability?: string) {
    const raw = partialUnits[article.id] ?? "";
    const choice = parseUnitChoice(raw, article.quantity, assignedQuantity(article.shares ?? []));
    if (choice.kind === "invalid") return;
    const availability =
      rawAvailability !== undefined ? availabilityFromRaw(rawAvailability) : article.availability;
    const place = availability === "fornitore" || availability === "deposito" ? article.place : "";
    if (choice.kind === "all" && rawAvailability !== undefined) {
      availabilityBefore.current[article.id] = { availability: article.availability, place: article.place };
    }
    const previous =
      choice.kind === "partial" && rawAvailability === undefined
        ? availabilityBefore.current[article.id] ?? {
            availability: article.availability,
            place: article.place,
          }
        : null;
    const result = assignAvailabilityShare(article, availability, place, raw, createId(), previous);
    if (!result.ok) return;
    if (choice.kind === "partial" || choice.kind === "whole") {
      delete availabilityBefore.current[article.id];
      setPartialUnits((current) => {
        const next = { ...current };
        delete next[article.id];
        return next;
      });
    }
    markDirty();
    setDraft((current) => ({
      ...current,
      articles: current.articles.map((item) => (item.id === article.id ? result.article : item)),
    }));
    if (result.scope === "share" && choice.kind === "partial") {
      const label = availabilityMeta(availability)?.label ?? "Disponibilità da indicare";
      toast.success(
        `${formatQuantity(choice.units)} ${article.unit} su ${label}, sulla stessa riga.`,
      );
    }
  }

  const orderTarget =
    orderCustomerId && draft.customers.some((customer) => customer.id === orderCustomerId)
      ? orderCustomerId
      : "";

  function articlesFromOrder(lines: OrderLine[], customerId: string | null): Article[] {
    return lines.slice(0, 200).flatMap((line) => {
      if (!line || typeof line.description !== "string" || typeof line.quantity !== "number") return [];
      const description = line.description.trim();
      if (description.length < 3 || !Number.isFinite(line.quantity) || line.quantity <= 0) return [];
      const unit = typeof line.unit === "string" && line.unit.trim() ? line.unit.trim() : "pz";
      return [
        {
          ...blankArticle(customerId),
          description,
          quantity: line.quantity,
          unit,
        },
      ];
    });
  }

  async function ingestOrders(list: File[]) {
    const pdfs = list.filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
    );
    for (const file of list) {
      if (!pdfs.includes(file)) toast.error(`«${file.name}» non è un PDF.`);
    }
    if (pdfs.length === 0) return;
    setReadingOrder(true);
    try {
      for (const file of pdfs) {
        if (file.size === 0) {
          toast.error(`«${file.name}» è vuoto.`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          toast.error(`«${file.name}» supera ${MAX_FILE_MB} MB e non è stato letto.`);
          continue;
        }
        let payload: { lines?: OrderLine[]; truncated?: boolean; error?: string };
        try {
          const response = await fetch("/api/ordini", {
            method: "POST",
            headers: { "Content-Type": "application/pdf" },
            body: file,
          });
          payload = (await response.json()) as typeof payload;
          if (!response.ok) {
            toast.error(payload.error || `Non riesco a leggere «${file.name}».`);
            continue;
          }
        } catch {
          toast.error(`Non riesco a leggere «${file.name}».`);
          continue;
        }

        let attachment: Attachment | null = null;
        try {
          attachment = await uploadAttachmentFile(file);
          uploadedRef.current.push(attachment.id);
        } catch {
          toast.error(`Impossibile allegare «${file.name}».`);
        }

        const lines = Array.isArray(payload.lines) ? payload.lines : [];
        const added = lines.filter(
          (line) =>
            typeof line?.description === "string" &&
            line.description.trim().length >= 3 &&
            typeof line.quantity === "number" &&
            line.quantity > 0,
        ).length;
        markDirty();
        setDraft((current) => {
          const customerId =
            orderCustomerId && current.customers.some((customer) => customer.id === orderCustomerId)
              ? orderCustomerId
              : null;
          const incoming = articlesFromOrder(lines, customerId);
          const kept = current.articles.filter((article) => article.description.trim().length > 0);
          return {
            ...current,
            articles: [...kept, ...incoming],
            files: attachment ? [...current.files, attachment] : current.files,
          };
        });

        if (added === 0) {
          toast.error(
            attachment
              ? `Non ho trovato prodotti e quantità in «${file.name}». Il file è tra gli allegati: aggiungi le righe a mano.`
              : `Non ho trovato prodotti e quantità in «${file.name}». Se è una scansione, il testo non è selezionabile.`,
          );
        } else if (payload.truncated) {
          toast.info(
            `Ho aggiunto i primi ${added} prodotti di «${file.name}». Controlla le righe prima di salvare.`,
          );
        } else {
          toast.success(
            `${plural(added, "prodotto aggiunto", "prodotti aggiunti")} da «${file.name}». Controlla le righe.`,
          );
        }
        if (added > 0) {
          const target =
            orderCustomerId && draft.customers.some((customer) => customer.id === orderCustomerId)
              ? orderCustomerId
              : "generale";
          chooseArticleBlock(target);
        }
      }
    } finally {
      setReadingOrder(false);
    }
  }

  async function ingestFiles(list: File[]) {
    if (list.length === 0) return;
    setReadingFiles(true);
    const accepted: Attachment[] = [];
    try {
      for (const file of list) {
        if (file.size > MAX_FILE_BYTES) {
          toast.error(`«${file.name}» supera ${MAX_FILE_MB} MB e non è stato aggiunto.`);
          continue;
        }
        if (file.size === 0) {
          toast.error(`«${file.name}» è vuoto.`);
          continue;
        }
        try {
          const stored = await uploadAttachmentFile(file);
          uploadedRef.current.push(stored.id);
          accepted.push(stored);
        } catch {
          toast.error(`Impossibile salvare «${file.name}» sul registro.`);
        }
      }
      if (accepted.length > 0) {
        markDirty();
        setDraft((current) => ({ ...current, files: [...current.files, ...accepted] }));
        toast.success(accepted.length === 1 ? "File aggiunto." : `${accepted.length} file aggiunti.`);
      }
    } finally {
      setReadingFiles(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    if (!canWrite) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    setDragOver(false);
    void ingestFiles(Array.from(event.dataTransfer.files));
  }

  function requestCancel() {
    if (dirty) setConfirmCancel(true);
    else onCancel();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!canWrite) {
      toast.error("Salvataggio sospeso: la coda offline non è disponibile.");
      return;
    }
    const normalized = normalizeShipment(draft);
    const nextErrors = validateShipment(normalized);
    setErrors(nextErrors);
    setDraft(normalized);
    if (hasErrors(nextErrors)) {
      if (
        activeBlock &&
        normalized.articles.some(
          (article) =>
            nextErrors.articleFields[article.id] &&
            articleBlockKey(article, normalized.customers) !== activeBlock,
        )
      ) {
        chooseArticleBlock("");
      }
      toast.error("Controlla i campi evidenziati prima di salvare.");
      window.requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>("[data-invalid='true']")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    setSaving(true);
    savedRef.current = true;
    try {
      await onSubmit({ ...normalized, updatedAt: new Date().toISOString() });
    } catch (error) {
      savedRef.current = false;
      setSaving(false);
      if (error instanceof AttachmentTooBigError) {
        toast.error(`Un allegato supera ${MAX_FILE_MB} MB. La scheda non è stata salvata.`);
      } else if (error instanceof StorageQuotaError) {
        toast.error("Spazio del browser esaurito. La scheda non è stata salvata.");
      } else if (error instanceof StorageUnavailableError) {
        toast.error("Il browser ha impedito il salvataggio locale.");
      } else {
        toast.error("Salvataggio non riuscito. Riprova.");
      }
    }
  }

  const unitOptions = (current: string) =>
    UNITS.includes(current as (typeof UNITS)[number]) ? UNITS : [current, ...UNITS];

  const saveLabel = saving
    ? "Salvataggio…"
    : mode === "create"
      ? "Crea spedizione"
      : "Salva modifiche";

  function formActions(size: "md" | "sm" = "md"): ReactNode {
    return (
      <div className="no-print flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button size={size} variant="secondary" onClick={requestCancel} disabled={saving}>
          Annulla
        </Button>
        <Button
          size={size}
          type="submit"
          form={formId}
          variant="primary"
          disabled={!canWrite || saving || readingFiles || readingOrder}
        >
          {saveLabel}
        </Button>
      </div>
    );
  }

  const headingActions = actionSlot ? createPortal(formActions("sm"), actionSlot) : formActions();

  return (
    <form id={formId} onSubmit={handleSubmit} autoComplete="off" className="space-y-6" noValidate>
      <div className="hero flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div className="min-w-0">
          <span className="eyebrow max-w-full truncate">
            {draft.projectName.trim() || "Nome progetto"}
          </span>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {mode === "create" ? "Nuova spedizione" : "Modifica spedizione"}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Il nome del progetto identifica il carico nell&apos;elenco e in stampa.
          </p>
        </div>
        {headingActions}
      </div>

      <section className="surface rounded-2xl p-4 sm:p-6">
        <h2 className="section-title font-display text-lg font-semibold text-white">Dati generali</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field
            label="Nome progetto"
            htmlFor={`${formId}-project`}
            required
            error={errors.projectName}
            hint="Compare sull'elenco e sulla scheda stampata."
          >
            <input
              id={`${formId}-project`}
              value={draft.projectName}
              required
              aria-invalid={Boolean(errors.projectName)}
              onChange={(event) => {
                markDirty();
                setDraft((current) => ({ ...current, projectName: event.target.value }));
                setErrors((current) => ({ ...current, projectName: undefined }));
              }}
              placeholder="Es. Vendemmia Valpolicella"
              className={inputClass(Boolean(errors.projectName))}
            />
          </Field>
          <Field
            label="Data spedizione"
            htmlFor={`${formId}-date`}
            required
            error={errors.shipDate}
            hint="gg/mm/aaaa"
          >
            <EuropeanDateInput
              id={`${formId}-date`}
              required
              value={draft.shipDate}
              invalid={Boolean(errors.shipDate)}
              onChange={(next) => {
                markDirty();
                setDraft((current) => ({ ...current, shipDate: next }));
                setErrors((current) => ({ ...current, shipDate: undefined }));
              }}
            />
          </Field>
          <Field
            label="Trasportatore / corriere"
            htmlFor={`${formId}-carrier`}
            hint="Puoi scegliere un suggerimento o scrivere un nome libero."
          >
            <input
              id={`${formId}-carrier`}
              list="corrieri"
              value={draft.carrier}
              onChange={(event) => {
                markDirty();
                setDraft((current) => ({ ...current, carrier: event.target.value }));
              }}
              placeholder="Es. Albini e Pitigliani"
              className={inputClass()}
            />
            <datalist id="corrieri">
              {CARRIER_SUGGESTIONS.map((carrier) => (
                <option key={carrier} value={carrier} />
              ))}
            </datalist>
          </Field>
          <div data-invalid={errors.status ? "true" : undefined}>
            <p className="mb-1.5 text-sm font-medium text-slate-100" id={`${formId}-stato`}>
              Stato
              <span className="ml-1 text-emerald-300" aria-hidden="true">
                *
              </span>
            </p>
            <div
              role="radiogroup"
              aria-labelledby={`${formId}-stato`}
              className="flex flex-wrap gap-2"
            >
              {STATUSES.map((status) => {
                const selected = draft.status === status.id;
                return (
                  <label
                    key={status.id}
                    aria-pressed={selected}
                    className="action-chip cursor-pointer rounded-full px-3 py-1.5 text-sm"
                  >
                    <input
                      type="radio"
                      name="stato"
                      value={status.id}
                      checked={selected}
                      onChange={() => {
                        markDirty();
                        setDraft((current) => applyStatus(current, status.id));
                        setErrors((current) => ({ ...current, status: undefined }));
                      }}
                      className="sr-only"
                    />
                    {status.label}
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {STATUSES.find((status) => status.id === draft.status)?.description}
            </p>
            {draft.status === "spedito" ? (
              <div className="mt-2">
                <DeliveryCountdown shipment={draft} />
              </div>
            ) : null}
            {errors.status ? (
              <p className="mt-1 text-xs text-rose-300" role="alert">
                {errors.status}
              </p>
            ) : null}
          </div>
          {statusHasTracking(draft.status) ? (
            <div className="sm:col-span-2">
              <Field
                label="Tracking"
                htmlFor={`${formId}-tracking`}
                hint="Numero di tracking. Compare sulla scheda in homepage."
              >
                <input
                  id={`${formId}-tracking`}
                  value={draft.tracking}
                  onChange={(event) => {
                    markDirty();
                    setDraft((current) => ({ ...current, tracking: event.target.value }));
                  }}
                  placeholder="Numero di tracking"
                  autoComplete="off"
                  className={inputClass()}
                />
              </Field>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <Field
              label="GOOGLE DRIVE FOLDER"
              htmlFor={`${formId}-drive`}
              error={errors.driveUrl}
              hint="Link alla cartella. L'icona compare a destra delle note."
            >
              <input
                id={`${formId}-drive`}
                type="text"
                inputMode="url"
                value={draft.driveUrl}
                aria-invalid={Boolean(errors.driveUrl)}
                onChange={(event) => {
                  markDirty();
                  setDraft((current) => ({ ...current, driveUrl: event.target.value }));
                  setErrors((current) => ({ ...current, driveUrl: undefined }));
                }}
                placeholder="https://drive.google.com/..."
                autoComplete="off"
                className={inputClass(Boolean(errors.driveUrl))}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Note generali" htmlFor={`${formId}-notes`}>
              <div className="flex items-center gap-3">
                <textarea
                  id={`${formId}-notes`}
                  rows={3}
                  value={draft.notes}
                  onChange={(event) => {
                    markDirty();
                    setDraft((current) => ({ ...current, notes: event.target.value }));
                  }}
                  placeholder="Istruzioni per il magazzino o per il corriere"
                  className={`${inputClass()} min-w-0 flex-1`}
                />
                <DriveFolderLink url={draft.driveUrl} />
              </div>
            </Field>
          </div>
        </div>
      </section>

      <section className="surface rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title font-display text-lg font-semibold text-white">Clienti</h2>
            <p className="text-sm text-slate-400">Uno o più destinatari sulla stessa spedizione.</p>
          </div>
          <Button size="sm" onClick={addCustomer}>
            <IconPlus className="h-4 w-4" />
            Aggiungi cliente
          </Button>
        </div>
        {errors.customers ? (
          <p className="mt-3 text-sm text-rose-300" role="alert" data-invalid="true">
            {errors.customers}
          </p>
        ) : null}
        <OdooImport disabled={!canWrite} onImported={importOdooOrder} />
        <div className="mt-4 space-y-4">
          {draft.customers.map((customer, index) => {
            const fieldErrors = errors.customerFields[customer.id] ?? {};
            return (
              <fieldset
                key={customer.id}
                className="customer-card rounded-2xl p-4 sm:p-5"
                data-tone={customerTone(index)}
              >
                <legend className="customer-card-mark px-1 text-sm font-semibold">
                  Cliente {index + 1}
                </legend>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Field
                      label="Nome / ragione sociale"
                      htmlFor={`${customer.id}-name`}
                      required
                      error={fieldErrors.name}
                    >
                      <input
                        id={`${customer.id}-name`}
                        value={customer.name}
                        aria-invalid={Boolean(fieldErrors.name)}
                        onChange={(event) => updateCustomer(customer.id, { name: event.target.value })}
                        className={inputClass(Boolean(fieldErrors.name))}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Indirizzo del cliente" htmlFor={`${customer.id}-sede`}>
                      <textarea
                        id={`${customer.id}-sede`}
                        rows={2}
                        value={customer.customerAddress ?? ""}
                        onChange={(event) =>
                          updateCustomer(customer.id, { customerAddress: event.target.value })
                        }
                        placeholder={"Via, numero\nCAP Città (PR)"}
                        className={inputClass()}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field
                      label="Indirizzo di destinazione della merce"
                      htmlFor={`${customer.id}-address`}
                    >
                      <textarea
                        id={`${customer.id}-address`}
                        rows={2}
                        value={customer.address}
                        onChange={(event) =>
                          updateCustomer(customer.id, { address: event.target.value })
                        }
                        placeholder={"Via, numero\nCAP Città (PR)"}
                        className={inputClass()}
                      />
                    </Field>
                  </div>
                  <Field label="Telefono" htmlFor={`${customer.id}-phone`} error={fieldErrors.phone}>
                    <input
                      id={`${customer.id}-phone`}
                      type="tel"
                      value={customer.phone}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      onChange={(event) => updateCustomer(customer.id, { phone: event.target.value })}
                      className={inputClass(Boolean(fieldErrors.phone))}
                    />
                  </Field>
                  <Field label="Email" htmlFor={`${customer.id}-email`} error={fieldErrors.email}>
                    <input
                      id={`${customer.id}-email`}
                      type="email"
                      value={customer.email}
                      aria-invalid={Boolean(fieldErrors.email)}
                      onChange={(event) => updateCustomer(customer.id, { email: event.target.value })}
                      className={inputClass(Boolean(fieldErrors.email))}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Note specifiche cliente" htmlFor={`${customer.id}-notes`}>
                      <textarea
                        id={`${customer.id}-notes`}
                        rows={2}
                        value={customer.notes}
                        onChange={(event) => updateCustomer(customer.id, { notes: event.target.value })}
                        className={inputClass()}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-100">Pedane</p>
                      <Button size="sm" onClick={() => addPallet(customer.id)}>
                        <IconPlus className="h-4 w-4" />
                        Aggiungi pallet
                      </Button>
                    </div>
                    <div className="mt-3 space-y-2">
                      {(customer.pallets ?? []).map((pallet, palletIndex) => (
                        <div key={pallet.id} className="flex flex-nowrap items-end gap-2">
                          <div className="w-14 shrink-0 sm:w-20">
                            <Field label="Lu" htmlFor={`${pallet.id}-lu`}>
                              <input
                                id={`${pallet.id}-lu`}
                                value={pallet.length}
                                inputMode="decimal"
                                aria-label={`Lunghezza pallet ${palletIndex + 1}`}
                                onChange={(event) =>
                                  updatePallet(customer.id, pallet.id, { length: event.target.value })
                                }
                                className={inputClass()}
                              />
                            </Field>
                          </div>
                          <div className="w-14 shrink-0 sm:w-20">
                            <Field label="La" htmlFor={`${pallet.id}-la`}>
                              <input
                                id={`${pallet.id}-la`}
                                value={pallet.width}
                                inputMode="decimal"
                                aria-label={`Larghezza pallet ${palletIndex + 1}`}
                                onChange={(event) =>
                                  updatePallet(customer.id, pallet.id, { width: event.target.value })
                                }
                                className={inputClass()}
                              />
                            </Field>
                          </div>
                          <div className="w-14 shrink-0 sm:w-20">
                            <Field label="Al" htmlFor={`${pallet.id}-al`}>
                              <input
                                id={`${pallet.id}-al`}
                                value={pallet.height}
                                inputMode="decimal"
                                aria-label={`Altezza pallet ${palletIndex + 1}`}
                                onChange={(event) =>
                                  updatePallet(customer.id, pallet.id, { height: event.target.value })
                                }
                                className={inputClass()}
                              />
                            </Field>
                          </div>
                          <div className="w-14 shrink-0 sm:w-20">
                            <Field label="Peso" htmlFor={`${pallet.id}-peso`}>
                              <input
                                id={`${pallet.id}-peso`}
                                value={pallet.weight ?? ""}
                                inputMode="decimal"
                                aria-label={`Peso pallet ${palletIndex + 1}`}
                                onChange={(event) =>
                                  updatePallet(customer.id, pallet.id, { weight: event.target.value })
                                }
                                className={inputClass()}
                              />
                            </Field>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="mb-0.5 shrink-0"
                            onClick={() => removePallet(customer.id, pallet.id)}
                          >
                            Rimuovi
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setPendingRemoval({
                        kind: "customer",
                        id: customer.id,
                        label: customer.name.trim() || `Cliente ${index + 1}`,
                        linked: draft.articles.some((article) => article.customerId === customer.id),
                      })
                    }
                  >
                    <IconTrash className="h-4 w-4" />
                    Rimuovi cliente
                  </Button>
                </div>
              </fieldset>
            );
          })}
        </div>
      </section>

      <section className="surface rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title font-display text-lg font-semibold text-white">Merce / articoli</h2>
            <p className="text-sm text-slate-400">
              Associa ogni riga a un cliente oppure lasciala come merce generale. Il peso è quello
              totale della riga. Per ogni prodotto indica se è disponibile.
            </p>
          </div>
          {articleAddButton()}
        </div>
        <div className="mt-4 rounded-xl border border-dashed border-slate-600 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">Ordine in PDF</p>
              <p className="mt-1 max-w-xl text-sm text-slate-400">
                Carica il PDF dell&apos;ordine: prodotti e quantità vengono aggiunti alle righe. Il
                file resta anche tra gli allegati, se non supera {MAX_FILE_MB} MB.
              </p>
            </div>
            <label
              className={buttonClass(
                "secondary",
                "sm",
                readingOrder || !canWrite ? "pointer-events-none opacity-50" : "cursor-pointer",
              )}
            >
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="sr-only"
                disabled={readingOrder || !canWrite}
                onChange={(event) => {
                  const list = event.target.files;
                  if (list) void ingestOrders(Array.from(list));
                  event.target.value = "";
                }}
              />
              {readingOrder ? "Lettura del PDF…" : "Carica PDF ordine"}
            </label>
          </div>
          <div className="mt-3 max-w-sm">
            <Field label="Assegna i prodotti a" htmlFor={`${formId}-ordine-cliente`}>
              <select
                id={`${formId}-ordine-cliente`}
                value={orderTarget}
                onChange={(event) => setOrderCustomerId(event.target.value)}
                className={inputClass()}
              >
                <option value="">Merce generale</option>
                {draft.customers.map((customer, customerIndex) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name.trim() || `Cliente ${customerIndex + 1}`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>
        {draft.articles.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">Nessun articolo. Puoi aggiungerli anche dopo.</p>
        ) : (
          <>
          {orderedArticleBlocks(draft.customers, draft.articles).length > 1 ? (
            <div className="mt-4">
              <p className="text-sm font-medium text-slate-100">Blocco da modificare</p>
              <p className="mt-1 text-sm text-slate-400">
                Scegli l&apos;ordine di cui vuoi vedere e aggiornare gli articoli. Gli altri restano
                nascosti.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Blocco da modificare">
                <button
                  type="button"
                  aria-pressed={activeBlock === ""}
                  onClick={() => chooseArticleBlock("")}
                  className="action-chip rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  Tutti · {draft.articles.length}
                </button>
                {orderedArticleBlocks(draft.customers, draft.articles).map((key) => {
                  const count = draft.articles.filter(
                    (article) => articleBlockKey(article, draft.customers) === key,
                  ).length;
                  const label = articleBlockLabel(key, draft.customers);
                  const selected = activeBlock === key;
                  if (key === "generale") {
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => chooseArticleBlock(key)}
                        className="action-chip rounded-xl px-3 py-1.5 text-xs font-semibold"
                      >
                        {label} · {count}
                      </button>
                    );
                  }
                  const index = draft.customers.findIndex((customer) => customer.id === key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selected}
                      data-tone={customerTone(index)}
                      onClick={() => chooseArticleBlock(key)}
                      className={`customer-card customer-card-mark rounded-xl px-3 py-1.5 text-xs font-semibold ${
                        selected ? "ring-2 ring-blue-200" : ""
                      }`}
                    >
                      {label} · {count}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          {assignSelectionBar("alto")}
          {bulkArticleBar("alto")}
          <ul className="mt-4 space-y-4">
            {draft.articles.map((article, index) => {
              if (activeBlock && articleBlockKey(article, draft.customers) !== activeBlock) return null;
              const fieldErrors = errors.articleFields[article.id] ?? {};
              const customerIndex = draft.customers.findIndex(
                (customer) => customer.id === article.customerId,
              );
              const toned = customerIndex >= 0;
              const blockLabel = articleBlockLabel(
                articleBlockKey(article, draft.customers),
                draft.customers,
              );
              const picked = pickedArticleIds.includes(article.id);
              const unitChoice = parseUnitChoice(
                partialUnits[article.id] ?? "",
                article.quantity,
                assignedQuantity(article.shares ?? []),
              );
              const remaining = remainingQuantity(article);
              const showUnits = article.quantity > 1 && remaining > 0;
              const showAvailability = article.shares.length === 0 || remaining > 0;
              const placeShown =
                showAvailability && Boolean(availabilityMeta(article.availability)?.placeLabel);
              return (
                <li
                  key={article.id}
                  className={`${
                    toned
                      ? "customer-card rounded-xl p-4"
                      : "rounded-xl border border-slate-700 bg-slate-950/40 p-4"
                  } ${picked ? "ring-2 ring-blue-200" : ""}`}
                  data-tone={toned ? customerTone(customerIndex) : undefined}
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p
                      className={`flex min-w-0 items-center gap-2 text-sm font-medium ${
                        toned ? "customer-card-mark" : "text-slate-300"
                      }`}
                    >
                      {article.shares.length === 0 || remaining > 0 ? (
                        <AvailabilityMark availability={article.availability} />
                      ) : null}
                      <span>
                        Articolo {index + 1}
                        {orderedArticleBlocks(draft.customers, draft.articles).length > 1
                          ? ` · ${blockLabel}`
                          : ""}
                      </span>
                    </p>
                    <label className="flex shrink-0 items-center gap-2 text-xs font-medium text-slate-200">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-blue-500"
                        checked={picked}
                        aria-label={`Seleziona articolo ${index + 1}`}
                        onChange={() => togglePicked(article.id)}
                      />
                      Seleziona
                    </label>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div
                      className={`sm:col-span-2 grid gap-4 ${
                        showUnits && placeShown
                          ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(12rem,1fr)_7rem_minmax(10rem,0.8fr)]"
                          : showUnits
                            ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(14rem,1fr)_7rem]"
                            : placeShown
                              ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(14rem,1fr)_minmax(12rem,0.9fr)]"
                              : showAvailability
                                ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.9fr)]"
                                : "lg:grid-cols-1"
                      }`}
                    >
                      <Field
                        label="Descrizione prodotto"
                        htmlFor={`${article.id}-description`}
                        required
                        error={fieldErrors.description}
                      >
                        <input
                          id={`${article.id}-description`}
                          value={article.description}
                          aria-invalid={Boolean(fieldErrors.description)}
                          onChange={(event) =>
                            updateArticle(article.id, { description: event.target.value })
                          }
                          className={inputClass(Boolean(fieldErrors.description))}
                        />
                      </Field>
                      {showAvailability ? (
                        <Field
                          label={article.shares.length > 0 ? "Disponibilità del resto" : "Disponibilità"}
                          htmlFor={`${article.id}-availability`}
                        >
                          <select
                            id={`${article.id}-availability`}
                            value={article.availability ?? ""}
                            onChange={(event) => applyPartialUnits(article, event.target.value)}
                            className={inputClass()}
                          >
                            <option value="">Scegli</option>
                            {ARTICLE_AVAILABILITY.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                      {showUnits ? (
                        <Field
                          label="Unità"
                          htmlFor={`${article.id}-units`}
                          hint={
                            unitChoice.kind === "invalid"
                              ? undefined
                              : unitChoice.kind === "whole"
                                ? "Vale per tutta la quantità."
                                : "Quante unità hanno questa disponibilità. Restano su questa riga."
                          }
                          error={unitChoice.kind === "invalid" ? unitChoice.message : undefined}
                        >
                          <input
                            id={`${article.id}-units`}
                            type="number"
                            min="0"
                            max={article.quantity}
                            step="any"
                            placeholder={formatQuantity(article.quantity)}
                            value={partialUnits[article.id] ?? ""}
                            aria-invalid={unitChoice.kind === "invalid"}
                            onChange={(event) =>
                              setPartialUnits((current) => ({
                                ...current,
                                [article.id]: event.target.value,
                              }))
                            }
                            className={inputClass(unitChoice.kind === "invalid")}
                          />
                          {unitChoice.kind === "partial" ? (
                            <Button size="sm" className="mt-2" onClick={() => applyPartialUnits(article)}>
                              Assegna a {formatQuantity(unitChoice.units)} {article.unit}
                            </Button>
                          ) : null}
                        </Field>
                      ) : null}
                      {availabilityMeta(article.availability)?.placeLabel ? (
                        <Field
                          label={availabilityMeta(article.availability)?.placeLabel ?? ""}
                          htmlFor={`${article.id}-place`}
                        >
                          <input
                            id={`${article.id}-place`}
                            value={article.place}
                            placeholder={
                              availabilityMeta(article.availability)?.placePlaceholder ?? ""
                            }
                            onChange={(event) =>
                              updateArticle(article.id, { place: event.target.value })
                            }
                            className={inputClass()}
                          />
                        </Field>
                      ) : null}
                    </div>
                    {article.shares.length > 0 ? (
                      <ul className="space-y-2 sm:col-span-2" aria-label="Quantità per disponibilità">
                        {article.shares.map((share) => {
                          const meta = availabilityMeta(share.availability);
                          return (
                            <li
                              key={share.id}
                              className="flex flex-wrap items-center gap-2 rounded-lg bg-black/10 px-3 py-2"
                            >
                              <span className="text-sm font-medium">
                                {formatQuantity(share.quantity)} {article.unit}
                              </span>
                              <AvailabilityMark availability={share.availability} labelled />
                              {meta?.placeLabel ? (
                                <input
                                  id={`${share.id}-share-place`}
                                  aria-label={meta.placeLabel}
                                  value={share.place}
                                  placeholder={meta.placePlaceholder ?? ""}
                                  onChange={(event) =>
                                    updateArticle(
                                      article.id,
                                      updateSharePlace(article, share.id, event.target.value),
                                    )
                                  }
                                  className={`${inputClass()} max-w-48`}
                                />
                              ) : null}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  markDirty();
                                  updateArticle(article.id, removeAvailabilityShare(article, share.id));
                                }}
                              >
                                Rimuovi
                              </Button>
                            </li>
                          );
                        })}
                        {remaining > 0 ? (
                          <li className="flex flex-wrap items-center gap-2 px-3 text-sm">
                            <span className="font-medium">
                              {formatQuantity(remaining)} {article.unit}
                            </span>
                            <AvailabilityMark
                              availability={article.availability}
                              labelled
                              place={article.place}
                            />
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                    <Field
                      label="Quantità"
                      htmlFor={`${article.id}-qty`}
                      required
                      error={fieldErrors.quantity}
                    >
                      <input
                        id={`${article.id}-qty`}
                        type="number"
                        min="0"
                        step="any"
                        value={Number.isFinite(article.quantity) ? article.quantity : ""}
                        aria-invalid={Boolean(fieldErrors.quantity)}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateArticle(
                            article.id,
                            articleQuantity(article, raw === "" ? Number.NaN : Number(raw)),
                          );
                        }}
                        className={inputClass(Boolean(fieldErrors.quantity))}
                      />
                    </Field>
                    <Field label="Unità di misura" htmlFor={`${article.id}-unit`}>
                      <select
                        id={`${article.id}-unit`}
                        value={article.unit}
                        onChange={(event) => updateArticle(article.id, { unit: event.target.value })}
                        className={inputClass()}
                      >
                        {unitOptions(article.unit).map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label="Peso totale (kg)"
                      htmlFor={`${article.id}-weight`}
                      hint="Facoltativo. È il peso della riga, non del singolo pezzo."
                      error={fieldErrors.weight}
                    >
                      <input
                        id={`${article.id}-weight`}
                        type="number"
                        min="0"
                        step="any"
                        value={
                          article.weightKg != null && Number.isFinite(article.weightKg)
                            ? article.weightKg
                            : ""
                        }
                        aria-invalid={Boolean(fieldErrors.weight)}
                        onChange={(event) => {
                          const raw = event.target.value;
                          updateArticle(article.id, {
                            weightKg: raw === "" ? null : Number(raw),
                          });
                        }}
                        className={inputClass(Boolean(fieldErrors.weight))}
                      />
                    </Field>
                    <Field label="Associato a" htmlFor={`${article.id}-customer`}>
                      <select
                        id={`${article.id}-customer`}
                        value={article.customerId ?? ""}
                        onChange={(event) =>
                          updateArticle(article.id, {
                            customerId: event.target.value || null,
                          })
                        }
                        className={inputClass()}
                      >
                        <option value="">Merce generale</option>
                        {draft.customers.map((customer, customerIndex) => (
                          <option key={customer.id} value={customer.id}>
                            {customer.name.trim() || `Cliente ${customerIndex + 1}`}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Note articolo" htmlFor={`${article.id}-notes`}>
                        <input
                          id={`${article.id}-notes`}
                          value={article.notes}
                          onChange={(event) => updateArticle(article.id, { notes: event.target.value })}
                          className={inputClass()}
                        />
                      </Field>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setPendingRemoval({
                          kind: "article",
                          id: article.id,
                          label: article.description.trim() || `Articolo ${index + 1}`,
                          linked: false,
                        })
                      }
                    >
                      <IconTrash className="h-4 w-4" />
                      Rimuovi articolo
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {bulkArticleBar("basso")}
          {assignSelectionBar("basso")}
          <div className="mt-4 flex justify-end">{articleAddButton()}</div>
          </>
        )}
      </section>

      <section className="surface rounded-2xl p-4 sm:p-6">
        <h2 className="section-title font-display text-lg font-semibold text-white">Allegati</h2>
        <p className="mt-1 text-sm text-slate-400">
          PDF, immagini, Excel, Word e altri formati. Massimo {MAX_FILE_MB} MB per file. Restano
          sul computer del registro, fuori dalla scheda, così un allegato grande non cancella i dati.
        </p>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          data-drag={dragOver ? "true" : "false"}
          className="file-drop mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center text-sm"
        >
          <input
            type="file"
            multiple
            className="sr-only"
            disabled={readingFiles || !canWrite}
            onChange={(event) => {
              const list = event.target.files;
              if (list) void ingestFiles(Array.from(list));
              event.target.value = "";
            }}
          />
          {readingFiles ? "Lettura dei file in corso…" : "Trascina i file qui oppure clicca per selezionarli"}
        </label>
        <p className="mt-3 text-xs text-slate-500">
          Ogni allegato può pesare al massimo {MAX_FILE_MB} MB.
        </p>
        <div className="mt-4">
          <FileList
            files={draft.files}
            onDelete={(id) => {
              const keptOnServer = initial.files.some((file) => file.id === id);
              markDirty();
              setDraft((current) => ({
                ...current,
                files: current.files.filter((file) => file.id !== id),
              }));
              if (!keptOnServer) {
                uploadedRef.current = uploadedRef.current.filter((item) => item !== id);
                void deleteStoredAttachment(id);
              }
            }}
          />
        </div>
      </section>

      {actionSlot ? null : formActions()}

      <ConfirmDialog
        open={pendingRemoval != null}
        title={
          pendingRemoval
            ? `Eliminare «${pendingRemoval.label}»?`
            : "Eliminare?"
        }
        message={
          pendingRemoval?.kind === "customer"
            ? pendingRemoval.linked
              ? "Il cliente viene tolto dalla scheda. I suoi articoli restano nella merce generale."
              : "Il cliente viene tolto dalla scheda."
            : "L'articolo viene tolto dalla scheda."
        }
        confirmLabel="Elimina"
        cancelLabel="Annulla"
        danger
        onClose={() => setPendingRemoval(null)}
        onConfirm={() => {
          if (!pendingRemoval) return;
          if (pendingRemoval.kind === "customer") removeCustomer(pendingRemoval.id);
          else removeArticle(pendingRemoval.id);
          setPendingRemoval(null);
        }}
      />
      <ConfirmDialog
        open={confirmCancel}
        title="Abbandonare le modifiche?"
        message="Le modifiche non salvate andranno perse."
        confirmLabel="Abbandona"
        cancelLabel="Continua a modificare"
        danger
        onClose={() => setConfirmCancel(false)}
        onConfirm={onCancel}
      />
    </form>
  );
}
