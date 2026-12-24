export const ANNOUNCEMENT_TITLE_MIN = 4;
export const ANNOUNCEMENT_TITLE_MAX = 120;
export const ANNOUNCEMENT_BODY_MIN = 10;
export const ANNOUNCEMENT_BODY_MAX = 3000;

export function validateAnnouncement(input) {
  const title = String(input?.title || "").trim();
  const body = String(input?.body || "").trim();
  if (title.length < ANNOUNCEMENT_TITLE_MIN || title.length > ANNOUNCEMENT_TITLE_MAX) {
    return { ok: false, error: "O titulo deve ter entre 4 e 120 caracteres." };
  }
  if (body.length < ANNOUNCEMENT_BODY_MIN || body.length > ANNOUNCEMENT_BODY_MAX) {
    return { ok: false, error: "A mensagem deve ter entre 10 e 3000 caracteres." };
  }
  return { ok: true, title, body };
}

const IMAGE_TYPES = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/webp": [0x52, 0x49, 0x46, 0x46] };
export const ANNOUNCEMENT_IMAGE_MAX_BYTES = 4 * 1024 * 1024;

export function isAnnouncementImage(type, bytes) {
  const signature = IMAGE_TYPES[type];
  return Boolean(signature && bytes?.length > 12 && bytes.length <= ANNOUNCEMENT_IMAGE_MAX_BYTES && signature.every((value, index) => bytes[index] === value));
}

// Último dia do popup, até 23:59 da Bahia. No máximo um ano à frente.
export function popupExpiry(value, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const end = Date.parse(`${value}T23:59:59-03:00`);
  return Number.isFinite(end) && end > now && end < now + 366 * 86_400_000 ? new Date(end).toISOString() : null;
}

export function validatePopup(input, now = Date.now()) {
  const title = String(input?.title || "").trim();
  const body = String(input?.body || "").trim();
  const expiresAt = popupExpiry(input?.until, now);
  const validTitle = title.length >= ANNOUNCEMENT_TITLE_MIN && title.length <= ANNOUNCEMENT_TITLE_MAX;
  const validBody = body.length <= ANNOUNCEMENT_BODY_MAX && (input?.hasImage || body.length >= ANNOUNCEMENT_BODY_MIN);
  return validTitle && validBody && expiresAt ? { ok: true, title, body, expiresAt } : { ok: false };
}

export function hasActiveClinicMembership(context) {
  const userId = context?.user?.id;
  const clinicId = context?.activeClinic?.id;
  return Boolean(userId && clinicId && context.memberships?.some((membership) => (
    membership.user_id === userId && membership.clinica_id === clinicId && membership.ativo === true
  )));
}

export function pendingAnnouncements(announcements, reads, now = Date.now()) {
  const confirmedIds = new Set(reads.map((read) => read.announcement_id));
  return announcements.filter((announcement) => !confirmedIds.has(announcement.id) && !(announcement.expires_at && Date.parse(announcement.expires_at) <= now));
}

export function groupClinicReadReceipts(reads) {
  const byAnnouncement = new Map();
  for (const read of reads) {
    if (!read.announcement_id || !read.clinica_id) continue;
    if (!byAnnouncement.has(read.announcement_id)) byAnnouncement.set(read.announcement_id, new Map());
    const byClinic = byAnnouncement.get(read.announcement_id);
    if (!byClinic.has(read.clinica_id)) byClinic.set(read.clinica_id, read);
  }
  return byAnnouncement;
}
