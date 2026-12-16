import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import { parseOrderRows, rowsFromTextItems, type OrderLine, type PdfTextItem } from "@/lib/order-lines";

const MAX_PAGES = 25;
const MAX_LINES = 200;

export interface OrderReadResult {
  lines: OrderLine[];
  truncated: boolean;
}

export class OrderPdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderPdfError";
  }
}

function ensureWorker() {
  if (GlobalWorkerOptions.workerSrc) return;
  GlobalWorkerOptions.workerSrc = pathToFileURL(
    join(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ).href;
}

/** Estrae prodotti e quantità dal testo di un PDF d'ordine. Le scansioni senza testo restano vuote. */
export async function readOrderPdf(data: Uint8Array): Promise<OrderReadResult> {
  ensureWorker();
  let doc;
  try {
    doc = await getDocument({
      data,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: true,
      verbosity: 0,
    }).promise;
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "PasswordException") {
      throw new OrderPdfError("Il PDF è protetto da password. Carica una copia senza protezione.");
    }
    if (name === "InvalidPDFException") {
      throw new OrderPdfError("Questo file non è un PDF leggibile.");
    }
    throw new OrderPdfError("Non riesco a leggere questo PDF.");
  }

  try {
    const pageCount = Math.min(doc.numPages, MAX_PAGES);
    const items: PdfTextItem[] = [];
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if (!("str" in item) || typeof item.str !== "string" || !item.str.trim()) continue;
        const transform = item.transform;
        items.push({
          str: item.str,
          x: transform[4] ?? 0,
          y: (transform[5] ?? 0) - (pageNumber - 1) * 20000,
          width: item.width,
        });
      }
    }
    const lines = parseOrderRows(rowsFromTextItems(items));
    const truncated = doc.numPages > MAX_PAGES || lines.length > MAX_LINES;
    return { lines: lines.slice(0, MAX_LINES), truncated };
  } catch {
    throw new OrderPdfError("Non riesco a leggere questo PDF.");
  } finally {
    await doc.destroy();
  }
}
