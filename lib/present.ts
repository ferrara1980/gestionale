import type { Article, Shipment } from "@/lib/types";
import { formatWeight, plural } from "@/lib/utils";

export function primaryCustomerName(shipment: Shipment): string {
  const name = shipment.customers[0]?.name.trim();
  if (!name) return shipment.customers.length > 0 ? "Cliente senza nome" : "Nessun cliente";
  return name;
}

export function articlesOf(shipment: Shipment, customerId: string | null): Article[] {
  const known = new Set(shipment.customers.map((customer) => customer.id));
  if (customerId == null) {
    return shipment.articles.filter((article) => !article.customerId || !known.has(article.customerId));
  }
  return shipment.articles.filter((article) => article.customerId === customerId);
}

/** Somma solo le righe che hanno un peso. null se nessuna riga è pesata. */
export function totalWeightKg(articles: Article[]): number | null {
  let total = 0;
  let any = false;
  for (const article of articles) {
    if (article.weightKg != null && Number.isFinite(article.weightKg)) {
      total += article.weightKg;
      any = true;
    }
  }
  return any ? total : null;
}

export function weightLabel(articles: Article[]): string | null {
  const total = totalWeightKg(articles);
  return total == null ? null : formatWeight(total);
}

export function shipmentSummary(shipment: Shipment): string {
  const parts = [
    plural(shipment.customers.length, "cliente", "clienti"),
    plural(shipment.articles.length, "articolo", "articoli"),
  ];
  const weight = weightLabel(shipment.articles);
  if (weight) parts.push(weight);
  if (shipment.files.length > 0) {
    parts.push(plural(shipment.files.length, "allegato", "allegati"));
  }
  return parts.join(" · ");
}
