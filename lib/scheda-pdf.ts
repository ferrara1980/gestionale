import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { wrapText } from "@/lib/cargo-pdf";
import type { Customer, Pallet, Shipment } from "@/lib/types";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const FOOTER = 28;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
/** Altezza del marchio in punti. La larghezza segue il file public/logo-salbini.png. */
const LOGO_HEIGHT = 28;
const LOGO_TOP = 36;
const LOGO_GAP = 16;

const INK = rgb(0.09, 0.11, 0.16);
const MUTED = rgb(0.35, 0.4, 0.48);
const LINE = rgb(0.8, 0.84, 0.88);

export function schedaPdfFilename(projectName: string): string {
  const slug = projectName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `scheda-${slug || "spedizione"}.pdf`;
}

function destinationOf(customer: Customer): string {
  return customer.address.trim() || (customer.customerAddress ?? "").trim() || "Non indicato";
}

/** Stesse misure della scheda a video: h dopo l'altezza, kg dopo il peso. */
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

function palletLines(customer: Customer): string[] {
  return (customer.pallets ?? []).map(palletMeasure).filter((line) => line.length > 0);
}

async function loadSalbiniLogo(): Promise<Uint8Array> {
  const response = await fetch("/logo-salbini.png");
  if (!response.ok) throw new Error("Logo Salbini non disponibile.");
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * PDF con i soli clienti della scheda e il logo Salbini in alto a sinistra.
 * Niente note generali né allegati.
 */
export async function buildSchedaPdf(shipment: Shipment): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(await loadSalbiniLogo());
  const logoWidth = (logo.width / logo.height) * LOGO_HEIGHT;
  const contentTop = PAGE_HEIGHT - LOGO_TOP - LOGO_HEIGHT - LOGO_GAP;
  const project = shipment.projectName.trim() || "Spedizione";
  doc.setTitle(`Scheda - ${project}`);
  doc.setAuthor("Gestionale Deposito");

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const drawLogo = () => {
    page.drawImage(logo, {
      x: MARGIN,
      y: PAGE_HEIGHT - LOGO_TOP - LOGO_HEIGHT,
      width: logoWidth,
      height: LOGO_HEIGHT,
    });
  };
  drawLogo();
  let y = contentTop;

  const ensure = (height: number) => {
    if (y - height >= MARGIN + FOOTER) return;
    if (y < contentTop - 1) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      drawLogo();
      y = contentTop;
    }
  };

  const draw = (text: string, used: PDFFont, size: number, color: ReturnType<typeof rgb>, leading: number) => {
    ensure(leading);
    if (text) {
      page.drawText(text, { x: MARGIN, y: y - size, size, font: used, color });
    }
    y -= leading;
  };

  const paragraph = (value: string, used: PDFFont, size: number, color: ReturnType<typeof rgb>, leading: number) => {
    for (const line of wrapText(value, used, size, CONTENT_WIDTH)) {
      draw(line, used, size, color, leading);
    }
  };

  const gap = (amount: number) => {
    y -= amount;
  };

  const field = (label: string, value: string) => {
    paragraph(label, bold, 9, MUTED, 12);
    paragraph(value.trim() || "Non indicato", font, 11, INK, 14);
    gap(8);
  };

  const rule = () => {
    ensure(12);
    page.drawLine({
      start: { x: MARGIN, y: y - 2 },
      end: { x: PAGE_WIDTH - MARGIN, y: y - 2 },
      thickness: 0.6,
      color: LINE,
    });
    y -= 14;
  };

  if (shipment.customers.length === 0) {
    paragraph("Nessun cliente in questa spedizione.", font, 11, MUTED, 14);
  }

  shipment.customers.forEach((customer, index) => {
    if (index > 0) rule();
    paragraph(`Destinatario ${index + 1}`, bold, 9, MUTED, 12);
    paragraph(customer.name.trim() || `Cliente ${index + 1}`, bold, 14, INK, 18);
    gap(4);
    field("Indirizzo del cliente", (customer.customerAddress ?? "").trim() || "Non indicato");
    field("Indirizzo di destinazione della merce", destinationOf(customer));
    const pallets = palletLines(customer);
    if (pallets.length > 0) {
      paragraph("Pedane", bold, 9, MUTED, 12);
      for (const line of pallets) draw(line, font, 11, INK, 14);
      gap(8);
    }
    field("Telefono", customer.phone.trim() || "Non indicato");
    field("Email", customer.email.trim() || "Non indicato");
    if (customer.notes.trim()) field("Note", customer.notes.trim());
  });

  const pages = doc.getPages();
  pages.forEach((item, index) => {
    const label = `${index + 1} / ${pages.length}`;
    const width = font.widthOfTextAtSize(label, 8);
    item.drawText(label, {
      x: PAGE_WIDTH - MARGIN - width,
      y: 18,
      size: 8,
      font,
      color: MUTED,
    });
  });

  return doc.save();
}
