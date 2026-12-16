export interface TextPart {
  text: string;
  href?: string;
  /** I siti si aprono in una scheda nuova. Le email restano in mailto. */
  external?: boolean;
}

const TLDS = [
  "online",
  "store",
  "cloud",
  "shop",
  "site",
  "info",
  "tech",
  "biz",
  "app",
  "pro",
  "xyz",
  "com",
  "org",
  "net",
  "edu",
  "gov",
  "int",
  "it",
  "eu",
  "de",
  "fr",
  "es",
  "ch",
  "uk",
  "au",
  "nl",
  "be",
  "at",
  "us",
  "io",
  "co",
  "pt",
  "pl",
  "se",
  "no",
  "dk",
  "ie",
  "lu",
  "cz",
  "gr",
  "ro",
  "hu",
  "ca",
  "nz",
  "jp",
  "cn",
  "br",
  "mx",
  "tv",
  "me",
]
  .sort((left, right) => right.length - left.length)
  .join("|");

const PATTERN = new RegExp(
  [
    String.raw`[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}`,
    String.raw`https?:\/\/[^\s<>"']+`,
    String.raw`www\.[^\s<>"']+`,
    String.raw`\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:${TLDS})\b`,
  ].join("|"),
  "gi",
);

function splitTrail(raw: string): { core: string; trail: string } {
  let core = raw;
  let trail = "";
  while (core.length > 0) {
    const last = core.at(-1) ?? "";
    if (!/[.,;:!?)\]>'"»]/.test(last)) break;
    if (last === ")") {
      const open = core.split("(").length - 1;
      const close = core.split(")").length - 1;
      if (open >= close) break;
    }
    trail = last + trail;
    core = core.slice(0, -1);
  }
  return { core, trail };
}

function hrefFor(core: string): { href: string; external: boolean } | null {
  if (core.includes("@") && !/^https?:\/\//i.test(core)) {
    return { href: `mailto:${core}`, external: false };
  }
  const withScheme = /^https?:\/\//i.test(core) || /^www\./i.test(core) ? core : `https://${core}`;
  const url = /^www\./i.test(withScheme) ? `https://${withScheme}` : withScheme;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return { href: parsed.href, external: true };
  } catch {
    return null;
  }
}

/** Spezza il testo inserito in parti normali e in email o siti cliccabili. */
export function linkify(value: string): TextPart[] {
  const parts: TextPart[] = [];
  const expression = new RegExp(PATTERN.source, "gi");
  let cursor = 0;
  for (const match of value.matchAll(expression)) {
    const raw = match[0];
    const index = match.index ?? 0;
    const { core, trail } = splitTrail(raw);
    const link = core ? hrefFor(core) : null;
    if (!link) continue;
    if (index > cursor) parts.push({ text: value.slice(cursor, index) });
    parts.push({ text: core, href: link.href, external: link.external });
    if (trail) parts.push({ text: trail });
    cursor = index + raw.length;
  }
  if (cursor < value.length) parts.push({ text: value.slice(cursor) });
  if (parts.length === 0) parts.push({ text: value });
  return parts;
}
