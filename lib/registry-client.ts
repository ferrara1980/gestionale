import { createSeedEnvelope } from "@/lib/seed";
import { decodeRegistry, StorageCorruptError } from "@/lib/storage";
import type { StorageEnvelope } from "@/lib/types";
import { AttachmentTooBigError, detachInlineFiles } from "@/lib/upload-attachment";

export { AttachmentTooBigError };

export interface RegistryPayload {
  envelope: StorageEnvelope | null;
  shareUrl: string;
  volatile: boolean;
  mtime: number;
}

/** Ogni lettura ha un indirizzo diverso, così una cache intermedia non riusa il JSON precedente. */
function registroUrl(meta: boolean): string {
  const params = new URLSearchParams();
  if (meta) params.set("meta", "1");
  params.set("t", String(Date.now()));
  return `/api/registro?${params}`;
}

export async function loadRegistry(): Promise<RegistryPayload> {
  const response = await fetch(registroUrl(false), { cache: "no-store" });
  if (!response.ok) throw new Error("Registro non raggiungibile.");
  return decodePayload(await response.json());
}

export async function loadRegistryStamp(): Promise<{ mtime: number }> {
  const response = await fetch(registroUrl(true), { cache: "no-store" });
  if (!response.ok) throw new Error("Registro non raggiungibile.");
  const body: unknown = await response.json();
  if (!isRecord(body) || typeof body.mtime !== "number") {
    throw new Error("Risposta del registro non valida.");
  }
  return { mtime: body.mtime };
}

export async function saveRegistry(envelope: StorageEnvelope): Promise<RegistryPayload> {
  const shipments = await detachInlineFiles(envelope.shipments);
  const response = await fetch("/api/registro", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version: 1, shipments }),
    cache: "no-store",
  });
  if (response.status === 413) throw new AttachmentTooBigError();
  if (!response.ok) throw new Error("Salvataggio sul server non riuscito.");
  return decodePayload(await response.json());
}

export function sameShipments(left: StorageEnvelope, right: StorageEnvelope): boolean {
  return JSON.stringify(left.shipments) === JSON.stringify(right.shipments);
}

/** Il file appena creato con i tre esempi, ancora senza modifiche dell'operatore. */
export function isPristineSeed(envelope: StorageEnvelope): boolean {
  return sameShipments(envelope, createSeedEnvelope());
}

function decodePayload(body: unknown): RegistryPayload {
  if (
    !isRecord(body) ||
    typeof body.shareUrl !== "string" ||
    typeof body.volatile !== "boolean" ||
    typeof body.mtime !== "number"
  ) {
    throw new Error("Risposta del registro non valida.");
  }
  if (body.envelope == null) {
    return { envelope: null, shareUrl: body.shareUrl, volatile: body.volatile, mtime: body.mtime };
  }
  try {
    const decoded = decodeRegistry(JSON.stringify(body.envelope));
    return {
      envelope: decoded.envelope,
      shareUrl: body.shareUrl,
      volatile: body.volatile,
      mtime: body.mtime,
    };
  } catch (error) {
    if (error instanceof StorageCorruptError) throw new Error("Registro sul server non valido.");
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
