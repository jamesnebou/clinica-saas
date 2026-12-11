"use server";

import { redirect } from "next/navigation";
import { requireInternalAdmin } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { validateAnnouncement } from "@/lib/announcements/validation.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createSystemAnnouncementAction(formData) {
  const user = await requireInternalAdmin();
  const parsed = validateAnnouncement({ title: formData.get("title"), body: formData.get("body") });
  if (!parsed.ok) redirect("/dashboard-admin/comunicados?erro=conteudo");

  const { error } = await supabaseAdmin.from("system_announcements").insert({
    title: parsed.title,
    body: parsed.body,
    created_by: user.id,
  });
  if (error) {
    console.error("system_announcement_create_failed", { code: error.code });
    redirect("/dashboard-admin/comunicados?erro=salvar");
  }
  redirect("/dashboard-admin/comunicados?ok=rascunho");
}

export async function publishSystemAnnouncementAction(formData) {
  await requireInternalAdmin();
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) redirect("/dashboard-admin/comunicados?erro=invalido");

  const { data, error } = await supabaseAdmin.from("system_announcements")
    .update({ published_at: new Date().toISOString() })
    .eq("id", id)
    .is("published_at", null)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) redirect("/dashboard-admin/comunicados?erro=publicar");
  redirect("/dashboard-admin/comunicados?ok=publicado");
}

export async function archiveSystemAnnouncementAction(formData) {
  await requireInternalAdmin();
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) redirect("/dashboard-admin/comunicados?erro=invalido");

  const { data, error } = await supabaseAdmin.from("system_announcements")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .not("published_at", "is", null)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) redirect("/dashboard-admin/comunicados?erro=encerrar");
  redirect("/dashboard-admin/comunicados?ok=encerrado");
}
