import { articleQuantity, sharePlace } from "@/lib/article-availability";
import { STATUSES } from "@/lib/constants";
import { driveHref } from "@/lib/drive-url";
import type { Shipment } from "@/lib/types";
import { isRealDay } from "@/lib/utils";

export interface CustomerFieldErrors {
  name?: string;
  email?: string;
  phone?: string;
}

export interface ArticleFieldErrors {
  description?: string;
  quantity?: string;
  weight?: string;
}

export interface ValidationErrors {
  projectName?: string;
  shipDate?: string;
  status?: string;
  driveUrl?: string;
  /** Errore di sezione, per esempio "aggiungi almeno un cliente". */
  customers?: string;
  customerFields: Record<string, CustomerFieldErrors>;
  articleFields: Record<string, ArticleFieldErrors>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emptyErrors(): ValidationErrors {
  return { customerFields: {}, articleFields: {} };
}

export function hasErrors(errors: ValidationErrors): boolean {
  if (errors.projectName || errors.shipDate || errors.status || errors.driveUrl || errors.customers) {
    return true;
  }
  if (Object.values(errors.customerFields).some((fields) => Object.keys(fields).length > 0)) {
    return true;
  }
  return Object.values(errors.articleFields).some((fields) => Object.keys(fields).length > 0);
}

function digitsOf(value: string): number {
  return (value.match(/\d/g) ?? []).length;
}

/** Pulisce spazi e riallinea articoli orfani prima della validazione e del salvataggio. */
export function normalizeShipment(draft: Shipment): Shipment {
  const customers = draft.customers.map((customer) => {
    const customerAddress = (customer.customerAddress ?? "").trim();
    return {
      ...customer,
      name: customer.name.trim(),
      customerAddress,
      address: customer.address.trim() || customerAddress,
      phone: customer.phone.trim(),
      email: customer.email.trim(),
      notes: customer.notes.trim(),
      pallets: (customer.pallets ?? []).map((pallet) => ({
        ...pallet,
        length: pallet.length.trim(),
        width: pallet.width.trim(),
        height: pallet.height.trim(),
        weight: (pallet.weight ?? "").trim(),
      })),
    };
  });
  const knownCustomers = new Set(customers.map((customer) => customer.id));

  return {
    ...draft,
    projectName: draft.projectName.trim(),
    carrier: draft.carrier.trim(),
    shippedAt: draft.shippedAt,
    tracking: draft.tracking.trim(),
    driveUrl: driveHref(draft.driveUrl ?? "") ?? (draft.driveUrl ?? "").trim(),
    notes: draft.notes.trim(),
    customers,
    articles: draft.articles.map((article) => ({
      ...article,
      customerId: article.customerId && knownCustomers.has(article.customerId) ? article.customerId : null,
      description: article.description.trim(),
      unit: article.unit.trim() || "pz",
      notes: article.notes.trim(),
      ...(() => {
        const fitted = articleQuantity(
          {
            ...article,
            availability: article.availability,
            place: sharePlace(article.availability, article.place),
          },
          article.quantity,
        );
        return {
          availability: fitted.availability,
          place: sharePlace(fitted.availability, fitted.place),
          shares: fitted.shares,
        };
      })(),
      weightKg:
        article.weightKg == null || Number.isNaN(article.weightKg) ? null : article.weightKg,
    })),
  };
}

export function validateShipment(draft: Shipment): ValidationErrors {
  const errors = emptyErrors();

  if (!draft.projectName.trim()) {
    errors.projectName = "Inserisci il nome del progetto.";
  }

  if (!draft.shipDate.trim()) {
    errors.shipDate = "Indica la data di spedizione.";
  } else if (!isRealDay(draft.shipDate)) {
    errors.shipDate = "Usa il formato gg/mm/aaaa. Esempio: 03/11/2026.";
  }

  if (!STATUSES.some((status) => status.id === draft.status)) {
    errors.status = "Seleziona uno stato.";
  }

  const driveUrl = (draft.driveUrl ?? "").trim();
  if (driveUrl && !driveHref(driveUrl)) {
    errors.driveUrl = "Inserisci un link alla cartella, oppure lascia il campo vuoto.";
  }

  if (draft.customers.length === 0) {
    errors.customers = "Aggiungi almeno un cliente destinatario.";
  }

  for (const customer of draft.customers) {
    const fields: CustomerFieldErrors = {};
    if (!customer.name.trim()) {
      fields.name = "Inserisci il nome o la ragione sociale.";
    }
    if (customer.email.trim() && !EMAIL_PATTERN.test(customer.email.trim())) {
      fields.email = "L'email non è valida.";
    }
    if (customer.phone.trim() && digitsOf(customer.phone) < 6) {
      fields.phone = "Inserisci un telefono con almeno 6 cifre, oppure lascialo vuoto.";
    }
    if (Object.keys(fields).length > 0) {
      errors.customerFields[customer.id] = fields;
    }
  }

  for (const article of draft.articles) {
    const fields: ArticleFieldErrors = {};
    if (!article.description.trim()) {
      fields.description = "Descrivi l'articolo.";
    }
    if (!Number.isFinite(article.quantity) || article.quantity <= 0) {
      fields.quantity = "La quantità deve essere maggiore di zero.";
    }
    if (article.weightKg != null && (!Number.isFinite(article.weightKg) || article.weightKg < 0)) {
      fields.weight = "Il peso deve essere zero o maggiore, oppure lascialo vuoto.";
    }
    if (Object.keys(fields).length > 0) {
      errors.articleFields[article.id] = fields;
    }
  }

  return errors;
}
