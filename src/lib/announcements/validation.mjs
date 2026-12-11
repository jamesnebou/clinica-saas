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

export function hasActiveClinicMembership(context) {
  const userId = context?.user?.id;
  const clinicId = context?.activeClinic?.id;
  return Boolean(userId && clinicId && context.memberships?.some((membership) => (
    membership.user_id === userId && membership.clinica_id === clinicId && membership.ativo === true
  )));
}

export function pendingAnnouncements(announcements, reads) {
  const confirmedIds = new Set(reads.map((read) => read.announcement_id));
  return announcements.filter((announcement) => !confirmedIds.has(announcement.id));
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
