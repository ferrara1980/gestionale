import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const NO_STORE = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};

function closed() {
  return NextResponse.json(
    { error: "Il registro è su Supabase. Questo indirizzo non consegna i dati." },
    { status: 401, headers: NO_STORE },
  );
}

export function GET() {
  return closed();
}

export function PUT() {
  return closed();
}
