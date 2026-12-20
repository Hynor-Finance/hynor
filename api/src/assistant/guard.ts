/**
 * S02 (REV05 p. 28): text written by a model never carries a number the
 * Hynor did not calculate. Every amount in reais and every percentage in the
 * text must match a validated fact; one that doesn't blocks the whole text,
 * and the person gets the standard message with the right totals.
 *
 * Pure, for the tests.
 */

export type Fact = {
  /** Stable key, e.g. `margem.valor`. */
  key: string;
  /** pt-BR label the standard message uses. */
  label: string;
  value: string;
  unit: "brl" | "percent" | "pp" | "date" | "count" | "text";
};

/** Cents of every money fact, plus its absolute value (a text may say "R$ 150 abaixo"). */
function allowedCents(facts: Fact[]): Set<bigint> {
  const set = new Set<bigint>();
  for (const fact of facts) {
    if (fact.unit !== "brl") continue;
    const cents = toCents(fact.value);
    if (cents === null) continue;
    set.add(cents < 0n ? -cents : cents);
  }
  return set;
}

function toCents(decimal: string): bigint | null {
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(decimal.trim());
  if (!match) return null;
  const cents = BigInt(match[2]!) * 100n + BigInt((match[3] ?? "0").padEnd(2, "0"));
  return match[1] ? -cents : cents;
}

/** "R$ 1.234,56", "R$ 400", "R$ -12,30", "R$1.200" → cents. */
const MONEY = /R\$\s?(-?)\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?!\d)/g;
/** "70%", "51,5%", "36,5 p.p." */
const PERCENT = /(-?\d+(?:,\d+)?)\s?(%|p\.\s?p\.)/g;

export function moneyIn(text: string): bigint[] {
  const out: bigint[] = [];
  for (const m of text.matchAll(MONEY)) {
    const whole = BigInt(m[2]!.replace(/\./g, ""));
    out.push(whole * 100n + BigInt((m[3] ?? "0").padEnd(2, "0")));
  }
  return out;
}

function percentsIn(text: string): string[] {
  return [...text.matchAll(PERCENT)].map((m) => m[1]!.replace(",", ".").replace(/^-/, ""));
}

const samePercent = (a: string, b: string) => Math.abs(Number(a) - Number(b)) < 0.05;

export type GuardResult = { ok: true } | { ok: false; unknown: string[]; advice?: boolean };

/**
 * CVM Resolution 19 (p. 21 and the legal notes): a control report is not
 * individual investment advice. A text that tells the person to buy, sell or
 * rebalance is blocked like a wrong total.
 */
const ADVICE = /\b(compre|comprar|venda (?:seu|sua|seus|suas|o|a|os|as)\b|vender|vendam|rebalanceie|rebalancear|realoque|aloque|recomendo|aconselho|invista em|troque (?:seu|sua))/i;

export function checkText(text: string, facts: Fact[]): GuardResult {
  const money = allowedCents(facts);
  const percents = facts.filter((f) => f.unit === "percent" || f.unit === "pp").map((f) => f.value.replace(/^-/, ""));
  const unknown: string[] = [];
  for (const cents of moneyIn(text)) {
    if (!money.has(cents)) unknown.push(`R$ ${formatCents(cents)}`);
  }
  for (const value of percentsIn(text)) {
    if (!percents.some((p) => samePercent(p, value))) unknown.push(`${value.replace(".", ",")}%`);
  }
  const advice = ADVICE.test(text);
  if (advice) return { ok: false, unknown, advice: true };
  return unknown.length === 0 ? { ok: true } : { ok: false, unknown };
}

export function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}${whole},${String(abs % 100n).padStart(2, "0")}`;
}

export function formatFact(fact: Fact): string {
  if (fact.unit === "brl") {
    const cents = toCents(fact.value);
    if (cents === null) return fact.value;
    return cents < 0n ? `-R$ ${formatCents(-cents)}` : `R$ ${formatCents(cents)}`;
  }
  if (fact.unit === "percent") return `${fact.value.replace(".", ",")}%`;
  if (fact.unit === "pp") return `${fact.value.replace(".", ",")} p.p.`;
  if (fact.unit === "date") return `${fact.value.slice(8, 10)}/${fact.value.slice(5, 7)}/${fact.value.slice(0, 4)}`;
  return fact.value;
}

/**
 * The standard message: the validated numbers, as they are, one per line.
 * It is what the person gets when there is no model, when the model refused,
 * and when the guard blocked its text.
 */
/** Model answers per account in the Cloud, in any 30 days. Each costs a call. */
export const CLOUD_LIMIT = 30;

export function standardAnswer(facts: Fact[], reason: "no-model" | "blocked" | "refused" | "error" | "limit", until?: string): string {
  const lead = {
    "no-model": "Os números conferidos da sua conta agora:",
    blocked: "A explicação gerada trazia um valor diferente do cálculo conferido e foi descartada. Os números conferidos são:",
    refused: "Não consegui explicar isso agora. Os números conferidos são:",
    error: "O assistente não respondeu agora. Os números conferidos são:",
    limit: `Você usou as ${CLOUD_LIMIT} explicações dos últimos 30 dias${until ? `; a próxima libera em ${until}` : ""}. Os números conferidos são:`,
  }[reason];
  const lines = facts.filter((f) => f.unit !== "text").map((f) => `• ${f.label}: ${formatFact(f)}`);
  return [lead, ...lines].join("\n");
}
