import { NextResponse } from "next/server";
import { deleteAttachmentFile, isAttachmentId, readAttachmentFile } from "@/lib/attachment-store";
import { userIdFromRequest } from "@/lib/supabase/request-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await userIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Accesso richiesto." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!isAttachmentId(id)) {
    return NextResponse.json({ error: "Allegato non trovato." }, { status: 404 });
  }
  const file = await readAttachmentFile(id);
  if (!file) {
    return NextResponse.json({ error: "Allegato non trovato." }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await userIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Accesso richiesto." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!isAttachmentId(id)) {
    return NextResponse.json({ error: "Allegato non trovato." }, { status: 404 });
  }
  await deleteAttachmentFile(id);
  return new NextResponse(null, { status: 204 });
}
