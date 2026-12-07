/**
 * Backup of one account's portfolio: assets, entries, fixed income contracts,
 * the investor plan and the dashboard layout.
 *
 * What it is not: market data (public, fetched again after a restore), the
 * login (password, 2FA, sessions) and the history of CSV imports. A restore
 * replaces the portfolio of the account it is restored into.
 *
 * Entries go as arrays, columns named in `columns`: a JSON object per entry
 * would spend most of the 2 MB request limit on repeated keys. As arrays it
 * holds some 30 thousand entries.
 */

import { z } from "zod";

import { ASSET_CLASSES } from "./asset-classes.ts";
import { INDEXERS, PRODUCTS } from "./fixed-income.ts";

export const BACKUP_FORMAT = "hynor-backup";
export const BACKUP_VERSION = 1;
export const ENTRY_COLUMNS = [
  "asset",
  "type",
  "date",
  "quantity",
  "price",
  "fees",
  "splitFrom",
  "splitTo",
] as const;

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data fora do formato AAAA-MM-DD.");
const number = (int: number, scale: number) =>
  z
    .string()
    .regex(
      new RegExp(`^\\d{1,${int}}(\\.\\d{1,${scale}})?$`),
      "Número fora do formato.",
    );
const widgetId = z
  .string()
  .regex(/^[a-z0-9-]{1,60}$/, "Identificador de widget inválido.");

/** Dashboard layout, as the layout store keeps it. */
export const LayoutSchema = z.object({
  order: z.array(widgetId).max(60),
  hidden: z.array(widgetId).max(60),
  spans: z.partialRecord(
    z.enum(["left", "center", "right"]),
    z.number().int().min(1).max(10),
  ),
  heights: z
    .record(widgetId, z.number().int().min(60).max(4000))
    .refine((value) => Object.keys(value).length <= 60),
});
export type DashboardLayout = z.infer<typeof LayoutSchema>;

const Asset = z.object({
  symbol: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  assetClass: z.enum(ASSET_CLASSES),
  fixedIncome: z
    .object({
      product: z.enum(PRODUCTS),
      issuer: z.string().trim().min(1).max(80),
      indexer: z.enum(INDEXERS),
      rate: number(5, 4),
      startDate: date,
      maturity: date.nullable(),
    })
    .nullable(),
});

const Entry = z.tuple([
  z.number().int().min(0),
  z.enum(["buy", "sell", "split"]),
  date,
  number(16, 8),
  number(12, 6),
  number(16, 2),
  z.number().int().positive().nullable(),
  z.number().int().positive().nullable(),
]);

const Plan = z.object({
  targets: z
    .array(
      z.object({
        assetClass: z.enum(ASSET_CLASSES),
        percent: z.number().int().min(0).max(100),
      }),
    )
    .max(ASSET_CLASSES.length)
    .nullable(),
  passiveIncome: number(16, 2).nullable(),
  wealthTarget: number(16, 2).nullable(),
  wealthDate: date.nullable(),
  monthlyContribution: number(16, 2).nullable(),
  layout: LayoutSchema.nullable(),
  /** Terminal watchlist. Absent in backups made before the terminal existed. */
  watchlist: z
    .array(
      z.object({
        symbol: z.string().min(1).max(20),
        assetClass: z.string().min(1).max(20),
      }),
    )
    .max(20)
    .nullable()
    .default(null),
});

export const BackupSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT, "Este arquivo não é um backup do Hynor."),
    version: z.literal(
      BACKUP_VERSION,
      "Versão de backup desconhecida: atualize o Hynor antes de restaurar.",
    ),
    exportedAt: z.string(),
    assets: z.array(Asset).max(5_000),
    columns: z
      .array(z.string())
      .refine(
        (columns) => columns.join() === ENTRY_COLUMNS.join(),
        "Colunas dos lançamentos fora do formato.",
      ),
    entries: z.array(Entry).max(50_000),
    plan: Plan.nullable(),
  })
  .superRefine((backup, context) => {
    const symbols = new Set<string>();
    for (const asset of backup.assets) {
      if (symbols.has(asset.symbol))
        context.addIssue({
          code: "custom",
          message: `Ativo repetido no backup: ${asset.symbol}.`,
        });
      symbols.add(asset.symbol);
    }
    backup.entries.forEach((entry, index) => {
      const [asset, type, , quantity, price, , from, to] = entry;
      const where = `Lançamento ${index + 1}`;
      if (asset >= backup.assets.length)
        context.addIssue({
          code: "custom",
          message: `${where} aponta para um ativo que não existe.`,
        });
      const positive = (value: string) => /[1-9]/.test(value);
      if (
        type === "split"
          ? !from || !to || from === to
          : !positive(quantity) ||
            !positive(price) ||
            from !== null ||
            to !== null
      ) {
        context.addIssue({
          code: "custom",
          message: `${where} está incompleto.`,
        });
      }
    });
    if (
      backup.plan &&
      (backup.plan.wealthTarget === null) !== (backup.plan.wealthDate === null)
    ) {
      context.addIssue({
        code: "custom",
        message: "Meta de patrimônio sem valor ou sem data.",
      });
    }
  });
export type Backup = z.infer<typeof BackupSchema>;

export type BackupSource = {
  assets: {
    id: string;
    symbol: string;
    name: string;
    assetClass: (typeof ASSET_CLASSES)[number];
  }[];
  terms: {
    assetId: string;
    product: (typeof PRODUCTS)[number];
    issuer: string;
    indexer: (typeof INDEXERS)[number];
    rate: string;
    startDate: string;
    maturity: string | null;
  }[];
  entries: {
    assetId: string;
    type: "buy" | "sell" | "split";
    date: string;
    quantity: string;
    price: string;
    fees: string;
    splitFrom: number | null;
    splitTo: number | null;
  }[];
  plan: Backup["plan"];
};

/** Postgres `numeric` keeps trailing zeros: `"100.00000000"` → `"100"`. */
const trim = (value: string) =>
  value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;

/** The file. Entries in the order given — the caller sorts them by insertion. */
export function buildBackup(source: BackupSource, exportedAt: Date): Backup {
  const used = new Set(source.entries.map((entry) => entry.assetId));
  const assets = source.assets.filter(
    (asset) =>
      used.has(asset.id) ||
      source.terms.some((term) => term.assetId === asset.id),
  );
  const index = new Map(assets.map((asset, position) => [asset.id, position]));
  const terms = new Map(source.terms.map((term) => [term.assetId, term]));
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    assets: assets.map((asset) => {
      const term = terms.get(asset.id);
      return {
        symbol: asset.symbol,
        name: asset.name,
        assetClass: asset.assetClass,
        fixedIncome: term
          ? {
              product: term.product,
              issuer: term.issuer,
              indexer: term.indexer,
              rate: trim(term.rate),
              startDate: term.startDate,
              maturity: term.maturity,
            }
          : null,
      };
    }),
    columns: [...ENTRY_COLUMNS],
    entries: source.entries.map((entry) => [
      index.get(entry.assetId)!,
      entry.type,
      entry.date,
      trim(entry.quantity),
      trim(entry.price),
      trim(entry.fees),
      entry.splitFrom,
      entry.splitTo,
    ]),
    plan: source.plan,
  };
}
