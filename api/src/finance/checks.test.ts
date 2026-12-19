import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { check, similar, type CheckRow } from "./checks.ts";
import type { AccountRow } from "./ledger.ts";
import { events, type Snapshot } from "./projection.ts";
import type { RecurrenceRow } from "./recurrence.ts";

let seq = 0;
function row(partial: Partial<CheckRow> & Pick<CheckRow, "kind" | "amount" | "date" | "description">): CheckRow {
  seq += 1;
  return {
    id: `t${seq}`,
    negative: false,
    accountId: "acc",
    toAccountId: null,
    cardId: null,
    invoiceMonth: null,
    categoryId: null,
    dueDate: null,
    status: "paid",
    settledOn: null,
    principal: null,
    recurrenceId: null,
    occurrence: null,
    debtId: null,
    externalId: null,
    ...partial,
  };
}

const account: AccountRow = {
  id: "acc",
  openingBalance: "5000.00",
  openingDate: "2026-01-01",
  blocked: "0",
  inBudget: true,
  inProjection: true,
  inNetWorth: true,
  archivedAt: null,
};

const recurrence = (id: string, kind: "income" | "expense", description: string, amount: string, start: string): RecurrenceRow => ({
  id,
  kind,
  description,
  amount,
  estimated: false,
  categoryId: null,
  accountId: "acc",
  cardId: null,
  frequency: "monthly",
  startDate: start,
  endDate: null,
  subscription: false,
  autoDebit: false,
  canceledAt: null,
});

function run(today: string, rows: CheckRow[], recurrences: RecurrenceRow[], periods: { start: string; end: string }[]) {
  const snapshot: Snapshot = { today, accounts: [account], cards: [], rows, recurrences, debts: [] };
  return check({
    today,
    accounts: [{ accountId: "acc", label: "Nubank" }],
    periods: new Map([["acc", periods]]),
    due: events(snapshot, today),
    rows,
    recurrences,
  });
}

describe("conferência do Finanças", () => {
  const energia = recurrence("energia", "expense", "Energia Enel", "161.00", "2026-06-17");

  it("F05: extrato até o dia 15 e conta no dia 17 → pede atualização; com o pagamento importado, vincula uma vez só", () => {
    const first = run("2026-12-18", [], [energia], [{ start: "2026-12-01", end: "2026-12-15" }]);
    assert.equal(first.issues["financas:extrato:"].length, 1);
    assert.match(first.issues["financas:extrato:"][0]!.title, /Atualize o extrato de Nubank/);
    assert.deepEqual(first.issues["financas:extrato:"][0]!.evidence, { coveredUntil: "2026-12-15" });
    assert.equal(first.links.length, 0);

    const payment = row({ kind: "expense", amount: "161.00", date: "2026-12-17", description: "PAGTO ENEL ENERGIA", externalId: "x1" });
    const second = run("2026-12-18", [payment], [energia], [{ start: "2026-12-01", end: "2026-12-18" }]);
    assert.equal(second.issues["financas:extrato:"].length, 0);
    assert.deepEqual(second.links, [{ recurrenceId: "energia", occurrence: "2026-12-17", transactionId: payment.id }]);
    assert.equal(second.issues["financas:previsao:"].length, 0);

    // Já vinculado (o pagamento agora tem recurrenceId): nada novo.
    const linked = { ...payment, recurrenceId: "energia", occurrence: "2026-12-17" };
    const third = run("2026-12-18", [linked], [energia], [{ start: "2026-12-01", end: "2026-12-18" }]);
    assert.equal(third.links.length + third.issues["financas:previsao:"].length, 0);
  });

  it("p. 25: energia prevista de R$ 161 e R$ 174 no extrato → diferença de R$ 13,00 com o vínculo como proposta", () => {
    const paid = row({ kind: "expense", amount: "174.00", date: "2026-12-17", description: "ENEL ENERGIA SP" });
    const result = run("2026-12-20", [paid], [energia], [{ start: "2026-12-01", end: "2026-12-20" }]);
    const [issue] = result.issues["financas:previsao:"];
    assert.equal(issue!.kind, "difference");
    assert.equal(issue!.title, "Energia Enel veio R$ 13,00 acima do previsto");
    assert.deepEqual(issue!.proposal, { action: "choose-between-similar", effect: { recurrenceId: "energia", occurrence: "2026-12-17", candidates: [paid.id] } });
    assert.equal(result.links.length, 0);
  });

  it("P04: salário ausente com extrato que cobre o dia → pendência bloqueante; sem cobertura, só o pedido de extrato", () => {
    const salario = recurrence("sal", "income", "Salário", "1800.00", "2026-06-15");
    const covered = run("2026-12-21", [], [salario], [{ start: "2026-12-01", end: "2026-12-20" }]);
    assert.equal(covered.issues["financas:previsao:"][0]!.kind, "missing");
    assert.equal(covered.issues["financas:previsao:"][0]!.severity, "blocking");
    const behind = run("2026-12-21", [], [salario], [{ start: "2026-12-01", end: "2026-12-10" }]);
    assert.equal(behind.issues["financas:previsao:"].length, 0);
    assert.equal(behind.issues["financas:extrato:"].length, 1);
  });

  it("dois lançamentos com o valor exato → a pessoa escolhe; a Hynor não vincula", () => {
    const a = row({ kind: "expense", amount: "161.00", date: "2026-12-16", description: "PIX A" });
    const b = row({ kind: "expense", amount: "161.00", date: "2026-12-18", description: "PIX B" });
    const result = run("2026-12-20", [a, b], [energia], [{ start: "2026-12-01", end: "2026-12-20" }]);
    assert.equal(result.links.length, 0);
    assert.equal(result.issues["financas:previsao:"][0]!.kind, "ambiguous");
  });

  it("conta só manual (sem extrato) não recebe pedido de atualização", () => {
    const snapshotRows: CheckRow[] = [];
    const result = check({
      today: "2026-12-20",
      accounts: [{ accountId: "acc", label: "Carteira" }],
      periods: new Map(),
      due: events({ today: "2026-12-20", accounts: [account], cards: [], rows: snapshotRows, recurrences: [energia], debts: [] }, "2026-12-20"),
      rows: snapshotRows,
      recurrences: [energia],
    });
    assert.equal(result.issues["financas:extrato:"].length + result.issues["financas:previsao:"].length, 0);
  });

  it("A01: duas despesas legítimas de R$ 89,90 no mesmo dia → as duas ficam, e aparece uma ocorrência para revisão", () => {
    const rows = [
      row({ kind: "expense", amount: "89.90", date: "2026-12-10", description: "Streaming Plus", externalId: "a" }),
      row({ kind: "expense", amount: "89.90", date: "2026-12-10", description: "Streaming Plus", externalId: "b" }),
    ];
    const result = run("2026-12-20", rows, [], [{ start: "2026-12-01", end: "2026-12-20" }]);
    const [issue] = result.issues["financas:auditoria:"];
    assert.equal(issue!.kind, "duplicate-charge");
    assert.equal(issue!.severity, "info");
    assert.equal((issue!.evidence!.charges as unknown[]).length, 2);
  });

  it("reajuste acima de 10% entre os dois últimos pagamentos da mesma conta", () => {
    const rows = [
      row({ kind: "expense", amount: "100.00", date: "2026-11-10", description: "Internet", recurrenceId: "net", occurrence: "2026-11-10" }),
      row({ kind: "expense", amount: "119.90", date: "2026-12-10", description: "Internet", recurrenceId: "net", occurrence: "2026-12-10" }),
    ];
    const result = run("2026-12-20", rows, [recurrence("net", "expense", "Internet", "119.90", "2026-06-10")], [{ start: "2026-12-01", end: "2026-12-20" }]);
    const raise = result.issues["financas:auditoria:"].find((i) => i.kind === "price-increase");
    assert.equal(raise?.title, "Internet subiu 19,9%");
  });

  it("semelhança por palavras, sem acento nem número", () => {
    assert.equal(similar("Energia Enel", "PAGTO ENEL 12/2026"), true);
    assert.equal(similar("Aluguel", "Mercado"), false);
  });
});
