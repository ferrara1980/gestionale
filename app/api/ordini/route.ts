import { NextResponse } from "next/server";
import { MAX_FILE_BYTES, MAX_FILE_MB } from "@/lib/constants";
import { OrderPdfError, readOrderPdf } from "@/lib/read-order-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_FILE_BYTES) {
    return NextResponse.json({ error: `Il PDF supera ${MAX_FILE_MB} MB.` }, { status: 413 });
  }

  let data: Uint8Array;
  try {
    data = new Uint8Array(await request.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "File non ricevuto." }, { status: 400 });
  }

  if (data.byteLength === 0) {
    return NextResponse.json({ error: "Il PDF è vuoto." }, { status: 400 });
  }
  if (data.byteLength > MAX_FILE_BYTES) {
    return NextResponse.json({ error: `Il PDF supera ${MAX_FILE_MB} MB.` }, { status: 413 });
  }

  const header = new TextDecoder("latin1").decode(data.subarray(0, 5));
  if (!header.startsWith("%PDF")) {
    return NextResponse.json({ error: "Seleziona un file PDF." }, { status: 415 });
  }

  try {
    const result = await readOrderPdf(data);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof OrderPdfError ? error.message : "Non riesco a leggere questo PDF.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
