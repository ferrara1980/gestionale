"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { IconMoon, IconSun } from "@/components/ui/icons";
import { authErrorMessage } from "@/lib/auth-message";
import { useAuth } from "@/components/providers/AuthProvider";

const FEATURES = [
  "Stato di ogni spedizione a colpo d'occhio",
  "Esportazione PDF della scheda e 3D Cargo",
  "Funziona anche offline, con coda di sincronizzazione",
];

function AuthShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const light = theme === "light";
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="surface grid w-full max-w-5xl overflow-hidden rounded-3xl lg:grid-cols-[1.1fr_1fr]">
        <aside className="hero flex flex-col justify-between gap-10 rounded-none border-0 p-8 sm:p-10">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/logo-salbini.png" alt="Salbini" className="h-9 w-auto" />
              <div className="border-l border-slate-700 pl-3">
                <p className="font-display text-base font-semibold text-white">Gestionale Deposito</p>
                <p className="text-xs text-slate-400">Registro spedizioni</p>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-pressed={light}
              aria-label={light ? "Attiva il tema scuro" : "Attiva il tema chiaro"}
            >
              {light ? <IconMoon className="h-4 w-4" /> : <IconSun className="h-4 w-4" />}
            </button>
          </div>
          <div>
            <span className="eyebrow">Area riservata</span>
            <p className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Il deposito, <span className="text-gradient">sotto controllo</span>
            </p>
            <p className="mt-3 max-w-md text-base text-slate-300">
              Carichi, clienti, corrieri e allegati in un unico registro condiviso.
            </p>
          </div>
          <ul className="hidden space-y-3 text-sm text-slate-300 sm:block">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-center gap-3">
                <span className="eyebrow h-7 w-7 justify-center p-0 tracking-normal" aria-hidden="true">
                  ✓
                </span>
                {feature}
              </li>
            ))}
          </ul>
        </aside>
        <section className="flex flex-col justify-center p-8 sm:p-10">{children}</section>
      </div>
    </div>
  );
}

export function AccessNotice({ title, children }: { title: string; children: string }) {
  return (
    <AuthShell>
      <h1 className="font-display text-2xl font-semibold text-white">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">{children}</p>
    </AuthShell>
  );
}

export function AuthScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!email.trim() || !email.includes("@")) {
      setError("Inserisci un'email valida.");
      return;
    }
    if (password.length < 7) {
      setError("La password deve avere almeno 7 caratteri.");
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold tracking-tight text-white">Accedi</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        Gli account li crea chi gestisce il registro.
      </p>
      <form className="mt-5 space-y-4" onSubmit={(event) => void onSubmit(event)} noValidate>
        <Field label="Email" htmlFor="auth-email" required>
          <input
            id="auth-email"
            type="email"
            autoComplete="username"
            className={inputClass(Boolean(error))}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field label="Password" htmlFor="auth-password" required hint="Almeno 7 caratteri.">
          <input
            id="auth-password"
            type="password"
            autoComplete="current-password"
            className={inputClass(Boolean(error))}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={7}
          />
        </Field>
        {error ? (
          <p className="rounded-xl border border-rose-400/40 bg-rose-950/70 px-3 py-2 text-sm text-rose-100" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? "Attendere…" : "Entra"}
        </Button>
      </form>
    </AuthShell>
  );
}
