import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { Customer, Shipment } from "@/lib/types";

/** Una riga della tabella 3D Cargo. Le misure vuote restano stringhe vuote. */
export interface CargoRow {
  name: string;
  quantity: string;
  length: string;
  width: string;
  height: string;
  destination: string;
}

const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const MARGIN = 32;
const FOOTER = 22;

/**
 * Destinazione mostrata nel PDF.
 * Se l'indirizzo di destinazione è vuoto, usa l'indirizzo del cliente.
 */
function destinationOf(customer: Customer): string {
  const address = customer.address.trim() || (customer.customerAddress ?? "").trim();
  return address.replace(/\s*\n\s*/g, ", ");
}

function palletGroups(customer: Customer): Array<{
  length: string;
  width: string;
  height: string;
  count: number;
}> {
  const groups: Array<{ length: string; width: string; height: string; count: number }> = [];
  for (const pallet of customer.pallets ?? []) {
    const length = pallet.length.trim();
    const width = pallet.width.trim();
    const height = pallet.height.trim();
    if (!length && !width && !height) continue;
    const found = groups.find(
      (group) => group.length === length && group.width === width && group.height === height,
    );
    if (found) found.count += 1;
    else groups.push({ length, width, height, count: 1 });
  }
  return groups;
}

/**
 * Una riga per gruppo di pedane uguali.
 * Nome è il cliente, quantità è quante pedane, delivery address è la destinazione.
 */
export function cargoRows(shipment: Shipment): CargoRow[] {
  const rows: CargoRow[] = [];

  shipment.customers.forEach((customer, index) => {
    const destination = destinationOf(customer);
    const name = customer.name.trim() || `Cliente ${index + 1}`;
    for (const group of palletGroups(customer)) {
      rows.push({
        name,
        quantity: String(group.count),
        length: group.length,
        width: group.width,
        height: group.height,
        destination,
      });
    }
  });

  return rows;
}

export function cargoPdfFilename(projectName: string): string {
  const slug = projectName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `3d-cargo-${slug || "spedizione"}.pdf`;
}

/** Tiene solo i caratteri che il font standard del PDF sa disegnare. */
function pdfText(value: string): string {
  const normalized = value
    .replace(/\r\n/g, "\n")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0|\u202F|\u2007|\u2009/g, " ")
    .replace(/\u20AC/g, "EUR");
  let out = "";
  for (const char of normalized) {
    const code = char.codePointAt(0) ?? 0;
    if (char === "\n" || (code >= 32 && code <= 126) || (code >= 160 && code <= 255)) out += char;
  }
  return out;
}

export function wrapText(value: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const source = pdfText(value);
  const paragraphs = source.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter((word) => word.length > 0);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    const takeWord = (word: string) => {
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        return;
      }
      let chunk = "";
      for (const char of word) {
        const next = chunk + char;
        if (font.widthOfTextAtSize(next, size) <= maxWidth) chunk = next;
        else {
          if (chunk) lines.push(chunk);
          chunk = char;
        }
      }
      current = chunk;
    };
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (current && font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        if (current) lines.push(current);
        takeWord(word);
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

interface Column {
  title: string;
  width: number;
  value: (row: CargoRow) => string;
}

function columns(): Column[] {
  const fixed = 230 + 64 + 68 + 70 + 60;
  const destination = PAGE_WIDTH - MARGIN * 2 - fixed;
  return [
    { title: "Nome", width: 230, value: (row) => row.name },
    { title: "Quantità", width: 64, value: (row) => row.quantity },
    { title: "Lunghezza", width: 68, value: (row) => row.length },
    { title: "Larghezza", width: 70, value: (row) => row.width },
    { title: "Altezza", width: 60, value: (row) => row.height },
    {
      title: "delivery address",
      width: destination,
      value: (row) => row.destination,
    },
  ];
}

const INK = rgb(0.09, 0.11, 0.16);
const LINE = rgb(0.8, 0.84, 0.88);
const HEADER_BG = rgb(0.12, 0.16, 0.22);
const STRIPE = rgb(0.96, 0.97, 0.98);
const WHITE = rgb(1, 1, 1);

/** PDF con le sole colonne che il programma 3D Cargo importa. */
export async function buildCargoPdf(shipment: Shipment): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const cols = columns();
  const rows = cargoRows(shipment);
  const title = "3D Cargo";
  const project = pdfText(shipment.projectName.trim() || "Spedizione");

  doc.setTitle(`${title} - ${project}`);
  doc.setAuthor("Gestionale Deposito");

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const headerSize = 8;
  const headerLeading = 11;
  const cellSize = 9;
  const cellLeading = 12;
  const headerLines = cols.map((column) =>
    wrapText(column.title, bold, headerSize, column.width - 8),
  );
  const headerHeight =
    Math.max(...headerLines.map((lines) => lines.length)) * headerLeading + 8;

  const paintHeader = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - headerHeight,
      width: PAGE_WIDTH - MARGIN * 2,
      height: headerHeight,
      color: HEADER_BG,
    });
    let x = MARGIN;
    headerLines.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        page.drawText(line, {
          x: x + 4,
          y: y - 6 - headerSize - lineIndex * headerLeading,
          size: headerSize,
          font: bold,
          color: WHITE,
        });
      });
      x += cols[index].width;
    });
    y -= headerHeight;
  };

  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
    paintHeader();
  };

  const ensure = (height: number) => {
    if (y - height >= MARGIN + FOOTER) return;
    newPage();
  };

  paintHeader();

  const paintRow = (row: CargoRow, index: number) => {
    const lines = cols.map((column) => wrapText(column.value(row), font, cellSize, column.width - 8));
    const height = Math.max(...lines.map((cell) => cell.length), 1) * cellLeading + 8;
    ensure(height);
    if (index % 2 === 1) {
      page.drawRectangle({
        x: MARGIN,
        y: y - height,
        width: PAGE_WIDTH - MARGIN * 2,
        height,
        color: STRIPE,
      });
    }
    page.drawRectangle({
      x: MARGIN,
      y: y - height,
      width: PAGE_WIDTH - MARGIN * 2,
      height,
      borderColor: LINE,
      borderWidth: 0.4,
    });
    let x = MARGIN;
    lines.forEach((cell, cellIndex) => {
      cell.forEach((line, lineIndex) => {
        if (!line) return;
        page.drawText(line, {
          x: x + 4,
          y: y - 5 - cellSize - lineIndex * cellLeading,
          size: cellSize,
          font,
          color: INK,
        });
      });
      x += cols[cellIndex].width;
    });
    y -= height;
  };

  rows.forEach(paintRow);

  return doc.save();
}

export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
