import { UNITS } from "@/lib/constants";

export interface OrderLine {
  description: string;
  quantity: number;
  unit: string;
}

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

const UNIT_WORDS: Record<string, string> = {
  pz: "pz",
  pezzo: "pz",
  pezzi: "pz",
  nr: "pz",
  n: "pz",
  cf: "pz",
  conf: "pz",
  ct: "ct",
  cartone: "ct",
  cartoni: "ct",
  scatola: "scatole",
  scatole: "scatole",
  collo: "colli",
  colli: "colli",
  pallet: "pallet",
  bancale: "pallet",
  bancali: "pallet",
  kg: "kg",
  g: "g",
  gr: "g",
  l: "l",
  lt: "l",
  litri: "l",
  litro: "l",
  m: "m",
  mt: "m",
  mq: "m²",
  m2: "m²",
  mc: "m³",
  m3: "m³",
  rotolo: "rotoli",
  rotoli: "rotoli",
};

const SKIP_LINE =
  /^(totale|sub\s*totale|imponibile|importo|iva|sconto|trasporto|spese|porto franco|netto|lordo|pagina|tel\.?|fax|e-?mail|p\.?\s*iva|partita iva|codice fiscale|c\.?\s*f\.?|iban|banca|abi|cab|documento|n\.?\s*ordine|ordine n|ddt|fattura|cliente|destinazione|spedire a|data\b|pagamento|condizioni|resa|agente|note\b|firma|pag\.|pagina)/i;

function fold(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseQuantity(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, "");
  if (!/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$|^\d+(?:,\d+)?$|^\d+(?:\.\d+)?$/.test(text)) return null;
  let normal = text;
  if (text.includes(",") && text.includes(".")) {
    normal = text.replace(/\./g, "").replace(",", ".");
  } else if (text.includes(",")) {
    normal = text.replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) {
    normal = text.replace(/\./g, "");
  }
  const value = Number(normal);
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return null;
  return value;
}

function normalizeUnit(raw: string | undefined): string {
  if (!raw) return "pz";
  const key = fold(raw).replace(/\./g, "");
  const mapped = UNIT_WORDS[key];
  if (mapped) return mapped;
  const known = UNITS.find((unit) => fold(unit) === key);
  return known ?? "pz";
}

function isQuantityHeader(cell: string): boolean {
  const text = fold(cell).replace(/\./g, "");
  return /^(qta|quantita|qty|pezzi|numero)$/.test(text) || /\bquantita\b/.test(text);
}

function isDescriptionHeader(cell: string): boolean {
  const text = fold(cell);
  return /descrizione|prodotto|articolo|materiale|denominazione/.test(text);
}

function isUnitHeader(cell: string): boolean {
  const text = fold(cell).replace(/\./g, "");
  return /^(um|unita|udm)$/.test(text);
}

function looksLikeCode(cell: string): boolean {
  return /^[A-Z0-9][A-Z0-9./_-]{1,18}$/i.test(cell) && !/[a-zàèéìòù]{4,}/i.test(cell);
}

export interface PdfCell {
  text: string;
  x: number;
}

/** Raggruppa i frammenti del PDF in righe e celle, usando gli spazi tra le colonne. */
export function rowsFromTextItems(items: PdfTextItem[]): PdfCell[][] {
  const used = items
    .map((item) => ({ ...item, str: item.str.replace(/\s+/g, " ").trim() }))
    .filter((item) => item.str.length > 0)
    .sort((left, right) => right.y - left.y || left.x - right.x);

  const groups: PdfTextItem[][] = [];
  for (const item of used) {
    const group = groups[groups.length - 1];
    const anchor = group?.[0];
    if (!group || !anchor || Math.abs(anchor.y - item.y) > 3.5) {
      groups.push([item]);
    } else {
      group.push(item);
    }
  }

  return groups
    .map((group) => {
      const row = [...group].sort((left, right) => left.x - right.x);
      const cells: PdfCell[] = [];
      let current = "";
      let startX = 0;
      let end = -Infinity;
      for (const item of row) {
        if (current && item.x - end > 14) {
          cells.push({ text: current.trim(), x: startX });
          current = item.str;
          startX = item.x;
        } else {
          if (!current) startX = item.x;
          current = current ? `${current} ${item.str}` : item.str;
        }
        end = item.x + Math.max(item.width, item.str.length * 3.2);
      }
      if (current.trim()) cells.push({ text: current.trim(), x: startX });
      return cells;
    })
    .filter((row) => row.length > 0);
}

function nearestColumn(header: PdfCell[], cell: PdfCell): number {
  let best = 0;
  let bestDistance = Infinity;
  header.forEach((column, index) => {
    const distance = Math.abs(column.x - cell.x);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** Allinea una riga alle colonne dell'intestazione, anche se manca il codice. */
function alignToHeader(header: PdfCell[], row: PdfCell[]): string[] {
  const slots = header.map(() => "");
  for (const cell of row) {
    const index = nearestColumn(header, cell);
    slots[index] = slots[index] ? `${slots[index]} ${cell.text}` : cell.text;
  }
  return slots;
}

function splitQtyUnit(raw: string): { quantity: string; unit?: string } {
  const text = raw.trim();
  const match = text.match(
    /^(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?|\d+(?:\.\d+)?)(?:\s*([A-Za-zÀ-ÿ²³][A-Za-zÀ-ÿ0-9²³.]*)?)?$/,
  );
  if (!match) return { quantity: text };
  return { quantity: match[1], unit: match[2] };
}

function lineFromCells(
  description: string,
  quantityRaw: string,
  unitRaw: string | undefined,
): OrderLine | null {
  const split = splitQtyUnit(quantityRaw);
  const quantity = parseQuantity(split.quantity);
  const text = description.replace(/\s+/g, " ").trim();
  if (quantity == null || text.length < 3 || text.length > 300 || !/[A-Za-zÀ-ÿ]/.test(text)) return null;
  if (SKIP_LINE.test(fold(text))) return null;
  const unit = unitRaw?.trim() ? unitRaw : split.unit;
  return { description: text, quantity, unit: normalizeUnit(unit) };
}

function fromHeaderTable(rows: PdfCell[][]): OrderLine[] | null {
  const headerIndex = rows.findIndex(
    (row) => row.some((cell) => isDescriptionHeader(cell.text)) && row.some((cell) => isQuantityHeader(cell.text)),
  );
  if (headerIndex < 0) return null;
  const header = rows[headerIndex];
  const descriptionIndex = header.findIndex((cell) => isDescriptionHeader(cell.text));
  const quantityIndex = header.findIndex((cell) => isQuantityHeader(cell.text));
  const unitIndex = header.findIndex((cell) => isUnitHeader(cell.text));
  const codeIndex = header.findIndex((cell) => {
    if (isDescriptionHeader(cell.text) || isQuantityHeader(cell.text) || isUnitHeader(cell.text)) return false;
    const text = fold(cell.text).replace(/\./g, "");
    return /\bcod/.test(text) || text === "sku" || text === "art";
  });
  const lines: OrderLine[] = [];

  for (const row of rows.slice(headerIndex + 1)) {
    if (row.some((cell) => isDescriptionHeader(cell.text)) && row.some((cell) => isQuantityHeader(cell.text))) {
      continue;
    }
    const aligned = alignToHeader(header, row);
    let description = aligned[descriptionIndex] ?? "";
    const code = codeIndex >= 0 ? (aligned[codeIndex] ?? "").trim() : "";
    if (code && looksLikeCode(code) && !fold(description).startsWith(fold(code))) {
      description = `${code} ${description}`.trim();
    }
    const quantity = aligned[quantityIndex] ?? "";
    const unit = unitIndex >= 0 ? aligned[unitIndex] : undefined;
    if (!description && !quantity) continue;
    if (SKIP_LINE.test(fold(aligned.join(" ")))) break;
    const parsed = lineFromCells(description, quantity, unit);
    if (parsed) {
      lines.push(parsed);
      continue;
    }
    if (description && !quantity && lines.length > 0 && !looksLikeCode(description)) {
      lines[lines.length - 1].description = `${lines[lines.length - 1].description} ${description}`.trim();
    }
  }
  return lines;
}

/** Toglie i prezzi in coda, lascia le quantità seguite da un'unità. */
function withoutPrices(text: string): string {
  return text
    .replace(/€/g, " ")
    .replace(/\b(?:eur|euro)\b/gi, " ")
    .replace(
      /\b\d{1,3}(?:\.\d{3})*,\d{2}\b(?!\s*(?:kg|g|gr|lt|litri|l|m|mq|m2|m3|mc)\b)/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

const UNIT_PATTERN =
  "pz|pezzi|nr|ct|cartoni|cartone|scatole|scatola|colli|collo|pallet|bancali|bancale|kg|g|gr|lt|litri|l|m|mq|m2|rotoli|rotolo";
const QTY_PATTERN = "\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:,\\d+)?|\\d+(?:\\.\\d+)?";

function fromFreeLines(rows: PdfCell[][]): OrderLine[] {
  const lines: OrderLine[] = [];
  const descriptionFirst = new RegExp(
    `^(.+?)\\s+(${QTY_PATTERN})(?:\\s+(${UNIT_PATTERN}))?$`,
    "i",
  );
  const quantityFirst = new RegExp(
    `^(?:[A-Z0-9][A-Z0-9./_-]{1,16}\\s+)?(${QTY_PATTERN})(?:\\s+(${UNIT_PATTERN}))?\\s+(.{3,})$`,
    "i",
  );

  for (const row of rows) {
    const text = withoutPrices(row.map((cell) => cell.text).join(" ").replace(/\s+/g, " ").trim());
    if (text.length < 3 || SKIP_LINE.test(fold(text))) continue;
    if (row.some((cell) => isDescriptionHeader(cell.text)) && row.some((cell) => isQuantityHeader(cell.text))) {
      continue;
    }
    const tail = text.match(descriptionFirst);
    const head = text.match(quantityFirst);
    const parsed = tail
      ? lineFromCells(tail[1], tail[2], tail[3])
      : head
        ? lineFromCells(head[3], head[1], head[2])
        : null;
    if (parsed && !looksLikeCode(parsed.description)) lines.push(parsed);
  }
  return lines;
}

/** Ricava prodotti e quantità da un ordine, sia in tabella sia su righe libere. */
export function parseOrderRows(rows: PdfCell[][]): OrderLine[] {
  const fromTable = fromHeaderTable(rows);
  if (fromTable && fromTable.length > 0) return fromTable;
  return fromFreeLines(rows);
}
