/**
 * Exportacao em CSV a partir dos mesmos dados que as telas mostram.
 *
 * Formato do Excel em pt-BR: `;` entre colunas, virgula decimal, CRLF entre
 * linhas e BOM no inicio — sem o BOM o Excel le o arquivo como Latin-1 e
 * "Ações" vira "AÃ§Ãµes". Valores saem do texto decimal da API, sem passar por
 * float: o que esta no arquivo e exatamente o que esta no banco.
 */

import type { AssetClass, DeclaredAsset, Decimal, DividendPayment, IncomeTaxMonth, Position, Transaction } from "@/types/domain";

const SEPARATOR = ";";
const BOM = "﻿";

type Cell = string | number | null;

/** `"1234.5"` -> `"1234,5"`. Sem separador de milhar: planilha nao precisa. */
export function csvDecimal(value: Decimal): string {
  return value.replace(".", ",");
}

/** `"2026-03-10"` -> `"10/03/2026"`. */
export function csvDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

function escape(cell: Cell): string {
  const text = cell === null ? "" : String(cell);
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  return BOM + [header, ...rows].map((row) => row.map(escape).join(SEPARATOR)).join("\r\n") + "\r\n";
}

type ClassLabel = (assetClass: AssetClass) => string;

const ENTRY_LABEL = { buy: "Compra", sell: "Venda", split: "Desdobramento" } as const;

export function transactionsCsv(transactions: readonly Transaction[], labelOf: ClassLabel): string {
  return toCsv(
    ["Data", "Tipo", "Ativo", "Nome", "Classe", "Quantidade", "Preço", "Taxas", "Total", "Proporção"],
    transactions.map((t) => [
      csvDate(t.date),
      t.type === "split" && t.ratio && t.ratio.to < t.ratio.from ? "Grupamento" : ENTRY_LABEL[t.type],
      t.symbol,
      t.name,
      labelOf(t.assetClass),
      csvDecimal(t.quantity),
      csvDecimal(t.price),
      csvDecimal(t.fees),
      csvDecimal(t.total),
      t.ratio ? `${t.ratio.from}:${t.ratio.to}` : null,
    ]),
  );
}

export function positionsCsv(positions: readonly Position[], labelOf: ClassLabel): string {
  return toCsv(
    ["Ativo", "Nome", "Classe", "Quantidade", "Preço médio", "Cotação", "Custo", "Valor", "Resultado", "Rentabilidade (%)", "% da carteira"],
    positions.map((p) => [
      p.symbol,
      p.name,
      labelOf(p.assetClass),
      csvDecimal(p.quantity),
      csvDecimal(p.averagePrice),
      csvDecimal(p.lastPrice),
      csvDecimal(p.cost),
      csvDecimal(p.value),
      csvDecimal(p.profit),
      csvDecimal(p.profitPercent.toFixed(2)),
      csvDecimal(p.share.toFixed(2)),
    ]),
  );
}

const KIND_LABEL = { dividendo: "Dividendo", jcp: "JCP", rendimento: "Rendimento", juros: "Juros" } as const;

export function dividendsCsv(payments: readonly DividendPayment[]): string {
  return toCsv(
    ["Ativo", "Nome", "Tipo", "Situação", "Data-com", "Pagamento", "Valor por cota", "Quantidade", "Bruto", "IR retido", "Líquido"],
    payments.map((p) => [
      p.symbol,
      p.name,
      KIND_LABEL[p.kind],
      p.status === "paid" ? "Pago" : "Anunciado",
      csvDate(p.exDate),
      p.payDate ? csvDate(p.payDate) : null,
      csvDecimal(p.perShare),
      csvDecimal(p.quantity),
      csvDecimal(p.gross),
      csvDecimal(p.withholding),
      csvDecimal(p.total),
    ]),
  );
}

/** Apuração mensal de renda variável, um mês por linha. */
export function incomeTaxCsv(months: readonly IncomeTaxMonth[]): string {
  return toCsv(
    [
      "Mês",
      "Vendas de ações",
      "Resultado ações",
      "Isento (até R$ 20 mil)",
      "Resultado ETF, BDR e units",
      "Resultado FII",
      "Resultado day trade",
      "Vendas cripto",
      "Resultado cripto",
      "IR devido",
      "IRRF compensado",
      "DARF 6015",
      "DARF 4600",
      "Para o mês seguinte",
      "Vencimento",
    ],
    months.map((m) => [
      `${m.month.slice(5, 7)}/${m.month.slice(0, 4)}`,
      csvDecimal(m.sharesSales),
      csvDecimal(m.sharesResult),
      m.sharesExempt ? "Sim" : "Não",
      csvDecimal(m.commonResult),
      csvDecimal(m.fiiResult),
      csvDecimal(m.daytradeResult),
      csvDecimal(m.cryptoSales),
      csvDecimal(m.cryptoResult),
      csvDecimal(m.tax),
      csvDecimal(m.irrf),
      csvDecimal(m.darf),
      csvDecimal(m.darfCrypto),
      csvDecimal(m.carried),
      csvDate(m.due),
    ]),
  );
}

/** Bens e Direitos: custo em 31/12 dos dois anos, como a declaração pede. */
export function declarationCsv(assets: readonly DeclaredAsset[], year: number): string {
  return toCsv(
    ["Grupo-código", "Ativo", "Classe", "Localização", "Discriminação", `Situação em 31/12/${year - 1}`, `Situação em 31/12/${year}`],
    assets.map((a) => [
      a.code,
      a.symbol,
      a.classLabel,
      a.abroad ? "Exterior" : "Brasil",
      a.description,
      csvDecimal(a.previous),
      csvDecimal(a.current),
    ]),
  );
}
