import type { ArticleAvailability, ShipmentStatus } from "@/lib/types";

/** Ordine di lavorazione: si usa per l'ordinamento "per stato". */
export const STATUS_ORDER: Record<ShipmentStatus, number> = {
  in_carico: 0,
  pronto: 1,
  spedito: 2,
  consegnato: 3,
};

export interface StatusMeta {
  id: ShipmentStatus;
  label: string;
  description: string;
  /** Classi Tailwind per il bollino. */
  badge: string;
  /** Bordo sinistro della card. */
  rail: string;
  dot: string;
}

export const STATUSES: StatusMeta[] = [
  {
    id: "in_carico",
    label: "In carico",
    description: "Prelievo e preparazione in corso",
    badge: "bg-blue-400/15 text-blue-100 ring-blue-300/40",
    rail: "bg-blue-400",
    dot: "bg-blue-400",
  },
  {
    id: "pronto",
    label: "Pronto",
    description: "In baia, in attesa del corriere",
    badge: "bg-cyan-400/15 text-cyan-100 ring-cyan-300/40",
    rail: "bg-cyan-400",
    dot: "bg-cyan-400",
  },
  {
    id: "spedito",
    label: "Spedito",
    description: "Affidato al trasportatore",
    badge: "bg-violet-400/15 text-violet-100 ring-violet-300/40",
    rail: "bg-violet-400",
    dot: "bg-violet-400",
  },
  {
    id: "consegnato",
    label: "Consegnato",
    description: "Il destinatario ha ricevuto la merce",
    badge: "bg-emerald-400/15 text-emerald-100 ring-emerald-300/40",
    rail: "bg-emerald-400",
    dot: "bg-emerald-400",
  },
];

/** Il tracking si inserisce da quando il carico è affidato al corriere. */
export function statusHasTracking(status: ShipmentStatus): boolean {
  return status === "spedito" || status === "consegnato";
}

export const STATUS_BY_ID: Record<ShipmentStatus, StatusMeta> = {
  in_carico: STATUSES[0],
  pronto: STATUSES[1],
  spedito: STATUSES[2],
  consegnato: STATUSES[3],
};

export const ARTICLE_AVAILABILITY: {
  id: ArticleAvailability;
  label: string;
  dot: string;
  placeLabel: string | null;
  placePlaceholder: string | null;
}[] = [
  {
    id: "non_disponibile",
    label: "Non disponibile",
    dot: "bg-rose-500",
    placeLabel: null,
    placePlaceholder: null,
  },
  {
    id: "fornitore",
    label: "Disponibile presso il fornitore",
    dot: "bg-orange-400",
    placeLabel: "Fornitore",
    placePlaceholder: "Nome del fornitore",
  },
  {
    id: "deposito",
    label: "In deposito",
    dot: "bg-emerald-500",
    placeLabel: "Deposito",
    placePlaceholder: "Nome del deposito",
  },
];

export function availabilityMeta(id: ArticleAvailability | null) {
  return ARTICLE_AVAILABILITY.find((item) => item.id === id) ?? null;
}

/** Unità più usate a magazzino. Il valore salvato è la stringa breve. */
export const UNITS = [
  "pz",
  "ct",
  "scatole",
  "colli",
  "pallet",
  "kg",
  "g",
  "l",
  "m",
  "m²",
  "m³",
  "rotoli",
] as const;

export const CARRIER_SUGGESTIONS = [
  "DHL Freight",
  "DHL Express",
  "FedEx",
  "Albini e Pitigliani",
  "R.M.G.",
  "DLA",
  "Zambonin",
];

/**
 * Soglia di un singolo allegato. I byte stanno in un file a parte:
 * il registro delle schede non cresce con loro e non ha questa soglia.
 */
export const MAX_FILE_MB = 25;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const STORAGE_KEY = "gcm.v1";
