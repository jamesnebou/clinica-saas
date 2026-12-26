import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { ADMIN_SESSION_OPTIONS } from "./admin-session.mjs";

export async function createClient({ admin = false } = {}) {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Variaveis publicas do Supabase nao configuradas.");
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    ...(admin ? ADMIN_SESSION_OPTIONS : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot set cookies. Middleware/routes can.
        }
      },
    },
  });
}
