import { STATUSES, STORAGE_KEY } from "@/lib/constants";
import type {
  Article,
  ArticleAvailability,
  Attachment,
  AvailabilityShare,
  Customer,
  Pallet,
  Shipment,
  ShipmentStatus,
  StorageEnvelope,
} from "@/lib/types";

/** localStorage assente, bloccato (modalità privata) o illeggibile. */
export class StorageUnavailableError extends Error {
  constructor() {
    super("localStorage non disponibile");
    this.name = "StorageUnavailableError";
  }
}

/** JSON presente ma non è un registro riconoscibile. Non viene sovrascritto da solo. */
export class StorageCorruptError extends Error {
  constructor() {
    super("registro locale non leggibile");
    this.name = "StorageCorruptError";
  }
}

/** La quota del browser è piena. I file base64 sono la causa più comune. */
export class StorageQuotaError extends Error {
  constructor() {
    super("quota localStorage esaurita");
    this.name = "StorageQuotaError";
  }
}

const STATUS_IDS = new Set<ShipmentStatus>(STATUSES.map((status) => status.id));

/**
 * I tre esempi storici avevano solo il progressivo.
 * Alla prima lettura dopo il cambio, quel numero diventa il nome progetto.
 */
const LEGACY_SEED_PROJECTS: Record<string, string> = {
  "10000000-0000-4000-8000-000000000001": "Biancheria Hotel Belvedere",
  "10000000-0000-4000-8000-000000000002": "Ricambi Bianchi e ferramenta",
  "10000000-0000-4000-8000-000000000003": "Vendemmia Valpolicella 2026",
};

export interface StoredState {
  envelope: StorageEnvelope;
  /** Il JSON precedente usava il progressivo e va riscritto senza quel campo. */
  migrated: boolean;
}

function getStore(): Storage {
  if (typeof window === "undefined" || !window.localStorage) {
    throw new StorageUnavailableError();
  }
  return window.localStorage;
}

function isQuotaError(error: unknown): boolean {
  if (error instanceof DOMException) {
    return error.name === "QuotaExceededError" || error.code === 22 || error.code === 1014;
  }
  return error instanceof Error && /quota/i.test(error.message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCustomer(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.address === "string" &&
    typeof value.phone === "string" &&
    typeof value.email === "string" &&
    typeof value.notes === "string"
  );
}

function dimensionOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

/** I registri già salvati non hanno le pedane: restano un elenco vuoto, senza riscrittura. */
function palletsOf(value: unknown): Pallet[] {
  if (!Array.isArray(value)) return [];
  const pallets: Pallet[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id) continue;
    pallets.push({
      id: item.id,
      length: dimensionOf(item.length),
      width: dimensionOf(item.width),
      height: dimensionOf(item.height),
      weight: dimensionOf(item.weight),
    });
  }
  return pallets;
}

function customerFrom(value: Record<string, unknown>): Customer {
  return {
    id: value.id as string,
    name: value.name as string,
    address: value.address as string,
    customerAddress: typeof value.customerAddress === "string" ? value.customerAddress : "",
    phone: value.phone as string,
    email: value.email as string,
    notes: value.notes as string,
    pallets: palletsOf(value.pallets),
  };
}

const AVAILABILITY_IDS = new Set<ArticleAvailability>(["non_disponibile", "fornitore", "deposito"]);

function isArticle(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (value.customerId === null || typeof value.customerId === "string") &&
    typeof value.description === "string" &&
    typeof value.quantity === "number" &&
    typeof value.unit === "string" &&
    (value.weightKg === null || typeof value.weightKg === "number") &&
    typeof value.notes === "string"
  );
}

function sharesOf(value: unknown): AvailabilityShare[] {
  if (!Array.isArray(value)) return [];
  const shares: AvailabilityShare[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    if (!AVAILABILITY_IDS.has(item.availability as ArticleAvailability)) continue;
    if (typeof item.quantity !== "number" || !Number.isFinite(item.quantity) || item.quantity <= 0) continue;
    const availability = item.availability as ArticleAvailability;
    shares.push({
      id: item.id,
      availability,
      quantity: item.quantity,
      place:
        availability !== "non_disponibile" && typeof item.place === "string" ? item.place : "",
    });
  }
  return shares;
}

function articleFrom(value: Record<string, unknown>): Article {
  const availability = AVAILABILITY_IDS.has(value.availability as ArticleAvailability)
    ? (value.availability as ArticleAvailability)
    : null;
  return {
    id: value.id as string,
    customerId: (value.customerId as string | null) ?? null,
    description: value.description as string,
    quantity: value.quantity as number,
    unit: value.unit as string,
    weightKg: value.weightKg as number | null,
    notes: value.notes as string,
    availability,
    place:
      availability && availability !== "non_disponibile" && typeof value.place === "string"
        ? value.place
        : "",
    shares: sharesOf(value.shares),
  };
}

function isAttachment(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.size === "number" &&
    typeof value.mimeType === "string" &&
    typeof value.uploadedAt === "string" &&
    (value.dataUrl === undefined || typeof value.dataUrl === "string")
  );
}

function attachmentFrom(value: Record<string, unknown>): Attachment {
  const file: Attachment = {
    id: value.id as string,
    name: value.name as string,
    size: value.size as number,
    mimeType: value.mimeType as string,
    uploadedAt: value.uploadedAt as string,
  };
  if (typeof value.dataUrl === "string" && value.dataUrl.length > 0) {
    file.dataUrl = value.dataUrl;
  }
  return file;
}

function projectNameOf(value: Record<string, unknown>): string | null {
  if (typeof value.projectName === "string") return value.projectName;
  if (typeof value.id === "string" && LEGACY_SEED_PROJECTS[value.id]) {
    return LEGACY_SEED_PROJECTS[value.id];
  }
  if (typeof value.number === "number" && Number.isFinite(value.number)) {
    return String(value.number);
  }
  return null;
}

function shippedAtOf(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : value;
}

export function shipmentFromUnknown(value: unknown): Shipment | null {
  return asShipment(value);
}

function asShipment(value: unknown): Shipment | null {
  if (!isRecord(value)) return null;
  const projectName = projectNameOf(value);
  const status = value.status === "da_preparare" ? "in_carico" : value.status;
  if (
    projectName == null ||
    typeof value.id !== "string" ||
    typeof value.shipDate !== "string" ||
    typeof status !== "string" ||
    !STATUS_IDS.has(status as ShipmentStatus) ||
    typeof value.carrier !== "string" ||
    typeof value.notes !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.updatedAt !== "string" ||
    !Array.isArray(value.customers) ||
    !value.customers.every(isCustomer) ||
    !Array.isArray(value.articles) ||
    !value.articles.every(isArticle) ||
    !Array.isArray(value.files) ||
    !value.files.every(isAttachment)
  ) {
    return null;
  }

  return {
    id: value.id,
    projectName,
    shipDate: value.shipDate,
    carrier: value.carrier,
    status: status as ShipmentStatus,
    shippedAt: shippedAtOf(value.shippedAt),
    tracking: typeof value.tracking === "string" ? value.tracking : "",
    driveUrl: typeof value.driveUrl === "string" ? value.driveUrl : "",
    notes: value.notes,
    customers: (value.customers as Record<string, unknown>[]).map(customerFrom),
    articles: (value.articles as Record<string, unknown>[]).map(articleFrom),
    files: (value.files as Record<string, unknown>[]).map(attachmentFrom),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export function decodeRegistry(raw: string): StoredState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageCorruptError();
  }
  // L'esportazione è l'array delle schede. Il registro salvato è la busta { shipments }.
  if (Array.isArray(parsed)) {
    parsed = { shipments: parsed };
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.shipments)) {
    throw new StorageCorruptError();
  }
  const shipments = parsed.shipments.map(asShipment);
  if (shipments.some((shipment) => shipment == null)) {
    throw new StorageCorruptError();
  }
  const ids = new Set<string>();
  for (const shipment of shipments) {
    if (!shipment || ids.has(shipment.id)) throw new StorageCorruptError();
    ids.add(shipment.id);
  }
  const migrated =
    "nextNumber" in parsed ||
    parsed.shipments.some(
      (item) =>
        isRecord(item) &&
        (typeof item.projectName !== "string" ||
          "number" in item ||
          item.status === "da_preparare" ||
          (Array.isArray(item.articles) &&
            item.articles.some(
              (article) => isRecord(article) && !AVAILABILITY_IDS.has(article.availability as ArticleAvailability) && article.availability != null,
            ))),
    );
  return {
    migrated,
    envelope: {
      version: 1,
      shipments: shipments as Shipment[],
    },
  };
}

/** null = prima apertura, si possono caricare gli esempi. */
export function readState(): StoredState | null {
  const store = getStore();
  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    throw new StorageUnavailableError();
  }
  if (raw == null) return null;
  return decodeRegistry(raw);
}

/** La copia nel browser non contiene i byte: quelli stanno sul disco del server. */
export function withoutFileBodies(envelope: StorageEnvelope): StorageEnvelope {
  return {
    version: 1,
    shipments: envelope.shipments.map((shipment) => ({
      ...shipment,
      files: shipment.files.map((file) => {
        if (!file.dataUrl) return file;
        const { dataUrl: _dataUrl, ...meta } = file;
        return meta;
      }),
    })),
  };
}

export function writeState(envelope: StorageEnvelope): void {
  const store = getStore();
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(withoutFileBodies(envelope)));
  } catch (error) {
    if (isQuotaError(error)) throw new StorageQuotaError();
    throw new StorageUnavailableError();
  }
}

/** Stima prudente: localStorage conta le stringhe in UTF-16, circa 2 byte per carattere. */
export function estimateStoredBytes(value: unknown): number {
  try {
    return JSON.stringify(value).length * 2;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}
