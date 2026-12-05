/**
 * Tesouro Direto title names: the code in the symbol (`TD-IPCA-2035`), the
 * Tesouro's own name and the legacy one. Here, without imports, because the
 * CSV import normalizes symbols with it and the market layer prices with it.
 */

/** Kind of title: code in the symbol, the name the Tesouro uses, and the legacy name. */
export const TITLE_KINDS = [
  { code: "SELIC", name: "Tesouro Selic", legacy: "LFT" },
  { code: "PRE", name: "Tesouro Prefixado", legacy: "LTN" },
  { code: "PRE-JS", name: "Tesouro Prefixado com Juros Semestrais", legacy: "NTN-F" },
  { code: "IPCA", name: "Tesouro IPCA+", legacy: "NTN-B Principal" },
  { code: "IPCA-JS", name: "Tesouro IPCA+ com Juros Semestrais", legacy: "NTN-B" },
  { code: "IGPM-JS", name: "Tesouro IGPM+ com Juros Semestrais", legacy: "NTN-C" },
  { code: "RENDA", name: "Tesouro Renda+ Aposentadoria Extra", legacy: "NTN-B1" },
  { code: "EDUCA", name: "Tesouro Educa+", legacy: "NTN-B1" },
] as const;
export type TitleCode = (typeof TITLE_KINDS)[number]["code"];

export const BY_NAME = new Map<string, TitleCode>(TITLE_KINDS.map((kind) => [kind.name, kind.code]));
const BY_CODE = new Map<TitleCode, (typeof TITLE_KINDS)[number]>(TITLE_KINDS.map((kind) => [kind.code, kind]));

export type TitleRef = { code: TitleCode; year: number };

export const titleSymbol = (title: TitleRef) => `TD-${title.code}-${title.year}`;
export const titleKey = (title: TitleRef) => `tesouro:${title.code}-${title.year}`;
export const titleName = (title: TitleRef) => `${BY_CODE.get(title.code)!.name} ${title.year}`;

/**
 * A title from whatever the person typed: the code (`TD-IPCA-2035`), the
 * Tesouro's name (`Tesouro IPCA+ 2035`), the legacy name (`NTN-B Principal
 * 2035`), any case, with or without accents. `null` when no kind or year is
 * recognisable — the asset then stays on its last trade price.
 */
export function parseTitle(text: string): TitleRef | null {
  const upper = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

  const direct = /^TD-(SELIC|PRE-JS|PRE|IPCA-JS|IPCA|IGPM-JS|RENDA|EDUCA)-(\d{4})$/.exec(upper);
  if (direct) return { code: direct[1] as TitleCode, year: Number(direct[2]) };

  const years = upper.match(/\b20\d{2}\b/g);
  if (!years) return null;
  const year = Number(years.at(-1));
  const coupons = /JUROS|SEMESTR|\bJS\b/.test(upper);
  const has = (pattern: RegExp) => pattern.test(upper);

  let code: TitleCode | null = null;
  if (has(/EDUCA/)) code = "EDUCA";
  else if (has(/RENDA\s*\+|RENDA MAIS|APOSENTADORIA/)) code = "RENDA";
  else if (has(/SELIC|\bLFT\b/)) code = "SELIC";
  else if (has(/IGPM|IGP-M|NTN-?C\b/)) code = "IGPM-JS";
  else if (has(/NTN-?B\b/)) code = has(/PRINCIPAL/) ? "IPCA" : "IPCA-JS";
  else if (has(/IPCA/)) code = coupons ? "IPCA-JS" : "IPCA";
  else if (has(/NTN-?F\b/)) code = "PRE-JS";
  else if (has(/PREFIXADO|PRE-FIXADO|\bLTN\b/)) code = coupons ? "PRE-JS" : "PRE";
  return code ? { code, year } : null;
}

