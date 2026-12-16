import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readSupabaseEnv } from "@/lib/supabase/env";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const { env } = readSupabaseEnv();
  if (!env) throw new Error("Supabase non configurato.");
  client = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

export async function requireUserId(): Promise<string> {
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session?.user.id) throw new Error("Accesso richiesto.");
  return data.session.user.id;
}

export async function accessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}
