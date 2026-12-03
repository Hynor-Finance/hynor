import assert from "node:assert/strict";
import { test } from "node:test";

import { AttemptWindow } from "./attempt-window.ts";

test("allows up to the limit inside the window, then refuses", () => {
  const window = new AttemptWindow();
  const results = Array.from({ length: 12 }, () => window.hit("login:ana@example.com", 10, 60_000, 0));
  assert.deepEqual(results, [...Array(10).fill(true), false, false]);
});

test("keys are independent — one account under attack does not block another", () => {
  const window = new AttemptWindow();
  for (let i = 0; i < 11; i++) window.hit("login:ana@example.com", 10, 60_000, 0);
  assert.equal(window.hit("login:bia@example.com", 10, 60_000, 0), true);
});

test("the window resets after it expires", () => {
  const window = new AttemptWindow();
  for (let i = 0; i < 11; i++) window.hit("k", 10, 60_000, 0);
  assert.equal(window.hit("k", 10, 60_000, 59_999), false);
  assert.equal(window.hit("k", 10, 60_000, 60_000), true);
});

test("sweep drops only expired windows", () => {
  const window = new AttemptWindow();
  window.hit("old", 10, 1_000, 0);
  window.hit("new", 10, 60_000, 0);
  window.sweep(5_000);
  assert.equal(window.size, 1);
});
