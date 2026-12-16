import { CardBanner } from "@/components/info/CardBanner";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { FileList } from "@/components/shipment/FileList";
import { LinkedText } from "@/components/ui/LinkedText";
import { INFO_KIND_LABEL, contactKind, telHref, type InfoCard, type InfoSite } from "@/lib/info";

export function InfoView({ card }: { card: InfoCard }) {
  return (
    <article className="surface overflow-hidden rounded-3xl">
      <CardBanner path={card.bannerPath} kind={card.kind} className="h-40 sm:h-56" />
      <div className="space-y-8 p-5 sm:p-8">
        <header>
          <span className="eyebrow">{INFO_KIND_LABEL[card.kind]}</span>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{card.name}</h1>
        </header>
        {contactKind(card.kind) ? (
          <>
            {card.sites.length > 0 ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {card.sites.map((site, index) => (
                  <SiteBlock key={site.id} site={site} index={index} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Nessuna sede indicata.</p>
            )}
            {card.body.trim() ? (
              <section>
                <h2 className="text-sm font-medium text-slate-400">Note</h2>
                <p className="mt-2 text-sm whitespace-pre-wrap text-slate-200">
                  <LinkedText text={card.body} />
                </p>
              </section>
            ) : null}
          </>
        ) : (
          <section className="flex items-start gap-4">
            <p className="min-w-0 flex-1 text-sm whitespace-pre-wrap text-slate-200">
              {card.body.trim() ? <LinkedText text={card.body} /> : "Nessun testo."}
            </p>
            <DriveFolderLink url={card.driveUrl} />
          </section>
        )}
        {card.files.length > 0 ? (
          <section>
            <h2 className="section-title mb-3 font-display text-lg font-semibold text-white">Allegati</h2>
            <FileList files={card.files} />
          </section>
        ) : null}
      </div>
    </article>
  );
}

function SiteBlock({ site, index }: { site: InfoSite; index: number }) {
  const phone = telHref(site.phone);
  const cell = telHref(site.cell);
  const emails = site.emails.map((email) => email.trim()).filter(Boolean);
  return (
    <section className="fact p-5">
      <h2 className="section-title flex-wrap font-display text-lg font-semibold text-white">
        <span>{site.sede.trim() || `Sede ${index + 1}`}</span>
        {site.note.trim() ? (
          <span className="text-base font-normal text-slate-300">
            · <LinkedText text={site.note.trim()} />
          </span>
        ) : null}
      </h2>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-slate-400">Indirizzo</dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-slate-100">
            {site.address.trim() ? <LinkedText text={site.address} /> : "Non indicato"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Referente</dt>
          <dd className="mt-0.5 text-slate-100">{site.contact.trim() || "Non indicato"}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Tel.</dt>
          <dd className="mt-0.5 text-slate-100">
            <PhoneValue value={site.phone} href={phone} />
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Cell.</dt>
          <dd className="mt-0.5 text-slate-100">
            <PhoneValue value={site.cell} href={cell} />
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-slate-400">Email</dt>
          <dd className="mt-0.5 break-all text-slate-100">
            {emails.length > 0 ? (
              <ul className="space-y-1">
                {emails.map((email, index) => (
                  <li key={`${index}-${email}`}>
                    <a href={`mailto:${email}`} className="contact-chip break-all">
                      {email}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              "Non indicata"
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function PhoneValue({ value, href }: { value: string; href: string | null }) {
  const text = value.trim();
  if (!text) return "Non indicato";
  if (!href) return text;
  return (
    <a href={href} className="contact-chip">
      {text}
    </a>
  );
}
