import "server-only";

import { deliverPush } from "@/lib/admin/push";
import { bookingNotice, clinicPushKey, clinicPushPrefix, normalizeSubscription } from "@/lib/admin/push-core.mjs";
import { canAccessSection } from "@/lib/auth/permissions";
import { clinicTimeZone } from "@/lib/clinic/schedule";
import { isDemoClinic } from "@/lib/demo/demo-account";
import { supabaseAdmin } from "@/lib/supabase/admin";

const TABLE = "app_configuracoes";
const MAX_DEVICES = 30;

export async function saveClinicDevice({ clinicId, userId, subscription: input }) {
  const subscription = normalizeSubscription(input);
  if (!subscription) return false;
  const { error } = await supabaseAdmin.from(TABLE).upsert({ chave: clinicPushKey(clinicId, subscription.endpoint), valor: { subscription, user_id: userId }, updated_at: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
  return true;
}

export async function hasClinicDevice({ clinicId, userId, endpoint }) {
  const { data, error } = await supabaseAdmin.from(TABLE).select("valor").eq("chave", clinicPushKey(clinicId, endpoint)).maybeSingle();
  if (error) throw error;
  return Boolean(data) && data.valor?.user_id === userId;
}

// Sem clinicId, desliga o aparelho em todos os negócios da pessoa (usado ao sair do sistema).
export async function removeClinicDevice({ clinicId, userId, endpoint }) {
  let query = supabaseAdmin.from(TABLE).delete().eq("valor->>user_id", userId);
  query = clinicId ? query.eq("chave", clinicPushKey(clinicId, endpoint)) : query.like("chave", clinicPushKey("%", endpoint));
  const { error } = await query;
  if (error) throw error;
}

async function listClinicDevices(clinicId) {
  const [devices, members] = await Promise.all([
    supabaseAdmin.from(TABLE).select("chave, valor").like("chave", `${clinicPushPrefix(clinicId)}%`).order("updated_at", { ascending: false }).limit(MAX_DEVICES),
    supabaseAdmin.from("usuarios_clinica").select("user_id, papel, permissoes").eq("clinica_id", clinicId).eq("ativo", true),
  ]);
  if (devices.error || members.error) throw devices.error || members.error;
  // A permissão é conferida a cada envio: quem saiu da equipe para de receber na hora.
  const allowed = new Set((members.data || []).filter((item) => item.user_id && canAccessSection(item.papel, "notificacoes", item)).map((item) => item.user_id));
  return (devices.data || []).filter((item) => allowed.has(item.valor?.user_id));
}

export async function notifyClinicDevicesOfBooking({ clinic, booking }) {
  if (!clinic?.id || isDemoClinic(clinic)) return 0;
  try {
    return await deliverPush(await listClinicDevices(clinic.id), bookingNotice(booking, clinicTimeZone(clinic)));
  } catch (error) {
    console.error("clinic_push_failed", { clinicId: clinic.id, code: error?.code || "unknown" });
    return 0;
  }
}

export async function sendClinicTestPush({ clinicId, userId }) {
  const devices = (await listClinicDevices(clinicId)).filter((item) => item.valor.user_id === userId);
  return deliverPush(devices, { title: "Aviso de teste", body: "Quando uma cliente marcar pelo site, o aviso chega assim.", url: "/dashboard/notificacoes", tag: "teste" });
}
