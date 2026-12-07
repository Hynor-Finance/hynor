import assert from "node:assert/strict";
import { test } from "node:test";

import { accessOf, allows } from "./access.ts";

const now = new Date("2026-12-07T12:00:00Z");
const later = new Date("2027-01-07T12:00:00Z");
const earlier = new Date("2026-12-01T12:00:00Z");

test("no subscription or pending blocks the dashboard", () => {
  assert.equal(accessOf(null, now), "pending");
  assert.equal(accessOf({ status: "pending", currentPeriodEnd: null }, now), "pending");
  assert.equal(allows("pending"), false);
});

test("active inside the period, or with no end, opens it", () => {
  assert.equal(accessOf({ status: "active", currentPeriodEnd: later }, now), "active");
  assert.equal(accessOf({ status: "active", currentPeriodEnd: null }, now), "active");
  assert.equal(allows("active"), true);
});

test("past due and canceled keep access until the paid period ends", () => {
  assert.equal(accessOf({ status: "past_due", currentPeriodEnd: later }, now), "grace");
  assert.equal(accessOf({ status: "canceled", currentPeriodEnd: later }, now), "grace");
  assert.equal(allows("grace"), true);
});

test("after the period, every status is expired", () => {
  for (const status of ["active", "past_due", "canceled"] as const) {
    assert.equal(accessOf({ status, currentPeriodEnd: earlier }, now), "expired");
  }
  assert.equal(accessOf({ status: "canceled", currentPeriodEnd: null }, now), "expired");
  assert.equal(allows("expired"), false);
});
