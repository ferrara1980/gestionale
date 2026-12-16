import { AvailabilityMark } from "@/components/shipment/AvailabilityMark";
import { remainingQuantity } from "@/lib/article-availability";
import { DeliveryCountdown } from "@/components/shipment/DeliveryCountdown";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { FileList } from "@/components/shipment/FileList";
import { LinkedText } from "@/components/ui/LinkedText";
import { customerTone } from "@/lib/customer-card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { statusHasTracking } from "@/lib/constants";
import { articlesOf, shipmentSummary, weightLabel } from "@/lib/present";
import type { Article, Customer, Pallet, Shipment } from "@/lib/types";
import { formatDate, formatDateTime, formatQuantity, formatWeight } from "@/lib/utils";

export function ShipmentView({ shipment }: { shipment: Shipment }) {
  const general = articlesOf(shipment, null);

  return (
    <article className="print-sheet space-y-6">
      <header className="hero rounded-3xl p-5 sm:p-8">
        <span className="eyebrow">Scheda spedizione</span>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            <LinkedText text={shipment.projectName} />
          </h1>
          <StatusBadge status={shipment.status} />
          <DeliveryCountdown shipment={shipment} />
        </div>
        <p className="mt-2 text-base text-slate-300">{shipmentSummary(shipment)}</p>
        <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="fact">
            <dt className="text-xs font-medium text-slate-400">Data spedizione</dt>
            <dd className="mt-1 font-semibold text-slate-100">
              {formatDate(shipment.shipDate, true)}
            </dd>
          </div>
          <div className="fact">
            <dt className="text-xs font-medium text-slate-400">Trasportatore</dt>
            <dd className="mt-1 font-semibold text-slate-100">
              {shipment.carrier.trim() ? <LinkedText text={shipment.carrier} /> : "Non indicato"}
            </dd>
          </div>
          {statusHasTracking(shipment.status) ? (
            <div className="fact">
              <dt className="text-xs font-medium text-slate-400">Tracking</dt>
              <dd className="mt-1 font-semibold break-all text-slate-100">
                {shipment.tracking.trim() ? <LinkedText text={shipment.tracking} /> : "Non indicato"}
              </dd>
            </div>
          ) : null}
          <div className="fact">
            <dt className="text-xs font-medium text-slate-400">Creata / aggiornata</dt>
            <dd className="mt-1 font-semibold text-slate-100">
              {formatDateTime(shipment.createdAt)}
              <span className="mt-0.5 block text-xs font-normal text-slate-400">
                Aggiornata il {formatDateTime(shipment.updatedAt)}
              </span>
            </dd>
          </div>
        </dl>
      </header>

      <section className="surface flex items-start gap-4 rounded-2xl p-5 sm:p-6">
        <div className="min-w-0 flex-1">
          <h2 className="section-title mb-3 font-display text-lg font-semibold text-white">Note generali</h2>
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-200">
            {shipment.notes.trim() ? <LinkedText text={shipment.notes} /> : "Nessuna nota."}
          </p>
        </div>
        <DriveFolderLink url={shipment.driveUrl} />
      </section>

      {shipment.customers.map((customer, index) => (
        <CustomerBlock
          key={customer.id}
          customer={customer}
          index={index}
          articles={articlesOf(shipment, customer.id)}
        />
      ))}

      {general.length > 0 ? (
        <section className="surface rounded-2xl p-5 sm:p-6">
          <h2 className="section-title font-display text-lg font-semibold text-white">Merce generale</h2>
          <p className="mt-1 mb-4 text-sm text-slate-400">Articoli non associati a un cliente.</p>
          <ArticleTable articles={general} />
        </section>
      ) : null}

      {shipment.articles.length === 0 ? (
        <p className="text-sm text-slate-400">Nessun articolo inserito.</p>
      ) : null}

      <section className="surface rounded-2xl p-5 sm:p-6">
        <h2 className="section-title mb-4 font-display text-lg font-semibold text-white">Allegati</h2>
        <FileList files={shipment.files} />
      </section>
    </article>
  );
}

function CustomerBlock({
  customer,
  index,
  articles,
}: {
  customer: Customer;
  index: number;
  articles: Article[];
}) {
  const weight = weightLabel(articles);
  return (
    <section className="customer-card rounded-3xl p-5 sm:p-6" data-tone={customerTone(index)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="customer-avatar font-display" aria-hidden="true">
            {initials(customer.name) || index + 1}
          </span>
          <h2 className="min-w-0 font-display text-xl font-semibold text-white">
            {customer.name.trim() ? <LinkedText text={customer.name} /> : `Cliente ${index + 1}`}
          </h2>
        </div>
        <p className="customer-pill">
          Destinatario {index + 1}
          {weight ? ` · ${weight}` : ""}
        </p>
      </div>
      <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-slate-400">Indirizzo del cliente</dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-slate-100">
            {(customer.customerAddress ?? "").trim() ? (
              <LinkedText text={customer.customerAddress ?? ""} />
            ) : (
              "Non indicato"
            )}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-slate-400">Indirizzo di destinazione della merce</dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-slate-100">
            {customer.address.trim() || (customer.customerAddress ?? "").trim() ? (
              <LinkedText text={customer.address.trim() || (customer.customerAddress ?? "")} />
            ) : (
              "Non indicato"
            )}
          </dd>
        </div>
        {(customer.pallets ?? []).some((pallet) => palletMeasure(pallet).length > 0) ? (
          <div className="sm:col-span-2">
            <dt className="text-slate-400">Pedane</dt>
            <dd className="mt-1 space-y-1">
              {(customer.pallets ?? [])
                .filter((pallet) => palletMeasure(pallet).length > 0)
                .map((pallet) => (
                  <p key={pallet.id} className="text-slate-100 whitespace-pre-wrap">
                    {palletMeasure(pallet)}
                  </p>
                ))}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-slate-400">Telefono</dt>
          <dd className="mt-0.5 text-slate-100">{customer.phone || "—"}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Email</dt>
          <dd className="mt-0.5 break-all text-slate-100">
            {customer.email.trim() ? <LinkedText text={customer.email} /> : "—"}
          </dd>
        </div>
      </dl>
      {customer.notes ? (
        <p className="mt-3 text-sm whitespace-pre-wrap text-slate-300">
          <span className="text-slate-400">Note: </span>
          <LinkedText text={customer.notes} />
        </p>
      ) : null}
      <div className="mt-5">
        {articles.length > 0 ? (
          <ArticleTable articles={articles} />
        ) : (
          <p className="text-sm text-slate-500">Nessun articolo associato a questo cliente.</p>
        )}
      </div>
    </section>
  );
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toLocaleUpperCase("it"))
    .join("");
}

/** In scheda i lati sono solo numeri; l'altezza ha h dopo il valore e il peso ha kg. */
function palletMeasure(pallet: Pallet): string {
  const length = pallet.length.trim();
  const width = pallet.width.trim();
  const height = pallet.height.trim();
  const weight = (pallet.weight ?? "").trim();
  const sides = [length, width].filter((side) => side.length > 0);
  if (height) sides.push(`${height} h`);
  const measure = sides.join(" × ");
  const kilos = weight ? `${weight} kg` : "";
  return [measure, kilos].filter((part) => part.length > 0).join(" ".repeat(8));
}

function ArticleTable({ articles }: { articles: Article[] }) {
  return (
    <div className="data-table overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-700 text-xs tracking-wide text-slate-400 uppercase">
            <th className="py-2 pr-3 font-medium">Articolo</th>
            <th className="py-2 pr-3 font-medium">Quantità</th>
            <th className="py-2 pr-3 font-medium">Disponibilità</th>
            <th className="py-2 pr-3 font-medium">Peso</th>
            <th className="py-2 font-medium">Note</th>
          </tr>
        </thead>
        <tbody>
          {articles.map((article) => (
            <tr key={article.id} className="border-b border-slate-800 align-top">
              <td className="py-2 pr-3 text-slate-100">
                <LinkedText text={article.description} />
              </td>
              <td className="py-2 pr-3 whitespace-nowrap text-slate-100">
                {formatQuantity(article.quantity)} {article.unit}
              </td>
              <td className="py-2 pr-3">
                {(article.shares ?? []).length > 0 ? (
                  <ul className="space-y-1">
                    {article.shares.map((share) => (
                      <li key={share.id} className="flex flex-wrap items-center gap-2">
                        <span className="whitespace-nowrap text-slate-100">
                          {formatQuantity(share.quantity)} {article.unit}
                        </span>
                        <AvailabilityMark
                          availability={share.availability}
                          labelled
                          place={share.place}
                        />
                      </li>
                    ))}
                    {remainingQuantity(article) > 0 ? (
                      <li className="flex flex-wrap items-center gap-2">
                        <span className="whitespace-nowrap text-slate-100">
                          {formatQuantity(remainingQuantity(article))} {article.unit}
                        </span>
                        <AvailabilityMark
                          availability={article.availability}
                          labelled
                          place={article.place}
                        />
                      </li>
                    ) : null}
                  </ul>
                ) : (
                  <AvailabilityMark
                    availability={article.availability}
                    labelled
                    place={article.place}
                  />
                )}
              </td>
              <td className="py-2 pr-3 whitespace-nowrap text-slate-300">
                {article.weightKg == null ? "—" : formatWeight(article.weightKg)}
              </td>
              <td className="py-2 text-slate-400">
                {article.notes.trim() ? <LinkedText text={article.notes} /> : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
