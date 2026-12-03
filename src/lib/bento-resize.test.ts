import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleSide, neighborColumn, shiftDivider, shiftSpan } from "./bento-resize.ts";

describe("neighborColumn", () => {
  it("prefere a vizinha da direita", () => {
    assert.equal(neighborColumn("left", ["left", "center", "right"]), "center");
    assert.equal(neighborColumn("center", ["left", "center", "right"]), "right");
  });

  it("usa a da esquerda na ultima coluna, pulando as vazias", () => {
    assert.equal(neighborColumn("right", ["left", "center", "right"]), "center");
    assert.equal(neighborColumn("right", ["left", "right"]), "left");
    assert.equal(neighborColumn("left", ["left", "right"]), "right");
  });

  it("nao ha vizinha quando a coluna esta sozinha", () => {
    assert.equal(neighborColumn("center", ["center"]), null);
  });

  it("a alca fica do lado da vizinha", () => {
    assert.equal(handleSide("left", "center"), "right");
    assert.equal(handleSide("right", "center"), "left");
  });
});

describe("shiftSpan", () => {
  it("troca unidades mantendo a soma do par", () => {
    assert.deepEqual(shiftSpan(3, 4, 1, 2, 2), [4, 3]);
    assert.deepEqual(shiftSpan(3, 4, -1, 2, 2), [2, 5]);
  });

  it("arredonda para a unidade inteira mais proxima", () => {
    assert.deepEqual(shiftSpan(3, 4, 1.4, 2, 2), [4, 3]);
    assert.deepEqual(shiftSpan(3, 4, 1.6, 2, 2), [5, 2]);
  });

  it("respeita o minimo dos dois lados", () => {
    assert.deepEqual(shiftSpan(3, 4, 9, 2, 3), [4, 3]);
    assert.deepEqual(shiftSpan(3, 4, -9, 3, 2), [3, 4]);
  });
});

describe("shiftDivider", () => {
  it("o de cima cresce o que o de baixo perde", () => {
    assert.deepEqual(shiftDivider(300, 200, 40, 140, 140), [340, 160]);
  });

  it("para no minimo do card de baixo", () => {
    assert.deepEqual(shiftDivider(300, 200, 100, 140, 140), [360, 140]);
  });

  it("gruda na divisa da coluna vizinha dentro do raio", () => {
    // Divisa em 300; vizinha em 344. Arrastar 35 cai a 9px dela: gruda.
    assert.deepEqual(
      shiftDivider(300, 200, 35, 140, 140, { edge: 300, targets: [344] }),
      [344, 156],
    );
  });

  it("fora do raio, segue o ponteiro", () => {
    assert.deepEqual(
      shiftDivider(300, 200, 10, 140, 140, { edge: 300, targets: [344] }),
      [310, 190],
    );
  });
});
