import { STATUS_ORDER } from "@/lib/constants";
import type { Shipment, ShipmentQuery, SortKey } from "@/lib/types";
import { formatEuropeanDate, normalizeSearch } from "@/lib/utils";

export const DEFAULT_QUERY: ShipmentQuery = {
  text: "",
  status: "in_carico",
  from: "",
  to: "",
  sort: "shipDate_desc",
};

export const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: "shipDate_desc", label: "Spedizione, più recenti" },
  { id: "shipDate_asc", label: "Spedizione, più vecchie" },
  { id: "created_desc", label: "Creazione, più recenti" },
  { id: "status", label: "Stato di avanzamento" },
  { id: "customer_asc", label: "Cliente (A-Z)" },
];

function primaryName(shipment: Shipment): string {
  return shipment.customers[0]?.name ?? "";
}

function searchableText(shipment: Shipment): string {
  const parts = [
    shipment.projectName,
    formatEuropeanDate(shipment.shipDate),
    shipment.carrier,
    shipment.tracking,
    shipment.driveUrl,
    shipment.notes,
    shipment.shipDate,
    ...shipment.customers.flatMap((customer) => [
      customer.name,
      customer.customerAddress,
      customer.address,
      customer.phone,
      customer.email,
      customer.notes,
      ...(customer.pallets ?? []).flatMap((pallet) => [
        pallet.length,
        pallet.width,
        pallet.height,
        pallet.weight,
      ]),
    ]),
    ...shipment.articles.flatMap((article) => [
      article.description,
      article.notes,
      article.unit,
      article.place,
      ...(article.shares ?? []).map((share) => share.place),
    ]),
  ];
  return normalizeSearch(parts.join(" "));
}

function tieBreak(left: Shipment, right: Shipment): number {
  return (
    left.projectName.localeCompare(right.projectName, "it", { sensitivity: "base" }) ||
    left.createdAt.localeCompare(right.createdAt)
  );
}

function compareShipments(sort: SortKey, left: Shipment, right: Shipment): number {
  switch (sort) {
    case "shipDate_asc":
      return left.shipDate.localeCompare(right.shipDate) || tieBreak(left, right);
    case "shipDate_desc":
      return right.shipDate.localeCompare(left.shipDate) || tieBreak(right, left);
    case "created_desc":
      return right.createdAt.localeCompare(left.createdAt) || tieBreak(left, right);
    case "status":
      return (
        STATUS_ORDER[left.status] - STATUS_ORDER[right.status] ||
        right.shipDate.localeCompare(left.shipDate) ||
        tieBreak(left, right)
      );
    case "customer_asc":
      return (
        primaryName(left).localeCompare(primaryName(right), "it", { sensitivity: "base" }) ||
        tieBreak(left, right)
      );
    default:
      return 0;
  }
}

export function queryShipments(shipments: Shipment[], query: ShipmentQuery): Shipment[] {
  const needle = normalizeSearch(query.text);
  const filtered = shipments.filter((shipment) => {
    if (query.status !== "tutti" && shipment.status !== query.status) return false;
    if (query.from && shipment.shipDate < query.from) return false;
    if (query.to && shipment.shipDate > query.to) return false;
    if (needle && !searchableText(shipment).includes(needle)) return false;
    return true;
  });
  return filtered.sort((left, right) => compareShipments(query.sort, left, right));
}

export function isQueryActive(query: ShipmentQuery): boolean {
  return (
    query.text.trim() !== "" ||
    query.status !== DEFAULT_QUERY.status ||
    query.from !== "" ||
    query.to !== "" ||
    query.sort !== DEFAULT_QUERY.sort
  );
}
