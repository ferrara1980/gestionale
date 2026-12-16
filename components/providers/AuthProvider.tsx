"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/browser";
import { readSupabaseEnv, type SupabaseEnvProblem } from "@/lib/supabase/env";

type AuthStatus = "loading" | "anonymous" | "authenticated" | "unconfigured";

interface AuthApi {
  status: AuthStatus;
  configProblem: SupabaseEnvProblem | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [configProblem, setConfigProblem] = useState<SupabaseEnvProblem | null>(null);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const { env, problem } = readSupabaseEnv();
    if (!env) {
      setConfigProblem(problem);
      setStatus("unconfigured");
      setUser(null);
      return;
    }
    const supabase = getSupabase();
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setUser(data.session?.user ?? null);
      setStatus(data.session ? "authenticated" : "anonymous");
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setStatus(session ? "authenticated" : "anonymous");
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await getSupabase().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await getSupabase().auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo<AuthApi>(
    () => ({ status, configProblem, user, signIn, signOut }),
    [status, configProblem, user, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve essere usato dentro AuthProvider");
  return context;
}
