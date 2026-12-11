"use server";

import { revalidatePath } from "next/cache";
import { requireClinic } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hasActiveClinicMembership } from "@/lib/announcements/validation.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function confirmSystemAnnouncementAction(announcementId) {
  const context = await requireClinic();
  if (!hasActiveClinicMembership(context) || !UUID.test(String(announcementId))) {
    return { ok: false };
  }

  const { data: announcement, error: lookupError } = await supabaseAdmin
    .from("system_announcements")
    .select("id")
    .eq("id", announcementId)
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .is("archived_at", null)
    .maybeSingle();
  if (lookupError || !announcement) return { ok: false };

  const { error } = await supabaseAdmin.from("system_announcement_reads").upsert({
    announcement_id: announcement.id,
    user_id: context.user.id,
    clinica_id: context.activeClinic.id,
  }, { onConflict: "announcement_id,user_id,clinica_id", ignoreDuplicates: true });
  if (error) {
    console.error("system_announcement_confirm_failed", { code: error.code });
    return { ok: false };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
