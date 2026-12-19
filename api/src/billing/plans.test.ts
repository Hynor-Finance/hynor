import assert from "node:assert/strict";
import { test } from "node:test";

import { PLANS, SUBSCRIPTION_PLANS, isPlan, modulesOf, planFor } from "./plans.ts";

test("each offer opens its own modules; Conjunto opens both", () => {
  assert.deepEqual(modulesOf("financas-monthly"), ["financas"]);
  assert.deepEqual(modulesOf("investimentos-yearly"), ["investimentos"]);
  assert.deepEqual(modulesOf("personal-monthly"), ["financas", "investimentos"]);
});

test("plans are offer × interval, and the yearly price is ten months'", () => {
  assert.equal(planFor("financas", "year"), "financas-yearly");
  assert.equal(planFor("personal", "month"), "personal-monthly");
  for (const plan of SUBSCRIPTION_PLANS) {
    const info = PLANS[plan];
    assert.equal(plan.startsWith(info.offer), true);
    if (info.interval === "year") {
      const monthly = PLANS[planFor(info.offer, "month")].amount;
      assert.equal(Math.round(Number(monthly) * 10), Math.round(Number(info.amount)));
    }
  }
  assert.equal(isPlan("cloud-monthly"), false);
});
