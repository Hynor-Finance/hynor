import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { planFromQuery } from "./plan-query.ts";

describe("plano vindo do site", () => {
  it("aceita os seis planos", () => {
    assert.equal(planFromQuery("?plano=financas-yearly"), "financas-yearly");
    assert.equal(planFromQuery("?plano=personal-monthly"), "personal-monthly");
  });
  it("ignora qualquer outro valor", () => {
    assert.equal(planFromQuery(""), null);
    assert.equal(planFromQuery("?plano=personal"), null);
    assert.equal(planFromQuery("?plano=premium-monthly"), null);
    assert.equal(planFromQuery("?plano=financas-weekly"), null);
  });
});
