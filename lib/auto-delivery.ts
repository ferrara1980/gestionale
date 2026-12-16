import type { Shipment, ShipmentStatus } from "@/lib/types";
import { isRealDay, parseDay } from "@/lib/utils";

/** Dopo questo periodo una scheda Spedito passa da sola a Consegnato. */
export const AUTO_DELIVERY_DAYS = 45;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Inizio del conto alla rovescia. null se la scheda non è Spedito. */
export function deliveryStartMs(
  shipment: Pick<Shipment, "status" | "shippedAt" | "shipDate" | "updatedAt">,
): number | null {
  if (shipment.status !== "spedito") return null;
  if (shipment.shippedAt) {
    const stamped = Date.parse(shipment.shippedAt);
    if (!Number.isNaN(stamped)) return stamped;
  }
  if (isRealDay(shipment.shipDate)) return parseDay(shipment.shipDate).getTime();
  const updated = Date.parse(shipment.updatedAt);
  return Number.isNaN(updated) ? null : updated;
}

/** Millisecondi che mancano al passaggio. null se la scheda non è Spedito. */
export function autoDeliveryRemaining(
  shipment: Pick<Shipment, "status" | "shippedAt" | "shipDate" | "updatedAt">,
  now = Date.now(),
): number | null {
  const start = deliveryStartMs(shipment);
  if (start == null) return null;
  return start + AUTO_DELIVERY_DAYS * DAY_MS - now;
}

/** Testo breve del countdown: «45 giorni», «1 giorno», «meno di 1 giorno», «adesso». */
export function autoDeliveryPhrase(remainingMs: number): string {
  if (remainingMs <= 0) return "adesso";
  if (remainingMs < DAY_MS) return "meno di 1 giorno";
  const days = Math.ceil(remainingMs / DAY_MS);
  return days === 1 ? "1 giorno" : `${days} giorni`;
}

export function autoDeliveryText(remainingMs: number): string {
  const phrase = autoDeliveryPhrase(remainingMs);
  return phrase === "adesso" ? "Consegnato adesso" : `Consegnato tra ${phrase}`;
}

/** Aggiorna lo stato e l'istante di partenza quando l'operatore cambia lo stato. */
export function applyStatus(shipment: Shipment, status: ShipmentStatus, now = new Date()): Shipment {
  if (status === "spedito") {
    if (shipment.status === "spedito" && shipment.shippedAt) return { ...shipment, status };
    return { ...shipment, status, shippedAt: now.toISOString() };
  }
  if (status === "consegnato") return { ...shipment, status };
  return { ...shipment, status, shippedAt: null };
}

/** Porta a Consegnato le schede Spedito il cui countdown è scaduto. */
export function promoteExpiredShipments(
  shipments: Shipment[],
  now = Date.now(),
): { shipments: Shipment[]; changed: boolean } {
  let changed = false;
  const iso = new Date(now).toISOString();
  const next = shipments.map((shipment) => {
    const remaining = autoDeliveryRemaining(shipment, now);
    if (remaining == null || remaining > 0) return shipment;
    changed = true;
    const start = deliveryStartMs(shipment);
    return {
      ...shipment,
      status: "consegnato" as const,
      shippedAt: shipment.shippedAt ?? (start == null ? iso : new Date(start).toISOString()),
      updatedAt: iso,
    };
  });
  return { shipments: changed ? next : shipments, changed };
}
