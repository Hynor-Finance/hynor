/**
 * Logos de ativo: qual pedir e como mostrar.
 *
 * Espelha a regra da API (`api/src/logos/logo-sources.ts`) so o bastante para
 * nao pedir o que a API ja sabe que nao existe — titulo publico, renda fixa,
 * fundo — e para saber, antes de a imagem chegar, como encaixa-la.
 *
 * A imagem vem sempre da propria API, nunca da fonte: o navegador pedir
 * direto a terceiros entregaria a lista de tickers da carteira a cada visita.
 */

import type { AssetClass } from "@/types/domain";

const B3 = /^[A-Z0-9]{4}\d{1,2}$/;
const US = /^[A-Z]{1,5}([.-][A-Z])?$/;
const COIN = /^[A-Z0-9]{2,10}$/;

const BRAZILIAN = new Set<AssetClass>(["stocks", "reit", "bdr"]);
const LISTED = new Set<AssetClass>(["stocks", "reit", "bdr", "etf", "stocks-us", "reits-us"]);

export function logoUrl(assetClass: AssetClass, rawSymbol: string): string | null {
  const symbol = rawSymbol.trim().toUpperCase();
  const ok =
    assetClass === "crypto"
      ? COIN.test(symbol)
      : LISTED.has(assetClass) && (B3.test(symbol) || (!BRAZILIAN.has(assetClass) && US.test(symbol)));
  return ok ? `/api/logos/${assetClass}/${encodeURIComponent(symbol)}` : null;
}

/**
 * Como a imagem encaixa. Os icones da B3 sao quadrados com fundo proprio e
 * preenchem a forma inteira; os americanos e os de cripto sao marcas soltas
 * em fundo transparente, e precisam de respiro sobre fundo claro — logo
 * escuro em fundo escuro some.
 */
export function logoFit(symbol: string): "cover" | "contain" {
  return B3.test(symbol.trim().toUpperCase()) ? "cover" : "contain";
}

/**
 * Selo com o ticker sobre o logo.
 *
 * FII e ETF trazem o logo da **gestora**: MXRF11 e XPLG11 mostram o mesmo
 * "XP". Sem o selo, duas linhas seguidas pareceriam o mesmo ativo.
 */
export function logoStamp(assetClass: AssetClass, symbol: string): string | null {
  if (assetClass !== "reit" && assetClass !== "etf" && assetClass !== "reits-us") return null;
  const upper = symbol.trim().toUpperCase();
  return B3.test(upper) ? upper.slice(0, 4) : upper.slice(0, 5);
}
