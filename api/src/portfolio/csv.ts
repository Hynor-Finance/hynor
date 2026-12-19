/**
 * CSV of trades → entries.
 *
 * Every broker exports differently, so columns are found by header name, not
 * position — in Portuguese or English, with or without accents. The B3
 * investor area export ("Data do Negócio", "Tipo de Movimentação", "Código de
 * Negociação", "Quantidade", "Preço") works as saved, and so does a sheet
 * someone typed by hand.
 *
 * Pure: text in, rows and line-numbered errors out. Nothing here touches the
 * database; the service decides what to do with the result.
 */

import { parseTitle, titleSymbol } from "../common/tesouro-titles.ts";
import { formatCnpj, normalizeCnpj } from "../common/cnpj.ts";
import { MONEY, PRICE, QTY } from "../common/decimal.ts";

export const ASSET_CLASSES = [
  "stocks",
  "etf",
  "reit",
  "fixed",
  "crypto",
  "bdr",
  "stocks-us",
  "reits-us",
  "funds",
  "pension",
  "treasury",
  "cash",
  "other",
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type CsvRow = {
  /** Line in the file, 1-based, header included — what a spreadsheet shows. */
  line: number;
  date: string;
  symbol: string;
  type: "buy" | "sell";
  quantity: string;
  price: string;
  fees: string;
  assetClass?: AssetClass;
  name?: string;
};

export type CsvError = { line: number; message: string };
export type CsvResult = { rows: CsvRow[]; errors: CsvError[] };

type Field = "date" | "symbol" | "type" | "quantity" | "price" | "fees" | "assetClass" | "name";

const ALIASES: Record<Field, string[]> = {
  date: ["data", "date", "data do negocio", "data da operacao", "data do pregao", "data pregao", "data da transacao"],
  symbol: ["ativo", "ticker", "codigo", "codigo de negociacao", "simbolo", "symbol", "papel", "codigo do ativo"],
  type: ["tipo", "operacao", "tipo de movimentacao", "tipo de operacao", "c/v", "cv", "side", "type", "compra/venda", "movimentacao"],
  quantity: ["quantidade", "qtd", "qtde", "quantity", "qty", "quant"],
  price: ["preco", "preco unitario", "price", "valor unitario", "cotacao", "preco medio", "unit price"],
  fees: ["taxas", "taxa", "custos", "outros custos", "corretagem", "fees", "fee", "custo"],
  assetClass: ["classe", "tipo de ativo", "classe do ativo", "class", "asset class", "categoria"],
  name: ["nome", "name", "descricao", "nome do ativo"],
};

const REQUIRED: Field[] = ["date", "symbol", "quantity", "price"];
const FIELD_LABEL: Record<Field, string> = {
  date: "data",
  symbol: "ativo (ticker)",
  type: "tipo",
  quantity: "quantidade",
  price: "preço",
  fees: "taxas",
  assetClass: "classe",
  name: "nome",
};

export function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** RFC 4180 fields: quotes, doubled quotes, delimiters and newlines inside quotes. */
export function splitCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** The candidate that splits the header line into the most columns. */
function detectDelimiter(headerLine: string): string {
  const candidates = [";", ",", "\t"];
  return candidates.reduce((best, candidate) =>
    headerLine.split(candidate).length > headerLine.split(best).length ? candidate : best,
  );
}

/**
 * `"1.234,56"` → `"1234.56"`; `"R$ 36,80"` → `"36.80"`; `"0.02"` stays.
 * With both separators, the last one is the decimal. With only dots, a
 * thousands pattern (`1.000`, `12.500.000`) is read as thousands — in a
 * Brazilian file that is what it means. `null` when it is not a number.
 */
export function parseLocaleNumber(raw: string): string | null {
  let value = raw.replace(/R\$|US\$|\$|\s| /g, "");
  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }
  if (value.startsWith("-")) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith("+")) value = value.slice(1);
  if (!/^[\d.,]+$/.test(value) || !/\d/.test(value)) return null;

  const lastDot = value.lastIndexOf(".");
  const lastComma = value.lastIndexOf(",");
  let normalized: string;

  if (lastDot !== -1 && lastComma !== -1) {
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = value.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma !== -1) {
    if ((value.match(/,/g) ?? []).length > 1) normalized = value.split(",").join("");
    else normalized = value.replace(",", ".");
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(value)) {
    // A thousands group never starts at zero: "0.002" is two thousandths.
    normalized = value.split(".").join("");
  } else {
    normalized = value;
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  normalized = normalized.replace(/^0+(?=\d)/, "");
  return negative ? `-${normalized}` : normalized;
}

/** `DD/MM/AAAA`, `DD/MM/AA`, `DD-MM-AAAA`, `AAAA-MM-DD` → `AAAA-MM-DD`, validated. */
export function parseDate(raw: string): string | null {
  const value = raw.trim().split(/[ T]/)[0]!;
  let year: number, month: number, day: number;

  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (match) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else {
    match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(value);
    if (!match) return null;
    [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (year < 100) year += 2000;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseType(raw: string): "buy" | "sell" | null {
  const value = normalizeHeader(raw);
  if (/^(c|compra|buy|b|credito|entrada)$/.test(value) || value.startsWith("compra")) return "buy";
  if (/^(v|venda|sell|s|debito|saida)$/.test(value) || value.startsWith("venda")) return "sell";
  return null;
}

const CLASS_WORDS: [RegExp, AssetClass][] = [
  [/^(acao|acoes|acoes brasil|stock br)$/, "stocks"],
  [/^(fii|fiis|fundo imobiliario|fundos imobiliarios)$/, "reit"],
  [/^(etf|etfs)/, "etf"],
  [/^(bdr|bdrs)$/, "bdr"],
  [/^(cripto|criptomoeda|crypto|criptomoedas)$/, "crypto"],
  [/^(renda fixa|cdb|lci|lca|debenture)/, "fixed"],
  [/^(tesouro|tesouro direto)/, "treasury"],
  [/^(previdencia|pgbl|vgbl)/, "pension"],
  [/^(fundo|fundos|fundos de investimento)/, "funds"],
  [/^(stocks?|acoes eua|us stock)$/, "stocks-us"],
  [/^(reits?)$/, "reits-us"],
];

function parseClass(raw: string): AssetClass | undefined {
  const value = normalizeHeader(raw);
  if ((ASSET_CLASSES as readonly string[]).includes(value)) return value as AssetClass;
  return CLASS_WORDS.find(([pattern]) => pattern.test(value))?.[1];
}

/** `PETR4F` (mercado fracionário) is the same asset as `PETR4`. */
export function normalizeSymbol(raw: string): string {
  const symbol = raw.trim().toUpperCase().replace(/\s+/g, " ");
  // A fund is identified by its CNPJ, typed however: one printed form.
  if (/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(symbol)) {
    const cnpj = normalizeCnpj(symbol);
    if (cnpj) return formatCnpj(cnpj);
  }
  // A Tesouro title, typed by its name or the legacy one: its code.
  if (/^(TD-|TESOURO |LFT|LTN|NTN)/.test(symbol)) {
    const title = parseTitle(symbol);
    if (title) return titleSymbol(title);
  }
  return /^[A-Z]{4}\d{1,2}F$/.test(symbol) ? symbol.slice(0, -1) : symbol;
}

function decimals(value: string): number {
  return value.split(".")[1]?.length ?? 0;
}

function locate(header: string[]): Partial<Record<Field, number>> {
  const normalized = header.map(normalizeHeader);
  const found: Partial<Record<Field, number>> = {};
  const taken = new Set<number>();

  // Exact names first, so "Preço" wins over a later "Preço médio".
  for (const field of Object.keys(ALIASES) as Field[]) {
    const index = normalized.findIndex((name, i) => !taken.has(i) && ALIASES[field].includes(name));
    if (index !== -1) {
      found[field] = index;
      taken.add(index);
    }
  }
  return found;
}

export function parseTradesCsv(text: string): CsvResult {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const table = splitCsv(clean, detectDelimiter(firstLine));
  const errors: CsvError[] = [];
  const rows: CsvRow[] = [];

  const header = table[0];
  if (!header || header.every((cell) => cell.trim() === "")) {
    return { rows, errors: [{ line: 1, message: "O arquivo está vazio." }] };
  }

  const columns = locate(header);
  const missing = REQUIRED.filter((field) => columns[field] === undefined);
  if (missing.length > 0) {
    return {
      rows,
      errors: [
        {
          line: 1,
          message: `Não encontrei a coluna de ${missing.map((field) => FIELD_LABEL[field]).join(", ")}. Cabeçalho lido: ${header.join(" | ")}`,
        },
      ],
    };
  }

  table.slice(1).forEach((cells, index) => {
    const line = index + 2;
    if (cells.every((cell) => cell.trim() === "")) return;
    const cell = (field: Field) => (columns[field] === undefined ? "" : (cells[columns[field]!] ?? "").trim());
    const fail = (message: string) => errors.push({ line, message });

    const date = parseDate(cell("date"));
    if (!date) return fail(`Data inválida: "${cell("date")}". Use DD/MM/AAAA.`);

    const symbol = normalizeSymbol(cell("symbol"));
    if (!symbol || symbol.length > 30) return fail("Ativo em branco ou longo demais.");

    const quantityRaw = parseLocaleNumber(cell("quantity"));
    if (quantityRaw === null) return fail(`Quantidade inválida: "${cell("quantity")}".`);
    const priceRaw = parseLocaleNumber(cell("price"));
    if (priceRaw === null || priceRaw.startsWith("-")) return fail(`Preço inválido: "${cell("price")}".`);
    const feesCell = cell("fees");
    const feesRaw = feesCell === "" ? "0" : parseLocaleNumber(feesCell);
    if (feesRaw === null || feesRaw.startsWith("-")) return fail(`Taxas inválidas: "${feesCell}".`);

    let type: "buy" | "sell";
    if (columns.type !== undefined && cell("type") !== "") {
      const parsed = parseType(cell("type"));
      if (!parsed) return fail(`Tipo "${cell("type")}" não reconhecido. Use Compra ou Venda.`);
      type = parsed;
    } else {
      // No type column: the sign of the quantity says it, as many exports do.
      type = quantityRaw.startsWith("-") ? "sell" : "buy";
    }

    const quantity = quantityRaw.replace(/^-/, "");
    if (Number(quantity) === 0) return fail("Quantidade zero.");
    if (Number(priceRaw) === 0) return fail("Preço zero.");
    if (decimals(quantity) > QTY) return fail(`Quantidade com mais de ${QTY} casas decimais.`);
    if (decimals(priceRaw) > PRICE) return fail(`Preço com mais de ${PRICE} casas decimais.`);
    if (decimals(feesRaw) > MONEY) return fail(`Taxas com mais de ${MONEY} casas decimais.`);

    const assetClass = cell("assetClass") ? parseClass(cell("assetClass")) : undefined;
    const name = cell("name").slice(0, 120) || undefined;

    rows.push({ line, date, symbol, type, quantity, price: priceRaw, fees: feesRaw, assetClass, name });
  });

  if (rows.length === 0 && errors.length === 0) errors.push({ line: 2, message: "Nenhuma linha de negociação no arquivo." });
  return { rows, errors };
}

const CRYPTO = new Set(["BTC", "ETH", "SOL", "USDT", "USDC", "ADA", "XRP", "DOGE", "BNB", "DOT", "MATIC", "POL", "LTC", "AVAX", "LINK", "TRX", "ATOM"]);
const B3_ETFS = new Set([
  "BOVA11", "IVVB11", "SMAL11", "HASH11", "NASD11", "SPXI11", "XINA11", "GOLD11", "DIVO11", "ECOO11",
  "PIBB11", "BBSD11", "FIND11", "MATB11", "ISUS11", "EURP11", "ACWI11", "WRLD11", "TECK11", "BOVV11",
  "BOVB11", "SPXB11", "QBTC11", "ETHE11", "BITH11", "B5P211", "IMAB11", "IRFM11", "FIXA11",
]);
/** Units: share certificates traded with an "11" suffix, like FIIs, but stocks. */
const B3_UNITS = new Set(["TAEE11", "KLBN11", "SANB11", "ALUP11", "BPAC11", "ENGI11", "SAPR11", "TIET11", "IGTI11", "CPLE11", "BRBI11", "AESB11"]);

/**
 * Best guess for an asset seen for the first time. Only a suggestion — the
 * import preview shows it, and the person fixes what is wrong before saving.
 */
export function guessAssetClass(symbol: string): AssetClass {
  if (CRYPTO.has(symbol)) return "crypto";
  if (/TESOURO|SELIC|IPCA|PREFIXADO|RENDA\+|EDUCA\+/.test(symbol)) return "treasury";
  if (B3_ETFS.has(symbol)) return "etf";
  if (B3_UNITS.has(symbol)) return "stocks";
  if (/^[A-Z]{4}3[2-59]$/.test(symbol)) return "bdr";
  if (/^[A-Z]{4}([3-8])$/.test(symbol)) return "stocks";
  if (/^[A-Z]{4}11$/.test(symbol)) return "reit";
  if (/^[A-Z]{1,5}$/.test(symbol)) return "stocks-us";
  return "other";
}
