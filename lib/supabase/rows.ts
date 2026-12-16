import { isUuid } from "@/lib/ids";
import { shipmentFromUnknown } from "@/lib/storage";
import type { Article, Attachment, Customer, Shipment, ShipmentStatus } from "@/lib/types";

export interface ShipmentRow {
  id: string;
  user_id: string | null;
  project_name: string;
  ship_date: string;
  carrier: string;
  status: ShipmentStatus;
  shipped_at: string | null;
  tracking: string;
  drive_url: string;
  notes: string;
  customers: Customer[];
  articles: Article[];
  files: Attachment[];
  created_at: string;
  updated_at: string;
}

export const SHIPMENT_COLUMNS =
  "id, user_id, project_name, ship_date, carrier, status, shipped_at, tracking, drive_url, notes, customers, articles, files, created_at, updated_at";

function dateOnly(value: string): string {
  return value.slice(0, 10);
}

export function shipmentToRow(shipment: Shipment, userId: string): ShipmentRow {
  const id = isUuid(shipment.id) ? shipment.id : crypto.randomUUID();
  return {
    id,
    user_id: userId,
    project_name: shipment.projectName,
    ship_date: shipment.shipDate,
    carrier: shipment.carrier,
    status: shipment.status,
    shipped_at: shipment.shippedAt,
    tracking: shipment.tracking,
    drive_url: shipment.driveUrl,
    notes: shipment.notes,
    customers: shipment.customers,
    articles: shipment.articles,
    files: shipment.files.map((file) => {
      if (!file.dataUrl) return file;
      const { dataUrl: _dataUrl, ...meta } = file;
      return meta;
    }),
    created_at: shipment.createdAt,
    updated_at: shipment.updatedAt,
  };
}

export function rowToShipment(row: ShipmentRow): Shipment {
  const shipment = shipmentFromUnknown({
    id: row.id,
    projectName: row.project_name,
    shipDate: typeof row.ship_date === "string" ? dateOnly(row.ship_date) : "",
    carrier: row.carrier ?? "",
    status: row.status,
    shippedAt: row.shipped_at,
    tracking: row.tracking ?? "",
    driveUrl: row.drive_url ?? "",
    notes: row.notes ?? "",
    customers: row.customers ?? [],
    articles: row.articles ?? [],
    files: row.files ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  if (!shipment) throw new Error("Spedizione non valida.");
  return shipment;
}
