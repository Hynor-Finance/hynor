/**
 * Tesouro Direto: titles, daily prices and coupons, from the Tesouro
 * Transparente open data.
 *
 * One CSV (~15 MB) holds the daily price of every title ever sold, since
 * 2002, updated each business day: `Tipo Titulo;Data Vencimento;Data Base;
 * Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base
 * Manha`. Free, no key. The sync downloads it once for every title held on
 * the install and keeps only those titles' rows — like the CVM's report.
 *
 * A title is identified by kind and maturity year: `TD-IPCA-2035`. Since 2011
 * no two titles of a kind mature in the same year; before that the latest
 * maturity of the year wins, and those titles matured long ago anyway.
 *
 * Pure: text in, points and events out. The HTTP lives in `client.ts`.
 */

import { lastIndexOnOrBefore, type SeriesPoints } from "../portfolio/performance.ts";
import { SourceError, type Point } from "./sources.ts";

export const TESOURO_URL =
  "https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/PrecoTaxaTesouroDireto.csv";

const MARKET = 8;

export { parseTitle, TITLE_KINDS, titleKey, titleName, titleSymbol, type TitleCode, type TitleRef } from "../common/tesouro-titles.ts";
import { BY_NAME, titleKey, titleName, titleSymbol, type TitleCode, type TitleRef } from "../common/tesouro-titles.ts";

// -------------------------------------------------------------------- CSV

export type TitleInfo = TitleRef & {
  symbol: string;
  name: string;
  /** `AAAA-MM-DD`. */
  maturity: string;
  /** Last date the file prices it: a title still sold is priced up to the last business day. */
  lastDate: string;
};

const isoFromBr = (text: string) => {
  const [day, month, year] = text.split("/");
  return `${year}-${month}-${day}`;
};

/** `"20.326,46"` or `"20326,46"` → scale-8 string, no floats. */
function toMarketScale(text: string): string | null {
  const plain = text.trim().replace(/\./g, "").replace(",", ".");
  const match = /^(\d+)(?:\.(\d+))?$/.exec(plain);
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  return `${whole}.${fraction.padEnd(MARKET, "0").slice(0, MARKET)}`;
}

/**
 * Every title in the file, with its maturity and the last date it is priced,
 * plus the daily `PU Base` of the wanted ones (by key). One pass over 180
 * thousand lines.
 */
export function parseTesouro(csv: string, wanted: ReadonlySet<string> = new Set()) {
  const newline = csv.indexOf("\n");
  const header = csv.slice(0, newline).replace(/\r$/, "").replace(/^﻿/, "").split(";");
  const at = (name: string) => header.indexOf(name);
  const [kindAt, maturityAt, dateAt, priceAt] = [at("Tipo Titulo"), at("Data Vencimento"), at("Data Base"), at("PU Base Manha")];
  if (kindAt < 0 || maturityAt < 0 || dateAt < 0 || priceAt < 0) throw new SourceError("Arquivo do Tesouro fora do formato.");

  const titles = new Map<string, TitleInfo>();
  const points = new Map<string, Map<string, string>>();
  let start = newline + 1;
  while (start < csv.length) {
    let stop = csv.indexOf("\n", start);
    if (stop < 0) stop = csv.length;
    const fields = csv.slice(start, stop).replace(/\r$/, "").split(";");
    start = stop + 1;

    const code = BY_NAME.get(fields[kindAt] ?? "");
    const maturityText = fields[maturityAt] ?? "";
    const dateText = fields[dateAt] ?? "";
    if (!code || !/^\d{2}\/\d{2}\/\d{4}$/.test(maturityText) || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateText)) continue;
    const maturity = isoFromBr(maturityText);
    const date = isoFromBr(dateText);
    const ref = { code, year: Number(maturity.slice(0, 4)) };
    const key = titleKey(ref);

    // Same kind and year twice (only before 2011): the later maturity is the title.
    const known = titles.get(key);
    if (known && known.maturity > maturity) continue;
    if (known && known.maturity < maturity) points.delete(key);
    titles.set(key, {
      ...ref,
      symbol: titleSymbol(ref),
      name: titleName(ref),
      maturity,
      lastDate: known && known.maturity === maturity && known.lastDate > date ? known.lastDate : date,
    });

    if (!wanted.has(key)) continue;
    const value = toMarketScale(fields[priceAt] ?? "");
    if (!value || /^0+\.0+$/.test(value)) continue;
    const days = points.get(key) ?? new Map<string, string>();
    days.set(date, value);
    points.set(key, days);
  }

  const series = new Map<string, Point[]>();
  for (const [key, days] of points) {
    series.set(key, [...days].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)));
  }
  return { titles, series };
}

// ---------------------------------------------------------------- coupons

/** Semiannual coupon of the Prefixado com Juros (10% a.a.) on R$ 1.000: R$ 48,808848. */
const PRE_COUPON = 48_808_848n; // scale 6
/** Semiannual rate of the IPCA+ com Juros (6% a.a.): 2,956301% of the VNA. */
const IPCA_COUPON_RATE = 2_956_301n; // scale 8, of 1

/**
 * VNA of the IPCA+ titles on the 15th of `month` (`AAAA-MM`): R$ 1.000 on
 * 15/07/2000, times each month's IPCA up to the month before. Scale 6,
 * truncated, as the Tesouro does. `null` when an IPCA in the chain is missing.
 */
export function vnaOn(month: string, ipca: SeriesPoints): bigint | null {
  if (month < "2000-07") return null;
  let vna = 1_000_000_000n; // scale 6
  let [year, mon] = [2000, 7];
  const [endYear, endMonth] = month.split("-").map(Number) as [number, number];
  while (year < endYear || (year === endYear && mon < endMonth)) {
    const first = `${year}-${String(mon).padStart(2, "0")}-01`;
    const index = lastIndexOnOrBefore(ipca, first);
    if (index < 0 || ipca.dates[index] !== first) return null;
    // (1 + IPCA/100), the rate at scale 8: vna × (10¹⁰ + rate) / 10¹⁰.
    vna = (vna * (10_000_000_000n + ipca.values[index]!)) / 10_000_000_000n;
    mon += 1;
    if (mon === 13) {
      mon = 1;
      year += 1;
    }
  }
  return vna;
}

export type Coupon = { exDate: string; payDate: string; value: string };

const addDay = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Coupons of a title from `from` up to its maturity or `to`, whichever comes
 * first: the Prefixado com Juros on 1/1 and 1/7, the IPCA+ com Juros every
 * six months on the day and month of its maturity (15/5 and 15/11, or 15/2
 * and 15/8). Paid to whoever held the title the day before. Per title, scale
 * 8 in the string, like the other distributions. The other kinds pay no
 * coupon — the IGPM+ is out of sale since 2006 and not modelled.
 */
export function coupons(title: TitleInfo, from: string, to: string, ipca: SeriesPoints): Coupon[] {
  if (title.code !== "PRE-JS" && title.code !== "IPCA-JS") return [];
  const end = title.maturity < to ? title.maturity : to;
  const [, maturityMonth, maturityDay] = title.maturity.split("-").map(Number) as [number, number, number];
  const months = new Set([maturityMonth, ((maturityMonth + 5) % 12) + 1]);
  const out: Coupon[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(end.slice(0, 4)); year++) {
    for (const month of [...months].sort((a, b) => a - b)) {
      const payDate = `${year}-${String(month).padStart(2, "0")}-${String(maturityDay).padStart(2, "0")}`;
      if (payDate <= from || payDate > end) continue;
      let value: bigint | null;
      if (title.code === "PRE-JS") value = PRE_COUPON;
      else {
        const vna = vnaOn(payDate.slice(0, 7), ipca);
        value = vna === null ? null : (vna * IPCA_COUPON_RATE) / 100_000_000n;
      }
      if (value === null) continue;
      const text = value.toString().padStart(7, "0");
      out.push({ exDate: addDay(payDate, -1), payDate, value: `${text.slice(0, -6)}.${text.slice(-6)}00` });
    }
  }
  return out;
}
