import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  hasActiveClinicMembership,
  pendingAnnouncements,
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
