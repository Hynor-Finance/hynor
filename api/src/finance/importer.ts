/**
 * Bank statements in, as rows to review before anything is saved.
 *
 * OFX: the `<STMTTRN>` blocks every Brazilian bank exports (SGML or XML).
 * Spreadsheets (XLSX and CSV) follow the platform format in `spreadsheet.ts`.
 */

import { createHash } from "node:crypto";

import { isDay, type Day } from "./dates.ts";
import { normalize, parseNumber } from "./spreadsheet.ts";

export { parseNumber };

export type ParsedRow = {
  date: Day;
  description: string;
  /** Signed decimal string: negative leaves the account. */
  amount: string;
  /** Bank id (FITID) when the file has one, else a hash of the content. */
  externalId: string;
};

export type ParseResult = { rows: ParsedRow[]; errors: string[] };

function hashId(accountKey: string, date: Day, amount: string, description: string, nth: number): string {
  return (
    "h:" +
    createHash("sha256").update(`${accountKey}|${date}|${amount}|${description.toLowerCase()}|${nth}`).digest("hex").slice(0, 24)
  );
}

function tag(block: string, name: string): string | null {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, "i").exec(block);
  return match ? match[1]!.trim() : null;
}

export function parseOfx(text: string, accountKey: string): ParseResult {
  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  if (blocks.length === 0) errors.push("Nenhuma transação encontrada no arquivo OFX.");
  for (const [index, raw] of blocks.entries()) {
    const block = raw.split(/<\/STMTTRN>/i)[0]!;
    const posted = tag(block, "DTPOSTED");
    const amount = tag(block, "TRNAMT");
    const date = posted && /^\d{8}/.test(posted) ? `${posted.slice(0, 4)}-${posted.slice(4, 6)}-${posted.slice(6, 8)}` : null;
    const value = amount ? parseNumber(amount) : null;
    if (!date || !isDay(date) || !value) {
      errors.push(`Transação ${index + 1}: data ou valor ilegível.`);
      continue;
    }
    const description = (tag(block, "MEMO") || tag(block, "NAME") || "Sem descrição").replace(/\s+/g, " ");
    const fitid = tag(block, "FITID");
    rows.push({ date, description, amount: value, externalId: fitid ? `ofx:${fitid}` : hashId(accountKey, date, value, description, index) });
  }
  return { rows, errors };
}

/** First rule whose pattern appears in the description (case and accents ignored). */
export function matchRule(description: string, rules: { pattern: string; categoryId: string }[]): string | null {
  const text = normalize(description);
  for (const rule of rules) if (text.includes(normalize(rule.pattern))) return rule.categoryId;
  return null;
}
