import { NextResponse } from "next/server";
import { odooId, odooQuery } from "@/lib/odoo-import";
import { listOdooOrders, OdooError, readOdooOrder, searchOdooCustomers } from "@/lib/odoo";
import { userIdFromRequest } from "@/lib/supabase/request-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const userId = await userIdFromRequest(request);
  if (!userId) return fail("Accesso richiesto.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Richiesta non valida.", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Richiesta non valida.", 400);
  const action = (body as { action?: unknown }).action;

  try {
    if (action === "clienti") {
      const query = odooQuery((body as { query?: unknown }).query);
      if (!query) return fail("Scrivi almeno 2 caratteri.", 400);
      const clienti = await searchOdooCustomers(query);
      return NextResponse.json({ clienti }, { headers: { "Cache-Control": "no-store" } });
    }
    if (action === "ordini") {
      const partnerId = odooId((body as { partnerId?: unknown }).partnerId);
      if (!partnerId) return fail("Richiesta non valida.", 400);
      const ordini = await listOdooOrders(partnerId);
      return NextResponse.json({ ordini }, { headers: { "Cache-Control": "no-store" } });
    }
    if (action === "ordine") {
      const orderId = odooId((body as { orderId?: unknown }).orderId);
      if (!orderId) return fail("Richiesta non valida.", 400);
      const ordine = await readOdooOrder(orderId);
      return NextResponse.json({ ordine }, { headers: { "Cache-Control": "no-store" } });
    }
    return fail("Richiesta non valida.", 400);
  } catch (error) {
    if (error instanceof OdooError) return fail(error.message, error.status);
    return fail("Odoo non risponde. Riprova.", 502);
  }
}
