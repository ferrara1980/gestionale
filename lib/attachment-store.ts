import { promises as fs } from "fs";
import path from "path";
import { MAX_FILE_BYTES } from "@/lib/constants";
import { attachmentsDir, isVolatileStore, markStoreVolatile } from "@/lib/disk-location";

import { isUuid } from "@/lib/ids";

export class AttachmentTooBigError extends Error {
  constructor() {
    super("allegato troppo grande");
    this.name = "AttachmentTooBigError";
  }
}

export function isAttachmentId(id: string): boolean {
  return isUuid(id);
}

function binPath(id: string): string {
  if (!isAttachmentId(id)) throw new Error("Identificativo allegato non valido.");
  return path.join(attachmentsDir(), id);
}

function isReadOnly(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  return error.code === "EROFS" || error.code === "EPERM" || error.code === "EACCES";
}

export function bytesFromDataUrl(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(",");
  const payload = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Buffer.from(payload, "base64");
}

export async function writeAttachmentFile(
  id: string,
  bytes: Buffer,
  meta: { name: string; mimeType: string },
): Promise<void> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new AttachmentTooBigError();
  const dir = attachmentsDir();
  await fs.mkdir(dir, { recursive: true });
  const target = binPath(id);
  const tmp = `${target}.${process.pid}.tmp`;
  try {
    await fs.writeFile(tmp, bytes);
    await fs.rename(tmp, target);
    await fs.writeFile(
      `${target}.json`,
      JSON.stringify({ name: meta.name, mimeType: meta.mimeType }),
      "utf8",
    );
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    if (!isVolatileStore() && isReadOnly(error)) {
      markStoreVolatile();
      await writeAttachmentFile(id, bytes, meta);
      return;
    }
    throw error;
  }
}

export async function readAttachmentFile(
  id: string,
): Promise<{ bytes: Buffer; name: string; mimeType: string } | null> {
  if (!isAttachmentId(id)) return null;
  try {
    const bytes = await fs.readFile(binPath(id));
    let name = "allegato";
    let mimeType = "application/octet-stream";
    try {
      const meta = JSON.parse(await fs.readFile(`${binPath(id)}.json`, "utf8")) as {
        name?: unknown;
        mimeType?: unknown;
      };
      if (typeof meta.name === "string" && meta.name.trim()) name = meta.name;
      if (typeof meta.mimeType === "string" && meta.mimeType.trim()) mimeType = meta.mimeType;
    } catch {
      // Il byte è già sul disco: l'anteprima usa un tipo generico.
    }
    return { bytes, name, mimeType };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function deleteAttachmentFile(id: string): Promise<void> {
  if (!isAttachmentId(id)) return;
  await fs.rm(binPath(id), { force: true });
  await fs.rm(`${binPath(id)}.json`, { force: true });
}
