import assert from "node:assert/strict";
import { test } from "node:test";

import { windowStart } from "./attempt-window.ts";

test("attempts in the same minute share a window", () => {
  const a = Date.UTC(2026, 11, 10, 12, 0, 5);
  const b = Date.UTC(2026, 11, 10, 12, 0, 59);
  assert.equal(windowStart(a, 60_000).getTime(), windowStart(b, 60_000).getTime());
  assert.equal(windowStart(a, 60_000).toISOString(), "2026-12-10T12:00:00.000Z");
});

test("the next minute opens a new window", () => {
  const a = Date.UTC(2026, 11, 10, 12, 0, 59);
  const b = Date.UTC(2026, 11, 10, 12, 1, 0);
  assert.notEqual(windowStart(a, 60_000).getTime(), windowStart(b, 60_000).getTime());
});
