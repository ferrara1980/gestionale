import {
  isOdooArticleLine,
  type OdooArticleDraft,
  type OdooCustomerDraft,
  type OdooCustomerHit,
  type OdooOrderDraft,
  type OdooOrderHit,
} from "@/lib/odoo-import";

/**
 * Client JSON-RPC di Odoo 18. Vive solo sul server.
 * L'autenticazione usa la chiave API (ODOO_API_KEY), mai la password dell'utente.
 */

export class OdooError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly auth = false,
  ) {
    super(message);
    this.name = "OdooError";
  }
}

interface OdooConfig {
  url: string;
  db: string;
  login: string;
  key: string;
}

interface PartnerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  mobile: string;
  street: string;
  street2: string;
  zip: string;
  city: string;
  state: string;
  country: string;
  commercialId: number | null;
}

const PARTNER_FIELDS = [
  "name",
  "email",
  "phone",
  "mobile",
  "street",
  "street2",
  "zip",
  "city",
  "state_id",
  "country_id",
  "commercial_partner_id",
] as const;

const STATE_LABEL: Record<string, string> = {
  draft: "Bozza",
  sent: "Inviato",
  sale: "Confermato",
  done: "Completato",
};

let cachedUid: number | null = null;

function config(): OdooConfig | null {
  const url = (process.env.ODOO_URL ?? "").trim().replace(/\/+$/, "");
  const db = (process.env.ODOO_DB ?? "").trim();
  const login = (process.env.ODOO_LOGIN ?? "").trim();
  const key = (process.env.ODOO_API_KEY ?? "").trim();
  if (!url.startsWith("https://") || url.includes(" ") || !db || !login || !key) return null;
  return { url, db, login, key };
}

function clean(value: unknown, max = 300): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function many2oneId(value: unknown): number | null {
  if (!Array.isArray(value) || typeof value[0] !== "number" || !Number.isInteger(value[0]) || value[0] <= 0) {
    return null;
  }
  return value[0];
}

function many2oneName(value: unknown): string {
  if (!Array.isArray(value) || typeof value[1] !== "string") return "";
  return clean(value[1], 120);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function positiveId(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 2_000_000_000) return null;
  return value;
}

function ilikeTerm(query: string): string {
  return query.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function italianDate(value: unknown): string {
  const text = clean(value, 32);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return "";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function mapUnit(value: unknown): string {
  const key = clean(value, 40)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\./g, "");
  if (!key || /^(units?|unita|pezzi|pz|pcs|pc|nr|n)$/.test(key)) return "pz";
  if (/^(kg|kilogrammi|kilograms?)$/.test(key)) return "kg";
  if (/^(g|gr|grammi|grams?)$/.test(key)) return "g";
  if (/^(l|lt|litri|liters?|litres?)$/.test(key)) return "l";
  if (/^(m2|mq|m²)$/.test(key)) return "m²";
  if (/^(m3|mc|m³)$/.test(key)) return "m³";
  if (/^(m|mt|metri|meters?)$/.test(key)) return "m";
  if (/^(ct|cartoni|cartone)$/.test(key)) return "ct";
  if (/^(scatole|scatola)$/.test(key)) return "scatole";
  if (/^(colli|collo)$/.test(key)) return "colli";
  if (/^(pallet|bancali|bancale)$/.test(key)) return "pallet";
  if (/^(rotoli|rotolo)$/.test(key)) return "rotoli";
  return "pz";
}

function quantityOf(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 1_000_000) return null;
  return Math.round(value * 1000) / 1000;
}

function weightOf(unitWeight: unknown, quantity: number): number | null {
  if (typeof unitWeight !== "number" || !Number.isFinite(unitWeight) || unitWeight <= 0) return null;
  const total = Math.round(unitWeight * quantity * 1000) / 1000;
  if (total <= 0 || total > 1_000_000) return null;
  return total;
}

function formatAddress(partner: PartnerRow): string {
  const lines: string[] = [];
  if (partner.street) lines.push(partner.street);
  if (partner.street2) lines.push(partner.street2);
  const locality = [partner.zip, partner.city].filter(Boolean).join(" ");
  const place = [locality, partner.state].filter(Boolean).join(" ");
  if (place) lines.push(place);
  if (partner.country && !/^(italy|italia)$/i.test(partner.country)) lines.push(partner.country);
  return lines.join("\n").slice(0, 500);
}

function phoneOf(...values: string[]): string {
  for (const value of values) {
    const text = clean(value, 40);
    if (text.replace(/\D/g, "").length >= 6) return text;
  }
  return "";
}

function emailOf(...values: string[]): string {
  for (const value of values) {
    const text = clean(value, 120);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return text;
  }
  return "";
}

function partnerFromRow(row: Record<string, unknown>): PartnerRow | null {
  const id = positiveId(row.id);
  const name = clean(row.name, 180);
  if (!id || !name) return null;
  return {
    id,
    name,
    email: clean(row.email, 120),
    phone: clean(row.phone, 40),
    mobile: clean(row.mobile, 40),
    street: clean(row.street, 180),
    street2: clean(row.street2, 180),
    zip: clean(row.zip, 20),
    city: clean(row.city, 80),
    state: many2oneName(row.state_id),
    country: many2oneName(row.country_id),
    commercialId: many2oneId(row.commercial_partner_id),
  };
}

async function rpc(odoo: OdooConfig, service: string, method: string, args: unknown[]): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${odoo.url}/jsonrpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "call",
        params: { service, method, args },
        id: 1,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new OdooError("Odoo non risponde. Riprova.", 502);
  }
  if (!response.ok) throw new OdooError("Odoo non risponde. Riprova.", 502);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) throw new OdooError("Odoo non risponde. Riprova.", 502);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new OdooError("Odoo non risponde. Riprova.", 502);
  }
  const record = asRecord(body);
  if (!record) throw new OdooError("Odoo non risponde. Riprova.", 502);
  if (record.error) {
    const error = asRecord(record.error);
    const data = error ? asRecord(error.data) : null;
    const name = data && typeof data.name === "string" ? data.name : "";
    const auth = /AccessDenied|AccessError|SessionExpired/i.test(name);
    throw new OdooError(auth ? "Accesso a Odoo non riuscito." : "Odoo non risponde. Riprova.", 502, auth);
  }
  return record.result;
}

async function uidOf(odoo: OdooConfig): Promise<number> {
  if (cachedUid) return cachedUid;
  const result = await rpc(odoo, "common", "authenticate", [odoo.db, odoo.login, odoo.key, {}]);
  if (typeof result !== "number" || !Number.isInteger(result) || result <= 0) {
    cachedUid = null;
    throw new OdooError("Accesso a Odoo non riuscito.", 502, true);
  }
  cachedUid = result;
  return result;
}

async function execute(
  odoo: OdooConfig,
  model: string,
  method: string,
  args: unknown[],
  kwargs: Record<string, unknown> = {},
  retry = true,
): Promise<unknown> {
  const uid = await uidOf(odoo);
  try {
    return await rpc(odoo, "object", "execute_kw", [odoo.db, uid, odoo.key, model, method, args, kwargs]);
  } catch (error) {
    if (retry && error instanceof OdooError && error.auth) {
      cachedUid = null;
      return execute(odoo, model, method, args, kwargs, false);
    }
    throw error;
  }
}

function requireConfig(): OdooConfig {
  const odoo = config();
  if (!odoo) throw new OdooError("Odoo non è configurato.", 503);
  return odoo;
}

async function readPartners(odoo: OdooConfig, ids: number[]): Promise<Map<number, PartnerRow>> {
  const unique = [...new Set(ids.filter((id) => id > 0))];
  const found = new Map<number, PartnerRow>();
  if (unique.length === 0) return found;
  const result = await execute(odoo, "res.partner", "read", [unique], { fields: [...PARTNER_FIELDS] });
  if (!Array.isArray(result)) return found;
  for (const item of result) {
    const row = asRecord(item);
    if (!row) continue;
    const partner = partnerFromRow(row);
    if (partner) found.set(partner.id, partner);
  }
  return found;
}

export async function searchOdooCustomers(query: string): Promise<OdooCustomerHit[]> {
  const odoo = requireConfig();
  const term = ilikeTerm(query);
  const result = await execute(
    odoo,
    "res.partner",
    "search_read",
    [
      [
        ["customer_rank", ">", 0],
        "|",
        ["name", "ilike", term],
        ["email", "ilike", term],
      ],
    ],
    {
      fields: ["name", "email", "city"],
      limit: 12,
      order: "name asc",
    },
  );
  if (!Array.isArray(result)) return [];
  const hits: OdooCustomerHit[] = [];
  for (const item of result) {
    const row = asRecord(item);
    if (!row) continue;
    const id = positiveId(row.id);
    const name = clean(row.name, 180);
    if (!id || !name) continue;
    hits.push({
      id,
      name,
      city: clean(row.city, 80),
      email: emailOf(clean(row.email, 120)),
    });
  }
  return hits;
}

export async function listOdooOrders(partnerId: number): Promise<OdooOrderHit[]> {
  const odoo = requireConfig();
  const partners = await readPartners(odoo, [partnerId]);
  const partner = partners.get(partnerId);
  if (!partner) return [];
  const root = partner.commercialId ?? partnerId;
  const result = await execute(
    odoo,
    "sale.order",
    "search_read",
    [
      [
        ["partner_id", "child_of", root],
        ["state", "!=", "cancel"],
      ],
    ],
    {
      fields: ["name", "date_order", "state", "client_order_ref"],
      limit: 15,
      order: "date_order desc",
    },
  );
  if (!Array.isArray(result)) return [];
  const orders: OdooOrderHit[] = [];
  for (const item of result) {
    const row = asRecord(item);
    if (!row) continue;
    const id = positiveId(row.id);
    const name = clean(row.name, 40);
    const state = clean(row.state, 20);
    if (!id || !name || state === "cancel") continue;
    orders.push({
      id,
      name,
      date: italianDate(row.date_order),
      state: STATE_LABEL[state] ?? "Altro",
      reference: clean(row.client_order_ref, 80),
    });
  }
  return orders;
}

function customerDraft(partner: PartnerRow, commercial: PartnerRow, shipping: PartnerRow, notes: string): OdooCustomerDraft {
  const seat = commercial.id === partner.id ? partner : commercial;
  return {
    name: seat.name || partner.name,
    customerAddress: formatAddress(seat),
    address: formatAddress(shipping),
    phone: phoneOf(partner.phone, partner.mobile, seat.phone, seat.mobile, shipping.phone, shipping.mobile),
    email: emailOf(partner.email, seat.email),
    notes,
  };
}

function lineDescription(name: string, code: string): string {
  if (!code) return name;
  if (name.toLowerCase().startsWith(code.toLowerCase())) return name;
  return `${code} ${name}`.trim().slice(0, 300);
}

export async function readOdooOrder(orderId: number): Promise<OdooOrderDraft> {
  const odoo = requireConfig();
  const orders = await execute(
    odoo,
    "sale.order",
    "read",
    [[orderId]],
    {
      fields: ["name", "partner_id", "partner_shipping_id", "date_order", "state", "client_order_ref", "order_line"],
    },
  );
  const order = Array.isArray(orders) ? asRecord(orders[0]) : null;
  if (!order) throw new OdooError("Ordine non trovato.", 404);
  const state = clean(order.state, 20);
  if (state === "cancel") throw new OdooError("Questo ordine è annullato.", 404);
  const orderName = clean(order.name, 40);
  if (!orderName) throw new OdooError("Ordine non trovato.", 404);

  const partnerId = many2oneId(order.partner_id);
  const shippingId = many2oneId(order.partner_shipping_id) ?? partnerId;
  if (!partnerId) throw new OdooError("Ordine non trovato.", 404);

  let partners = await readPartners(odoo, [partnerId, shippingId ?? partnerId]);
  const partner = partners.get(partnerId);
  if (!partner) throw new OdooError("Ordine non trovato.", 404);
  const extra = [partner.commercialId, partners.get(shippingId ?? partnerId)?.commercialId].filter(
    (id): id is number => typeof id === "number" && !partners.has(id),
  );
  if (extra.length > 0) {
    const more = await readPartners(odoo, extra);
    partners = new Map([...partners, ...more]);
  }
  const commercial = (partner.commercialId && partners.get(partner.commercialId)) || partner;
  const shipping = (shippingId && partners.get(shippingId)) || partner;

  const noteLines = [`Ordine Odoo ${orderName}`];
  const date = italianDate(order.date_order);
  if (date) noteLines[0] = `Ordine Odoo ${orderName} del ${date}`;
  const reference = clean(order.client_order_ref, 80);
  if (reference) noteLines.push(`Rif. cliente ${reference}`);

  const lineIds = Array.isArray(order.order_line)
    ? order.order_line.filter((id): id is number => positiveId(id) != null).slice(0, 200)
    : [];
  const articoli: OdooArticleDraft[] = [];
  if (lineIds.length > 0) {
    const lineRows = await execute(
      odoo,
      "sale.order.line",
      "read",
      [lineIds],
      { fields: ["name", "product_id", "product_uom_qty", "product_uom", "display_type"] },
    );
    const lines = Array.isArray(lineRows) ? lineRows : [];
    const productIds: number[] = [];
    for (const item of lines) {
      const row = asRecord(item);
      if (!row || (typeof row.display_type === "string" && row.display_type.trim())) continue;
      const productId = many2oneId(row.product_id);
      if (productId) productIds.push(productId);
    }
    const products = new Map<number, { code: string; weight: number | null }>();
    if (productIds.length > 0) {
      try {
        const productRows = await execute(
          odoo,
          "product.product",
          "read",
          [[...new Set(productIds)]],
          { fields: ["default_code", "weight"] },
        );
        if (Array.isArray(productRows)) {
          for (const item of productRows) {
            const row = asRecord(item);
            const id = row ? positiveId(row.id) : null;
            if (!row || !id) continue;
            const weight = typeof row.weight === "number" && row.weight > 0 ? row.weight : null;
            products.set(id, { code: clean(row.default_code, 40), weight });
          }
        }
      } catch (error) {
        if (!(error instanceof OdooError)) throw error;
      }
    }
    for (const item of lines) {
      const row = asRecord(item);
      if (!row || (typeof row.display_type === "string" && row.display_type.trim())) continue;
      const quantity = quantityOf(row.product_uom_qty);
      const description = clean(row.name, 300);
      const productName = many2oneName(row.product_id);
      if (!quantity || !isOdooArticleLine(description, quantity, productName)) continue;
      const product = products.get(many2oneId(row.product_id) ?? -1);
      articoli.push({
        description: lineDescription(description, product?.code ?? ""),
        quantity,
        unit: mapUnit(many2oneName(row.product_uom)),
        weightKg: weightOf(product?.weight ?? null, quantity),
      });
    }
  }

  return {
    orderName,
    cliente: customerDraft(partner, commercial, shipping, noteLines.join("\n")),
    articoli,
  };
}
