/** Errore di rete, distinto da un rifiuto di autenticazione o di validazione. */
export class NetworkError extends Error {
  constructor() {
    super("Rete non disponibile.");
    this.name = "NetworkError";
  }
}

export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const message = errorText(error).toLowerCase();
  return (
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("load failed") ||
    message.includes("fetch failed") ||
    message.includes("network is unreachable") ||
    message.includes("offline") ||
    message.includes("timeout") ||
    message.includes("econn") ||
    message.includes("enotfound")
  );
}
