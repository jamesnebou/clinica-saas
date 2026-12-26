import { createECDH, createHash, hkdfSync } from "node:crypto";

// As chaves do aviso nascem do segredo que o servidor já tem: não há outra senha para guardar.
export function vapidKeysFrom(secret) {
  if (String(secret || "").length < 16) return null;
  for (let round = 0; round < 4; round += 1) {
    try {
      const privateKey = Buffer.from(hkdfSync("sha256", secret, "nexawi", `web-push-vapid-${round}`, 32));
      const curve = createECDH("prime256v1");
      curve.setPrivateKey(privateKey);
      return { publicKey: curve.getPublicKey().toString("base64url"), privateKey: privateKey.toString("base64url") };
    } catch { /* fora da curva é raríssimo: tenta o próximo */ }
  }
  return null;
}

// Só os serviços de aviso dos navegadores: o servidor nunca chama outro endereço.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^[a-z0-9.-]+\.push\.services\.mozilla\.com$/, /^[a-z0-9.-]*push\.apple\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/];

export function normalizeSubscription(input) {
  const endpoint = String(input?.endpoint || "");
  const { p256dh, auth } = input?.keys || {};
  if (endpoint.length > 1000 || ![p256dh, auth].every((key) => /^[A-Za-z0-9_-]{16,200}={0,2}$/.test(String(key || "")))) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || !PUSH_HOSTS.some((host) => host.test(url.hostname))) return null;
    return { endpoint: url.href, keys: { p256dh, auth } };
  } catch { return null; }
}

export const PUSH_KEY_PREFIX = "admin_push:";
export const pushDeviceKey = (endpoint) => `${PUSH_KEY_PREFIX}${createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 40)}`;

const HEADLINES = { novo: "Novo contato", retorno: "Voltou a procurar", cadastro: "Criou a conta" };

export function leadNotice(lead, kind = "novo") {
  return `${HEADLINES[kind] || HEADLINES.novo}: ${lead.nome}`.replace(/\s+/g, " ").slice(0, 120);
}
