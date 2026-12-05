import { ASSET_CLASSES, type AssetClass } from "./csv.ts";

export { ASSET_CLASSES, type AssetClass };

/** Same labels and order as the dashboard's `lib/asset-classes.ts`. */
export const CLASS_LABEL: Record<AssetClass, string> = {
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
  treasury: "Tesouro Direto",
  cash: "Caixa e reserva",
  other: "Outros",
};

/** Avatar until real logos exist — one per class, the same in every list. */
export const CLASS_AVATAR: Record<AssetClass, string> = {
  stocks: "📈",
  etf: "🌎",
  reit: "🏢",
  fixed: "🏛️",
  crypto: "₿",
  bdr: "🌐",
  "stocks-us": "🇺🇸",
  "reits-us": "🏙️",
  funds: "💼",
  pension: "🛡️",
  treasury: "🏛️",
  cash: "💰",
  other: "•",
};
