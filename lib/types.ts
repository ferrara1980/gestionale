/**
 * Modello del registro spedizioni.
 *
 * Il registro vive su Supabase, una riga per spedizione, visibile a ogni accesso.
 * localStorage tiene solo il tema, la coda offline e la copia da migrare una volta.
 * I byte degli allegati stanno nello storage privato. `dataUrl` resta nel JSON
 * esportato e nella coda, finché il caricamento non riesce.
 */

/** Avanzamento operativo di un carico in uscita, nell'ordine di lavorazione. */
export type ShipmentStatus = "in_carico" | "pronto" | "spedito" | "consegnato";

/** Misure di una pedana, in centimetri. Stringhe vuote se il lato non è ancora scritto. */
export interface Pallet {
  id: string;
  /** Lunghezza, mostrata come Lu. */
  length: string;
  /** Larghezza, mostrata come La. */
  width: string;
  /** Altezza, mostrata come Al. */
  height: string;
  /** Peso della pedana, in kilogrammi. Vuoto nei registri precedenti. */
  weight: string;
}

export interface Customer {
  id: string;
  /** Ragione sociale o nome del destinatario. */
  name: string;
  /** Sede del cliente, su una o più righe. Vuoto nei registri precedenti. */
  customerAddress: string;
  /** Indirizzo di destinazione della merce, su una o più righe. */
  address: string;
  phone: string;
  email: string;
  notes: string;
  /** Pedane di questo cliente. Assente nei registri precedenti: in lettura diventa []. */
  pallets: Pallet[];
}

/** Dove si trova la merce della riga. */
export type ArticleAvailability = "non_disponibile" | "fornitore" | "deposito";

/** Una parte della quantità, sulla stessa riga articolo. */
export interface AvailabilityShare {
  id: string;
  availability: ArticleAvailability;
  quantity: number;
  place: string;
}

export interface Article {
  id: string;
  /**
   * Cliente a cui è destinata la riga.
   * null = merce generale della spedizione, non ancora associata.
   */
  customerId: string | null;
  description: string;
  quantity: number;
  unit: string;
  /**
   * Peso totale della riga in kilogrammi, non il peso unitario.
   * null se l'operatore non lo ha indicato.
   */
  weightKg: number | null;
  notes: string;
  /** null finché l'operatore non sceglie dal menu. Vale per le unità non elencate in `shares`. */
  availability: ArticleAvailability | null;
  /** Nome del fornitore o del deposito. Vuoto se non disponibile o non ancora scritto. */
  place: string;
  /**
   * Quote con una disponibilità diversa, sulla stessa riga.
   * Vuoto: `availability` vale per tutta la quantità. Assente nei registri precedenti.
   */
  shares: AvailabilityShare[];
}

export interface Attachment {
  id: string;
  name: string;
  /** Dimensione originale in byte, prima della codifica base64. */
  size: number;
  mimeType: string;
  /** ISO 8601. */
  uploadedAt: string;
  /**
   * Data URL completo. Presente solo in bozza o in un JSON esportato.
   * Nel registro salvato il contenuto sta in un file separato.
   */
  dataUrl?: string;
}

export interface Shipment {
  id: string;
  /** Nome del progetto, inserito dall'operatore. Identifica la spedizione. */
  projectName: string;
  /** Data di spedizione prevista o effettiva, formato YYYY-MM-DD. */
  shipDate: string;
  carrier: string;
  status: ShipmentStatus;
  /**
   * Istante in cui lo stato è diventato Spedito, ISO 8601.
   * Da qui partono i 45 giorni verso Consegnato. null se non è mai stata spedita
   * o se è tornata indietro a In carico o Pronto.
   */
  shippedAt: string | null;
  /** Numero di tracking. Vuoto finché la spedizione non è affidata al corriere. */
  tracking: string;
  /** Link opzionale alla cartella Google Drive. Vuoto se non è stata indicata. */
  driveUrl: string;
  notes: string;
  customers: Customer[];
  articles: Article[];
  files: Attachment[];
  createdAt: string;
  updatedAt: string;
}

/** Busta unica salvata in localStorage. `version` lascia spazio a migrazioni future. */
export interface StorageEnvelope {
  version: 1;
  shipments: Shipment[];
}

export type SortKey =
  | "shipDate_desc"
  | "shipDate_asc"
  | "created_desc"
  | "status"
  | "customer_asc";

export interface ShipmentQuery {
  text: string;
  status: ShipmentStatus | "tutti";
  /** YYYY-MM-DD oppure stringa vuota. */
  from: string;
  to: string;
  sort: SortKey;
}
