/**
 * The platform's spreadsheet format, in XLSX or CSV.
 *
 * One table per sheet, one row per entry, a header row on top:
 *
 *   Data | Descrição | Valor | Tipo | Categoria | Situação | Observação
 *
 * Only Data, Descrição and Valor are required. `Tipo` is "Receita" or
 * "Despesa" (without it, the sign of `Valor` decides). `Categoria` is a name
 * or "Pai > Filho". `Situação` is "Pago" or "Pendente". Header names are
 * matched without accents or case, and a few common synonyms are accepted,
 * but the format is this one: the downloadable template (`template.ts`) is
 * the reference, not any particular person's spreadsheet.
 */

import { createHash } from "node:crypto";

import { isDay, makeDay, type Day } from "./dates.ts";

/** A cell as the reader gives it: numbers stay text (never float), dates are `Date`. */
export type Cell = string | Date | boolean | number | null | undefined;
export type Grid = Cell[][];

export type SheetRow = {
  sheet: string;
  date: Day;
  description: string;
  /** Signed decimal string: negative leaves the account. */
  amount: string;
  status: "paid" | "pending";
  categoryName: string | null;
  notes: string | null;
  externalId: string;
};

export type SheetSummary = { name: string; rows: number; income: string; expense: string };
export type SpreadsheetResult = { rows: SheetRow[]; sheets: SheetSummary[]; errors: string[] };

export const COLUMNS = ["Data", "Descrição", "Valor", "Tipo", "Categoria", "Situação", "Observação"] as const;

export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[:*]+$/, "")
    .trim();

// ------------------------------------------------------------------- values

/**
 * `"1.234,56"`, `"-1234.56"`, `"R$ 10,00"`, `"(10,00)"`, `"350.0"` → decimal.
 * A raw spreadsheet number with a long fraction (a formula result such as
 * `"55.909999"`) is rounded half-up to cents.
 */
export function parseNumber(raw: string): string | null {
  let text = raw.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.startsWith("-")) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.startsWith("+")) text = text.slice(1);
  if (text.endsWith("-")) {
    negative = !negative;
    text = text.slice(0, -1);
  }
  let whole: string;
  let fraction: string;
  const raw3 = /^(\d+)\.(\d{3,})$/.exec(text);
  if (raw3 && !/^\d{1,3}(\.\d{3})+$/.test(text)) {
    const digits = raw3[2]!;
    let cents = BigInt(raw3[1]!) * 100n + BigInt(digits.slice(0, 2));
    if (Number(digits[2]) >= 5) cents += 1n;
    whole = (cents / 100n).toString();
    fraction = String(cents % 100n).padStart(2, "0");
  } else {
    const match = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(text);
    if (!match) return null;
    whole = match[1]!.replace(/[.,]/g, "");
    if (!/^\d+$/.test(whole || "0")) return null;
    fraction = (match[2] ?? "").padEnd(2, "0");
  }
  const value = `${BigInt(whole || "0")}.${fraction}`;
  return negative && value !== "0.00" ? `-${value}` : value;
}

/** `dd/mm/aaaa`, `dd-mm-aaaa`, `aaaa-mm-dd`, `dd/mm/aa`. */
export function parseDate(raw: string): Day | null {
  const text = raw.trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) {
    const day = `${match[1]}-${match[2]}-${match[3]}`;
    return isDay(day) ? day : null;
  }
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(text);
  if (!match) return null;
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  const day = makeDay(year, Number(match[2]), Number(match[1]));
  return isDay(day) ? day : null;
}

function text(cell: Cell): string {
  if (cell === null || cell === undefined || cell instanceof Date) return "";
  return String(cell).trim();
}

function cellDay(cell: Cell): Day | null {
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return null;
    const day = cell.toISOString().slice(0, 10);
    const year = Number(day.slice(0, 4));
    return isDay(day) && year >= 1990 && year <= 2100 ? day : null;
  }
  return parseDate(text(cell));
}

// ----------------------------------------------------------------- headers

const HEADERS = {
  date: new Set(["data", "date", "data do lancamento", "data lancamento", "vencimento", "data de vencimento"]),
  description: new Set(["descricao", "description", "historico", "lancamento"]),
  amount: new Set(["valor", "amount", "valor (r$)", "valor r$"]),
  kind: new Set(["tipo", "natureza"]),
  category: new Set(["categoria", "category"]),
  status: new Set(["situacao", "status"]),
  notes: new Set(["observacao", "observacoes", "obs", "nota", "notas"]),
};

type Columns = Record<keyof typeof HEADERS, number>;

function headerColumns(row: Cell[]): Columns | null {
  const names = row.map((cell) => normalize(text(cell)));
  const columns = Object.fromEntries(
    Object.entries(HEADERS).map(([key, set]) => [key, names.findIndex((name) => set.has(name))]),
  ) as Columns;
  return columns.date >= 0 && columns.description >= 0 && columns.amount >= 0 ? columns : null;
}

function rowKind(value: string): "income" | "expense" | null {
  const word = normalize(value);
  if (!word) return null;
  if (/^(receita|entrada|credito|recebimento)/.test(word)) return "income";
  if (/^(despesa|saida|debito|pagamento|gasto)/.test(word)) return "expense";
  return null;
}

function rowStatus(value: string): "paid" | "pending" | null {
  const word = normalize(value);
  if (!word) return "paid";
  if (/^(pago|paga|recebid|efetivad|ok|sim|x)/.test(word)) return "paid";
  if (/^(pendente|a pagar|a receber|aberto|agendad|nao)/.test(word)) return "pending";
  return null;
}

function hashId(key: string, date: Day, amount: string, description: string, nth: number): string {
  return "h:" + createHash("sha256").update(`${key}|${date}|${amount}|${description.toLowerCase()}|${nth}`).digest("hex").slice(0, 24);
}

function sumCents(values: string[]): string {
  let total = 0n;
  for (const value of values) {
    const [whole, fraction = "00"] = value.split(".");
    total += BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  }
  return `${total / 100n}.${String(total % 100n).padStart(2, "0")}`;
}

// ------------------------------------------------------------------- sheets

/**
 * One sheet. The header is the first row (of the first ten) that has Data,
 * Descrição and Valor, so a title line above the table is fine. Empty rows
 * are skipped; a row with a value but no date or description is an error
 * the person sees in the preview, never a silent guess.
 */
export function parseSheet(name: string, grid: Grid, accountKey: string): { rows: SheetRow[]; summary: SheetSummary; errors: string[] } {
  const label = name || "Planilha";
  const rows: SheetRow[] = [];
  const errors: string[] = [];
  const headerIndex = grid.slice(0, 10).findIndex((row) => headerColumns(row) !== null);
  if (headerIndex < 0) return { rows, errors, summary: { name, rows: 0, income: "0.00", expense: "0.00" } };
  const columns = headerColumns(grid[headerIndex]!)!;

  const seen = new Map<string, number>();
  for (const [offset, row] of grid.slice(headerIndex + 1).entries()) {
    const line = headerIndex + offset + 2;
    const description = text(row[columns.description]).replace(/\s+/g, " ");
    const valueText = text(row[columns.amount]);
    if (!description && !valueText && !(row[columns.date] instanceof Date) && !text(row[columns.date])) continue;

    const date = cellDay(row[columns.date]);
    const amount = parseNumber(valueText);
    const problems = [!date && "data", !description && "descrição", (!amount || amount === "0.00") && "valor"].filter(Boolean);
    if (problems.length > 0) {
      errors.push(`${label}, linha ${line}: ${problems.join(", ")} ${problems.length === 1 ? "ilegível ou vazia" : "ilegíveis ou vazias"}.`);
      continue;
    }

    const kindText = columns.kind >= 0 ? text(row[columns.kind]) : "";
    const kind = rowKind(kindText);
    if (kindText && !kind) {
      errors.push(`${label}, linha ${line}: tipo “${kindText}” não reconhecido (use Receita ou Despesa).`);
      continue;
    }
    const absolute = amount!.replace("-", "");
    // With a Tipo, it decides; without it, the sign does (negative = despesa).
    const signed = kind === "income" ? absolute : kind === "expense" ? `-${absolute}` : amount!;

    const statusText = columns.status >= 0 ? text(row[columns.status]) : "";
    const status = rowStatus(statusText);
    if (!status) {
      errors.push(`${label}, linha ${line}: situação “${statusText}” não reconhecida (use Pago ou Pendente).`);
      continue;
    }

    const key = `${date}|${signed}|${description}`;
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    rows.push({
      sheet: name,
      date: date!,
      description,
      amount: signed,
      status,
      categoryName: columns.category >= 0 ? text(row[columns.category]) || null : null,
      notes: columns.notes >= 0 ? text(row[columns.notes]) || null : null,
      // Sheet name in the key: the same line in "Janeiro" and "Fevereiro" are two entries.
      externalId: hashId(name ? `${accountKey}|${name}` : accountKey, date!, signed, description, nth),
    });
  }

  const income = rows.filter((r) => !r.amount.startsWith("-")).map((r) => r.amount);
  const expense = rows.filter((r) => r.amount.startsWith("-")).map((r) => r.amount.slice(1));
  return { rows, errors, summary: { name, rows: rows.length, income: sumCents(income), expense: sumCents(expense) } };
}

export function parseWorkbook(sheets: { sheet: string; data: Grid }[], accountKey: string): SpreadsheetResult {
  const result: SpreadsheetResult = { rows: [], sheets: [], errors: [] };
  for (const { sheet, data } of sheets) {
    if (normalize(sheet) === "instrucoes") continue; // the template's own help sheet
    const parsed = parseSheet(sheet, data, accountKey);
    result.errors.push(...parsed.errors);
    if (parsed.rows.length === 0) continue;
    result.rows.push(...parsed.rows);
    result.sheets.push(parsed.summary);
  }
  if (result.rows.length === 0 && result.errors.length === 0) {
    result.errors.push("Nenhuma tabela no formato Hynor encontrada. Use o modelo: colunas Data, Descrição e Valor (Tipo, Categoria, Situação e Observação são opcionais).");
  }
  return result;
}

/** CSV as a one-sheet grid: `;` or `,`, with quotes. */
export function csvGrid(content: string): Grid {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const sample = lines.find((line) => line.trim() !== "") ?? "";
  const separator = (sample.match(/;/g)?.length ?? 0) >= (sample.match(/,/g)?.length ?? 0) ? ";" : ",";
  return lines.map((line) => {
    const out: string[] = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else quoted = !quoted;
      } else if (ch === separator && !quoted) {
        out.push(current.trim());
        current = "";
      } else current += ch;
    }
    out.push(current.trim());
    return out;
  });
}

/** Where a category name points: "Mercado" or "Alimentação > Mercado". */
export function matchCategory(
  name: string,
  kind: "income" | "expense",
  categories: { id: string; name: string; kind: string; parentId: string | null; archivedAt?: Date | null }[],
): string | null {
  const parts = name.split(/>|›/).map((part) => normalize(part)).filter(Boolean);
  if (parts.length === 0) return null;
  const live = categories.filter((c) => c.kind === kind && !c.archivedAt);
  const leaf = parts.at(-1)!;
  const candidates = live.filter((c) => normalize(c.name) === leaf);
  if (parts.length > 1) {
    const parent = parts.at(-2)!;
    const exact = candidates.find((c) => c.parentId && normalize(live.find((p) => p.id === c.parentId)?.name ?? "") === parent);
    if (exact) return exact.id;
    return null; // "Pai > Filho" that does not exist is a new category, not a guess
  }
  return (candidates.find((c) => !c.parentId) ?? candidates[0])?.id ?? null;
}
