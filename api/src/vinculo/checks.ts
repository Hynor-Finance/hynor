/**
 * The optional link between Finanças and Investimentos (REV05 pp. 22–23, V01,
 * V02). Pure, for the tests; `vinculo.service.ts` applies the answer.
 *
 * - **One aporte, two ends.** A bank outflow to the broker and the broker's
 *   deposit with the same amount, up to 4 days later, are one event: linked
 *   when there is exactly one candidate, chosen by the person when there are
 *   more. The outflow stops being consumption; buying assets with that cash
 *   later never makes a second aporte.
 * - **In transit.** Only the bank end visible: "aguardando confirmação"
 *   until a broker statement covers the days the credit could arrive; covered
 *   and absent, it is an issue.
 * - **Goal against the margin.** What the month's contribution goal still
 *   asks for, against the room above the protected floor, before anything
 *   moves (p. 22).
 */

import type { IssueInput } from "../conference/engine.ts";
import { formatFixed, MONEY, parseFixed } from "../common/decimal.ts";

export type Day = string;

/** How long a transfer may take to show up at the broker. */
const TRANSIT_DAYS = 4;
const LOOKBACK_DAYS = 60;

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

/** A bank movement that may be money going to the broker. */
export type Outflow = {
  id: string;
  kind: "investment" | "expense";
  date: Day;
  amount: string;
  description: string;
  accountName: string;
};

/** A broker statement credit classified as a deposit. */
export type Deposit = { id: string; broker: string; date: Day; amount: string; description: string };
export type Period = { start: Day; end: Day };

export type TransferStatus = { status: "confirmed"; depositId: string; broker: string } | { status: "in-transit" } | { status: "missing" } | { status: "ambiguous" };

const BROKER_WORDS = /\b(CORRETORA|INVEST|INVESTIMENTOS|DTVM|CTVM|CVM|CORRETAGEM)\b/i;

const clean = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ");

/**
 * Whether a bank expense looks like money to a broker: it names one of the
 * person's brokers or says "corretora"/"investimentos". A movement already
 * typed as investment always counts.
 */
export function toBroker(outflow: Pick<Outflow, "kind" | "description">, brokers: string[]): boolean {
  if (outflow.kind === "investment") return true;
  const text = clean(outflow.description);
  if (BROKER_WORDS.test(text)) return true;
  return brokers.some((broker) => {
    const name = clean(broker).trim();
    return name.length >= 2 && new RegExp(`\\b${name.replace(/\s+/g, "\\s+")}\\b`).test(text);
  });
}

export type TransferCheck = {
  status: Map<string, TransferStatus>;
  links: { outflowId: string; depositId: string; reclassify: boolean }[];
  issues: IssueInput[];
};

export function checkTransfers(input: {
  today: Day;
  outflows: Outflow[];
  deposits: Deposit[];
  /** Active links: outflow id → deposit id. */
  linked: ReadonlyMap<string, string>;
  /** Pairs the person undid (`outflowId|depositId`). */
  refused?: ReadonlySet<string>;
  /** Broker statement periods, per broker. */
  brokers: ReadonlyMap<string, Period[]>;
}): TransferCheck {
  const result: TransferCheck = { status: new Map(), links: [], issues: [] };
  const used = new Set(input.linked.values());
  const depositById = new Map(input.deposits.map((d) => [d.id, d]));
  const brokerNames = [...input.brokers.keys()];
  const since = addDays(input.today, -LOOKBACK_DAYS);
  const coveredThrough = (day: Day) =>
    input.brokers.size > 0 && [...input.brokers.values()].every((periods) => periods.some((p) => p.start <= day && day <= p.end));

  const ordered = input.outflows.filter((o) => toBroker(o, brokerNames)).toSorted((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const outflow of ordered) {
    const linked = input.linked.get(outflow.id);
    if (linked && depositById.has(linked)) {
      result.status.set(outflow.id, { status: "confirmed", depositId: linked, broker: depositById.get(linked)!.broker });
      continue;
    }
    if (outflow.date < since) continue;
    const amount = cents(outflow.amount);
    const last = addDays(outflow.date, TRANSIT_DAYS);
    const candidates = input.deposits.filter(
      (d) => !used.has(d.id) && cents(d.amount) === amount && d.date >= outflow.date && d.date <= last && !input.refused?.has(`${outflow.id}|${d.id}`),
    );
    const evidence = { outflow: { id: outflow.id, date: outflow.date, amount: outflow.amount, description: outflow.description, account: outflow.accountName } };
    if (candidates.length === 1) {
      const deposit = candidates[0]!;
      used.add(deposit.id);
      result.links.push({ outflowId: outflow.id, depositId: deposit.id, reclassify: outflow.kind === "expense" });
      result.status.set(outflow.id, { status: "confirmed", depositId: deposit.id, broker: deposit.broker });
      continue;
    }
    if (candidates.length > 1) {
      result.status.set(outflow.id, { status: "ambiguous" });
      result.issues.push({
        module: "investimentos",
        key: `vinculo:aporte:${outflow.id}`,
        kind: "ambiguous",
        severity: "warning",
        title: `Aporte de R$ ${brl(amount)}: ${candidates.length} créditos na corretora podem ser este`,
        detail: `Saída de ${outflow.accountName} em ${br(outflow.date)}. Escolha qual crédito é a outra ponta.`,
        subject: null,
        evidence: { ...evidence, candidates: candidates.map((d) => ({ id: d.id, date: d.date, description: `${d.broker}: ${d.description}`, amount: d.amount })) },
        proposal: { action: "choose-between-similar", effect: { outflowId: outflow.id, candidates: candidates.map((d) => d.id) } },
      });
      continue;
    }
    if (last <= input.today && coveredThrough(last)) {
      result.status.set(outflow.id, { status: "missing" });
      result.issues.push({
        module: "investimentos",
        key: `vinculo:aporte:${outflow.id}`,
        kind: "missing",
        severity: "warning",
        title: `Aporte de R$ ${brl(amount)} saiu do banco e não chegou na corretora`,
        detail: `Saída de ${outflow.accountName} em ${br(outflow.date)} (${outflow.description}). O extrato da corretora cobre até ${br(last)} e não mostra o crédito. Confira o destino; se houve devolução, ela aparece no extrato do banco.`,
        subject: null,
        evidence,
      });
      continue;
    }
    result.status.set(outflow.id, { status: "in-transit" });
  }
  return result;
}

/** The month's aporte: confirmed at the broker, and what left the bank still on its way. */
export function monthContribution(input: { today: Day; outflows: Outflow[]; deposits: Deposit[]; status: ReadonlyMap<string, TransferStatus> }) {
  const month = input.today.slice(0, 7);
  const confirmed = input.deposits.filter((d) => d.date.slice(0, 7) === month).reduce((sum, d) => sum + cents(d.amount), 0n);
  const inTransit = input.outflows
    .filter((o) => o.date.slice(0, 7) === month && input.status.get(o.id)?.status === "in-transit")
    .reduce((sum, o) => sum + cents(o.amount), 0n);
  return { month, confirmed, inTransit };
}

/**
 * The goal against the cash (p. 22). `lowestAfter` is the lowest projected
 * balance if what the goal still asks for left today; the margin is the room
 * above the floor without it.
 */
export function goalAgainstMargin(input: {
  goal: bigint | null;
  confirmed: bigint;
  inTransit: bigint;
  margin: bigint;
  floor: bigint;
  lowestAfter: bigint | null;
  lowestDate: Day;
}) {
  if (input.goal === null) return { status: "no-goal" as const };
  if (input.confirmed >= input.goal) {
    return { status: "met" as const, goal: money(input.goal), confirmed: money(input.confirmed), inTransit: money(input.inTransit), remaining: "0.00" };
  }
  const remaining = input.goal - input.confirmed - input.inTransit;
  if (remaining <= 0n) {
    // Money on its way does not close the goal: only the broker's statement does.
    return {
      status: "awaiting" as const,
      goal: money(input.goal),
      confirmed: money(input.confirmed),
      inTransit: money(input.inTransit),
      remaining: "0.00",
      sentence: `R$ ${brl(input.confirmed)} confirmados e R$ ${brl(input.inTransit)} aguardando confirmação. A meta de R$ ${brl(input.goal)} fecha quando o extrato da corretora mostrar o crédito.`,
    };
  }
  const after = input.lowestAfter ?? 0n;
  const below = input.floor - after;
  const base = { goal: money(input.goal), confirmed: money(input.confirmed), inTransit: money(input.inTransit), remaining: money(remaining), margin: money(input.margin) };
  if (below <= 0n) {
    return { ...base, status: "fits" as const, lowestAfter: money(after), sentence: `Sua meta ainda pede R$ ${brl(remaining)}. Se esse valor sair hoje, o menor saldo previsto fica em R$ ${brl(after)}, acima do mínimo que você definiu.` };
  }
  return {
    ...base,
    status: "short" as const,
    lowestAfter: money(after),
    below: money(below),
    criticalDay: input.lowestDate,
    sentence: `Sua meta ainda pede R$ ${brl(remaining)}. Se esse valor sair hoje, o saldo previsto ficará R$ ${brl(below)} abaixo do mínimo que você definiu em ${br(input.lowestDate)}. Simule outra data ou reveja o valor.`,
  };
}
