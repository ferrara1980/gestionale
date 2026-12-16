/** Accetta solo http e https. Un link senza protocollo viene completato con https. */
export function driveHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname || url.hostname.includes("%") || (!url.hostname.includes(".") && url.hostname !== "localhost")) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}
