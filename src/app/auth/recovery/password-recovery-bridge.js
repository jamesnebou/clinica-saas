"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AccessShell } from "@/components/access/access-shell";
import { isAdminSessionPath } from "@/lib/supabase/admin-session.mjs";
import { createClient } from "@/lib/supabase/client";

export function PasswordRecoveryBridge({ next, errorPath }) {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function completeRecovery() {
      try {
        const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const accessToken = fragment.get("access_token");
        const refreshToken = fragment.get("refresh_token");
        const isRecoveryLink = fragment.get("type") === "recovery" && accessToken && refreshToken;

        if (!isRecoveryLink) {
          router.replace(errorPath);
          return;
        }

        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
        const supabase = createClient({ admin: isAdminSessionPath(next) });
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (!active) return;
        if (error || !data?.session?.user) {
          router.replace(errorPath);
          return;
        }

        router.replace(next);
        router.refresh();
      } catch {
        if (!active) return;
        router.replace(errorPath);
      }
    }

    completeRecovery();
    return () => {
      active = false;
    };
  }, [errorPath, next, router]);

  return (
    <AccessShell title="Só um" highlight="instante.">
      <h2>Conferindo o seu link</h2>
      <p role="status" className="mt-3 flex items-center gap-3 text-neutral-600"><LoaderCircle size={20} className="shrink-0 animate-spin" aria-hidden="true" />A tela da senha nova abre sozinha.</p>
    </AccessShell>
  );
}
