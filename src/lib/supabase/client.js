import { createBrowserClient } from "@supabase/ssr";
import { ADMIN_SESSION_OPTIONS } from "./admin-session.mjs";

export function createClient({ admin = false } = {}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Variaveis publicas do Supabase nao configuradas.");
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey, admin ? ADMIN_SESSION_OPTIONS : undefined);
}
