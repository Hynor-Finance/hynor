/**
 * The platform's spreadsheet, written: the downloadable template and any
 * list of entries in the same format (what the importer reads back).
 */

import writeXlsxFile, { type Row } from "write-excel-file/node";

import { isDay } from "./dates.ts";
import { COLUMNS } from "./spreadsheet.ts";

export type StandardRow = {
  date: string; // YYYY-MM-DD
  description: string;
  /** Positive decimal string. */
  amount: string;
  kind: "income" | "expense";
  category?: string | null;
  status?: "paid" | "pending";
  notes?: string | null;
};

const HEADER: Row = COLUMNS.map((value) => ({ value, fontWeight: "bold" as const }));
const WIDTHS = [{ width: 12 }, { width: 36 }, { width: 14 }, { width: 10 }, { width: 28 }, { width: 11 }, { width: 36 }];

function toRow(row: StandardRow): Row {
  if (!isDay(row.date)) throw new Error(`Data inválida para a planilha: ${row.date} (${row.description})`);
  if (!/^\d{1,16}\.\d{2}$/.test(row.amount)) throw new Error(`Valor inválido para a planilha: ${row.amount} (${row.description})`);
  return [
    // Dates as real dates (UTC midnight), shown dd/mm/aaaa.
    { value: new Date(`${row.date}T00:00:00Z`), type: Date, format: "dd/mm/yyyy" },
    { value: row.description, type: String },
    // A number so the spreadsheet can sum it; the importer reads it back to the cent.
    { value: Number(row.amount), type: Number, format: "#,##0.00" },
    { value: row.kind === "income" ? "Receita" : "Despesa", type: String },
    { value: row.category ?? "", type: String },
    { value: row.status === "pending" ? "Pendente" : "Pago", type: String },
    { value: row.notes ?? "", type: String },
  ];
}

const INSTRUCTIONS: Row[] = [
  [{ value: "Modelo de importação · Hynor Finanças", fontWeight: "bold" }],
  [""],
  ["Uma linha por lançamento. Pode ter várias abas (uma por mês, por exemplo), todas com o mesmo cabeçalho."],
  [""],
  [{ value: "Coluna", fontWeight: "bold" }, { value: "Obrigatória", fontWeight: "bold" }, { value: "Como preencher", fontWeight: "bold" }],
  ["Data", "Sim", "Data do lançamento (dd/mm/aaaa). Para contas pendentes, a data de vencimento."],
  ["Descrição", "Sim", "Texto livre: Aluguel, Salário, Mercado."],
  ["Valor", "Sim", "Valor positivo em reais (1.234,56). Sem a coluna Tipo, valor negativo é despesa."],
  ["Tipo", "Não", "Receita ou Despesa."],
  ["Categoria", "Não", "Nome da categoria (Moradia) ou Pai > Filho (Alimentação > Mercado). Categorias novas podem ser criadas na importação."],
  ["Situação", "Não", "Pago ou Pendente. Em branco = Pago."],
  ["Observação", "Não", "Texto livre."],
  [""],
  ["Antes de gravar, o painel mostra tudo para conferir. Reimportar o mesmo arquivo não duplica lançamentos."],
  ["Esta aba é ignorada na importação."],
];

const EXAMPLES: StandardRow[] = [
  { date: "2026-01-05", description: "Salário", amount: "5000.00", kind: "income", category: "Salário", status: "paid" },
  { date: "2026-01-10", description: "Aluguel", amount: "1800.00", kind: "expense", category: "Moradia > Aluguel", status: "paid" },
  { date: "2026-01-12", description: "Supermercado", amount: "432.18", kind: "expense", category: "Alimentação > Mercado", status: "paid" },
  { date: "2026-01-20", description: "Conta de luz", amount: "189.90", kind: "expense", category: "Moradia > Energia", status: "pending", notes: "Vence dia 20" },
];

/** Entries in the platform format, one sheet per name given (or a single "Lançamentos"). */
export async function writeStandard(sheets: { name: string; rows: StandardRow[] }[], withInstructions = true): Promise<Buffer> {
  return writeXlsxFile([
    ...sheets.map(({ name, rows }) => ({
      sheet: name.slice(0, 31),
      data: [HEADER, ...rows.map(toRow)],
      columns: WIDTHS,
      stickyRowsCount: 1,
    })),
    ...(withInstructions ? [{ sheet: "Instruções", data: INSTRUCTIONS, columns: [{ width: 14 }, { width: 12 }, { width: 100 }] }] : []),
  ]).toBuffer();
}

export function templateFile(): Promise<Buffer> {
  return writeStandard([{ name: "Lançamentos", rows: EXAMPLES }]);
}
