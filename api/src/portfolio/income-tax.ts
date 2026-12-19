/**
 * Imposto de renda: what the wallet owes month by month on sales, and what
 * goes into the annual declaration.
 *
 * Pure. Built from the entries alone, with the Receita's rules as they stand
 * (IN RFB 1.585/2015 and Lei 14.754/2023):
 *
 * - **Cost** is the average cost, fees included — the same as the ledger.
 * - **Day trade** is a purchase and a sale of the same asset on the same day:
 *   the matched part is priced against that day's purchases, not the average,
 *   taxed at 20%, and its losses only offset day trade gains.
 * - **Common market** (swing trade on the B3): 15%. Shares are exempt in a
 *   month whose share sales add up to R$ 20 mil or less — the gain, not the
 *   loss, which is still carried. ETFs, BDRs and units have no exemption.
 * - **FIIs**: 20%, with their own loss pool.
 * - **IRRF** ("dedo-duro"): 0,005% of swing sales and 1% of a day's day trade
 *   gain, withheld by the broker, deducted from the month's tax; what is left
 *   carries to the next months of the same year.
 * - **DARF** 6015 for the B3, 4600 for crypto: due the last business day of
 *   the following month; under R$ 10 it adds to the next one.
 * - **Crypto**: exempt in a month with sales up to R$ 35 mil; else 15% on the
 *   gain, no loss carried (an exchange abroad is annual — not told apart).
 * - **Abroad** (US stocks, REITs and ETFs): since 2024, 15% once a year on the
 *   year's gains and dividends together, losses carried to later years.
 *
 * Fixed income, Tesouro, funds and pension are taxed at source: they go into
 * the declaration, not the DARF.
 */

import { parseTitle, titleName } from "../common/tesouro-titles.ts";
import { CLASS_LABEL, type AssetClass } from "./asset-classes.ts";
import { amount, divRound, formatFixed, formatTrimmed, MONEY, PRICE, QTY } from "../common/decimal.ts";
import { chronological, type LedgerEntry } from "./ledger.ts";
import type { AssetRow } from "./views.ts";

const B3_TICKER = /^[A-Z]{4}\d{1,2}$/;
/** Shares proper: ON, PN, PNA… — units (11) are not shares for the exemption. */
const SHARE = /^[A-Z]{4}([3-8])$/;
const STABLECOINS = new Set(["USDT", "USDC", "DAI", "BUSD", "TUSD", "USDP", "FDUSD", "PYUSD", "BRZ"]);

const REAIS = (value: number) => BigInt(value) * 100n;
export const SHARES_EXEMPT_UP_TO = REAIS(20_000);
export const CRYPTO_EXEMPT_UP_TO = REAIS(35_000);
const DARF_MINIMUM = REAIS(10);

export type TaxCategory = "shares" | "common" | "fii" | "crypto" | "abroad";

/** How an asset is taxed on sale, or `null` when the tax is withheld at source. */
export function taxCategory(asset: Pick<AssetRow, "symbol" | "assetClass">): TaxCategory | null {
  if (asset.assetClass === "crypto") return "crypto";
  if (B3_TICKER.test(asset.symbol)) {
    if (asset.assetClass === "reit") return "fii";
    if (asset.assetClass === "stocks") return SHARE.test(asset.symbol) ? "shares" : "common";
    if (asset.assetClass === "bdr" || asset.assetClass === "etf" || asset.assetClass === "other") return "common";
    // An unlisted fund or a Tesouro title never matches a ticker; anything else listed is a fund quota.
    if (asset.assetClass === "funds") return "fii";
    return null;
  }
  if (asset.assetClass === "stocks-us" || asset.assetClass === "reits-us" || asset.assetClass === "etf") return "abroad";
  return null;
}

// ------------------------------------------------------------------ sales

/** One month, every amount in cents. */
type MonthSums = {
  sharesSales: bigint;
  sharesResult: bigint;
  commonSales: bigint;
  commonResult: bigint;
  fiiSales: bigint;
  fiiResult: bigint;
  daytradeResult: bigint;
  cryptoSales: bigint;
  cryptoResult: bigint;
  abroadResult: bigint;
  irrf: bigint;
};

const emptyMonth = (): MonthSums => ({
  sharesSales: 0n,
  sharesResult: 0n,
  commonSales: 0n,
  commonResult: 0n,
  fiiSales: 0n,
  fiiResult: 0n,
  daytradeResult: 0n,
  cryptoSales: 0n,
  cryptoResult: 0n,
  abroadResult: 0n,
  irrf: 0n,
});

type Position = { quantity: bigint; cost: bigint };

/** Cost of `quantity` out of a position, proportional; all of it when it is all. */
const share = (total: bigint, part: bigint, whole: bigint) => (part === whole ? total : divRound(total * part, whole));

/**
 * Sales grouped by month, and the position of every asset at the end of each
 * year. Cost and result in cents: each purchase costs what the note says, and
 * each sale takes its proportional share of the average.
 */
export function replaySales(assets: AssetRow[], entries: LedgerEntry[]) {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const positions = new Map<string, Position>();
  const months = new Map<string, MonthSums>();
  /** Year → asset → position at 31/12, for every year closed before the last entry. */
  const yearEnds = new Map<number, Map<string, Position>>();
  const snapshot = () => new Map([...positions].map(([id, position]) => [id, { ...position }]));
  const month = (date: string) => {
    const key = date.slice(0, 7);
    if (!months.has(key)) months.set(key, emptyMonth());
    return months.get(key)!;
  };

  const sorted = [...entries].sort(chronological);
  const days = [...new Set(sorted.map((entry) => entry.date))];
  let cursor = 0;
  let open = days.length ? Number(days[0]!.slice(0, 4)) : 0;
  for (const date of days) {
    // Year turned: what was held on 31/12 of each year closed since.
    const year = Number(date.slice(0, 4));
    for (; open < year; open++) yearEnds.set(open, snapshot());

    const today: LedgerEntry[] = [];
    while (cursor < sorted.length && sorted[cursor]!.date === date) today.push(sorted[cursor++]!);
    let daytradeOfDay = 0n;

    for (const assetId of new Set(today.map((entry) => entry.assetId))) {
      const asset = byId.get(assetId);
      const own = today.filter((entry) => entry.assetId === assetId);
      const position = positions.get(assetId) ?? { quantity: 0n, cost: 0n };
      positions.set(assetId, position);

      for (const split of own.filter((entry) => entry.type === "split")) {
        position.quantity = (position.quantity * BigInt(split.splitTo ?? 1)) / BigInt(split.splitFrom ?? 1);
      }
      const buys = own.filter((entry) => entry.type === "buy");
      const sells = own.filter((entry) => entry.type === "sell");
      let buyQuantity = buys.reduce((sum, entry) => sum + entry.quantity, 0n);
      let buyCost = buys.reduce((sum, entry) => sum + amount(entry.quantity, entry.price) + entry.fees, 0n);
      let sellQuantity = sells.reduce((sum, entry) => sum + entry.quantity, 0n);
      let sellGross = sells.reduce((sum, entry) => sum + amount(entry.quantity, entry.price), 0n);
      let sellNet = sells.reduce((sum, entry) => sum + amount(entry.quantity, entry.price) - entry.fees, 0n);

      const category = asset ? taxCategory(asset) : null;
      const sums = month(date);

      // Day trade: the matched quantity, priced against the day's own purchases.
      const listed = category === "shares" || category === "common" || category === "fii";
      const matched = listed && buyQuantity > 0n && sellQuantity > 0n ? (buyQuantity < sellQuantity ? buyQuantity : sellQuantity) : 0n;
      if (matched > 0n) {
        const cost = share(buyCost, matched, buyQuantity);
        const proceeds = share(sellNet, matched, sellQuantity);
        const gross = share(sellGross, matched, sellQuantity);
        sums.daytradeResult += proceeds - cost;
        daytradeOfDay += proceeds - cost;
        buyCost -= cost;
        buyQuantity -= matched;
        sellNet -= proceeds;
        sellGross -= gross;
        sellQuantity -= matched;
      }

      position.quantity += buyQuantity;
      position.cost += buyCost;

      if (sellQuantity > 0n) {
        const cost = share(position.cost, sellQuantity, position.quantity);
        const result = sellNet - cost;
        position.cost -= cost;
        position.quantity -= sellQuantity;
        if (category === "shares") {
          sums.sharesSales += sellGross;
          sums.sharesResult += result;
        } else if (category === "common") {
          sums.commonSales += sellGross;
          sums.commonResult += result;
        } else if (category === "fii") {
          sums.fiiSales += sellGross;
          sums.fiiResult += result;
        } else if (category === "crypto") {
          sums.cryptoSales += sellGross;
          sums.cryptoResult += result;
        } else if (category === "abroad") {
          sums.abroadResult += result;
        }
        if (listed) {
          // 0,005% of the sale; under R$ 1 the broker withholds nothing.
          const withheld = divRound(sellGross * 5n, 100_000n);
          if (withheld >= 100n) sums.irrf += withheld;
        }
      }
      if (position.quantity === 0n) position.cost = 0n;
    }
    // 1% of the day's day trade gain, all assets together.
    if (daytradeOfDay > 0n) month(date).irrf += divRound(daytradeOfDay, 100n);
  }

  const first = days.length ? Number(days[0]!.slice(0, 4)) : Infinity;
  /** Positions on 31/12 of `year`: nothing before the first entry, today's after the last. */
  const positionsAt = (year: number): Map<string, Position> =>
    year < first ? new Map() : (yearEnds.get(year) ?? (year >= open ? positions : new Map()));
  return { months, positionsAt };
}

// ---------------------------------------------------------------- monthly

/** Last business day (Monday to Friday) of the month after `month`. Holidays are not known. */
export function darfDueDate(month: string): string {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  // Day 0 of the month after next = last day of next month.
  const date = new Date(Date.UTC(year, mon + 1, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const monthsBetween = (first: string, last: string) => {
  const out: string[] = [];
  let [year, month] = first.split("-").map(Number) as [number, number];
  const [lastYear, lastMonth] = last.split("-").map(Number) as [number, number];
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    out.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
  return out;
};

/** Gain left after the pool's losses; a loss goes into the pool. */
function offset(result: bigint, pool: { loss: bigint }) {
  if (result <= 0n) {
    pool.loss -= result;
    return { taxable: 0n, used: 0n };
  }
  const used = result < pool.loss ? result : pool.loss;
  pool.loss -= used;
  return { taxable: result - used, used };
}

const percentOf = (base: bigint, rate: bigint) => divRound(base * rate, 100n);

export type MonthlyTax = ReturnType<typeof monthlyTax>[number];

/**
 * Every month from the first sale to `until`, in order: the losses of 2021
 * still offset the gains of 2026. Amounts in cents.
 */
export function monthlyTax(months: Map<string, MonthSums>, until: string) {
  const keys = [...months.keys()].sort();
  if (keys.length === 0) return [];
  const pools = { common: { loss: 0n }, fii: { loss: 0n }, daytrade: { loss: 0n } };
  let irrfLeft = 0n;
  let carried = 0n;
  let carriedCrypto = 0n;

  return monthsBetween(keys[0]!, until.slice(0, 7)).map((key) => {
    const sums = months.get(key) ?? emptyMonth();
    if (key.endsWith("-01")) irrfLeft = 0n;

    const sharesExempt = sums.sharesSales <= SHARES_EXEMPT_UP_TO && sums.sharesResult > 0n;
    const common = offset((sharesExempt ? 0n : sums.sharesResult) + sums.commonResult, pools.common);
    const fii = offset(sums.fiiResult, pools.fii);
    const daytrade = offset(sums.daytradeResult, pools.daytrade);
    const tax = percentOf(common.taxable, 15n) + percentOf(fii.taxable + daytrade.taxable, 20n);

    irrfLeft += sums.irrf;
    const irrfUsed = tax < irrfLeft ? tax : irrfLeft;
    irrfLeft -= irrfUsed;
    const due = tax - irrfUsed + carried;
    const darf = due >= DARF_MINIMUM ? due : 0n;
    carried = due - darf;

    const cryptoExempt = sums.cryptoSales <= CRYPTO_EXEMPT_UP_TO || sums.cryptoResult <= 0n;
    const cryptoTax = cryptoExempt ? 0n : percentOf(sums.cryptoResult, 15n);
    const cryptoDue = cryptoTax + carriedCrypto;
    const darfCrypto = cryptoDue >= DARF_MINIMUM ? cryptoDue : 0n;
    carriedCrypto = cryptoDue - darfCrypto;

    return {
      month: key,
      sums,
      sharesExempt,
      exemptGain: sharesExempt ? sums.sharesResult : 0n,
      cryptoExemptGain: cryptoExempt && sums.cryptoResult > 0n ? sums.cryptoResult : 0n,
      taxable: { common: common.taxable, fii: fii.taxable, daytrade: daytrade.taxable, crypto: cryptoExempt ? 0n : sums.cryptoResult },
      tax: tax + cryptoTax,
      irrfUsed,
      darf,
      darfCrypto,
      /** Under R$ 10: goes into the next month's DARF. */
      carried: carried + carriedCrypto,
      losses: { common: pools.common.loss, fii: pools.fii.loss, daytrade: pools.daytrade.loss },
      due: darfDueDate(key),
    };
  });
}

// ----------------------------------------------------------------- annual

/**
 * Group and code in "Bens e Direitos" when the class says it for sure; `null`
 * when it depends on the fund or the product and the person should check.
 */
export function assetCode(asset: Pick<AssetRow, "symbol" | "assetClass" | "fixedIncome">): string | null {
  switch (asset.assetClass) {
    case "stocks":
      return SHARE.test(asset.symbol) ? "03-01" : null;
    case "stocks-us":
      return "03-01";
    case "reit":
      return "07-03";
    case "treasury":
      return "04-02";
    case "fixed":
      return asset.fixedIncome?.product === "lci" || asset.fixedIncome?.product === "lca" ? "04-03" : "04-02";
    case "crypto":
      return asset.symbol === "BTC" ? "08-01" : STABLECOINS.has(asset.symbol) ? "08-03" : "08-02";
    case "cash":
      return asset.fixedIncome?.product === "savings" ? "04-01" : asset.fixedIncome?.product === "idle" ? "06-01" : "04-02";
    default:
      return null;
  }
}

const quantityText = (units: bigint) => formatTrimmed(units, QTY).replace(".", ",");

/** "Tesouro Selic 2029", whatever the asset was named when it was entered. */
function titleOf(asset: AssetRow): string {
  const title = parseTitle(asset.symbol);
  return title ? titleName(title) : asset.name;
}

/** The text the declaration asks for, in the Receita's usual wording. */
function describe(asset: AssetRow, position: Position): string {
  const one = position.quantity === 10n ** BigInt(QTY);
  const quantity = quantityText(position.quantity);
  const average = position.quantity ? formatFixed(divRound(position.cost * 10n ** BigInt(QTY + PRICE - MONEY), position.quantity), PRICE) : "0";
  const averageText = Number(average).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  // "PETR4 (Petrobras)"; just "PETR4" when the name is the code itself.
  const who = asset.name && asset.name.toUpperCase() !== asset.symbol ? `${asset.symbol} (${asset.name})` : asset.symbol;
  switch (asset.assetClass) {
    case "stocks":
    case "stocks-us":
    case "bdr":
      return `${quantity} ${one ? "ação" : "ações"} ${who}, preço médio R$ ${averageText}.`;
    case "reit":
    case "funds":
    case "pension":
    case "etf":
    case "reits-us":
      return `${quantity} ${one ? "cota" : "cotas"} ${who}, preço médio R$ ${averageText}.`;
    case "crypto":
      return `${quantity} ${who}, custo médio R$ ${averageText} por unidade.`;
    case "treasury":
      return `${quantity} ${one ? "título" : "títulos"} ${titleOf(asset)}, preço médio R$ ${averageText}.`;
    case "cash":
      return `${asset.name}. Informe o saldo do extrato do banco em 31/12.`;
    default:
      return `${who}.`;
  }
}

/** Positions at the end of `year` and the year before, cost basis — what the declaration asks. */
export function assetsDeclaration(assets: AssetRow[], positionsAt: (year: number) => Map<string, Position>, year: number) {
  const current = positionsAt(year);
  const previous = positionsAt(year - 1);
  return assets
    .filter((asset) => (current.get(asset.id)?.quantity ?? 0n) > 0n || (previous.get(asset.id)?.quantity ?? 0n) > 0n)
    .map((asset) => {
      const now = current.get(asset.id) ?? { quantity: 0n, cost: 0n };
      const before = previous.get(asset.id) ?? { quantity: 0n, cost: 0n };
      return {
        symbol: asset.symbol,
        name: asset.name,
        assetClass: asset.assetClass,
        classLabel: CLASS_LABEL[asset.assetClass as AssetClass],
        code: assetCode(asset),
        abroad: taxCategory(asset) === "abroad",
        description: now.quantity > 0n ? describe(asset, now) : `${asset.name} (${asset.symbol}): vendido em ${year}.`,
        previous: before.cost,
        current: now.cost,
      };
    })
    .sort((a, b) => (a.code ?? "99").localeCompare(b.code ?? "99") || a.symbol.localeCompare(b.symbol));
}

// ----------------------------------------------------------------- report

/** A credited distribution, as `buildDividends` lists it (money in reais, strings). */
export type PaidDistribution = {
  kind: "dividendo" | "jcp" | "rendimento" | "juros";
  currency: "BRL" | "USD";
  payDate: string | null;
  exDate: string;
  gross: string;
  withholding: string;
  total: string;
};

const cents = (value: string) => {
  const [whole = "0", fraction = ""] = value.replace("-", "").split(".");
  const units = BigInt(whole + fraction.padEnd(2, "0").slice(0, 2));
  return value.startsWith("-") ? -units : units;
};
const money = (units: bigint) => formatFixed(units, MONEY);

/**
 * The year's report: monthly results and DARFs, the assets on 31/12, the
 * income to declare and the annual tax on what is abroad. `today` caps the
 * months: nothing is due for a month not yet over.
 */
export function incomeTaxReport(
  assets: AssetRow[],
  entries: LedgerEntry[],
  distributions: PaidDistribution[],
  year: number,
  today: string,
) {
  const { months, positionsAt } = replaySales(assets, entries);
  const lastMonth = `${year}-12` < today.slice(0, 7) ? `${year}-12` : today.slice(0, 7);
  const all = monthlyTax(months, lastMonth);
  const ofYear = all.filter((row) => row.month.startsWith(`${year}-`));
  const sum = (pick: (row: MonthlyTax) => bigint) => ofYear.reduce((total, row) => total + pick(row), 0n);

  // Abroad: one tax a year, losses carried from earlier years (gains only before this one).
  let abroadLoss = 0n;
  for (let y = Number(all[0]?.month.slice(0, 4) ?? year); y < year; y++) {
    const result = all.filter((row) => row.month.startsWith(`${y}-`)).reduce((total, row) => total + row.sums.abroadResult, 0n);
    abroadLoss = result < 0n ? abroadLoss - result : result > abroadLoss ? 0n : abroadLoss - result;
  }
  const inYear = distributions.filter((item) => (item.payDate ?? item.exDate).startsWith(`${year}-`));
  const total = (pick: (item: PaidDistribution) => boolean, field: "gross" | "withholding" | "total") =>
    inYear.filter(pick).reduce((sum, item) => sum + cents(item[field]), 0n);
  const usdDividends = total((item) => item.currency === "USD", "gross");
  const usdWithheld = total((item) => item.currency === "USD", "withholding");
  const abroadGains = sum((row) => row.sums.abroadResult);
  const base = abroadGains + usdDividends - abroadLoss;
  const abroadTax = base > 0n ? percentOf(base, 15n) : 0n;
  // Tax paid abroad on the dividends is a credit, up to what Brazil charges on them.
  const credit = usdWithheld < percentOf(usdDividends, 15n) ? usdWithheld : percentOf(usdDividends, 15n);

  const income = (code: string | null, label: string, value: bigint) => ({ code, label, amount: money(value) });
  const exempt = [
    income("09", "Lucros e dividendos recebidos", total((item) => item.currency === "BRL" && item.kind === "dividendo", "total")),
    income(null, "Rendimentos de fundos imobiliários (FII)", total((item) => item.currency === "BRL" && item.kind === "rendimento", "total")),
    income("20", "Ganhos com ações em meses de vendas até R$ 20 mil", sum((row) => row.exemptGain)),
    income(null, "Ganhos com criptoativos em meses de vendas até R$ 35 mil", sum((row) => row.cryptoExemptGain)),
  ].filter((line) => line.amount !== "0.00");
  const exclusive = [
    income("10", "Juros sobre capital próprio (líquido)", total((item) => item.currency === "BRL" && item.kind === "jcp", "total")),
    income("06", "Cupons do Tesouro Direto (líquido)", total((item) => item.kind === "juros", "total")),
  ].filter((line) => line.amount !== "0.00");

  const firstYear = entries.reduce((first, entry) => Math.min(first, Number(entry.date.slice(0, 4))), Number(today.slice(0, 4)));
  const last = ofYear.at(-1);

  return {
    year,
    years: Array.from({ length: Number(today.slice(0, 4)) - firstYear + 1 }, (_, index) => Number(today.slice(0, 4)) - index),
    months: ofYear.map((row) => ({
      month: row.month,
      sharesSales: money(row.sums.sharesSales),
      sharesResult: money(row.sums.sharesResult),
      sharesExempt: row.sharesExempt,
      commonSales: money(row.sums.commonSales),
      commonResult: money(row.sums.commonResult),
      fiiSales: money(row.sums.fiiSales),
      fiiResult: money(row.sums.fiiResult),
      daytradeResult: money(row.sums.daytradeResult),
      cryptoSales: money(row.sums.cryptoSales),
      cryptoResult: money(row.sums.cryptoResult),
      tax: money(row.tax),
      irrf: money(row.irrfUsed),
      darf: money(row.darf),
      darfCrypto: money(row.darfCrypto),
      carried: money(row.carried),
      due: row.due,
    })),
    totals: { tax: money(sum((row) => row.tax)), darf: money(sum((row) => row.darf + row.darfCrypto)) },
    losses: {
      common: money(last?.losses.common ?? 0n),
      fii: money(last?.losses.fii ?? 0n),
      daytrade: money(last?.losses.daytrade ?? 0n),
    },
    assets: assetsDeclaration(assets, positionsAt, year).map((item) => ({ ...item, previous: money(item.previous), current: money(item.current) })),
    income: { exempt, exclusive },
    abroad: {
      gains: money(abroadGains),
      dividends: money(usdDividends),
      withheld: money(usdWithheld),
      lossCarried: money(abroadLoss),
      tax: money(abroadTax - (abroadTax > credit ? credit : abroadTax)),
    },
  };
}
