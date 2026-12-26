import "server-only";

import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PUSH_KEY_PREFIX, normalizeSubscription, pushDeviceKey, vapidKeysFrom } from "./push-core.mjs";

const TABLE = "app_configuracoes";
const MAX_DEVICES = 10;
const keys = () => vapidKeysFrom(process.env.CLINICA_SECRETS_KEY);

export const pushPublicKey = () => keys()?.publicKey || null;

async function listDevices() {
  const { data, error } = await supabaseAdmin.from(TABLE).select("chave, valor").like("chave", `${PUSH_KEY_PREFIX}%`).order("updated_at", { ascending: false }).limit(MAX_DEVICES);
  if (error) throw error;
  return data || [];
}

export async function savePushDevice(input, email) {
  const subscription = normalizeSubscription(input);
  if (!subscription) return false;
  const { error } = await supabaseAdmin.from(TABLE).upsert({ chave: pushDeviceKey(subscription.endpoint), valor: { subscription, email }, updated_at: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
  return true;
}

export async function hasPushDevice(endpoint) {
  const { data, error } = await supabaseAdmin.from(TABLE).select("chave").eq("chave", pushDeviceKey(endpoint)).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function removePushDevice(endpoint) {
  const { error } = await supabaseAdmin.from(TABLE).delete().eq("chave", pushDeviceKey(endpoint));
  if (error) throw error;
}

// Devolve em quantos aparelhos o aviso foi aceito.
export async function deliverPush(devices, { title, body, url, tag }) {
  const vapid = keys();
  if (!vapid) return 0;
  const results = await Promise.all(devices.map(async ({ chave, valor }) => {
    const subscription = normalizeSubscription(valor?.subscription);
    if (!subscription) return false;
    try {
      await webpush.sendNotification(subscription, JSON.stringify({ title, body, url, tag }), {
        vapidDetails: { subject: "https://clinicas.nexawi.com.br", ...vapid },
        TTL: 86_400, urgency: "high", timeout: 8000,
      });
      return true;
    } catch (error) {
      // Aparelho que desinstalou ou bloqueou: sai da lista sozinho.
      if ([404, 410].includes(error?.statusCode)) await supabaseAdmin.from(TABLE).delete().eq("chave", chave);
      else console.error("push_failed", { code: error?.statusCode || error?.code || "unknown" });
      return false;
    }
  }));
  return results.filter(Boolean).length;
}

export const sendAdminPush = async (notice) => deliverPush(await listDevices(), notice);
