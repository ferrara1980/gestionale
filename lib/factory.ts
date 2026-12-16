import type { Article, Customer, Pallet, Shipment } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export function createId(): string {
  return crypto.randomUUID();
}

export function blankPallet(): Pallet {
  return {
    id: createId(),
    length: "",
    width: "",
    height: "",
    weight: "",
  };
}

export function blankCustomer(): Customer {
  return {
    id: createId(),
    name: "",
    customerAddress: "",
    address: "",
    phone: "",
    email: "",
    notes: "",
    pallets: [],
  };
}

export function blankArticle(customerId: string | null = null): Article {
  return {
    id: createId(),
    customerId,
    description: "",
    quantity: 1,
    unit: "pz",
    weightKg: null,
    notes: "",
    availability: null,
    place: "",
    shares: [],
  };
}

/** Bozza locale. Il nome del progetto è vuoto finché l'operatore non lo scrive. */
export function blankShipment(): Shipment {
  const now = new Date().toISOString();
  return {
    id: createId(),
    projectName: "",
    shipDate: todayISO(),
    carrier: "",
    status: "in_carico",
    shippedAt: null,
    tracking: "",
    driveUrl: "",
    notes: "",
    customers: [blankCustomer()],
    articles: [],
    files: [],
    createdAt: now,
    updatedAt: now,
  };
}
