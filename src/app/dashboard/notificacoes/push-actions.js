"use server";

import { requireClinicSection } from "@/lib/auth/session";
import { isDemoClinic } from "@/lib/demo/demo-account";
import { hasClinicDevice, removeClinicDevice, saveClinicDevice, sendClinicTestPush } from "@/lib/notifications/clinic-push";

const FAILED = { ok: false, message: "Não deu certo agora. Tente de novo." };

async function withDevice(run) {
  const { user, activeClinic } = await requireClinicSection("notificacoes");
  if (!activeClinic?.id || isDemoClinic(activeClinic)) return { ok: false, message: "Os avisos no aparelho não funcionam na demonstração." };
  try { return await run({ clinicId: activeClinic.id, userId: user.id }); } catch (error) {
    console.error("clinic_push_settings_failed", { code: error?.code || "unknown" });
    return FAILED;
  }
}

export async function clinicPushStatusAction(endpoint) {
  return withDevice(async (owner) => ({ ok: await hasClinicDevice({ ...owner, endpoint }) }));
}

export async function saveClinicPushAction(subscription) {
  return withDevice(async (owner) => (await saveClinicDevice({ ...owner, subscription })) ? { ok: true, message: "Pronto. Agora envie um teste." } : { ok: false, message: "Este navegador não aceita avisos." });
}

export async function removeClinicPushAction(endpoint) {
  return withDevice(async (owner) => { await removeClinicDevice({ ...owner, endpoint }); return { ok: true, message: "" }; });
}

export async function testClinicPushAction() {
  return withDevice(async (owner) => {
    const sent = await sendClinicTestPush(owner);
    return sent ? { ok: true, message: "Teste enviado. Deve aparecer em alguns segundos." } : { ok: false, message: "Nenhum aparelho seu recebeu. Desligue, ligue de novo e repita o teste." };
  });
}
