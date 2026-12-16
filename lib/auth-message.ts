import { errorText, isNetworkError } from "@/lib/network-error";

export function authErrorMessage(error: unknown): string {
  if (isNetworkError(error)) return "Rete non disponibile. Riprova quando la connessione torna.";
  const message = errorText(error).toLowerCase();
  if (message.includes("invalid login") || message.includes("invalid credentials")) {
    return "Email o password non corretti.";
  }
  if (message.includes("email not confirmed")) return "Conferma l'email prima di entrare.";
  if (message.includes("password")) return "La password non è accettata. Servono almeno 7 caratteri.";
  if (message.includes("rate limit") || message.includes("too many")) {
    return "Troppi tentativi. Attendi un momento e riprova.";
  }
  return "Accesso non riuscito. Controlla email e password.";
}

export function saveErrorMessage(error: unknown): string {
  const message = errorText(error);
  if (/relation|schema cache|could not find the table/i.test(message)) {
    return "Manca la tabella spedizioni su Supabase. Esegui lo schema SQL del progetto.";
  }
  if (/row-level security|permission denied|jwt|not authorized/i.test(message)) {
    return "Accesso negato. Entra con il tuo account e controlla le policy.";
  }
  if (isNetworkError(error)) return "Rete non disponibile. La modifica resta in coda su questo browser.";
  return message || "Salvataggio non riuscito.";
}
