"use client";

import type { ReactNode } from "react";
import { AccessNotice, AuthScreen } from "@/components/auth/AuthScreen";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { StorageBanner } from "@/components/layout/StorageBanner";
import { AuthProvider, useAuth } from "@/components/providers/AuthProvider";
import { InfoProvider } from "@/components/providers/InfoProvider";
import { ShipmentsProvider } from "@/components/providers/ShipmentsProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/ui/ToastProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AuthGate>{children}</AuthGate>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();

  if (auth.status === "loading") {
    return (
      <AccessNotice title="Verifica dell'accesso">
        Controllo della sessione in corso. Le spedizioni restano nascoste finché l'accesso non è confermato.
      </AccessNotice>
    );
  }

  if (auth.status === "unconfigured") {
    return (
      <AccessNotice title="Configurazione Supabase mancante">
        {auth.configProblem === "service_role"
          ? "Nel browser va solo la anon key. La service role non è accettata e non protegge i dati al posto delle policy."
          : "Imposta NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY. Senza queste variabili il registro non viene mostrato."}
      </AccessNotice>
    );
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return <AuthScreen />;
  }

  return (
    <ShipmentsProvider userId={auth.user.id}>
      <InfoProvider>
        <Header />
        <StorageBanner />
        <main id="contenuto" className="rise-in">{children}</main>
        <Footer />
      </InfoProvider>
    </ShipmentsProvider>
  );
}
