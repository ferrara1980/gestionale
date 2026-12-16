import { blankArticle, blankCustomer } from "@/lib/factory";
import type { Customer, Shipment } from "@/lib/types";

/** Cliente trovato in Odoo, solo i campi mostrati nell'elenco. */
export interface OdooCustomerHit {
  id: number;
  name: string;
  city: string;
  email: string;
}

/** Ordine di un cliente, senza importi. */
export interface OdooOrderHit {
  id: number;
  name: string;
  /** Data ordine, già in gg/mm/aaaa. */
  date: string;
  /** Etichetta italiana dello stato. */
  state: string;
  reference: string;
}

export interface OdooCustomerDraft {
  name: string;
  customerAddress: string;
  address: string;
  phone: string;
  email: string;
  notes: string;
}

export interface OdooArticleDraft {
  description: string;
  quantity: number;
  unit: string;
  weightKg: number | null;
}

/** Dati pronti per la bozza. Non si salvano da soli. */
export interface OdooOrderDraft {
  orderName: string;
  cliente: OdooCustomerDraft;
  articoli: OdooArticleDraft[];
}

export interface AppliedOdooOrder {
  shipment: Shipment;
  customerId: string;
  added: number;
  /** L'ordine è già citato nelle note di un cliente della scheda. */
  already: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function odooId(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 2_000_000_000) {
    return null;
  }
  return value;
}

/** Testo di ricerca: almeno 2 caratteri, senza caratteri di controllo. */
export function odooQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 80) return null;
  return text;
}

export function orderMarker(orderName: string): string {
  const name = orderName.trim();
  if (!name) return "";
  return `Ordine Odoo ${name}`;
}

/**
 * Una descrizione corta è comunque un articolo.
 * Non lo sono il campo vuoto, il campo fatto solo di trattini (---) e la scritta discount.
 */
export function isOdooArticleLine(description: string, quantity: number, productName = ""): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) return false;
  const text = description.replace(/\s+/g, " ").trim();
  const product = productName.replace(/\s+/g, " ").trim();
  if (!text || /^[\-–—]+$/.test(text)) return false;
  if (/\bdiscount\b/i.test(text) || product.toLowerCase() === "discount") return false;
  return true;
}

function notesHaveOrder(notes: string, marker: string): boolean {
  let from = 0;
  while (from < notes.length) {
    const index = notes.indexOf(marker, from);
    if (index < 0) return false;
    const next = notes[index + marker.length];
    if (!next || /[\s,.]/.test(next)) return true;
    from = index + marker.length;
  }
  return false;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function fillEmpty(current: string, incoming: string): string {
  return current.trim() ? current : incoming;
}

function joinNotes(current: string, extra: string): string {
  const left = current.trim();
  const right = extra.trim();
  if (!right) return left;
  if (!left) return right;
  if (left.includes(right)) return left;
  return `${left}\n${right}`;
}

function mergeCustomer(current: Customer, incoming: OdooCustomerDraft): Customer {
  return {
    ...current,
    name: fillEmpty(current.name, incoming.name),
    customerAddress: fillEmpty(current.customerAddress ?? "", incoming.customerAddress),
    address: fillEmpty(current.address, incoming.address),
    phone: fillEmpty(current.phone, incoming.phone),
    email: fillEmpty(current.email, incoming.email),
    notes: joinNotes(current.notes, incoming.notes),
  };
}

function customerFromDraft(incoming: OdooCustomerDraft): Customer {
  return {
    ...blankCustomer(),
    name: incoming.name,
    customerAddress: incoming.customerAddress,
    address: incoming.address,
    phone: incoming.phone,
    email: incoming.email,
    notes: incoming.notes,
  };
}

/** Controlla la risposta del server prima di toccare la bozza. */
export function parseOdooOrderDraft(value: unknown): OdooOrderDraft | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const cliente = record.cliente;
  if (!cliente || typeof cliente !== "object") return null;
  const card = cliente as Record<string, unknown>;
  const name = text(card.name, 180);
  if (!name) return null;
  const email = text(card.email, 120);
  const order: OdooOrderDraft = {
    orderName: text(record.orderName, 40),
    cliente: {
      name,
      customerAddress: typeof card.customerAddress === "string" ? card.customerAddress.trim().slice(0, 500) : "",
      address: typeof card.address === "string" ? card.address.trim().slice(0, 500) : "",
      phone: text(card.phone, 40),
      email: EMAIL_PATTERN.test(email) ? email : "",
      notes: typeof card.notes === "string" ? card.notes.trim().slice(0, 400) : "",
    },
    articoli: [],
  };
  if (!Array.isArray(record.articoli)) return order;
  for (const line of record.articoli.slice(0, 200)) {
    if (!line || typeof line !== "object") continue;
    const row = line as Record<string, unknown>;
    const description = text(row.description, 300);
    const quantity = typeof row.quantity === "number" ? row.quantity : Number.NaN;
    if (!isOdooArticleLine(description, quantity)) continue;
    const unit = text(row.unit, 20) || "pz";
    const weight = typeof row.weightKg === "number" ? row.weightKg : null;
    order.articoli.push({
      description,
      quantity,
      unit,
      weightKg: weight != null && Number.isFinite(weight) && weight > 0 && weight <= 1_000_000 ? weight : null,
    });
  }
  return order;
}

/**
 * Inserisce l'ordine nella bozza.
 * Stesso nome: completa solo i campi vuoti. Altrimenti usa la prima scheda senza nome,
 * oppure ne aggiunge una. Gli articoli si accodano e non si salva la spedizione.
 */
export function applyOdooOrder(shipment: Shipment, order: OdooOrderDraft): AppliedOdooOrder {
  const marker = orderMarker(order.orderName);
  if (marker) {
    const existingOrder = shipment.customers.find((customer) => notesHaveOrder(customer.notes, marker));
    if (existingOrder) {
      return { shipment, customerId: existingOrder.id, added: 0, already: true };
    }
  }

  const wanted = order.cliente.name.trim().toLocaleLowerCase("it-IT");
  const named = shipment.customers.find(
    (customer) => customer.name.trim().toLocaleLowerCase("it-IT") === wanted,
  );
  const empty = shipment.customers.find((customer) => !customer.name.trim());
  const target = named ?? empty;
  let customers: Customer[];
  let customerId: string;
  if (target) {
    customerId = target.id;
    const merged = mergeCustomer(target, order.cliente);
    customers = shipment.customers.map((customer) => (customer.id === target.id ? merged : customer));
  } else {
    const created = customerFromDraft(order.cliente);
    customerId = created.id;
    customers = [...shipment.customers, created];
  }

  const incoming = order.articoli.slice(0, 200).flatMap((line) => {
    if (!isOdooArticleLine(line.description, line.quantity)) return [];
    return [
      {
        ...blankArticle(customerId),
        description: line.description.trim(),
        quantity: line.quantity,
        unit: line.unit.trim() || "pz",
        weightKg: line.weightKg,
      },
    ];
  });
  const kept = shipment.articles.filter((article) => article.description.trim().length > 0);
  return {
    shipment: { ...shipment, customers, articles: [...kept, ...incoming] },
    customerId,
    added: incoming.length,
    already: false,
  };
}
