import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveOrder, swapPreview } from "./layout-order.ts";

const CATALOG = ["portfolio", "sentiment", "performance", "quick-actions"] as const;

describe("resolveOrder", () => {
  it("cai no catalogo quando nao ha nada persistido", () => {
    assert.deepEqual(resolveOrder(undefined, CATALOG), [...CATALOG]);
    assert.deepEqual(resolveOrder([], CATALOG), [...CATALOG]);
  });

  it("preserva a ordem escolhida pelo usuario", () => {
    const chosen = ["quick-actions", "performance", "portfolio", "sentiment"];
    assert.deepEqual(resolveOrder(chosen, CATALOG), chosen);
  });

  it("descarta id que nao existe mais no catalogo", () => {
    const persisted = ["quick-actions", "widget-aposentado", "portfolio"];
    assert.deepEqual(resolveOrder(persisted, CATALOG), [
      "quick-actions",
      "portfolio",
      "sentiment",
      "performance",
    ]);
  });

  it("acrescenta widget novo ao final, sem mexer no que ja estava", () => {
    const persisted = ["quick-actions", "portfolio"];
    const withNewcomer = [...CATALOG, "protection"];
    assert.deepEqual(resolveOrder(persisted, withNewcomer), [
      "quick-actions",
      "portfolio",
      "sentiment",
      "performance",
      "protection",
    ]);
  });

  it("mantem so a primeira ocorrencia de um id repetido", () => {
    const persisted = ["portfolio", "sentiment", "portfolio"];
    const resolved = resolveOrder(persisted, CATALOG);
    assert.deepEqual(resolved, ["portfolio", "sentiment", "performance", "quick-actions"]);
    assert.equal(new Set(resolved).size, resolved.length);
  });

  it("devolve sempre o catalogo inteiro, sem sobra nem falta", () => {
    for (const persisted of [[], ["sentiment"], ["x", "y"], [...CATALOG].reverse()]) {
      const resolved = resolveOrder(persisted, CATALOG);
      assert.equal(resolved.length, CATALOG.length);
      assert.deepEqual([...resolved].sort(), [...CATALOG].sort());
    }
  });

  it("nao muta o array persistido", () => {
    const persisted = ["sentiment"];
    resolveOrder(persisted, CATALOG);
    assert.deepEqual(persisted, ["sentiment"]);
  });
});

describe("swapPreview", () => {
  const base = ["a", "b", "c", "d"];

  it("troca só o arrastado com o que está sob o ponteiro", () => {
    assert.deepEqual(swapPreview(base, "a", "c"), ["c", "b", "a", "d"]);
  });

  it("parte sempre da ordem do início: passar por c e depois por d devolve c", () => {
    assert.deepEqual(swapPreview(base, "a", "d"), ["d", "b", "c", "a"]);
  });

  it("sem alvo, ou sobre si mesmo, a ordem fica como estava", () => {
    assert.deepEqual(swapPreview(base, "a", null), base);
    assert.deepEqual(swapPreview(base, "a", "a"), base);
    assert.deepEqual(swapPreview(base, "x", "a"), base);
  });
});
