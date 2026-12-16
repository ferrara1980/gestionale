"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CardBanner } from "@/components/info/CardBanner";
import { DriveFolderLink } from "@/components/shipment/DriveFolderLink";
import { Button } from "@/components/ui/Button";
import { IconPlus, IconSearch } from "@/components/ui/icons";
import { useInfo } from "@/components/providers/InfoProvider";
import {
  INFO_KINDS,
  INFO_KIND_DOT,
  INFO_KIND_HINT,
  INFO_KIND_LABEL,
  contactKind,
  infoSearchText,
  type InfoCard,
  type InfoKind,
} from "@/lib/info";
import { inputClass } from "@/components/ui/Field";
import { driveHref } from "@/lib/drive-url";
import { plural } from "@/lib/utils";

type Filter = "tutti" | InfoKind;

export function InfoList() {
  const { cards, ready, error } = useInfo();
  const [filter, setFilter] = useState<Filter>("tutti");
  const [text, setText] = useState("");
  const [chooser, setChooser] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!chooser) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setChooser(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chooser]);

  const visible = useMemo(() => {
    const query = text.trim().toLocaleLowerCase("it");
    return cards
      .filter((card) => filter === "tutti" || card.kind === filter)
      .filter((card) => !query || infoSearchText(card).includes(query))
      .sort((left, right) => left.name.localeCompare(right.name, "it", { sensitivity: "base" }));
  }, [cards, filter, text]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <section className="hero rounded-3xl px-5 py-7 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="eyebrow">Rubrica e note</span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Info <span className="text-gradient">Utili</span>
            </h1>
            <p className="mt-3 max-w-xl text-base text-slate-300">
              Contatti di corrieri, spedizionieri e installatori, e testi da rileggere.
            </p>
          </div>
          <Button variant="primary" className="px-5" onClick={() => setChooser(true)}>
            <IconPlus className="h-4 w-4" />
            Crea
          </Button>
        </div>
      </section>

      <div className="surface mt-6 flex flex-col gap-4 rounded-2xl p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="kind-tabs" role="group" aria-label="Tipo di scheda">
          <FilterPill selected={filter === "tutti"} count={cards.length} onClick={() => setFilter("tutti")}>
            Tutti
          </FilterPill>
          {INFO_KINDS.map((kind) => (
            <FilterPill
              key={kind}
              selected={filter === kind}
              dot={INFO_KIND_DOT[kind]}
              count={cards.filter((card) => card.kind === kind).length}
              onClick={() => setFilter(kind)}
            >
              {INFO_KIND_LABEL[kind]}
            </FilterPill>
          ))}
        </div>

        <label className="block w-full lg:max-w-sm">
          <span className="mb-1 block text-xs text-slate-400">Cerca</span>
          <span className="relative block">
            <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Nome, sede, telefono, email…"
              className={`${inputClass()} pl-9`}
            />
          </span>
        </label>
      </div>

      {error ? (
        <p className="mt-6 rounded-xl border border-rose-400/40 bg-rose-950/70 px-3 py-2 text-sm text-rose-100" role="alert">
          {error}
        </p>
      ) : null}

      {!ready ? (
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-slate-800/80" />
      ) : visible.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-600 px-6 py-14 text-center">
          <p className="font-display text-lg text-white">
            {cards.length === 0 ? "Nessuna scheda in Info Utili" : "Nessuna scheda corrisponde alla ricerca"}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {cards.length === 0
              ? "Crea la prima scheda e scegli il tipo."
              : "Prova con un altro nome o un altro tipo."}
          </p>
        </div>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((card) => (
            <li key={card.id}>
              <InfoTile card={card} />
            </li>
          ))}
        </ul>
      )}

      {chooser ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setChooser(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="scegli-tipo"
            className="dialog-panel w-full max-w-md rounded-3xl p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="scegli-tipo" className="font-display text-xl font-semibold text-white">
              Che scheda vuoi creare?
            </h2>
            <div className="mt-4 grid gap-2">
              {INFO_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="kind-option"
                  onClick={() => router.push(`/info/nuova?tipo=${kind}`)}
                >
                  <span className={`h-3 w-3 shrink-0 rounded-full ${INFO_KIND_DOT[kind]}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{INFO_KIND_LABEL[kind]}</span>
                    <span className="mt-0.5 block text-sm font-normal text-slate-400">{INFO_KIND_HINT[kind]}</span>
                  </span>
                  <span className="kind-option-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="secondary" onClick={() => setChooser(false)}>
                Annulla
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FilterPill({
  selected,
  dot,
  count,
  onClick,
  children,
}: {
  selected: boolean;
  dot?: string;
  count: number;
  onClick: () => void;
  children: string;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="kind-tab">
      {dot ? <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" /> : null}
      {children}
      <span className="kind-count">{count}</span>
    </button>
  );
}

function InfoTile({ card }: { card: InfoCard }) {
  const drive = !contactKind(card.kind) && driveHref(card.driveUrl);
  return (
    <article className="surface surface-hover group relative flex h-full flex-col overflow-hidden rounded-2xl focus-within:ring-2 focus-within:ring-blue-400">
      <Link
        href={`/info/${card.id}`}
        aria-label={card.name}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none"
      />
      <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col">
        <CardBanner path={card.bannerPath} kind={card.kind} className="h-32" />
        <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 font-display text-xl font-semibold text-white">{card.name}</h2>
          {drive ? (
            <span className="pointer-events-auto shrink-0">
              <DriveFolderLink url={card.driveUrl} size="sm" />
            </span>
          ) : null}
        </div>
        {contactKind(card.kind) ? (
          <ul className="mt-2 space-y-1 text-sm text-slate-300">
            {card.sites.length === 0 ? <li className="text-slate-500">Nessuna sede</li> : null}
            {card.sites.map((site) => (
              <li key={site.id}>
                {[
                  [site.sede, site.note].filter((part) => part.trim()).join(" · "),
                  site.contact,
                  site.phone,
                  site.cell,
                ]
                  .filter((part) => part.trim())
                  .join(" · ") || "Sede senza recapiti"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 line-clamp-4 text-sm whitespace-pre-wrap text-slate-300">
            {card.body.trim() || "Nessun testo."}
          </p>
        )}
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-700 pt-3 text-xs">
            <span className="text-slate-400">
              {card.files.length > 0 ? plural(card.files.length, "allegato", "allegati") : ""}
            </span>
            <span className="shrink-0 font-semibold text-blue-300 transition group-hover:translate-x-0.5">
              Apri scheda →
            </span>
          </div>
        </div>
        </div>
      </div>
    </article>
  );
}
