import test from "node:test";
import assert from "node:assert/strict";
import { optionalClinicDeadline, clinicDateTimeValue } from "../src/lib/clinic/schedule.js";

test("follow-up round-trips in the clinic's timezone, including UTC day rollover", () => {
  for (const [local, zone, iso] of [
    ["2026-12-23T10:00", "America/Bahia", "2026-12-23T13:00:00.000Z"],
    ["2026-12-23T22:00", "America/Bahia", "2026-12-24T01:00:00.000Z"],
    ["2026-12-23T10:00", "America/Manaus", "2026-12-23T14:00:00.000Z"],
  ]) {
    assert.equal(optionalClinicDeadline(local, zone), iso);
    assert.equal(clinicDateTimeValue(new Date(iso), zone), local);
  }
});

test("optional deadlines accept no date but reject invalid calendar dates", () => {
  assert.equal(optionalClinicDeadline("", "America/Bahia"), null);
  assert.throws(() => optionalClinicDeadline("2026-02-31T10:00", "America/Bahia"), /Prazo/);
});
