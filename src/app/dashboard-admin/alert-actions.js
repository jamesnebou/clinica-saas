"use server";

import { revalidatePath } from "next/cache";
import { requireInternalAdmin } from "@/lib/auth/session";
import { ALERTS_CONFIG_KEY, sendTestAlert } from "@/lib/admin/lead-lifecycle";
import { hasPushDevice, removePushDevice, savePushDevice } from "@/lib/admin/push";
import { supabaseAdmin } from "@/lib/supabase/admin";

async function attempt(run) {
  try { return await run(); } catch (error) {
    console.error("lead_alert_settings_failed", { code: error?.code || "unknown" });
    return { ok: false, message: "Não deu certo agora. Tente de novo." };
  }
}

export async function savePushAction(subscription) {
  const user = await requireInternalAdmin();
  return attempt(async () => (await savePushDevice(subscription, user.email)) ? { ok: true } : { ok: false, message: "Este navegador não aceita avisos." });
}

export async function pushStatusAction(endpoint) {
  await requireInternalAdmin();
  return attempt(async () => ({ ok: await hasPushDevice(endpoint) }));
}

export async function removePushAction(endpoint) {
  await requireInternalAdmin();
  return attempt(async () => { await removePushDevice(endpoint); return { ok: true }; });
}

export async function saveAlertEmailAction(value) {
  await requireInternalAdmin();
  const email = String(value || "").trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) return { ok: false, message: "Confira o e-mail." };
  return attempt(async () => {
    const { error } = await supabaseAdmin.from("app_configuracoes").upsert({ chave: ALERTS_CONFIG_KEY, valor: { email }, updated_at: new Date().toISOString() }, { onConflict: "chave" });
    if (error) throw error;
    revalidatePath("/dashboard-admin/leads");
    return { ok: true, message: "E-mail salvo." };
  });
}

export async function testAlertAction() {
  await requireInternalAdmin();
  return attempt(sendTestAlert);
}
