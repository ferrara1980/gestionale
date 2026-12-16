import { MAX_FILE_BYTES } from "@/lib/constants";
import { NetworkError, isNetworkError } from "@/lib/network-error";
import { uploadAttachmentBytes, readAttachmentBlob } from "@/lib/supabase/files";
import type { Attachment, Shipment } from "@/lib/types";
import { readFileAsDataUrl } from "@/lib/utils";

/** Il server ha rifiutato l'allegato perché supera la dimensione massima. */
export class AttachmentTooBigError extends Error {
  constructor() {
    super("allegato troppo grande");
    this.name = "AttachmentTooBigError";
  }
}

export { deleteStoredAttachment } from "@/lib/supabase/files";

/** Manda il file nello spazio dell'utente. Se la rete manca, resta il data URL in coda. */
export async function uploadAttachmentFile(file: File): Promise<Attachment> {
  if (file.size > MAX_FILE_BYTES) throw new AttachmentTooBigError();
  if (file.size === 0) throw new Error("File vuoto.");
  const attachment: Attachment = {
    id: crypto.randomUUID(),
    name: file.name || "allegato",
    size: file.size,
    mimeType: file.type || "application/octet-stream",
    uploadedAt: new Date().toISOString(),
  };
  try {
    await uploadAttachmentBytes(attachment.id, file, attachment.mimeType);
    return attachment;
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    return { ...attachment, dataUrl: await readFileAsDataUrl(file) };
  }
}

/**
 * Sposta nello storage gli allegati ancora incorporati come data URL.
 * Il JSON sul database resta senza i byte.
 */
export async function detachInlineFiles(shipments: Shipment[]): Promise<Shipment[]> {
  const next: Shipment[] = [];
  for (const shipment of shipments) {
    const files: Attachment[] = [];
    for (const file of shipment.files) {
      if (!file.dataUrl) {
        files.push(file);
        continue;
      }
      const comma = file.dataUrl.indexOf(",");
      const payload = comma >= 0 ? file.dataUrl.slice(comma + 1) : file.dataUrl;
      const estimated = Math.floor((payload.length * 3) / 4);
      if (estimated > MAX_FILE_BYTES) throw new AttachmentTooBigError();
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const blob = new Blob([buffer], { type: file.mimeType || "application/octet-stream" });
      try {
        await uploadAttachmentBytes(file.id, blob, file.mimeType || "application/octet-stream");
      } catch (error) {
        if (error instanceof NetworkError || isNetworkError(error)) throw new NetworkError();
        throw error;
      }
      const { dataUrl: _dataUrl, ...meta } = file;
      files.push(meta);
    }
    next.push({ ...shipment, files });
  }
  return next;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("lettura allegato non riuscita"));
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("formato allegato non letto"));
    };
    reader.readAsDataURL(blob);
  });
}

/** Ricompone i data URL solo per il file di esportazione. */
export async function embedAttachmentBodies(shipments: Shipment[]): Promise<Shipment[]> {
  const next: Shipment[] = [];
  for (const shipment of shipments) {
    const files: Attachment[] = [];
    for (const file of shipment.files) {
      if (file.dataUrl) {
        files.push(file);
        continue;
      }
      files.push({ ...file, dataUrl: await blobToDataUrl(await readAttachmentBlob(file)) });
    }
    next.push({ ...shipment, files });
  }
  return next;
}
