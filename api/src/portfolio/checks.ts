/**
 * What the Investimentos conferência finds (REV05 pp. 19–21, 37): pure, for
 * the tests. The service feeds it what it read and applies the answer through
 * the conferência engine.
 *
 * - **Proventos** (I01). The calendar says what should be paid; only a
 *   broker cash statement or a manual confirmation, identified as such, says
 *   it was. One free credit with the exact amount that names the asset,
 *   within ±5 days of the payment date → linked (undoable). A credit that
 *   names the asset with another amount → the difference, with both
 *   evidences and no guessed cause. Before a statement covers the date the
 *   event waits; covered and absent → it is missing.
 * - **Targets** (I02). Only a target the person saved is compared; a model
 *   seen in Educação is not one. Deviation in percentage points, against the
 *   person's tolerance. Stale quotes suspend the warning.
 * - **Cash lines**: what an external deposit is, apart from a purchase.
 */

import type { IssueInput } from "../conference/engine.ts";
import { formatFixed, MONEY, parseFixed } from "../common/decimal.ts";

export type Day = string;

const WINDOW_DAYS = 5;
/** Older events are history: neither asked about nor reported missing. */
const LOOKBACK_DAYS = 45;
/** A quote older than this (calendar days) is stale: a long weekend is 4. */
const STALE_DAYS = 5;

const cents = (value: string) => parseFixed(value, MONEY);
const money = (units: bigint) => formatFixed(units, MONEY);

export function brl(value: bigint): string {
  const text = money(value < 0n ? -value : value);
  const [whole, fraction] = text.split(".");
  return `${value < 0n ? "-" : ""}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction}`;
}

const br = (day: Day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function addDays(day: Day, days: number): Day {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysApart(a: Day, b: Day): number {
  return Math.abs(Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000));
}

// ---------------------------------------------------------------- proventos

export type ExpectedCredit = {
  /** Stable id from `buildDividends`. */
  id: string;
  symbol: string;
  kind: string;
  exDate: Day;
  payDate: Day | null;
  /** Net amount expected in the account, decimal. */
  total: string;
};

export type CashLine = { id: string; broker: string; date: Day; description: string; amount: string };
export type ManualConfirmation = { eventId: string; amount: string; date: Day; note: string | null };
export type Period = { start: Day; end: Day };

export type CreditStatus =
  | { status: "announced" }
  | { status: "no-date" }
  | { status: "confirmed"; source: "statement" | "manual"; amount: string; date: Day; difference: string; lineId?: string; note?: string | null }
  | { status: "difference"; amount: string; lineId: string }
  | { status: "missing" }
  | { status: "awaiting-statement" };

export type DividendCheckInput = {
  today: Day;
  events: ExpectedCredit[];
  lines: CashLine[];
  /** Active credit links: event id → line id. */
  linked: ReadonlyMap<string, string>;
  manual: ManualConfirmation[];
  /** Pairs the person undid (`eventId|lineId`): never linked or proposed again. */
  refused?: ReadonlySet<string>;
  /** Statement periods per broker. A date is covered when every broker's statement covers it. */
  brokers: ReadonlyMap<string, Period[]>;
};

export type DividendCheck = {
  status: Map<string, CreditStatus>;
  links: { eventId: string; lineId: string }[];
  issues: Record<"investimentos:provento:" | "investimentos:extrato:", IssueInput[]>;
};

/** "XPML11" in "RENDIMENTOS XPML11 12/2026", "VULC3" in "DIVIDENDOS VULC 3": letters and digits, spacing aside. */
export function mentions(symbol: string, description: string): boolean {
  const clean = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const ticker = clean(symbol.replace(/\.SA$/i, ""));
  return ticker.length >= 4 && clean(description).includes(ticker);
}

const PROVENTO = /\b(REND|RENDIMENTO|RENDIMENTOS|DIVID|DIVIDENDO|DIVIDENDOS|JCP|JUROS|PROVENTO|PROVENTOS|AMORTIZA)/i;

function covered(brokers: ReadonlyMap<string, Period[]>, day: Day): boolean {
  if (brokers.size === 0) return false;
  for (const periods of brokers.values()) {
    if (!periods.some((p) => p.start <= day && day <= p.end)) return false;
  }
  return true;
}

export function checkDividends(input: DividendCheckInput): DividendCheck {
  const result: DividendCheck = { status: new Map(), links: [], issues: { "investimentos:provento:": [], "investimentos:extrato:": [] } };
  const lineById = new Map(input.lines.map((line) => [line.id, line]));
  const manualBy = new Map(input.manual.map((m) => [m.eventId, m]));
  const used = new Set(input.linked.values());
  const since = addDays(input.today, -LOOKBACK_DAYS);
  const waiting: ExpectedCredit[] = [];

  const ordered = input.events.toSorted((a, b) => ((a.payDate ?? a.exDate) < (b.payDate ?? b.exDate) ? -1 : 1));
  for (const event of ordered) {
    const expected = cents(event.total);
    const manual = manualBy.get(event.id);
    if (manual) {
      result.status.set(event.id, {
        status: "confirmed",
        source: "manual",
        amount: manual.amount,
        date: manual.date,
        difference: money(cents(manual.amount) - expected),
        note: manual.note,
      });
      continue;
    }
    const linkedLine = input.linked.get(event.id);
    const line = linkedLine ? lineById.get(linkedLine) : undefined;
    if (line) {
      result.status.set(event.id, {
        status: "confirmed",
        source: "statement",
        amount: line.amount,
        date: line.date,
        difference: money(cents(line.amount) - expected),
        lineId: line.id,
      });
      continue;
    }
    if (!event.payDate) {
      result.status.set(event.id, { status: "no-date" });
      continue;
    }
    if (event.payDate > input.today) {
      result.status.set(event.id, { status: "announced" });
      continue;
    }

    const payDate = event.payDate;
    const free = input.lines.filter(
      (l) =>
        !used.has(l.id) &&
        cents(l.amount) > 0n &&
        daysApart(l.date, payDate) <= WINDOW_DAYS &&
        !input.refused?.has(`${event.id}|${l.id}`),
    );
    const named = free.filter((l) => mentions(event.symbol, l.description));
    const exactNamed = named.filter((l) => cents(l.amount) === expected);
    const key = `investimentos:provento:${event.id}`;
    const evidenceOf = (l: CashLine) => ({ id: l.id, broker: l.broker, date: l.date, description: l.description, amount: l.amount });
    const eventEvidence = { id: event.id, symbol: event.symbol, kind: event.kind, payDate, total: event.total };

    if (exactNamed.length === 1) {
      const chosen = exactNamed[0]!;
      used.add(chosen.id);
      result.links.push({ eventId: event.id, lineId: chosen.id });
      result.status.set(event.id, { status: "confirmed", source: "statement", amount: chosen.amount, date: chosen.date, difference: "0.00", lineId: chosen.id });
      continue;
    }

    if (payDate < since) {
      result.status.set(event.id, covered(input.brokers, payDate) ? { status: "missing" } : { status: "awaiting-statement" });
      continue;
    }

    if (exactNamed.length > 1) {
      result.status.set(event.id, { status: "missing" });
      result.issues["investimentos:provento:"].push({
        module: "investimentos",
        key,
        kind: "ambiguous",
        severity: "warning",
        title: `${event.symbol}: ${exactNamed.length} créditos de R$ ${brl(expected)} podem ser este provento`,
        detail: `Pagamento previsto para ${br(payDate)}. Escolha qual é.`,
        subject: `ativo:${event.symbol}`,
        evidence: { event: eventEvidence, candidates: exactNamed.map(evidenceOf) },
        proposal: { action: "choose-between-similar", effect: { eventId: event.id, candidates: exactNamed.map((l) => l.id) } },
      });
      continue;
    }

    if (named.length > 0) {
      const chosen = named.toSorted((a, b) => daysApart(a.date, payDate) - daysApart(b.date, payDate))[0]!;
      const delta = cents(chosen.amount) - expected;
      result.status.set(event.id, { status: "difference", amount: chosen.amount, lineId: chosen.id });
      result.issues["investimentos:provento:"].push({
        module: "investimentos",
        key,
        kind: "difference",
        severity: "warning",
        title: `${event.symbol}: crédito de R$ ${brl(cents(chosen.amount))} para um provento de R$ ${brl(expected)}`,
        detail: `Ficam R$ ${brl(delta < 0n ? -delta : delta)} a esclarecer. Confira quantidade, valor líquido e retenções antes de atribuir a diferença a uma causa.`,
        subject: `ativo:${event.symbol}`,
        evidence: { event: eventEvidence, candidates: [evidenceOf(chosen)] },
        proposal: { action: "choose-between-similar", effect: { eventId: event.id, candidates: [chosen.id] } },
      });
      continue;
    }

    const loose = free.filter((l) => cents(l.amount) === expected && PROVENTO.test(l.description));
    if (loose.length > 0) {
      result.status.set(event.id, { status: "missing" });
      result.issues["investimentos:provento:"].push({
        module: "investimentos",
        key,
        kind: "possible",
        severity: "info",
        title: `${event.symbol}: ${loose.length === 1 ? "um crédito" : `${loose.length} créditos`} de R$ ${brl(expected)} sem o nome do ativo`,
        detail: `Pagamento previsto para ${br(payDate)}. Confirme se é este provento.`,
        subject: `ativo:${event.symbol}`,
        evidence: { event: eventEvidence, candidates: loose.map(evidenceOf) },
        proposal: { action: "choose-between-similar", effect: { eventId: event.id, candidates: loose.map((l) => l.id) } },
      });
      continue;
    }

    if (covered(input.brokers, payDate)) {
      result.status.set(event.id, { status: "missing" });
      result.issues["investimentos:provento:"].push({
        module: "investimentos",
        key,
        kind: "missing",
        severity: "warning",
        title: `${event.symbol}: provento de R$ ${brl(expected)} não apareceu no extrato`,
        detail: `Pagamento previsto para ${br(payDate)}, e o extrato já cobre essa data. Confira a conta de destino ou confirme à mão, com o valor recebido.`,
        subject: `ativo:${event.symbol}`,
        evidence: { event: eventEvidence },
      });
      continue;
    }

    result.status.set(event.id, { status: "awaiting-statement" });
    waiting.push(event);
  }

  if (waiting.length > 0) {
    const total = waiting.reduce((sum, e) => sum + cents(e.total), 0n);
    result.issues["investimentos:extrato:"].push({
      module: "investimentos",
      key: "investimentos:extrato:proventos",
      kind: "statement-behind",
      severity: "info",
      title:
        waiting.length === 1
          ? `Para conferir o provento de ${waiting[0]!.symbol}, preciso do extrato da corretora`
          : `Para conferir ${waiting.length} proventos (R$ ${brl(total)}), preciso do extrato da corretora`,
      detail: "Envie o extrato da conta em que você recebe os proventos. Até lá, eles ficam como previstos, não como recebidos.",
      subject: null,
      evidence: { events: waiting.map((e) => e.id).sort() },
    });
  }
  return result;
}

/** The month in one sentence's numbers (p. 19): expected, proven, waiting and still to come. */
export function monthCredits(events: ExpectedCredit[], status: ReadonlyMap<string, CreditStatus>, today: Day) {
  const month = today.slice(0, 7);
  let expected = 0n;
  let confirmed = 0n;
  let toCheck = 0n;
  let upcoming = 0n;
  const upcomingDays = new Set<Day>();
  for (const event of events) {
    const day = event.payDate ?? event.exDate;
    if (day.slice(0, 7) !== month) continue;
    const value = cents(event.total);
    expected += value;
    const s = status.get(event.id);
    if (s?.status === "confirmed") confirmed += cents(s.amount);
    else if (s?.status === "announced") {
      upcoming += value;
      upcomingDays.add(day.slice(8, 10));
    } else toCheck += value;
  }
  return {
    month,
    expected: money(expected),
    confirmed: money(confirmed),
    toCheck: money(toCheck),
    upcoming: money(upcoming),
    upcomingDays: [...upcomingDays].sort(),
  };
}

// --------------------------------------------------------------- cash lines

export type LineKind = "deposit" | "withdrawal" | "trade" | "cost" | "income" | "other";

/**
 * What a broker cash line is. A deposit is money from outside (the aporte);
 * a trade settlement only turns cash into an asset and back, and is never new
 * money.
 */
export function classifyLine(line: { description: string; amount: string }): LineKind {
  const text = line.description.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const positive = cents(line.amount) > 0n;
  if (PROVENTO.test(text)) return "income";
  if (/\b(LIQUIDACAO|LIQ\b|COMPRA|VENDA|BOVESPA|B3\b|NOTA|OPERACAO|LEILAO|SUBSCRICAO)/.test(text)) return "trade";
  if (/\b(TAXA|CUSTODIA|CORRETAGEM|EMOLUMENTO|IRRF|IOF|TARIFA)/.test(text)) return "cost";
  if (/\b(TED|DOC|PIX|DEPOSITO|TRANSF|TRANSFERENCIA|RETIRADA|SAQUE|RESGATE PARA)/.test(text)) return positive ? "deposit" : "withdrawal";
  return "other";
}

// ------------------------------------------------------------------ targets

export type TargetRow = { assetClass: string; label: string; share: number; target: number | null; deviation: number | null; outside: boolean };

export type TargetCheck = {
  status: "no-target" | "suspended" | "inside" | "outside";
  tolerance: number;
  asOf: Day | null;
  rows: TargetRow[];
  issues: IssueInput[];
};

/**
 * Weights against the person's own target (I02). No saved target: only the
 * composition. Stale quotes: the last valid date, and no warning. A class with
 * a target and no position is 0% held.
 */
export function checkTargets(input: {
  today: Day;
  groups: { assetClass: string; label: string; share: number }[];
  targets: { assetClass: string; percent: number }[] | null;
  tolerance: number;
  /** Oldest quote date among quoted positions; null when nothing is quoted. */
  oldestQuote: Day | null;
  labelOf: (assetClass: string) => string;
}): TargetCheck {
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const classes = new Set([...input.groups.map((g) => g.assetClass), ...(input.targets ?? []).map((t) => t.assetClass)]);
  const shareOf = new Map(input.groups.map((g) => [g.assetClass, g.share]));
  const targetOf = new Map((input.targets ?? []).map((t) => [t.assetClass, t.percent]));
  const rows: TargetRow[] = [...classes].map((assetClass) => {
    const share = round1(shareOf.get(assetClass) ?? 0);
    const target = input.targets ? (targetOf.get(assetClass) ?? 0) : null;
    const deviation = target === null ? null : round1(share - target);
    return {
      assetClass,
      label: input.groups.find((g) => g.assetClass === assetClass)?.label ?? input.labelOf(assetClass),
      share,
      target,
      deviation,
      outside: deviation !== null && Math.abs(deviation) > input.tolerance,
    };
  });

  if (!input.targets) return { status: "no-target", tolerance: input.tolerance, asOf: input.oldestQuote, rows, issues: [] };
  const stale = input.oldestQuote !== null && daysApart(input.oldestQuote, input.today) > STALE_DAYS;
  if (stale) {
    return { status: "suspended", tolerance: input.tolerance, asOf: input.oldestQuote, rows: rows.map((r) => ({ ...r, outside: false })), issues: [] };
  }
  const outside = rows.filter((r) => r.outside);
  const pp = (n: number) => `${String(Math.abs(n)).replace(".", ",")} p.p.`;
  return {
    status: outside.length > 0 ? "outside" : "inside",
    tolerance: input.tolerance,
    asOf: input.oldestQuote,
    rows,
    issues: outside.map((r) => ({
      module: "investimentos" as const,
      key: `investimentos:meta:${r.assetClass}`,
      kind: "target-deviation",
      severity: "info" as const,
      title: `${r.label} em ${String(r.share).replace(".", ",")}%, meta de ${r.target}%`,
      detail: `Desvio de ${pp(r.deviation!)} ${r.deviation! > 0 ? "acima" : "abaixo"} da sua meta, além da tolerância de ${input.tolerance} p.p.${input.oldestQuote ? ` Cotações de ${br(input.oldestQuote)}.` : ""} Você decide se mantém a carteira ou revisa a própria meta.`,
      subject: `classe:${r.assetClass}`,
      // Not the share: quotes move it every day, and a kept decision must not reopen daily.
      evidence: { target: r.target, tolerance: input.tolerance, direction: r.deviation! > 0 ? "acima" : "abaixo" },
    })),
  };
}
