import { timingSafeEqual } from "node:crypto";
import { hashPublicRateLimitValue } from "../security/public-antiabuse-runtime.mjs";

const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

function signature(clinicId, expiresAt) {
  return hashPublicRateLimitValue("site-preview", `${clinicId}:${expiresAt}`);
}

export function createSitePreviewToken(clinicId, now = Date.now()) {
  const expiresAt = now + PREVIEW_TTL_MS;
  return `${expiresAt}.${signature(clinicId, expiresAt)}`;
}

export function isValidSitePreviewToken(token, clinicId, now = Date.now()) {
  const match = String(Array.isArray(token) ? token[0] : token || "").match(/^(\d{13})\.([0-9a-f]{64})$/);
  if (!match || !clinicId) return false;
  const expiresAt = Number(match[1]);
  if (expiresAt <= now || expiresAt > now + PREVIEW_TTL_MS) return false;
  return timingSafeEqual(Buffer.from(match[2], "hex"), Buffer.from(signature(clinicId, expiresAt), "hex"));
}
