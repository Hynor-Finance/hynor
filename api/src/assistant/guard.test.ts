import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkText, moneyIn, standardAnswer, type Fact } from "./guard.ts";

// p. 8: meta pede R$ 400, a margem comporta R$ 250, diferença de R$ 150.
const facts: Fact[] = [
  { key: "meta.falta", label: "Falta para a meta de aporte", value: "400.00", unit: "brl" },
  { key: "margem.valor", label: "Margem", value: "250.00", unit: "brl" },
  { key: "meta.diferenca", label: "Diferença entre a meta e a margem", value: "150.00", unit: "brl" },
  { key: "meta.progresso", label: "Meta de aporte atingida", value: "70", unit: "percent" },
];

describe("S02: texto da IA contra o cálculo conferido", () => {
  it("lê valores em reais no formato brasileiro", () => {
    assert.deepEqual(moneyIn("R$ 1.234,56 e R$ 400 e R$1.200,5"), [123_456n, 40_000n, 120_050n]);
  });

  it("a resposta da p. 8 passa", () => {
    const text =
      "Faltam R$ 400 para a sua meta. Seu caixa comporta uma saída adicional de R$ 250 sem passar abaixo do piso escolhido, segundo os dados disponíveis. A diferença é de R$ 150. Você já fez 70% da meta.";
    assert.deepEqual(checkText(text, facts), { ok: true });
  });

  it("um total diferente do cálculo bloqueia o texto inteiro", () => {
    const result = checkText("Faltam R$ 400. A diferença é de R$ 160.", facts);
    assert.deepEqual(result, { ok: false, unknown: ["R$ 1,60".replace("1,60", "160,00")] });
  });

  it("percentual inventado também bloqueia", () => {
    assert.equal(checkText("Você já fez 80% da meta.", facts).ok, false);
  });

  it("recomendação de compra ou venda bloqueia (CVM 19)", () => {
    const result = checkText("Faltam R$ 400. Recomendo vender suas ações.", facts);
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.advice, true);
    assert.equal(checkText("A venda de março entrou no resultado.", facts).ok, true);
  });

  it("a mensagem padrão traz os totais corretos", () => {
    const text = standardAnswer(facts, "blocked");
    assert.match(text, /Diferença entre a meta e a margem: R\$ 150,00/);
    assert.equal(checkText(text, facts).ok, true);
  });
});

describe("Limite do assistente no Cloud", () => {
  it("passado o limite, devolve os números conferidos e a data em que libera", () => {
    const facts: Fact[] = [{ key: "margem.valor", label: "Margem até 31/01", value: "1942.49", unit: "brl" }];
    const text = standardAnswer(facts, "limit", "18/01");
    assert.match(text, /30 explicações dos últimos 30 dias; a próxima libera em 18\/01/);
    assert.match(text, /Margem até 31\/01: R\$ 1\.942,49/);
  });
});
