import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  hasActiveClinicMembership,
  pendingAnnouncements,
  groupClinicReadReceipts,
  validateAnnouncement,
} from "../src/lib/announcements/validation.mjs";

const context = {
  user: { id: "user-a" },
  activeClinic: { id: "clinic-a" },
  memberships: [{ user_id: "user-a", clinica_id: "clinic-a", ativo: true }],
};
const announcementId = "11111111-1111-4111-8111-111111111111";

test("draft validation rejects blank and oversized content", () => {
  assert.equal(validateAnnouncement({ title: " ", body: "Valid text for users" }).ok, false);
  assert.equal(validateAnnouncement({ title: "Important", body: "short" }).ok, false);
  assert.equal(validateAnnouncement({ title: "x".repeat(121), body: "Valid text for users" }).ok, false);
  assert.deepEqual(validateAnnouncement({ title: " Important ", body: " Read this update now. " }), {
    ok: true, title: "Important", body: "Read this update now.",
  });
});

test("announcement visibility requires the authenticated active membership", () => {
  assert.equal(hasActiveClinicMembership(context), true);
  assert.equal(hasActiveClinicMembership({ ...context, activeClinic: { id: "clinic-b" } }), false);
  assert.equal(hasActiveClinicMembership({ ...context, user: { id: "user-b" } }), false);
  assert.equal(hasActiveClinicMembership({ ...context, memberships: [{ ...context.memberships[0], ativo: false }] }), false);
});

test("read confirmation removes only the matching announcement", () => {
  const items = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(pendingAnnouncements(items, [{ announcement_id: "a" }]), [{ id: "b" }]);
  assert.deepEqual(pendingAnnouncements(items, []), items);
});

test("admin groups read confirmations by announcement and clinic", () => {
  const reads = [
    { announcement_id: "a", clinica_id: "clinic-a", confirmed_at: "2026-12-11T12:00:00Z" },
    { announcement_id: "a", clinica_id: "clinic-a", confirmed_at: "2026-12-11T11:00:00Z" },
    { announcement_id: "a", clinica_id: "clinic-b", confirmed_at: "2026-12-11T10:00:00Z" },
    { announcement_id: "b", clinica_id: "clinic-a", confirmed_at: "2026-12-11T09:00:00Z" },
  ];
  const grouped = groupClinicReadReceipts(reads);
  assert.equal(grouped.get("a").size, 2);
  assert.equal(grouped.get("a").get("clinic-a"), reads[0]);
  assert.equal(grouped.get("b").size, 1);
});

test("mobile notice sits below the header and optional clinic switcher", () => {
  const banner = readFileSync(new URL("../src/components/app-shell/system-announcement-banner.js", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../src/app/dashboard/layout.js", import.meta.url), "utf8");
  const globalStyles = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(banner, /hasClinicSwitcher \? "top-\[122px\]" : "top-\[65px\]"/);
  assert.match(banner, /md:top-0/);
  // O botão "Modo escuro" fica fixo no canto direito e não pode cobrir o "Ler aviso".
  assert.match(banner, /md:pr-44/);
  assert.match(layout, /hasClinicSwitcher=\{clinicOptions\.length > 1\}/);
  assert.match(banner, /max-h-\[calc\(100dvh-2rem\)\]/);
  assert.match(globalStyles, /\.premium-shell :where\(article, section, form, details, div\)\.shadow-sm:not\(aside\):not\(nav\)\s*\{[^}]*position: relative;/s);
  const bannerSticky = banner.match(/<div className=\{`sticky[^`]+`\}/)?.[0];
  const clinicSwitcherSticky = layout.match(/<form action=\{switchActiveClinicAction\} className="sticky[^"]+"/)?.[0];
  assert.ok(bannerSticky);
  assert.ok(clinicSwitcherSticky);
  assert.doesNotMatch(bannerSticky, /shadow-sm/);
  assert.doesNotMatch(clinicSwitcherSticky, /shadow-sm/);
});

test("admin read receipt lookup retrieves clinic and announcement labels without user details", async () => {
  const source = readFileSync(new URL("../src/lib/announcements/admin-service.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("export async function"))
    .replace("export async function", "async function");
  const calls = [];
  const tables = {
    system_announcement_reads: [{ announcement_id: "a", clinica_id: "clinic-a", confirmed_at: "2026-12-11T12:00:00Z" }],
    clinicas: [{ id: "clinic-a", nome: "Clínica fictícia" }],
    system_announcements: [{ id: "a", title: "Aviso de teste" }],
  };
  const supabaseAdmin = { from(table) {
    const call = { table, filters: [] };
    calls.push(call);
    const chain = {
      select(columns) { call.columns = columns; return chain; },
      order() { return chain; },
      limit(value) { call.limit = value; return chain; },
      in(field, values) { call.filters.push([field, values]); return chain; },
      then(resolve, reject) { return Promise.resolve({ data: tables[table], error: null }).then(resolve, reject); },
    };
    return chain;
  } };
  const load = new Function("supabaseAdmin", `${body}\nreturn loadAdminAnnouncementReads;`)(supabaseAdmin);
  const result = await load({ announcementIds: ["a"], limit: 10 });
  assert.deepEqual(result.entries, [{
    announcement_id: "a", clinica_id: "clinic-a", confirmed_at: "2026-12-11T12:00:00Z",
    clinicName: "Clínica fictícia", announcementTitle: "Aviso de teste",
  }]);
  assert.equal(result.truncated, false);
  assert.deepEqual(calls[0].filters, [["announcement_id", ["a"]]]);
  assert.equal(calls[0].limit, 11);
  assert.equal(calls[0].columns.includes("user_id"), false);
});

function actionHarness({ activeContext = context, lookup = { id: announcementId }, insertError = null } = {}) {
  const calls = [];
  const source = readFileSync(new URL("../src/app/dashboard/announcement-actions.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("const UUID ="))
    .replace("export async function confirmSystemAnnouncementAction", "async function confirmSystemAnnouncementAction");
  const supabaseAdmin = {
    from(table) {
      const query = { table, filters: [] };
      calls.push(query);
      const chain = {
        select() { return chain; },
        eq(field, value) { query.filters.push([field, value]); return chain; },
        not() { return chain; },
        lte() { return chain; },
        is() { return chain; },
        maybeSingle: async () => ({ data: lookup, error: null }),
        upsert: async (row, options) => { query.row = row; query.options = options; return { error: insertError }; },
      };
      return chain;
    },
  };
  const action = new Function("requireClinic", "supabaseAdmin", "hasActiveClinicMembership", "revalidatePath", `${body}\nreturn confirmSystemAnnouncementAction;`)(
    async () => activeContext, supabaseAdmin, hasActiveClinicMembership, (path, type) => calls.push({ path, type }),
  );
  return { action, calls };
}

test("confirmation is scoped to authenticated user and clinic", async () => {
  const { action, calls } = actionHarness();
  assert.deepEqual(await action(announcementId), { ok: true });
  assert.deepEqual(calls[1].row, { announcement_id: announcementId, user_id: "user-a", clinica_id: "clinic-a" });
  assert.equal(calls[1].options.ignoreDuplicates, true);
  assert.deepEqual(calls[2], { path: "/dashboard", type: "layout" });
});

test("confirmation rejects another clinic, malformed ids and inactive announcements", async () => {
  const wrongClinic = actionHarness({ activeContext: { ...context, activeClinic: { id: "clinic-b" } } });
  assert.deepEqual(await wrongClinic.action(announcementId), { ok: false });
  assert.equal(wrongClinic.calls.length, 0);
  const invalidId = actionHarness();
  assert.deepEqual(await invalidId.action("not-a-uuid"), { ok: false });
  assert.equal(invalidId.calls.length, 0);
  const inactive = actionHarness({ lookup: null });
  assert.deepEqual(await inactive.action(announcementId), { ok: false });
  assert.equal(inactive.calls.length, 1);
});

test("failed database write does not mark announcement as read", async () => {
  const { action, calls } = actionHarness({ insertError: { code: "XX000" } });
  const original = console.error;
  console.error = () => {};
  try { assert.deepEqual(await action(announcementId), { ok: false }); } finally { console.error = original; }
  assert.equal(calls.some((call) => call.path === "/dashboard"), false);
});

function serviceHarness({ announcementRows = [{ id: announcementId }], readRows = [], readError = null } = {}) {
  const calls = [];
  const source = readFileSync(new URL("../src/lib/announcements/service.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("export async function"))
    .replace("export async function", "async function");
  const supabaseAdmin = {
    from(table) {
      const query = { table, filters: [] };
      calls.push(query);
      const chain = {
        select() { return chain; },
        not() { return chain; },
        lte() { return chain; },
        is() { return chain; },
        order() { return chain; },
        limit() { return chain; },
        eq(field, value) { query.filters.push([field, value]); return chain; },
        in(field, value) { query.filters.push([field, value]); return chain; },
        then(resolve, reject) {
          return Promise.resolve(table === "system_announcements"
            ? { data: announcementRows, error: null }
            : { data: readRows, error: readError }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
  const load = new Function("supabaseAdmin", "hasActiveClinicMembership", "pendingAnnouncements", "console", `${body}\nreturn getPendingSystemAnnouncements;`)(
    supabaseAdmin, hasActiveClinicMembership, pendingAnnouncements, { error() {} },
  );
  return { load, calls };
}

test("pending announcements query scopes confirmations to active user and clinic", async () => {
  const { load, calls } = serviceHarness();
  assert.deepEqual(await load(context), [{ id: announcementId }]);
  assert.deepEqual(calls[1].filters, [
    ["user_id", "user-a"], ["clinica_id", "clinic-a"], ["announcement_id", [announcementId]],
  ]);
});

test("announcement list fails closed if confirmation lookup fails", async () => {
  const { load } = serviceHarness({ readError: { code: "XX000" } });
  assert.deepEqual(await load(context), []);
  const inactive = serviceHarness();
  assert.deepEqual(await inactive.load({ ...context, activeClinic: { id: "clinic-b" } }), []);
  assert.equal(inactive.calls.length, 0);
});

test("admin-only writes and RLS remain server-side", () => {
  const actions = readFileSync(new URL("../src/app/dashboard-admin/comunicados/actions.js", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/20261210120000_system_announcements.sql", import.meta.url), "utf8");
  assert.equal((actions.match(/requireInternalAdmin\(\)/g) || []).length, 3);
  assert.match(migration, /alter table public\.system_announcements enable row level security;/);
  assert.match(migration, /alter table public\.system_announcement_reads enable row level security;/);
  assert.match(migration, /revoke all on public\.system_announcement_reads from public, anon, authenticated;/);
});

test("popup exige prazo, aceita só a imagem e some depois do último dia", async () => {
  const { isAnnouncementImage, validatePopup } = await import("../src/lib/announcements/validation.mjs");
  const now = Date.parse("2026-12-24T15:00:00Z");
  const natal = { title: "Feliz Natal!", body: "", until: "2026-12-25", hasImage: true };
  const parsed = validatePopup(natal, now);
  assert.deepEqual(parsed, { ok: true, title: "Feliz Natal!", body: "", expiresAt: "2026-12-26T02:59:59.000Z" });
  assert.equal(validatePopup({ ...natal, hasImage: false }, now).ok, false);
  for (const until of ["", "2026-12-23", "2028-01-01", "2026-99-99"]) assert.equal(validatePopup({ ...natal, until }, now).ok, false, until);
  const item = { id: "a", expires_at: parsed.expiresAt };
  assert.deepEqual(pendingAnnouncements([item], [], Date.parse("2026-12-26T02:00:00Z")), [item]);
  assert.deepEqual(pendingAnnouncements([item], [], Date.parse("2026-12-26T03:00:00Z")), []);
  assert.equal(isAnnouncementImage("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, ...Array(20).fill(0)])), true);
  assert.equal(isAnnouncementImage("image/jpeg", new TextEncoder().encode("<script>alert(1)</script>")), false);
  assert.equal(isAnnouncementImage("image/svg+xml", new TextEncoder().encode("<svg onload=alert(1)></svg>")), false);
});
