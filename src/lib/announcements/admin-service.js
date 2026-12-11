import { supabaseAdmin } from "@/lib/supabase/admin";

export async function loadAdminAnnouncementReads({ announcementIds = null, limit = 500 } = {}) {
  if (announcementIds && announcementIds.length === 0) return { entries: [], truncated: false, error: null };

  let query = supabaseAdmin.from("system_announcement_reads")
    .select("announcement_id, clinica_id, confirmed_at")
    .order("confirmed_at", { ascending: false })
    .limit(limit + 1);
  if (announcementIds) query = query.in("announcement_id", announcementIds);
  const { data, error } = await query;
  if (error) return { entries: [], truncated: false, error };

  const rows = (data || []).slice(0, limit);
  if (!rows.length) return { entries: [], truncated: false, error: null };
  const clinicIds = [...new Set(rows.map((row) => row.clinica_id))];
  const readAnnouncementIds = [...new Set(rows.map((row) => row.announcement_id))];
  const [clinicsResult, announcementsResult] = await Promise.all([
    supabaseAdmin.from("clinicas").select("id, nome").in("id", clinicIds),
    supabaseAdmin.from("system_announcements").select("id, title").in("id", readAnnouncementIds),
  ]);
  if (clinicsResult.error || announcementsResult.error) {
    return { entries: [], truncated: false, error: clinicsResult.error || announcementsResult.error };
  }

  const clinicNames = new Map((clinicsResult.data || []).map((clinic) => [clinic.id, clinic.nome]));
  const announcementTitles = new Map((announcementsResult.data || []).map((item) => [item.id, item.title]));
  return {
    entries: rows.map((row) => ({
      ...row,
      clinicName: clinicNames.get(row.clinica_id) || "Clínica não localizada",
      announcementTitle: announcementTitles.get(row.announcement_id) || "Comunicado não localizado",
    })),
    truncated: (data || []).length > limit,
    error: null,
  };
}
