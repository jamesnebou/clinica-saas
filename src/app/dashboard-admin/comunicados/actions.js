"use server";

import { redirect } from "next/navigation";
import { requireInternalAdmin } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isAnnouncementImage, validateAnnouncement, validatePopup } from "@/lib/announcements/validation.mjs";
import { uploadAnnouncementImage } from "@/lib/supabase/storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createSystemAnnouncementAction(formData) {
  const user = await requireInternalAdmin();
  const popup = formData.get("kind") === "popup";
  const file = popup ? formData.get("image") : null;
  const hasImage = Boolean(file?.size);
  const input = { title: formData.get("title"), body: formData.get("body"), until: formData.get("until"), hasImage };
  const parsed = popup ? validatePopup(input) : validateAnnouncement(input);
  if (!parsed.ok) redirect("/dashboard-admin/comunicados?erro=conteudo");

  let imageUrl = null;
  if (hasImage) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isAnnouncementImage(file.type, bytes)) redirect("/dashboard-admin/comunicados?erro=imagem");
    imageUrl = await uploadAnnouncementImage({ bytes, type: file.type }).catch((error) => {
      console.error("system_announcement_image_failed", { code: error?.statusCode || "unknown" });
      return null;
    });
    if (!imageUrl) redirect("/dashboard-admin/comunicados?erro=imagem");
  }

  const { error } = await supabaseAdmin.from("system_announcements").insert({
    title: parsed.title,
    body: parsed.body,
    created_by: user.id,
    ...(popup ? { kind: "popup", image_url: imageUrl, expires_at: parsed.expiresAt } : {}),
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
