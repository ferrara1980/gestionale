import { driveHref } from "@/lib/drive-url";
import type { Attachment } from "@/lib/types";

export const INFO_KINDS = ["spedizioniere", "removalist", "utilities"] as const;

export type InfoKind = (typeof INFO_KINDS)[number];

export interface InfoSite {
  id: string;
  sede: string;
  note: string;
  address: string;
  contact: string;
  phone: string;
  cell: string;
  emails: string[];
}

export interface InfoCard {
  id: string;
  kind: InfoKind;
  name: string;
  sites: InfoSite[];
  /** Testo libero delle schede Utilities. */
  body: string;
  /** Id del file nel bucket allegati. Vuoto se la scheda non ha un banner. */
  bannerPath: string;
  /** Metadati degli allegati. I byte stanno nel bucket allegati, non qui. */
  files: Attachment[];
  /** Link alla cartella Google Drive. Usato solo dalle schede Utilities. */
  driveUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfoErrors {
  name?: string;
  driveUrl?: string;
  sites: Record<string, { emails?: Record<number, string> }>;
}

export const INFO_KIND_LABEL: Record<InfoKind, string> = {
  spedizioniere: "Spedizioniere",
  removalist: "Removalist",
  utilities: "Utilities",
};

/** Pallino del tipo, nello stesso colore del banner. */
export const INFO_KIND_DOT: Record<InfoKind, string> = {
  spedizioniere: "bg-sky-400",
  removalist: "bg-amber-400",
  utilities: "bg-emerald-400",
};

export const INFO_KIND_HINT: Record<InfoKind, string> = {
  spedizioniere: "Nome e una o più sedi",
  removalist: "Nome e una o più sedi",
  utilities: "Testo libero, per credenziali o appunti",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const BANNER_MAX_BYTES = 5 * 1024 * 1024;

const BANNER_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function isInfoKind(value: string): value is InfoKind {
  return (INFO_KINDS as readonly string[]).includes(value);
}

export function contactKind(kind: InfoKind): boolean {
  return kind !== "utilities";
}

export function blankSite(): InfoSite {
  return {
    id: crypto.randomUUID(),
    sede: "",
    note: "",
    address: "",
    contact: "",
    phone: "",
    cell: "",
    emails: [""],
  };
}

export function blankInfoCard(kind: InfoKind): InfoCard {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    kind,
    name: "",
    sites: contactKind(kind) ? [blankSite()] : [],
    body: "",
    bannerPath: "",
    files: [],
    driveUrl: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function emptyInfoErrors(): InfoErrors {
  return { sites: {} };
}

export function hasInfoErrors(errors: InfoErrors): boolean {
  if (errors.name || errors.driveUrl) return true;
  return Object.values(errors.sites).some((fields) => Object.keys(fields).length > 0);
}

function filledSite(site: InfoSite): boolean {
  return [site.sede, site.note, site.address, site.contact, site.phone, site.cell, ...site.emails].some(
    (value) => value.trim(),
  );
}

export function normalizeInfoCard(draft: InfoCard): InfoCard {
  const sites = draft.sites
    .map((site) => ({
      ...site,
      sede: site.sede.trim(),
      note: site.note.trim(),
      address: site.address.trim(),
      contact: site.contact.trim(),
      phone: site.phone.trim(),
      cell: site.cell.trim(),
      emails: site.emails.map((email) => email.trim()).filter(Boolean),
    }))
    .filter(filledSite);

  return {
    ...draft,
    name: draft.name.trim(),
    body: draft.body.trim(),
    bannerPath: draft.bannerPath.trim(),
    files: draft.files.map(({ dataUrl: _dataUrl, ...file }) => file),
    driveUrl: contactKind(draft.kind) ? "" : (driveHref(draft.driveUrl) ?? draft.driveUrl.trim()),
    sites,
  };
}

export function validateInfoCard(draft: InfoCard): InfoErrors {
  const errors = emptyInfoErrors();
  if (!draft.name.trim()) {
    errors.name = "Inserisci il nome.";
  }
  if (!contactKind(draft.kind)) {
    const driveUrl = draft.driveUrl.trim();
    if (driveUrl && !driveHref(driveUrl)) {
      errors.driveUrl = "Inserisci un link alla cartella, oppure lascia il campo vuoto.";
    }
  }
  if (contactKind(draft.kind)) {
    for (const site of draft.sites) {
      const emailErrors: Record<number, string> = {};
      site.emails.forEach((email, index) => {
        const value = email.trim();
        if (value && !EMAIL_PATTERN.test(value)) emailErrors[index] = "L'email non è valida.";
      });
      if (Object.keys(emailErrors).length > 0) errors.sites[site.id] = { emails: emailErrors };
    }
  }
  return errors;
}

export function bannerFileError(file: File): string | null {
  if (!BANNER_TYPES.has(file.type)) {
    return "Il banner è un'immagine JPEG, PNG, WEBP o GIF.";
  }
  if (file.size > BANNER_MAX_BYTES) {
    return "Il banner supera 5 MB.";
  }
  if (file.size === 0) return "Il file del banner è vuoto.";
  return null;
}

export function infoSearchText(card: InfoCard): string {
  return [
    card.name,
    INFO_KIND_LABEL[card.kind],
    card.body,
    card.driveUrl,
    ...card.files.map((file) => file.name),
    ...card.sites.flatMap((site) => [
      site.sede,
      site.note,
      site.address,
      site.contact,
      site.phone,
      site.cell,
      ...site.emails,
    ]),
  ]
    .join(" ")
    .toLocaleLowerCase("it");
}

export function telHref(phone: string): string | null {
  const compact = phone.replace(/[^\d+]/g, "");
  return compact.length >= 6 ? `tel:${compact}` : null;
}
