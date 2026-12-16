import { NextResponse } from "next/server";
import { isAttachmentId, writeAttachmentFile } from "@/lib/attachment-store";
import { MAX_FILE_BYTES, MAX_FILE_MB } from "@/lib/constants";
import { userIdFromRequest } from "@/lib/supabase/request-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function fileName(request: Request): string {
  const raw = request.headers.get("x-gcm-name");
  if (!raw) return "allegato";
  try {
    const decoded = decodeURIComponent(raw).replace(/[\\/]/g, " ").trim();
    return decoded.slice(0, 180) || "allegato";
  } catch {
    return "allegato";
  }
}

export async function POST(request: Request) {
  const userId = await userIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Accesso richiesto." }, { status: 401 });
  }

  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_FILE_BYTES) {
    return NextResponse.json({ error: `Il file supera ${MAX_FILE_MB} MB.` }, { status: 413 });
  }

  const requestedId = request.headers.get("x-gcm-id");
  if (requestedId && !isAttachmentId(requestedId)) {
    return NextResponse.json({ error: "Identificativo allegato non valido." }, { status: 400 });
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await request.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "File non ricevuto." }, { status: 400 });
  }

  if (bytes.byteLength === 0) {
    return NextResponse.json({ error: "Il file è vuoto." }, { status: 400 });
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return NextResponse.json({ error: `Il file supera ${MAX_FILE_MB} MB.` }, { status: 413 });
  }

  const id = requestedId || crypto.randomUUID();
  const mimeType =
    (request.headers.get("content-type") || "application/octet-stream").split(";")[0]?.trim() ||
    "application/octet-stream";
  const name = fileName(request);

  try {
    await writeAttachmentFile(id, bytes, { name, mimeType });
  } catch {
    return NextResponse.json({ error: "Salvataggio dell'allegato non riuscito." }, { status: 500 });
  }

  return NextResponse.json({
    id,
    name,
    size: bytes.byteLength,
    mimeType,
    uploadedAt: new Date().toISOString(),
  });
}
