import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addMonths } from "./dates.ts";
import { dueDate, installments, invoiceMonthOf, invoices, type CardRow } from "./cards.ts";
import { parseNumber, parseOfx, matchRule } from "./importer.ts";
import { csvGrid, matchCategory, parseWorkbook } from "./spreadsheet.ts";
import { templateFile, writeStandard } from "./template.ts";
import readXlsxFile from "read-excel-file/node";
import { balances, type AccountRow, type LedgerRow } from "./ledger.ts";
import { cents, decimal, split } from "./money.ts";
import { amortize, goalProgress, installmentFor, simulatePrepayment } from "./plans.ts";
import { capacity, project, type Snapshot } from "./projection.ts";
import { monthlyCost, occurrences, yearlyCost } from "./recurrence.ts";
import { budgetStatus, monthTotals, type CategoryRow } from "./reports.ts";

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

const account = (id: string, opening: string, extra: Partial<AccountRow> = {}): AccountRow => ({
  id,
  openingBalance: opening,
  openingDate: "2026-01-01",
  blocked: "0",
  inBudget: true,
  inProjection: true,
  inNetWorth: true,
  archivedAt: null,
  ...extra,
});

const card: CardRow = {
  id: "card",
  name: "Cartão",
  limitAmount: "5000.00",
  closingDay: 25,
  dueDay: 5,
  payAccountId: "acc",
  parentId: null,
  archivedAt: null,
};

describe("money", () => {
  it("splits with the remainder in the first part", () => {
    assert.deepEqual(split(cents("100.00"), 3).map(decimal), ["33.34", "33.33", "33.33"]);
  });
});

describe("ledger", () => {
  it("moves accounts by kind, transfers net to zero, card purchases touch nothing", () => {
    const rows = [
      row({ kind: "income", amount: "5000.00", date: "2026-02-05" }),
      row({ kind: "expense", amount: "100.00", date: "2026-02-06" }),
      row({ kind: "expense", amount: "40.00", date: "2026-02-06", negative: true }),
      row({ kind: "transfer", amount: "1000.00", date: "2026-02-07", toAccountId: "sav" }),
      row({ kind: "expense", amount: "300.00", date: "2026-02-08", accountId: null, cardId: "card", invoiceMonth: "2026-02-01" }),
      row({ kind: "expense", amount: "999.00", date: "2026-02-09", status: "pending" }),
      row({ kind: "expense", amount: "50.00", date: "2025-12-20" }), // before opening
    ];
    const result = balances([account("acc", "1000.00"), account("sav", "0")], rows, "2026-02-28");
    assert.equal(decimal(result.get("acc")!), "4940.00");
    assert.equal(decimal(result.get("sav")!), "1000.00");
  });
});

describe("cards", () => {
  it("puts purchases on or after the closing day in the next invoice", () => {
    assert.equal(invoiceMonthOf(card, "2026-03-24"), "2026-03-01");
    assert.equal(invoiceMonthOf(card, "2026-03-25"), "2026-04-01");
    assert.equal(invoiceMonthOf(card, "2026-12-30"), "2027-01-01");
  });

  it("dues next month when the due day comes before the closing day", () => {
    assert.equal(dueDate(card, "2026-03-01"), "2026-04-05");
    assert.equal(dueDate({ closingDay: 3, dueDay: 10 }, "2026-03-01"), "2026-03-10");
  });

  it("spreads installments one per invoice", () => {
    const list = installments(card, "2026-03-26", cents("1000.00"), 3);
    assert.deepEqual(
      list.map((i) => [i.installment, i.invoiceMonth, decimal(i.amount)]),
      [
        [1, "2026-04-01", "333.34"],
        [2, "2026-05-01", "333.33"],
        [3, "2026-06-01", "333.33"],
      ],
    );
  });

  it("tracks invoice status and partial payments", () => {
    const rows = [
      row({ kind: "expense", amount: "500.00", date: "2026-03-10", accountId: null, cardId: "card", invoiceMonth: "2026-03-01" }),
      row({ kind: "expense", amount: "50.00", date: "2026-03-11", accountId: null, cardId: "card", invoiceMonth: "2026-03-01", negative: true }),
      row({ kind: "invoice_payment", amount: "200.00", date: "2026-04-05", cardId: "card", invoiceMonth: "2026-03-01" }),
      row({ kind: "expense", amount: "80.00", date: "2026-04-01", accountId: null, cardId: "card", invoiceMonth: "2026-04-01" }),
    ];
    const [march, april] = invoices(card, rows, "2026-04-10");
    assert.equal(decimal(march!.total), "450.00");
    assert.equal(decimal(march!.remaining), "250.00");
    assert.equal(march!.status, "partial");
    assert.equal(april!.status, "open");
  });
});

describe("recurrence", () => {
  it("keeps the anchor day through short months", () => {
    const rec = { frequency: "monthly" as const, startDate: "2026-01-31", endDate: null, canceledAt: null };
    assert.deepEqual(occurrences(rec, "2026-01-01", "2026-04-30"), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("states monthly and yearly cost", () => {
    assert.equal(decimal(monthlyCost({ frequency: "yearly", amount: "120.00" })), "10.00");
    assert.equal(decimal(yearlyCost({ frequency: "monthly", amount: "39.90" })), "478.80");
  });
});

describe("capacity (spec section 11 example)", () => {
  const base = (): Snapshot => ({
    today: "2026-05-10",
    accounts: [account("acc", "12450.00")],
    cards: [card],
    rows: [
      row({ kind: "expense", amount: "3200.00", date: "2026-05-15", dueDate: "2026-05-15", status: "pending" }),
      row({ kind: "expense", amount: "1850.00", date: "2026-04-20", accountId: null, cardId: "card", invoiceMonth: "2026-04-01" }),
    ],
    recurrences: [],
    debts: [],
  });

  it("is R$ 3.400 without new income", () => {
    const result = capacity(base(), "2026-05-31", cents("4000.00"), false);
    assert.equal(decimal(result.availableToday), "12450.00");
    assert.equal(decimal(result.pendingExpenses), "3200.00");
    assert.equal(decimal(result.invoices), "1850.00");
    assert.equal(decimal(result.capacity), "3400.00");
    assert.equal(result.deficit, null);
  });

  it("drops to R$ 2.800 after an unplanned R$ 600 expense", () => {
    const snapshot = base();
    snapshot.rows.push(row({ kind: "expense", amount: "600.00", date: "2026-05-10" }));
    assert.equal(decimal(capacity(snapshot, "2026-05-31", cents("4000.00"), false).capacity), "2800.00");
  });

  it("reports the deficit and its date, and a zero capacity", () => {
    const result = capacity(base(), "2026-05-31", cents("9000.00"), false);
    assert.equal(decimal(result.capacity), "0.00");
    assert.deepEqual(result.deficit && [decimal(result.deficit.amount), result.deficit.date], ["1600.00", "2026-05-15"]);
  });

  it("counts salary only in the scenario with income, and never a realized occurrence twice", () => {
    const snapshot = base();
    snapshot.recurrences.push({
      id: "sal",
      kind: "income",
      description: "Salário",
      amount: "6000.00",
      estimated: false,
      categoryId: null,
      accountId: "acc",
      cardId: null,
      frequency: "monthly",
      startDate: "2026-01-05",
      endDate: null,
      subscription: false,
      autoDebit: false,
      canceledAt: null,
    });
    // May's salary already received on the 5th: the occurrence is realized.
    snapshot.rows.push(row({ kind: "income", amount: "6000.00", date: "2026-05-05", recurrenceId: "sal", occurrence: "2026-05-05" }));
    const withIncome = project(snapshot, "2026-06-10", { includeIncome: true });
    const without = project(snapshot, "2026-06-10", { includeIncome: false });
    assert.equal(decimal(withIncome.end - without.end), "6000.00"); // only June's
  });

  it("flags an account that needs a transfer while the total is fine", () => {
    const snapshot = base();
    snapshot.accounts.push(account("other", "20000.00"));
    snapshot.rows[0]!.amount = "13000.00";
    const result = project(snapshot, "2026-05-31", { includeIncome: false });
    assert.equal(result.shortfall, null);
    assert.equal(result.accountShortfalls[0]?.accountId, "acc");
  });
});

describe("reports", () => {
  const categories = new Map<string, CategoryRow>([
    ["food", { id: "food", name: "Alimentação", kind: "expense", parentId: null, essential: true, fixed: false, passive: false, color: 0 }],
    ["market", { id: "market", name: "Mercado", kind: "expense", parentId: "food", essential: false, fixed: false, passive: false, color: 0 }],
    ["rent", { id: "rent", name: "Moradia", kind: "expense", parentId: null, essential: true, fixed: true, passive: false, color: 1 }],
    ["sal", { id: "sal", name: "Salário", kind: "income", parentId: null, essential: false, fixed: false, passive: false, color: 2 }],
  ]);
  const rows = [
    row({ kind: "income", amount: "10000.00", date: "2026-05-05", categoryId: "sal" }),
    row({ kind: "expense", amount: "2000.00", date: "2026-05-01", categoryId: "rent" }),
    row({ kind: "expense", amount: "600.00", date: "2026-05-08", categoryId: "market" }),
    // Purchase in April, installment on May's invoice: counts in May.
    row({ kind: "expense", amount: "300.00", date: "2026-04-28", accountId: null, cardId: "card", invoiceMonth: "2026-05-01", categoryId: "food" }),
    row({ kind: "invoice_payment", amount: "300.00", date: "2026-05-05", cardId: "card", invoiceMonth: "2026-04-01" }),
    row({ kind: "transfer", amount: "500.00", date: "2026-05-06", toAccountId: "sav" }),
    row({ kind: "investment", amount: "1500.00", date: "2026-05-07" }),
    row({ kind: "debt_payment", amount: "1000.00", principal: "800.00", date: "2026-05-10" }),
  ];

  it("never counts transfers, invoice payments or aportes as expenses", () => {
    const totals = monthTotals(rows, categories, "2026-05-01");
    assert.equal(decimal(totals.income), "10000.00");
    assert.equal(decimal(totals.expense), "3100.00"); // 2000 + 600 + 300 + 200 interest
    assert.equal(decimal(totals.investedOut), "1500.00");
    assert.equal(decimal(totals.debtService), "1000.00");
    assert.equal(decimal(totals.essential), "2900.00");
    assert.equal(decimal(totals.fixed), "2000.00");
  });

  it("rolls subcategories into the parent budget", () => {
    const [status] = budgetStatus([{ id: "b", categoryId: "food", amount: "1000.00", rollover: false }], rows, categories, "2026-05-01", "2026-05-15");
    assert.equal(decimal(status!.spent), "900.00");
    assert.equal(decimal(status!.remaining), "100.00");
    assert.equal(status!.atRisk, true); // 900 in 15 days → 1800 forecast
  });

  it("measures a subcategory budget on that subcategory only", () => {
    const [status] = budgetStatus([{ id: "b", categoryId: "market", amount: "1000.00", rollover: false }], rows, categories, "2026-05-01", "2026-05-15");
    assert.equal(decimal(status!.spent), "600.00");
  });
});

describe("plans", () => {
  it("computes the monthly amount needed and the estimated date", () => {
    const result = goalProgress({
      target: cents("12000.00"),
      targetDate: "2027-05-01",
      monthlyContribution: cents("1000.00"),
      contributions: [{ date: "2026-04-10", amount: "2000.00" }],
      today: "2026-05-01",
    });
    assert.equal(decimal(result.remaining!), "10000.00");
    assert.equal(decimal(result.requiredMonthly!), "833.33");
    assert.equal(result.estimatedDate, addMonths("2026-05-01", 10));
  });

  it("amortizes a Price loan and simulates prepayment", () => {
    const installment = installmentFor(cents("10000.00"), 12, "2.0000");
    assert.equal(decimal(installment), "945.60");
    const plan = amortize(cents("10000.00"), installment, "2.0000");
    assert.equal(plan.months, 12);
    const sim = simulatePrepayment(cents("10000.00"), installment, "2.0000", cents("3000.00"));
    assert.ok(sim.reduceTerm.months < 12);
    assert.ok(sim.reduceInstallment.installment < installment);
    assert.ok(sim.reduceTerm.totalInterest < plan.totalInterest);
  });

  it("refuses an installment that does not cover the interest", () => {
    assert.equal(amortize(cents("10000.00"), cents("100.00"), "2.0000").payable, false);
  });
});

describe("importer", () => {
  it("reads pt-BR numbers", () => {
    assert.equal(parseNumber("1.234,56"), "1234.56");
    assert.equal(parseNumber("-R$ 10,5"), "-10.50");
    assert.equal(parseNumber("(99,90)"), "-99.90");
    assert.equal(parseNumber("1234.5"), "1234.50");
  });

  it("parses OFX with FITID", () => {
    const ofx = `<OFX><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260510120000[-3:BRT]<TRNAMT>-45.90<FITID>abc1<MEMO>PADARIA</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20260505<TRNAMT>5000.00<FITID>abc2<NAME>SALARIO</STMTTRN></OFX>`;
    const { rows, errors } = parseOfx(ofx, "acc");
    assert.deepEqual(errors, []);
    assert.deepEqual(rows.map((r) => [r.date, r.amount, r.externalId, r.description]), [
      ["2026-05-10", "-45.90", "ofx:abc1", "PADARIA"],
      ["2026-05-05", "5000.00", "ofx:abc2", "SALARIO"],
    ]);
  });

  it("parses CSV in the platform format and keeps identical lines apart", () => {
    const csv = "Data;Descrição;Valor\n10/05/2026;Café;-8,50\n10/05/2026;Café;-8,50\nxx;bad;1\n;;";
    const { rows, errors } = parseWorkbook([{ sheet: "", data: csvGrid(csv) }], "acc");
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0]!.externalId, rows[1]!.externalId);
    assert.deepEqual(errors, ["Planilha, linha 4: data ilegível ou vazia."]);
  });

  it("reads Tipo, Situação, Categoria and Observação; a title above the header is fine", () => {
    const grid = [
      ["Minhas contas de maio"],
      [],
      ["Data", "Descrição", "Valor", "Tipo", "Categoria", "Situação", "Observação"],
      [new Date("2026-05-05T00:00:00Z"), "Salário", "5000", "Receita", "Salário", "Pago", ""],
      [new Date("2026-05-10T00:00:00Z"), "Aluguel", "1800.0", "Despesa", "Moradia > Aluguel", "", "contrato novo"],
      ["20/05/2026", "Luz", "189,9", "despesa", "", "Pendente", ""],
      ["21/05/2026", "Estranho", "10", "talvez", "", "", ""],
    ];
    const { rows, errors, sheets } = parseWorkbook([{ sheet: "Maio", data: grid }], "acc");
    assert.deepEqual(
      rows.map((r) => [r.date, r.description, r.amount, r.status, r.categoryName, r.notes]),
      [
        ["2026-05-05", "Salário", "5000.00", "paid", "Salário", null],
        ["2026-05-10", "Aluguel", "-1800.00", "paid", "Moradia > Aluguel", "contrato novo"],
        ["2026-05-20", "Luz", "-189.90", "pending", null, null],
      ],
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0]!, /tipo “talvez”/);
    assert.deepEqual(sheets, [{ name: "Maio", rows: 3, income: "5000.00", expense: "1989.90" }]);
  });

  it("rounds raw spreadsheet numbers to the cent", () => {
    assert.equal(parseNumber("55.909999999"), "55.91");
    assert.equal(parseNumber("1.234"), "1234.00");
    assert.equal(parseNumber("350.0"), "350.00");
  });

  it("matches category names and Pai > Filho paths", () => {
    const cats = [
      { id: "food", name: "Alimentação", kind: "expense", parentId: null },
      { id: "market", name: "Mercado", kind: "expense", parentId: "food" },
      { id: "salary", name: "Salário", kind: "income", parentId: null },
    ];
    assert.equal(matchCategory("alimentacao > mercado", "expense", cats), "market");
    assert.equal(matchCategory("Mercado", "expense", cats), "market");
    assert.equal(matchCategory("Salario", "income", cats), "salary");
    assert.equal(matchCategory("Lazer > Mercado", "expense", cats), null);
  });

  it("reads back what it writes, to the cent, and skips the instructions sheet", async () => {
    const file = await writeStandard([
      { name: "Janeiro", rows: [{ date: "2026-01-15", description: "Energia", amount: "136.07", kind: "expense", category: "Moradia > Energia" }] },
    ]);
    const sheets = await readXlsxFile(file, { parseNumber: (value: string) => value });
    const { rows, errors } = parseWorkbook(sheets, "acc");
    assert.deepEqual(errors, []);
    assert.deepEqual(rows.map((r) => [r.sheet, r.date, r.amount, r.categoryName, r.status]), [["Janeiro", "2026-01-15", "-136.07", "Moradia > Energia", "paid"]]);
    const template = parseWorkbook(await readXlsxFile(await templateFile(), { parseNumber: (value: string) => value }), "acc");
    assert.equal(template.rows.length, 4);
    assert.deepEqual(template.errors, []);
  });

  it("matches rules ignoring case and accents", () => {
    assert.equal(matchRule("PAG*IFOOD SAO PAULO", [{ pattern: "ifood", categoryId: "food" }]), "food");
    assert.equal(matchRule("Farmácia", [{ pattern: "farmacia", categoryId: "health" }]), "health");
  });
});
