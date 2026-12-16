import type { Article, ArticleAvailability, AvailabilityShare } from "@/lib/types";
import { formatQuantity } from "@/lib/utils";

/** Tre decimali, come le quantità che arrivano da Odoo. */
export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function sharePlace(availability: ArticleAvailability | null, place: string): string {
  if (availability !== "fornitore" && availability !== "deposito") return "";
  return place.trim();
}

export function assignedQuantity(shares: AvailabilityShare[]): number {
  return roundQuantity(shares.reduce((sum, share) => sum + share.quantity, 0));
}

export function remainingQuantity(article: Article): number {
  if (!Number.isFinite(article.quantity)) return 0;
  return Math.max(0, roundQuantity(article.quantity - assignedQuantity(article.shares ?? [])));
}

export type UnitChoice =
  | { kind: "all" }
  | { kind: "whole" }
  | { kind: "partial"; units: number }
  | { kind: "invalid"; message: string };

/**
 * Campo vuoto: la disponibilità vale per le unità non ancora suddivise.
 * Un numero più basso resta sulla stessa riga. Un numero che copre tutta la quantità
 * sostituisce le quote e vale per l'intera riga.
 */
export function parseUnitChoice(raw: string, quantity: number, assigned = 0): UnitChoice {
  const text = raw.trim().replace(",", ".");
  if (!text) return { kind: "all" };
  const units = Number(text);
  if (!Number.isFinite(units) || units <= 0) {
    return { kind: "invalid", message: "Scrivi un numero maggiore di zero." };
  }
  if (!Number.isFinite(quantity) || quantity <= 1) return { kind: "all" };
  const taken = roundQuantity(units);
  const total = roundQuantity(quantity);
  const remaining = roundQuantity(Math.max(0, quantity - assigned));
  if (taken <= 0) return { kind: "invalid", message: "Scrivi un numero maggiore di zero." };
  if (taken >= total) return { kind: "whole" };
  if (taken > remaining) {
    return {
      kind: "invalid",
      message:
        remaining > 0
          ? `Restano ${formatQuantity(remaining)} unità da assegnare.`
          : "La quantità è già tutta suddivisa.",
    };
  }
  return { kind: "partial", units: taken };
}

/** Numero di unità per l'applicazione multipla. Vuoto significa tutta la riga. */
export function parsePositiveQuantity(raw: string): number | null | "invalid" {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  const units = Number(text);
  if (!Number.isFinite(units) || units <= 0) return "invalid";
  const taken = roundQuantity(units);
  return taken > 0 ? taken : "invalid";
}

function collapse(article: Article): Article {
  const total = Number.isFinite(article.quantity) ? roundQuantity(Math.max(0, article.quantity)) : 0;
  const remainderPlace = sharePlace(article.availability, article.place);
  let used = 0;
  const kept: AvailabilityShare[] = [];
  for (const share of article.shares ?? []) {
    const room = roundQuantity(total - used);
    if (room <= 0) break;
    const quantity = roundQuantity(Math.min(share.quantity, room));
    if (quantity <= 0) continue;
    const place = sharePlace(share.availability, share.place);
    if (share.availability === article.availability && place === remainderPlace) continue;
    kept.push({ ...share, quantity, place });
    used = roundQuantity(used + quantity);
  }
  const left = roundQuantity(total - used);
  if (kept.length === 0) return { ...article, place: remainderPlace, shares: [] };
  if (left <= 0 && kept.length === 1 && kept[0].quantity === total) {
    return {
      ...article,
      availability: kept[0].availability,
      place: kept[0].place,
      shares: [],
    };
  }
  if (left <= 0) return { ...article, availability: null, place: "", shares: kept };
  return { ...article, place: remainderPlace, shares: kept };
}

function addShare(shares: AvailabilityShare[], share: AvailabilityShare): AvailabilityShare[] {
  const match = shares.find(
    (item) => item.availability === share.availability && item.place === share.place,
  );
  if (!match) return [...shares, share];
  return shares.map((item) =>
    item.id === match.id
      ? { ...item, quantity: roundQuantity(item.quantity + share.quantity) }
      : item,
  );
}

export type AvailabilityUpdate =
  | { ok: false; message: string }
  | { ok: true; article: Article; scope: "share" | "line" };

/**
 * Scrive la disponibilità sulla stessa riga.
 * `previous`, se presente, è lo stato delle unità che non entrano nella quota.
 */
export function assignAvailabilityShare(
  article: Article,
  availability: ArticleAvailability | null,
  place: string,
  unitsRaw: string,
  shareId: string,
  previous?: { availability: ArticleAvailability | null; place: string } | null,
): AvailabilityUpdate {
  const choice = parseUnitChoice(unitsRaw, article.quantity, assignedQuantity(article.shares ?? []));
  if (choice.kind === "invalid") return { ok: false, message: choice.message };
  const cleanPlace = sharePlace(availability, place);
  if (choice.kind === "whole" || (choice.kind === "all" && (article.shares ?? []).length === 0)) {
    return {
      ok: true,
      scope: "line",
      article: { ...article, availability, place: cleanPlace, shares: [] },
    };
  }
  if (choice.kind === "all") {
    return {
      ok: true,
      scope: "line",
      article: collapse({ ...article, availability, place: cleanPlace }),
    };
  }
  if (!availability) return { ok: false, message: "Scegli la disponibilità." };
  const shares = addShare(article.shares ?? [], {
    id: shareId,
    availability,
    quantity: choice.units,
    place: cleanPlace,
  });
  const remainder = previous
    ? {
        availability: previous.availability,
        place: sharePlace(previous.availability, previous.place),
      }
    : { availability: article.availability, place: sharePlace(article.availability, article.place) };
  const next = collapse({ ...article, ...remainder, shares });
  return { ok: true, scope: next.shares.length > 0 ? "share" : "line", article: next };
}

export function removeAvailabilityShare(article: Article, shareId: string): Article {
  return collapse({
    ...article,
    shares: (article.shares ?? []).filter((share) => share.id !== shareId),
  });
}

export function updateSharePlace(article: Article, shareId: string, place: string): Article {
  return collapse({
    ...article,
    shares: (article.shares ?? []).map((share) =>
      share.id === shareId ? { ...share, place: sharePlace(share.availability, place) } : share,
    ),
  });
}

/** Adatta le quote quando cambia la quantità. Il peso della riga non si divide. */
export function articleQuantity(article: Article, quantity: number): Article {
  if (!Number.isFinite(quantity)) return { ...article, quantity, shares: article.shares ?? [] };
  return collapse({ ...article, quantity });
}
