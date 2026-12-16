export type SupabaseEnvProblem = "missing" | "service_role";

export interface SupabaseEnv {
  url: string;
  anonKey: string;
}

function jwtRole(token: string): string | null {
  const part = token.split(".")[1];
  if (!part || typeof atob !== "function") return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

/** Solo URL e anon key. La service role non viene mai accettata nel browser. */
export function readSupabaseEnv(): { env: SupabaseEnv | null; problem: SupabaseEnvProblem | null } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) return { env: null, problem: "missing" };
  if (!/^https:\/\/.+/i.test(url)) return { env: null, problem: "missing" };
  if (jwtRole(anonKey) === "service_role" || /service_role/i.test(anonKey)) {
    return { env: null, problem: "service_role" };
  }
  return { env: { url, anonKey }, problem: null };
}
