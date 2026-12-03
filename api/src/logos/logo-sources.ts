/**
 * Where each asset's logo comes from. Pure: no I/O, tested on its own.
 *
 * All three sources are free, keyless and public:
 *
 * - **B3** (stocks, FIIs, ETFs, BDRs, units): `icons.brapi.dev`, the static
 *   GitHub Pages site of github.com/brapi-dev/icons — ~3,200 SVGs by ticker.
 *   FIIs and ETFs usually carry the *manager's* logo (XP, Pátria, iShares),
 *   which is why the UI stamps the ticker on them.
 * - **US** (stocks, REITs, ETFs by plain ticker): Financial Modeling Prep's
 *   public image path.
 * - **Crypto**: CoinCap's static icon set, by symbol.
 *
 * Treasury, fixed income, funds and "other" have no brand to show: `null`,
 * and the UI keeps the asset-class icon.
 */

import type { AssetClass } from "../portfolio/asset-classes.ts";

export type LogoSource = { key: string; url: string };

/** B3 tickers: four letters, then 1–2 digits (`PETR4`, `MXRF11`, `AAPL34`). */
const B3 = /^[A-Z0-9]{4}\d{1,2}$/;
/** US tickers: letters, optionally a class suffix (`BRK.B`, `BRK-B`). */
const US = /^[A-Z]{1,5}([.-][A-Z])?$/;
const COIN = /^[A-Z0-9]{2,10}$/;

export function logoSource(assetClass: AssetClass, rawSymbol: string): LogoSource | null {
  const symbol = rawSymbol.trim().toUpperCase();

  if (assetClass === "crypto") {
    if (!COIN.test(symbol)) return null;
    const id = symbol.toLowerCase();
    return { key: `crypto-${id}`, url: `https://assets.coincap.io/assets/icons/${id}@2x.png` };
  }

  if (["stocks", "reit", "bdr", "etf", "stocks-us", "reits-us"].includes(assetClass)) {
    if (B3.test(symbol)) return { key: `b3-${symbol}`, url: `https://icons.brapi.dev/icons/${symbol}.svg` };
    if (assetClass !== "stocks" && assetClass !== "reit" && assetClass !== "bdr" && US.test(symbol)) {
      const ticker = symbol.replace(".", "-");
      return { key: `us-${ticker}`, url: `https://financialmodelingprep.com/image-stock/${ticker}.png` };
    }
  }

  return null;
}

/** Formats we pass on. Anything else (an HTML error page, say) is a miss. */
export const LOGO_TYPES = ["image/svg+xml", "image/png", "image/jpeg", "image/webp"] as const;
export type LogoType = (typeof LOGO_TYPES)[number];

export function logoType(contentType: string | null): LogoType | null {
  const type = ((contentType ?? "").split(";")[0] ?? "").trim().toLowerCase();
  return (LOGO_TYPES as readonly string[]).includes(type) ? (type as LogoType) : null;
}
