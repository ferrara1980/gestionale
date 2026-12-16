import { isUuid } from "@/lib/ids";
import { NetworkError, isNetworkError } from "@/lib/network-error";
import { rememberFileDelete } from "@/lib/offline-queue";
import { accessToken, getSupabase, requireUserId } from "@/lib/supabase/browser";
import type { Attachment } from "@/lib/types";
import { attachmentBytes } from "@/lib/utils";

export const ATTACHMENT_BUCKET = "allegati";

function sharedPath(id: string): string {
  if (!isUuid(id)) throw new Error("Identificativo allegato non valido.");
  return id;
}

function legacyPath(userId: string, id: string): string {
  return `${userId}/${id}`;
}

async function folderPaths(id: string, userId: string): Promise<string[]> {
  const paths = new Set([sharedPath(id), legacyPath(userId, id)]);
  const listed = await getSupabase().storage.from(ATTACHMENT_BUCKET).list("", { limit: 100 });
  if (listed.error) {
    if (isNetworkError(listed.error)) throw new NetworkError();
    return [...paths];
  }
  for (const entry of listed.data ?? []) {
    if (entry.name && entry.name !== id) paths.add(`${entry.name}/${id}`);
  }
  return [...paths];
}

async function downloadPath(path: string): Promise<Blob | null> {
  const downloaded = await getSupabase().storage.from(ATTACHMENT_BUCKET).download(path);
  if (!downloaded.error && downloaded.data) return downloaded.data;
  if (downloaded.error && isNetworkError(downloaded.error)) throw new NetworkError();
  return null;
}

function raise(error: { message: string } | null): void {
  if (!error) return;
  if (isNetworkError(error)) throw new NetworkError();
  throw new Error(error.message);
}

export async function uploadAttachmentBytes(id: string, bytes: Blob, mime: string): Promise<void> {
  await requireUserId();
  const { error } = await getSupabase()
    .storage.from(ATTACHMENT_BUCKET)
    .upload(sharedPath(id), bytes, {
      upsert: true,
      contentType: mime || "application/octet-stream",
    });
  raise(error);
}

export async function readAttachmentBlob(file: Attachment): Promise<Blob> {
  if (file.dataUrl) {
    const { mime, bytes } = attachmentBytes(file);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return new Blob([buffer], { type: mime });
  }
  const userId = await requireUserId();
  const supabase = getSupabase();
  const paths = await folderPaths(file.id, userId);
  for (const path of paths) {
    const blob = await downloadPath(path);
    if (!blob) continue;
    if (path !== sharedPath(file.id)) {
      void supabase.storage.from(ATTACHMENT_BUCKET).upload(sharedPath(file.id), blob, {
        upsert: true,
        contentType: file.mimeType || blob.type || "application/octet-stream",
      });
    }
    return blob;
  }

  const token = await accessToken();
  if (!token) throw new Error("Accesso richiesto.");
  const response = await fetch(`/api/allegati/${file.id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Allegato mancante.");
  const blob = await response.blob();
  void supabase.storage.from(ATTACHMENT_BUCKET).upload(sharedPath(file.id), blob, {
    upsert: true,
    contentType: file.mimeType || blob.type || "application/octet-stream",
  });
  return blob;
}

export async function deleteStoredAttachment(id: string): Promise<void> {
  if (!isUuid(id)) return;
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return;
  }
  const run = async () => {
    const paths = await folderPaths(id, userId);
    const { error } = await getSupabase().storage.from(ATTACHMENT_BUCKET).remove(paths);
    if (error && isNetworkError(error)) throw new NetworkError();
    const token = await accessToken();
    if (!token) return;
    const response = await fetch(`/api/allegati/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    });
    if (!response.ok && response.status !== 404) {
      throw new Error("Rimozione allegato non riuscita.");
    }
  };
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      rememberFileDelete(userId, id);
      return;
    }
    await run();
  } catch (error) {
    if (isNetworkError(error)) {
      rememberFileDelete(userId, id);
      return;
    }
  }
}

export async function downloadAttachmentFile(file: Attachment): Promise<void> {
  const blob = await readAttachmentBlob(file);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name || "allegato";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function deleteQueuedFiles(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const paths = (await Promise.all(ids.filter(isUuid).map((id) => folderPaths(id, userId)))).flat();
  if (paths.length > 0) {
    const { error } = await getSupabase().storage.from(ATTACHMENT_BUCKET).remove(paths);
    raise(error);
  }
  const token = await accessToken();
  if (!token) return;
  await Promise.all(
    ids.filter(isUuid).map(async (id) => {
      const response = await fetch(`/api/allegati/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok && response.status !== 404 && response.status !== 401) {
        throw new Error("Rimozione allegato non riuscita.");
      }
    }),
  );
}
