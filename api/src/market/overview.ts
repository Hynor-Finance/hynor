/**
 * Market overview: the highlights strip and the sentiment gauge.
 *
 * Pure — closes in, numbers out — so the scoring is pinned by tests. Index
 * points, rates and the gauge are not money: plain numbers are fine here.
 *
 * **The Hynor sentiment index** is our own composite, in the spirit of a
 * fear-and-greed index but built for the B3 from free daily closes only (no
 * key, nothing about the person leaves the install). Six readings, each
 * mapped to 0–100 where 0 is fear and 100 is euphoria, averaged:
 *
 * | Reading | Source | 0 (fear) … 100 (euphoria) |
 * | --- | --- | --- |
 * | Tendência | Ibovespa vs. its 125-day average | −10% … +10% |
 * | Força (RSI 14) | Ibovespa | RSI as is |
 * | Máximas e mínimas | Ibovespa in its 52-week range | at the low … at the high |
 * | Volatilidade | Ibovespa 20-day vs. 1-year volatility | 1,5× … 0,5× |
 * | Dólar | USD/BRL, 20-day change | +5% … −5% |
 * | Aversão global | VIX | 35 … 12 |
 *
 * A reading whose series is missing or too short is left out of the average
 * rather than guessed.
 */

import type { Point } from "./sources.ts";

export const HIGHLIGHTS = [
  { id: "ibov", symbol: "IBOV", name: "Ibovespa", remoteId: "^BVSP", unit: "points" },
  { id: "usd", symbol: "DÓLAR", name: "Dólar comercial", remoteId: "BRL=X", unit: "currency" },
  { id: "ifix", symbol: "IFIX", name: "Índice de fundos imobiliários", remoteId: "IFIX.SA", unit: "points" },
  { id: "spx", symbol: "S&P 500", name: "Standard & Poor's 500", remoteId: "^GSPC", unit: "points" },
] as const;

export type HighlightId = (typeof HIGHLIGHTS)[number]["id"];

export type Highlight = {
  id: HighlightId;
  symbol: string;
  name: string;
  value: number;
  unit: "points" | "currency";
  /** Percentage points against the previous close. */
  changePercent: number;
  /** Date of the last close (today's while the session is open). */
  date: string;
};

const values = (points: Point[]) => points.map((point) => Number(point.value)).filter((value) => Number.isFinite(value) && value > 0);
const round = (value: number, digits: number) => Number(value.toFixed(digits));
const clamp = (value: number, low = 0, high = 100) => Math.min(high, Math.max(low, value));

/** Last price and its change against the previous close. */
export function buildHighlight(
  spec: (typeof HIGHLIGHTS)[number],
  quote: { price: string; previousClose: string; date: string },
): Highlight | null {
  const last = Number(quote.price);
  const previous = Number(quote.previousClose);
  if (!(last > 0) || !(previous > 0)) return null;
  return {
    id: spec.id,
    symbol: spec.symbol,
    name: spec.name,
    value: round(last, spec.unit === "currency" ? 4 : 2),
    unit: spec.unit,
    changePercent: round((last / previous - 1) * 100, 2),
    date: quote.date,
  };
}

// --------------------------------------------------------------- sentiment

export type SentimentReading = {
  key: "trend" | "rsi" | "range" | "volatility" | "dollar" | "global";
  label: string;
  /** 0 (fear) to 100 (euphoria). */
  score: number;
  /** What was measured, in words: "Ibovespa 4,2% acima da média de 125 dias". */
  detail: string;
};

export type Sentiment = {
  score: number;
  label: "Medo extremo" | "Medo" | "Neutro" | "Otimismo" | "Euforia";
  interpretation: string;
  readings: SentimentReading[];
  /** Last Ibovespa close used. */
  date: string | null;
};

const pct = (value: number) => `${Math.abs(value).toFixed(1).replace(".", ",")}%`;

export function sma(series: number[], length: number): number | null {
  if (series.length < length) return null;
  return series.slice(-length).reduce((sum, value) => sum + value, 0) / length;
}

/** Wilder's RSI over the whole series, read at the end. */
export function rsi(series: number[], length = 14): number | null {
  if (series.length <= length) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= length; i++) {
    const change = series[i]! - series[i - 1]!;
    if (change > 0) gain += change;
    else loss -= change;
  }
  gain /= length;
  loss /= length;
  for (let i = length + 1; i < series.length; i++) {
    const change = series[i]! - series[i - 1]!;
    gain = (gain * (length - 1) + Math.max(change, 0)) / length;
    loss = (loss * (length - 1) + Math.max(-change, 0)) / length;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

/** Standard deviation of daily log returns over the last `length` days. */
export function volatility(series: number[], length: number): number | null {
  if (series.length <= length) return null;
  const window = series.slice(-(length + 1));
  const returns = window.slice(1).map((value, i) => Math.log(value / window[i]!));
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  return Math.sqrt(returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1));
}

function labelOf(score: number): Sentiment["label"] {
  if (score < 25) return "Medo extremo";
  if (score < 45) return "Medo";
  if (score <= 55) return "Neutro";
  if (score <= 75) return "Otimismo";
  return "Euforia";
}

const SENTENCE: Record<Sentiment["label"], string> = {
  "Medo extremo": "Investidores na defensiva, com aversão forte a risco.",
  Medo: "Mercado cauteloso, com viés de baixa no curto prazo.",
  Neutro: "Mercado sem direção clara no curto prazo.",
  Otimismo: "Mercado caminhando para alta no curto prazo.",
  Euforia: "Apetite a risco alto: atenção a exageros.",
};

export function buildSentiment(input: { ibovespa: Point[]; usdbrl: Point[]; vix: Point[] }): Sentiment | null {
  const ibov = values(input.ibovespa);
  const usd = values(input.usdbrl);
  const vix = values(input.vix);
  const readings: SentimentReading[] = [];

  const last = ibov.at(-1);
  const average = sma(ibov, 125);
  if (last && average) {
    const gap = last / average - 1;
    readings.push({
      key: "trend",
      label: "Tendência",
      score: clamp(50 + gap * 500),
      detail: `Ibovespa ${pct(gap * 100)} ${gap >= 0 ? "acima" : "abaixo"} da média de 125 dias`,
    });
  }

  const strength = rsi(ibov.slice(-120));
  if (strength !== null) {
    readings.push({
      key: "rsi",
      label: "Força",
      score: clamp(strength),
      detail: `IFR de 14 dias em ${Math.round(strength)}`,
    });
  }

  if (last && ibov.length >= 60) {
    const year = ibov.slice(-252);
    const low = Math.min(...year);
    const high = Math.max(...year);
    const position = high > low ? (last - low) / (high - low) : 0.5;
    readings.push({
      key: "range",
      label: "Máximas e mínimas",
      score: clamp(position * 100),
      detail: `Ibovespa a ${Math.round(position * 100)}% do caminho entre a mínima e a máxima de 52 semanas`,
    });
  }

  const shortVol = volatility(ibov, 20);
  const longVol = volatility(ibov.slice(-253), Math.min(252, ibov.length - 1));
  if (shortVol && longVol && ibov.length > 120) {
    const ratio = shortVol / longVol;
    readings.push({
      key: "volatility",
      label: "Volatilidade",
      score: clamp(50 - (ratio - 1) * 100),
      detail: `Oscilação dos últimos 20 dias em ${ratio.toFixed(2).replace(".", ",")}× a média do ano`,
    });
  }

  if (usd.length > 20) {
    const change = usd.at(-1)! / usd.at(-21)! - 1;
    readings.push({
      key: "dollar",
      label: "Dólar",
      score: clamp(50 - change * 1000),
      detail: `Dólar ${change >= 0 ? "subiu" : "caiu"} ${pct(change * 100)} em 20 pregões`,
    });
  }

  const fear = vix.at(-1);
  if (fear) {
    readings.push({
      key: "global",
      label: "Aversão global",
      score: clamp(((35 - fear) / (35 - 12)) * 100),
      detail: `VIX, o índice do medo de Wall Street, em ${fear.toFixed(1).replace(".", ",")}`,
    });
  }

  if (readings.length === 0) return null;
  const rounded = readings.map((reading) => ({ ...reading, score: Math.round(reading.score) }));
  const score = Math.round(rounded.reduce((sum, reading) => sum + reading.score, 0) / rounded.length);
  const label = labelOf(score);

  return {
    score,
    label,
    interpretation: SENTENCE[label],
    readings: rounded,
    date: input.ibovespa.at(-1)?.date ?? null,
  };
}
