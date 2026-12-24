import { supabaseAdmin } from "@/lib/supabase/admin";
import { hasActiveClinicMembership, pendingAnnouncements } from "./validation.mjs";

export async function getPendingSystemAnnouncements(context) {
  if (!hasActiveClinicMembership(context)) return [];

  const { data: announcements, error } = await supabaseAdmin
    .from("system_announcements")
    .select("id, title, body, published_at, kind, image_url, expires_at")
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .is("archived_at", null)
    .order("published_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("system_announcements_load_failed", { code: error.code });
    return [];
  }
  if (!announcements?.length) return [];

  const { data: reads, error: readsError } = await supabaseAdmin
    .from("system_announcement_reads")
    .select("announcement_id")
    .eq("user_id", context.user.id)
    .eq("clinica_id", context.activeClinic.id)
    .in("announcement_id", announcements.map((item) => item.id));

  if (readsError) {
    console.error("system_announcement_reads_load_failed", { code: readsError.code });
    return [];
  }
  return pendingAnnouncements(announcements, reads || []);
}
