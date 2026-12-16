import { NetworkError, isNetworkError } from "@/lib/network-error";
import { requireUserId, getSupabase } from "@/lib/supabase/browser";
import { rowToShipment, shipmentToRow, SHIPMENT_COLUMNS, type ShipmentRow } from "@/lib/supabase/rows";
import type { Shipment } from "@/lib/types";

function raise(error: { message: string } | null): void {
  if (!error) return;
  if (isNetworkError(error)) throw new NetworkError();
  throw new Error(error.message);
}

export async function getShipments(): Promise<Shipment[]> {
  await requireUserId();
  const { data, error } = await getSupabase()
    .from("shipments")
    .select(SHIPMENT_COLUMNS)
    .order("created_at", { ascending: false });
  raise(error);
  return ((data ?? []) as ShipmentRow[]).map(rowToShipment);
}

export async function countShipments(): Promise<number> {
  await requireUserId();
  const { count, error } = await getSupabase()
    .from("shipments")
    .select("id", { count: "exact", head: true });
  raise(error);
  return count ?? 0;
}

export async function upsertShipment(shipment: Shipment): Promise<Shipment> {
  const userId = await requireUserId();
  const row = shipmentToRow(shipment, userId);
  const { data, error } = await getSupabase()
    .from("shipments")
    .upsert(row)
    .select(SHIPMENT_COLUMNS)
    .single();
  raise(error);
  return rowToShipment(data as ShipmentRow);
}

export async function deleteShipment(id: string): Promise<void> {
  await requireUserId();
  const { error } = await getSupabase().from("shipments").delete().eq("id", id);
  raise(error);
}

/** Il registro condiviso diventa esattamente questo elenco. */
export async function replaceShipments(shipments: Shipment[]): Promise<Shipment[]> {
  const userId = await requireUserId();
  const rows = shipments.map((shipment) => shipmentToRow(shipment, userId));
  const keep = new Set(rows.map((row) => row.id));
  const existing = await getShipments();
  const remove = existing.map((shipment) => shipment.id).filter((id) => !keep.has(id));
  if (remove.length > 0) {
    const { error } = await getSupabase().from("shipments").delete().in("id", remove);
    raise(error);
  }
  if (rows.length > 0) {
    const { error } = await getSupabase().from("shipments").upsert(rows);
    raise(error);
  }
  return getShipments();
}
