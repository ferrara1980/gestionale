import Link from "next/link";
import { DeliveryCountdown } from "@/components/shipment/DeliveryCountdown";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { IconTruck } from "@/components/ui/icons";
import { STATUS_BY_ID, statusHasTracking } from "@/lib/constants";
import { primaryCustomerName, shipmentSummary } from "@/lib/present";
import type { Shipment } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function ShipmentCard({ shipment }: { shipment: Shipment }) {
  const severalCustomers = shipment.customers.length > 1;
  const rail = STATUS_BY_ID[shipment.status].rail;
  const href = `/spedizioni/${shipment.id}`;

  return (
    <article className="surface surface-hover group relative flex h-full flex-col overflow-hidden rounded-2xl p-5 pt-6 focus-within:ring-2 focus-within:ring-blue-400">
      <Link
        href={href}
        aria-label={shipment.projectName}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none"
      />
      <span className={`pointer-events-none absolute top-0 right-0 left-0 h-1 ${rail}`} aria-hidden="true" />
      <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 font-display text-xl font-semibold leading-snug text-white group-hover:text-blue-100">
            {shipment.projectName}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <span className="pointer-events-auto">
              <DriveFolderLink url={shipment.driveUrl} size="sm" />
            </span>
            <StatusBadge status={shipment.status} />
          </div>
        </div>
        {severalCustomers ? (
          <ul className="mt-1.5 space-y-0.5">
            {shipment.customers.map((customer, index) => (
              <li key={customer.id} className="text-lg leading-snug text-slate-300">
                {customer.name.trim() || `Cliente ${index + 1}`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-lg leading-snug text-slate-300">{primaryCustomerName(shipment)}</p>
        )}
        {shipment.status === "spedito" ? (
          <div className="mt-2">
            <DeliveryCountdown shipment={shipment} />
          </div>
        ) : null}
        <dl className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Spedizione</dt>
            <dd className="text-right text-slate-100">{formatDate(shipment.shipDate)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-400">Corriere</dt>
            <dd className="flex items-center gap-1.5 text-right text-slate-100">
              {shipment.carrier ? (
                <>
                  <IconTruck className="h-3.5 w-3.5 text-slate-400" />
                  {shipment.carrier}
                </>
              ) : (
                <span className="text-slate-500">Non indicato</span>
              )}
            </dd>
          </div>
          {statusHasTracking(shipment.status) ? (
            <div className="flex items-start justify-between gap-3">
              <dt className="text-slate-400">Tracking</dt>
              <dd className="min-w-0 text-right break-all text-slate-100">
                {shipment.tracking.trim() ? (
                  shipment.tracking
                ) : (
                  <span className="text-slate-500">Non indicato</span>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-3 text-xs text-slate-400">{shipmentSummary(shipment)}</p>
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-700 pt-3 text-xs">
            <span className="text-slate-500">Creata il {formatDate(shipment.createdAt)}</span>
            <span className="shrink-0 font-semibold text-blue-300 transition group-hover:translate-x-0.5">
              Apri scheda →
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
