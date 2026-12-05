/**
 * Catalogo de classes de ativo.
 *
 * Fonte unica dos rotulos: a configuracao de distribuicao, a tabela de ativos
 * e o donut leem daqui. A API tem a mesma tabela em `api/src/portfolio/asset-classes.ts`.
 */

import { ASSET_CLASSES, type AssetClass } from "@/types/domain";

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  stocks: "Ações Brasil",
  etf: "ETFs Internacionais",
  reit: "FIIs",
  fixed: "Renda Fixa",
  crypto: "Cripto",
  bdr: "BDRs",
  "stocks-us": "Stocks",
  "reits-us": "REITs",
  funds: "Fundos de Investimentos",
  pension: "Previdência",
  cash: "Caixa e reserva",
  treasury: "Tesouro Direto",
  other: "Outros",
};

/** Posição de cada classe na ordem canônica — usada para ordenar listas. */
export const ASSET_CLASS_ORDER: Record<AssetClass, number> = Object.fromEntries(
  ASSET_CLASSES.map((assetClass, index) => [assetClass, index]),
) as Record<AssetClass, number>;

export function labelOf(assetClass: AssetClass): string {
  return ASSET_CLASS_LABEL[assetClass];
}
