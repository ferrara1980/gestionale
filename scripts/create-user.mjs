import { readFileSync } from "node:fs";
import { stdin, stdout } from "node:process";
import { createClient } from "@supabase/supabase-js";

function loadLocalEnv() {
  let text = "";
  try {
    text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (process.env[key]) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function jwtRole(token) {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const payload = JSON.parse(json);
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

function readPassword() {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error("tty"));
      return;
    }
    stdout.write("Password: ");
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let password = "";
    const onData = (char) => {
      if (char === "\n" || char === "\r" || char === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(password);
        return;
      }
      if (char === "\u0003") {
        stdin.setRawMode(false);
        stdout.write("\n");
        process.exit(1);
      }
      if (char === "\u007f" || char === "\b") {
        password = password.slice(0, -1);
        return;
      }
      if (char >= " ") password += char;
    };
    stdin.on("data", onData);
  });
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

loadLocalEnv();

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email || email === "--help" || email === "-h") {
  fail("Uso: npm run utente -- nome@email.it\nPoi scrivi la password. Non compare a schermo.");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Email non valida.");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
if (!/^https:\/\/.+/i.test(url)) {
  fail("Manca NEXT_PUBLIC_SUPABASE_URL in .env.local.");
}
if (!serviceKey) {
  fail(
    "Manca SUPABASE_SERVICE_ROLE_KEY in .env.local.\n" +
      "La trovi in Supabase → Project Settings → API → service_role.\n" +
      "Resta solo su questo computer: non va nel sito e non va su Vercel.",
  );
}
if (jwtRole(serviceKey) !== "service_role") {
  fail("SUPABASE_SERVICE_ROLE_KEY non è la chiave service_role. Controlla di aver copiato quella giusta.");
}

const password = process.argv[3] ?? (await readPassword().catch(() => ""));
if (password.length < 7) fail("La password deve avere almeno 7 caratteri.");

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});

if (error) {
  const message = error.message.toLowerCase();
  if (message.includes("already") || message.includes("registered") || message.includes("exists")) {
    fail("Esiste già un utente con questa email.");
  }
  fail(`Creazione non riuscita. ${error.message}`);
}

console.log(`Utente creato: ${data.user?.email ?? email}`);
if (data.user?.id) console.log(`id: ${data.user.id}`);
