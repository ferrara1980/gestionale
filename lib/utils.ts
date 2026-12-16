import type { Attachment } from "@/lib/types";

/** Data locale di oggi in YYYY-MM-DD. Non usa UTC, così non slitta di un giorno la sera. */
export function todayISO(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Le date "solo giorno" sono ancorate a mezzogiorno locale.
 * `new Date("2026-11-05")` è mezzanotte UTC e in Italia diventa il giorno prima.
 */
export function parseDay(isoDate: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return new Date(`${isoDate}T12:00:00`);
  }
  return new Date(isoDate);
}

/** Giorno di calendario reale, in YYYY-MM-DD. Il 31 febbraio non passa. */
export function isRealDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}` === value;
}

/** Sempre gg/mm/aaaa, indipendente dalla lingua del dispositivo. */
export function formatEuropeanDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Inserimento guidato: tiene solo le cifre e mette le barre da solo. */
export function maskEuropeanDate(raw: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** null se il testo non è una data gg/mm/aaaa reale. */
export function parseEuropeanDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isRealDay(iso) ? iso : null;
}

export function formatDate(isoDate: string, withWeekday = false): string {
  const date = isRealDay(isoDate) ? parseDay(isoDate) : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const numeric = `${day}/${month}/${date.getFullYear()}`;
  if (!withWeekday) return numeric;
  const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long" }).format(date);
  return `${weekday} ${numeric}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}, ${hours}:${minutes}`;
}

export function formatQuantity(value: number): string {
  return new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 }).format(value);
}

export function formatWeight(kg: number): string {
  return `${formatQuantity(kg)} kg`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }).format(bytes / 1024)} KB`;
  }
  return `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 }).format(bytes / (1024 * 1024))} MB`;
}

/** Confronto senza accenti, per la barra di ricerca. */
export function normalizeSearch(value: string): string {
  return value
    .toLocaleLowerCase("it-IT")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function plural(count: number, singular: string, pluralLabel: string): string {
  return `${formatQuantity(count)} ${count === 1 ? singular : pluralLabel}`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("lettura file non riuscita"));
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("formato file non letto"));
    };
    reader.readAsDataURL(file);
  });
}

export function attachmentHref(file: Attachment): string {
  return file.dataUrl || `/api/allegati/${file.id}`;
}

export function attachmentBytes(file: Attachment): { mime: string; bytes: Uint8Array } {
  if (!file.dataUrl) throw new Error("Contenuto allegato non presente.");
  const comma = file.dataUrl.indexOf(",");
  const header = comma >= 0 ? file.dataUrl.slice(0, comma) : "";
  const payload = comma >= 0 ? file.dataUrl.slice(comma + 1) : file.dataUrl;
  const mime = /data:(.*?);base64/.exec(header)?.[1] || file.mimeType || "application/octet-stream";
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return { mime, bytes };
}

/** URL temporaneo del file. Va revocato con `URL.revokeObjectURL`. */
export function attachmentObjectUrl(file: Attachment): string {
  const { mime, bytes } = attachmentBytes(file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return URL.createObjectURL(new Blob([buffer], { type: mime }));
}

/** Scarica un data URL passando da un Blob: più affidabile di un href base64 lungo. */
export function downloadDataUrl(file: Attachment): void {
  const url = attachmentObjectUrl(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name || "allegato";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadAttachment(file: Attachment): void {
  if (!file.dataUrl) {
    const link = document.createElement("a");
    link.href = attachmentHref(file);
    link.download = file.name || "allegato";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }
  downloadDataUrl(file);
}

export function isPdfFile(file: Attachment): boolean {
  const name = file.name.toLowerCase();
  const mime = file.mimeType.toLowerCase();
  return mime.includes("pdf") || name.endsWith(".pdf") || Boolean(file.dataUrl?.startsWith("data:application/pdf"));
}

export function isTextFile(file: Attachment): boolean {
  const name = file.name.toLowerCase();
  const mime = file.mimeType.toLowerCase();
  return (
    mime.startsWith("text/") ||
    name.endsWith(".txt") ||
    name.endsWith(".csv") ||
    name.endsWith(".json") ||
    name.endsWith(".md")
  );
}

/** Testo del file, oppure null se non è un testo. Taglia i file molto lunghi. */
export function attachmentText(file: Attachment, maxChars = 200_000): { text: string; truncated: boolean } {
  const { bytes } = attachmentBytes(file);
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (text.length <= maxChars) return { text, truncated: false };
  return { text: text.slice(0, maxChars), truncated: true };
}

export function downloadJson(filename: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function fileKindLabel(file: Attachment): string {
  const name = file.name.toLowerCase();
  const mime = file.mimeType.toLowerCase();
  if (mime.includes("pdf") || name.endsWith(".pdf")) return "PDF";
  if (mime.includes("sheet") || mime.includes("excel") || /\.xlsx?$|\.csv$/.test(name)) return "XLS";
  if (mime.includes("word") || /\.docx?$/.test(name)) return "DOC";
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) return "IMG";
  if (mime.includes("zip") || name.endsWith(".zip")) return "ZIP";
  if (mime.startsWith("text/") || name.endsWith(".txt")) return "TXT";
  return "FILE";
}

export function isImageFile(file: Attachment): boolean {
  return file.mimeType.startsWith("image/") || Boolean(file.dataUrl?.startsWith("data:image/"));
}
