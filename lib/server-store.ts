import { promises as fs } from "fs";
import os from "os";
import path from "path";
import {
  bytesFromDataUrl,
  deleteAttachmentFile,
  writeAttachmentFile,
  AttachmentTooBigError,
} from "@/lib/attachment-store";
import { isVolatileStore, markStoreVolatile, registryPath } from "@/lib/disk-location";
import { decodeRegistry } from "@/lib/storage";
import type { StorageEnvelope } from "@/lib/types";

export { isVolatileStore };
export { AttachmentTooBigError };

/**
 * Su Vercel il disco del progetto non è scrivibile in modo permanente.
 * In quel caso si usa la cartella temporanea: i dati non sopravvivono a lungo
 * e non sono condivisi fra istanze diverse.
 * Gli allegati non stanno in questo JSON: un file grande non deve far fallire il salvataggio delle schede.
 */

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function isReadOnly(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  return error.code === "EROFS" || error.code === "EPERM" || error.code === "EACCES";
}

export function lanShareUrl(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.slice(host.lastIndexOf(":") + 1) : "3000";
  const ip = lanIPv4();
  if (!ip) {
    const proto = request.headers.get("x-forwarded-proto") ?? "http";
    return `${proto}://${host}`;
  }
  return `http://${ip}:${port}`;
}

function lanIPv4(): string | null {
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const entry of entries ?? []) {
      const family = String(entry.family);
      if (family === "IPv4" && !entry.internal) return entry.address;
    }
  }
  return null;
}

export async function registryStamp(): Promise<number> {
  try {
    const stat = await fs.stat(registryPath());
    return Math.round(stat.mtimeMs);
  } catch (error) {
    if (isNotFound(error)) return 0;
    throw error;
  }
}

async function readEnvelopeRaw(): Promise<StorageEnvelope | null> {
  try {
    const raw = await fs.readFile(registryPath(), "utf8");
    return decodeRegistry(raw).envelope;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

function hasInlineFiles(envelope: StorageEnvelope): boolean {
  return envelope.shipments.some((shipment) => shipment.files.some((file) => Boolean(file.dataUrl)));
}

/** null = il file non esiste ancora. Lo crea il primo browser che ha già dei dati. */
export async function readRegistryFile(): Promise<StorageEnvelope | null> {
  const envelope = await readEnvelopeRaw();
  if (!envelope) return null;
  if (!hasInlineFiles(envelope)) return envelope;
  return writeRegistryFile(envelope);
}

let queue: Promise<void> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function writeRegistryFile(body: unknown): Promise<StorageEnvelope> {
  return enqueue(() => writeNow(body));
}

async function spillInlineFiles(envelope: StorageEnvelope): Promise<StorageEnvelope> {
  const shipments = [];
  for (const shipment of envelope.shipments) {
    const files = [];
    for (const file of shipment.files) {
      if (!file.dataUrl) {
        files.push(file);
        continue;
      }
      const bytes = bytesFromDataUrl(file.dataUrl);
      await writeAttachmentFile(file.id, bytes, { name: file.name, mimeType: file.mimeType });
      files.push({
        id: file.id,
        name: file.name,
        size: bytes.byteLength,
        mimeType: file.mimeType,
        uploadedAt: file.uploadedAt,
      });
    }
    shipments.push({ ...shipment, files });
  }
  return { version: 1, shipments };
}

function attachmentIds(envelope: StorageEnvelope | null): Set<string> {
  const ids = new Set<string>();
  if (!envelope) return ids;
  for (const shipment of envelope.shipments) {
    for (const file of shipment.files) ids.add(file.id);
  }
  return ids;
}

async function removeDroppedAttachments(
  previous: StorageEnvelope | null,
  next: StorageEnvelope,
): Promise<void> {
  const kept = attachmentIds(next);
  for (const id of attachmentIds(previous)) {
    if (kept.has(id)) continue;
    await deleteAttachmentFile(id).catch(() => undefined);
  }
}

async function writeNow(body: unknown): Promise<StorageEnvelope> {
  const decoded = decodeRegistry(JSON.stringify(body));
  const previous = await readEnvelopeRaw();
  const spilled = await spillInlineFiles(decoded.envelope);
  await writeAtomic(JSON.stringify(spilled));
  await removeDroppedAttachments(previous, spilled);
  return spilled;
}

async function writeAtomic(json: string): Promise<void> {
  const target = registryPath();
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  try {
    await fs.writeFile(tmp, json, "utf8");
    await fs.rename(tmp, target);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    if (!isVolatileStore() && isReadOnly(error)) {
      markStoreVolatile();
      await writeAtomic(json);
      return;
    }
    throw error;
  }
}
