import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { explainMonth } from "../portfolio/variation.ts";
import { checkTransfers, goalAgainstMargin, monthContribution, toBroker, type Deposit, type Outflow } from "./checks.ts";

const debit: Outflow = { id: "o1", kind: "expense", date: "2026-12-10", amount: "250.00", description: "TED XP INVESTIMENTOS", accountName: "Nubank" };
const credit: Deposit = { id: "d1", broker: "XP", date: "2026-12-11", amount: "250.00", description: "TED RECEBIDA" };
const xp = (end: string) => new Map([["XP", [{ start: "2026-12-01", end }]]]);

describe("vínculo Finanças ↔ Investimentos", () => {
  it("V01: débito de R$ 250 e crédito na corretora viram um aporte só; a saída deixa de ser consumo", () => {
    const result = checkTransfers({ today: "2026-12-12", outflows: [debit], deposits: [credit], linked: new Map(), brokers: xp("2026-12-12") });
    assert.deepEqual(result.links, [{ outflowId: "o1", depositId: "d1", reclassify: true }]);
    const month = monthContribution({ today: "2026-12-12", outflows: [debit], deposits: [credit], status: result.status });
    assert.equal(month.confirmed, 25_000n);
    assert.equal(month.inTransit, 0n);
  });

  it("V01: comprar R$ 250 de ativo com esse caixa não gera um segundo aporte", () => {
    const days = [
      { date: "2026-11-30", value: 0n, bought: 0n, sold: 0n },
      { date: "2026-12-12", value: 25_000n, bought: 25_000n, sold: 0n },
    ];
    const v = explainMonth({ month: "2026-12", days, today: "2026-12-12", proventos: 0n, statementFlow: 25_000n, lastTradePriced: false })!;
    assert.equal(v.newMoney, "250.00");
    assert.equal(v.toCash, "0.00");
  });

  it("só a saída visível: aguardando confirmação; extrato da corretora cobrindo os dias sem o crédito: pendência", () => {
    const transit = checkTransfers({ today: "2026-12-12", outflows: [debit], deposits: [], linked: new Map(), brokers: xp("2026-12-09") });
    assert.equal(transit.status.get("o1")!.status, "in-transit");
    assert.equal(transit.issues.length, 0);
    const missing = checkTransfers({ today: "2026-12-20", outflows: [debit], deposits: [], linked: new Map(), brokers: xp("2026-12-20") });
    assert.equal(missing.issues[0]!.kind, "missing");
  });

  it("duas correspondências possíveis: a pessoa escolhe", () => {
    const other: Deposit = { ...credit, id: "d2", date: "2026-12-12" };
    const result = checkTransfers({ today: "2026-12-13", outflows: [debit], deposits: [credit, other], linked: new Map(), brokers: xp("2026-12-13") });
    assert.equal(result.links.length, 0);
    assert.equal(result.issues[0]!.kind, "ambiguous");
  });

  it("despesa comum não vira aporte; a que cita a corretora vira", () => {
    assert.equal(toBroker({ kind: "expense", description: "Mercado Pão de Açúcar" }, ["XP"]), false);
    assert.equal(toBroker({ kind: "expense", description: "PIX ENVIADO XP CTVM" }, ["XP"]), true);
    assert.equal(toBroker({ kind: "investment", description: "Aporte" }, []), true);
  });

  it("p. 22: meta de R$ 500, R$ 100 confirmados, menor saldo de R$ 950 e piso de R$ 700 → R$ 150 abaixo do piso", () => {
    const result = goalAgainstMargin({ goal: 50_000n, confirmed: 10_000n, inTransit: 0n, margin: 25_000n, floor: 70_000n, lowestAfter: 55_000n, lowestDate: "2026-12-22" });
    assert.equal(result.status, "short");
    if (result.status !== "short") return;
    assert.equal(result.remaining, "400.00");
    assert.equal(result.below, "150.00");
    assert.match(result.sentence, /^Sua meta ainda pede R\$ 400,00\. Se esse valor sair hoje, o saldo previsto ficará R\$ 150,00 abaixo do mínimo/);
  });

  it("dinheiro em trânsito não fecha a meta: só o extrato da corretora", () => {
    const result = goalAgainstMargin({ goal: 50_000n, confirmed: 25_000n, inTransit: 35_000n, margin: 0n, floor: 70_000n, lowestAfter: null, lowestDate: "2026-12-22" });
    assert.equal(result.status, "awaiting");
  });

  it("p. 22, passo 4: transfere R$ 250 e os dois extratos confirmam → R$ 350 de R$ 500, faltam R$ 150", () => {
    const result = goalAgainstMargin({ goal: 50_000n, confirmed: 35_000n, inTransit: 0n, margin: 0n, floor: 70_000n, lowestAfter: 70_000n, lowestDate: "2026-12-22" });
    assert.equal(result.status, "fits");
    if (result.status !== "fits") return;
    assert.equal(result.remaining, "150.00");
  });
});
