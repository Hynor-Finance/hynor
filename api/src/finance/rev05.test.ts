/**
 * The Personal validation cases of the restructuring document (REV05,
 * pp. 11–12 and 45–46), on synthetic data: no bank, no AI.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { balances, type AccountRow, type LedgerRow } from "./ledger.ts";
import { eventKey, margin } from "./margin.ts";
import { cents, decimal } from "./money.ts";
import { events, type CashEvent, type Snapshot } from "./projection.ts";
import type { RecurrenceRow } from "./recurrence.ts";
import { simulateSavings } from "./plans.ts";
import { monthTotals } from "./reports.ts";

let seq = 0;
function row(partial: Partial<LedgerRow> & Pick<LedgerRow, "kind" | "amount" | "date">): LedgerRow {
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
    ...partial,
  };
}

const account = (opening: string, openingDate = "2026-01-01"): AccountRow => ({
  id: "acc",
  openingBalance: opening,
  openingDate,
  blocked: "0",
  inBudget: true,
  inProjection: true,
  inNetWorth: true,
  archivedAt: null,
});

const pending = (kind: "income" | "expense", amount: string, date: string, id?: string) =>
  row({ kind, amount, date, dueDate: date, status: "pending", ...(id ? { id } : {}) });

const snapshot = (today: string, opening: string, rows: LedgerRow[], recurrences: RecurrenceRow[] = []): Snapshot => ({
  today,
  accounts: [account(opening)],
  cards: [],
  rows,
  recurrences,
  debts: [],
});

const money = (value: bigint) => decimal(value);

describe("REV05 — margem e cenários", () => {
  it("F01: tirar e devolver o 13º muda o menor saldo de R$ 1.942,49 para R$ 3.766,00 e volta; a parcela excluída fica identificada", () => {
    const january = ["412.30", "289.90", "350.00", "180.41", "320.00", "270.90"]; // R$ 1.823,51
    const rows = [
      pending("income", "2820.00", "2026-12-22", "decimo"),
      ...january.map((amount, i) => pending("expense", amount, `2027-01-${String(5 + i * 4).padStart(2, "0")}`)),
    ];
    const snap = snapshot("2026-12-19", "3766.00", rows);
    const base = { horizon: "2027-01-31", floor: 0n };

    const withBonus = margin(snap, base);
    assert.equal(money(withBonus.lowest.balance), "3766.00");
    assert.equal(money(withBonus.end), "4762.49");

    const bonusKey = eventKey(events(snap, base.horizon).find((e) => e.refId === "decimo")!);
    const without = margin(snap, { ...base, scenario: { exclude: [bonusKey] } });
    assert.equal(money(without.lowest.balance), "1942.49");
    assert.deepEqual(
      without.excluded.map((e) => [e.reason, money(e.cents)]),
      [["scenario", "2820.00"]],
    );

    assert.equal(money(margin(snap, base).lowest.balance), "3766.00");
  });

  it("F02: R$ 800, saída de R$ 600 amanhã, entrada de R$ 900 depois, piso de R$ 300 → menor saldo R$ 200, falta R$ 100, margem zero", () => {
    const snap = snapshot("2026-12-01", "800.00", [pending("expense", "600.00", "2026-12-02"), pending("income", "900.00", "2026-12-05")]);
    const result = margin(snap, { horizon: "2026-12-31", floor: cents("300.00") });
    assert.equal(money(result.lowest.balance), "200.00");
    assert.equal(result.lowest.date, "2026-12-02");
    assert.deepEqual(result.deficit && [money(result.deficit.amount), result.deficit.date], ["100.00", "2026-12-02"]);
    assert.equal(money(result.margin), "0.00");
    assert.equal(money(result.end), "1100.00");
  });

  it("P01: menor saldo R$ 3.900, despesa de R$ 3.000, piso R$ 1.200 → mínimo R$ 900 e déficit de R$ 300", () => {
    const snap = snapshot("2026-12-01", "3900.00", []);
    const purchase: CashEvent = {
      date: "2026-12-01",
      originalDate: "2026-12-01",
      accountId: "acc",
      cents: -cents("3000.00"),
      label: "Imprevisto",
      kind: "pending",
      flow: "expense",
      confirmed: true,
      refId: "sim",
    };
    const result = margin(snap, { horizon: "2026-12-31", floor: cents("1200.00"), scenario: { extra: [purchase] } });
    assert.equal(money(result.lowest.balance), "900.00");
    assert.equal(result.deficit && money(result.deficit.amount), "300.00");
  });

  const page12 = () =>
    snapshot("2027-01-01", "2000.00", [
      pending("expense", "800.00", "2027-01-05"),
      pending("expense", "500.00", "2027-01-12"),
      pending("income", "1800.00", "2027-01-15"),
      pending("expense", "600.00", "2027-01-20"),
    ]);

  it("p. 12: menor saldo de R$ 700 no dia 12, antes do salário; com piso de R$ 500 sobram R$ 200", () => {
    const result = margin(page12(), { horizon: "2027-01-31", floor: cents("500.00") });
    assert.equal(money(result.lowest.balance), "700.00");
    assert.equal(result.lowest.date, "2027-01-12");
    assert.equal(money(result.margin), "200.00");
  });

  it("P03: gasto adicional de R$ 80 hoje → restam R$ 120 para gastar ou aportar", () => {
    const today: CashEvent = {
      date: "2027-01-01",
      originalDate: "2027-01-01",
      accountId: "acc",
      cents: -cents("80.00"),
      label: "Gasto",
      kind: "pending",
      flow: "expense",
      confirmed: true,
      refId: "gasto",
    };
    assert.equal(money(margin(page12(), { horizon: "2027-01-31", floor: cents("500.00"), scenario: { extra: [today] } }).margin), "120.00");
  });

  it("P04: salário de R$ 1.800 ausente no dia 15 com extrato completo até o dia 20 → saldo R$ 100 e déficit de R$ 400", () => {
    const salary: RecurrenceRow = {
      id: "sal",
      kind: "income",
      description: "Salário",
      amount: "1800.00",
      estimated: false,
      categoryId: null,
      accountId: "acc",
      cardId: null,
      frequency: "monthly",
      startDate: "2026-06-15",
      endDate: null,
      subscription: false,
      autoDebit: false,
      canceledAt: null,
    };
    const snap: Snapshot = {
      ...snapshot("2027-01-21", "2000.00", [
        row({ kind: "expense", amount: "800.00", date: "2027-01-05" }),
        row({ kind: "expense", amount: "500.00", date: "2027-01-12" }),
        row({ kind: "expense", amount: "600.00", date: "2027-01-20" }),
      ], [salary]),
      accounts: [account("2000.00", "2027-01-01")],
    };
    const covered = (_account: string, day: string) => day >= "2027-01-01" && day <= "2027-01-20";
    const result = margin(snap, { horizon: "2027-01-31", floor: cents("500.00"), isCovered: covered });
    assert.equal(money(result.start), "100.00");
    assert.equal(result.deficit && money(result.deficit.amount), "400.00");
    assert.deepEqual(result.excluded.map((e) => [e.reason, e.date, money(e.cents)]), [["missing", "2027-01-15", "1800.00"]]);

    // Sem extrato até o dia 15, o salário não é dado como perdido: o extrato é que está atrasado.
    const stale = margin(snap, { horizon: "2027-01-31", floor: cents("500.00"), isCovered: (_account, day) => day <= "2027-01-10" });
    assert.equal(stale.excluded[0]?.reason, "stale");
    // E a pessoa pode contar com ele num cenário.
    const back = margin(snap, { horizon: "2027-01-31", floor: cents("500.00"), isCovered: covered, scenario: { include: [stale.excluded[0]!.key] } });
    assert.equal(money(back.end), "1900.00");
  });

  it("no mesmo dia, as saídas vêm antes das entradas", () => {
    const snap = snapshot("2026-12-01", "100.00", [pending("income", "1000.00", "2026-12-03"), pending("expense", "500.00", "2026-12-03")]);
    const result = margin(snap, { horizon: "2026-12-31", floor: 0n });
    assert.equal(money(result.lowest.balance), "-400.00");
    assert.equal(result.lowest.date, "2026-12-03");
  });
});

describe("REV05 — conciliação no livro-razão", () => {
  it("F03: compras de R$ 100 e R$ 150 no cartão e pagamento de R$ 250 → consumo de R$ 250 e saída bancária de R$ 250, nunca R$ 500", () => {
    const rows = [
      row({ kind: "expense", amount: "100.00", date: "2026-12-03", accountId: null, cardId: "card", invoiceMonth: "2026-12-01" }),
      row({ kind: "expense", amount: "150.00", date: "2026-12-08", accountId: null, cardId: "card", invoiceMonth: "2026-12-01" }),
      row({ kind: "invoice_payment", amount: "250.00", date: "2026-12-10", cardId: "card", invoiceMonth: "2026-12-01" }),
    ];
    assert.equal(money(monthTotals(rows, new Map(), "2026-12-01").expense), "250.00");
    assert.equal(money(balances([account("1000.00")], rows, "2026-12-31").get("acc")!), "750.00");
  });

  it("F04: salário de R$ 2.820, ajuste de R$ 3.766 e despesas de R$ 2.249,99 → receita R$ 2.820 e resultado R$ 570,01", () => {
    const rows = [
      row({ kind: "income", amount: "2820.00", date: "2026-12-05" }),
      row({ kind: "adjustment", amount: "3766.00", date: "2026-12-01" }),
      row({ kind: "expense", amount: "2249.99", date: "2026-12-10" }),
    ];
    const totals = monthTotals(rows, new Map(), "2026-12-01");
    assert.equal(money(totals.income), "2820.00");
    assert.equal(money(totals.income - totals.expense), "570.01");
    // O ajuste mexe só no saldo.
    assert.equal(money(balances([account("0.00")], rows, "2026-12-31").get("acc")!), "4336.01");
  });
});

describe("REV05 — simulação", () => {
  it("P02: R$ 24 mil iniciais e R$ 3 mil por mês, durante 24 meses, sem juros → R$ 96 mil", () => {
    const result = simulateSavings(cents("24000.00"), cents("3000.00"), 24);
    assert.equal(money(result.final), "96000.00");
    assert.equal(money(result.interest), "0.00");
    assert.equal(result.points.length, 25);
  });

  it("com juros, cada mês rende sobre o saldo antes do aporte, em centavos", () => {
    const result = simulateSavings(cents("1000.00"), cents("100.00"), 2, "1");
    // mês 1: 1000 + 10 + 100 = 1110; mês 2: 1110 + 11,10 + 100 = 1221,10
    assert.equal(money(result.final), "1221.10");
  });
});
