import os from "os";
import path from "path";

/**
 * Su Vercel il disco del progetto non resta. In quel caso registro e allegati
 * finiscono nella cartella temporanea e non sopravvivono al riavvio.
 */
let volatile = Boolean(process.env.VERCEL);

export function isVolatileStore(): boolean {
  return volatile;
}

export function markStoreVolatile(): void {
  volatile = true;
}

export function registryPath(): string {
  return volatile
    ? path.join(os.tmpdir(), "gcm-registro.json")
    : path.join(process.cwd(), "data", "registro.json");
}

export function attachmentsDir(): string {
  return volatile
    ? path.join(os.tmpdir(), "gcm-allegati")
    : path.join(process.cwd(), "data", "allegati");
}
