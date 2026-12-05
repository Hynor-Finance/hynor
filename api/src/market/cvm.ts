/**
 * CVM open data: daily fund quotas and the fund registry.
 *
 * `dados.cvm.gov.br` publishes, every morning, one zip per month with the
 * quota of **every** fund for each day (`INF_DIARIO`), and the registry of
 * funds and classes (`registro_fundo_classe.zip`). Free, no key — but bulky:
 * a month is ~11 MB zipped, ~50 MB of CSV. So the sync downloads each month
 * once for every fund held on the install and keeps only those funds' rows.
 *
 * Pure: buffers and text in, points out. The HTTP lives in `client.ts`.
 */

import { inflateRawSync } from "node:zlib";

import { SourceError, type Point } from "./sources.ts";

const MARKET = 8;

export { formatCnpj, normalizeCnpj } from "../common/cnpj.ts";

/** Monthly files start in 2021; earlier years are yearly archives this module does not read. */
export const FIRST_MONTH = "2021-01";

/** `2026-11` → URL of that month's daily report. */
export function monthUrl(month: string): string {
  return `https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_${month.replace("-", "")}.zip`;
}

export const REGISTRY_URL = "https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe.zip";

/** Months `from`..`to` (`AAAA-MM`), inclusive. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [year, month] = from.split("-").map(Number) as [number, number];
  const [endYear, endMonth] = to.split("-").map(Number) as [number, number];
  while (year < endYear || (year === endYear && month <= endMonth)) {
    out.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

// -------------------------------------------------------------------- zip

/**
 * The files of a zip, by name. Only what the CVM uses: stored or deflated
 * entries, no zip64, no encryption. Reads the central directory, not the
 * local headers, because sizes there are always filled in.
 */
export function unzip(buffer: Buffer): Map<string, Buffer> {
  const EOCD = 0x06054b50;
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65_557); i--) {
    if (buffer.readUInt32LE(i) === EOCD) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new SourceError("Arquivo da CVM não é um zip válido.");

  const count = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new SourceError("Zip da CVM corrompido.");
    const method = buffer.readUInt16LE(cursor + 10);
    const compressed = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const local = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString("utf8", cursor + 46, cursor + 46 + nameLength);

    const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(dataStart, dataStart + compressed);
    if (method === 0) files.set(name, data);
    else if (method === 8) files.set(name, inflateRawSync(data));
    else throw new SourceError(`Compressão ${method} não suportada no zip da CVM.`);
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

// -------------------------------------------------------------------- CSV

/** `"45.685915400000"` → scale-8 string, rounded half up, without floats. */
export function toMarketScale(raw: string): string | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw.trim());
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  let units = BigInt(whole! + fraction.padEnd(MARKET + 1, "0").slice(0, MARKET + 1));
  units = (units + 5n) / 10n;
  const text = units.toString().padStart(MARKET + 1, "0");
  return `${text.slice(0, -MARKET)}.${text.slice(-MARKET)}`;
}

/**
 * Quotas of the wanted funds from one month's CSV. The column was renamed
 * with CVM Resolution 175 (`CNPJ_FUNDO` → `CNPJ_FUNDO_CLASSE`); both work.
 *
 * A class with subclasses reports one row per subclass. The row without a
 * subclass is the class itself and wins; failing that, the first subclass —
 * retail investors almost always hold the main one.
 */
export function parseDailyReport(csv: string, wanted: ReadonlySet<string>): Map<string, Point[]> {
  const newline = csv.indexOf("\n");
  const header = csv.slice(0, newline).replace(/\r$/, "").split(";");
  const cnpjAt = header.findIndex((name) => name === "CNPJ_FUNDO_CLASSE" || name === "CNPJ_FUNDO");
  const dateAt = header.indexOf("DT_COMPTC");
  const quotaAt = header.indexOf("VL_QUOTA");
  const subclassAt = header.indexOf("ID_SUBCLASSE");
  if (cnpjAt < 0 || dateAt < 0 || quotaAt < 0) throw new SourceError("Informe diário da CVM fora do formato.");

  const byFund = new Map<string, Map<string, { value: string; main: boolean }>>();
  let start = newline + 1;
  while (start < csv.length) {
    let stop = csv.indexOf("\n", start);
    if (stop < 0) stop = csv.length;
    const line = csv.slice(start, stop);
    start = stop + 1;

    // Cheap reject before splitting: 400 thousand lines, a handful wanted.
    const fields = line.replace(/\r$/, "").split(";");
    const cnpj = (fields[cnpjAt] ?? "").replace(/\D/g, "");
    if (!wanted.has(cnpj)) continue;
    const date = fields[dateAt] ?? "";
    const value = toMarketScale(fields[quotaAt] ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !value || /^0+\.0+$/.test(value)) continue;

    const main = subclassAt < 0 || (fields[subclassAt] ?? "").trim() === "";
    const days = byFund.get(cnpj) ?? new Map<string, { value: string; main: boolean }>();
    const existing = days.get(date);
    if (!existing || (main && !existing.main)) days.set(date, { value, main });
    byFund.set(cnpj, days);
  }

  const out = new Map<string, Point[]>();
  for (const [cnpj, days] of byFund) {
    out.set(
      cnpj,
      [...days].map(([date, { value }]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
    );
  }
  return out;
}

export type FundInfo = {
  cnpj: string;
  name: string;
  /** "Em Funcionamento Normal", "Cancelado"… as the CVM writes it. */
  status: string;
  /** Class type or fund type: "Classes de Cotas de Fundos FIF", "FI"… */
  kind: string;
};

/**
 * Registry lookup. Classes first — after Resolution 175 the daily report is
 * keyed by class CNPJ — then funds, for those not yet adapted. A cancelled
 * entry loses to an active one with the same CNPJ.
 */
export function findInRegistry(files: Map<string, Buffer>, cnpj: string): FundInfo | null {
  const sources: { file: string; cnpj: string; name: string; status: string; kind: string }[] = [
    { file: "registro_classe.csv", cnpj: "CNPJ_Classe", name: "Denominacao_Social", status: "Situacao", kind: "Tipo_Classe" },
    { file: "registro_fundo.csv", cnpj: "CNPJ_Fundo", name: "Denominacao_Social", status: "Situacao", kind: "Tipo_Fundo" },
  ];
  let found: FundInfo | null = null;
  for (const source of sources) {
    const buffer = files.get(source.file);
    if (!buffer) continue;
    // Latin-1, as the CVM writes it.
    const text = new TextDecoder("latin1").decode(buffer);
    const lines = text.split("\n");
    const header = lines[0]!.replace(/\r$/, "").split(";");
    const at = (name: string) => header.indexOf(name);
    const [cnpjAt, nameAt, statusAt, kindAt] = [at(source.cnpj), at(source.name), at(source.status), at(source.kind)];
    if (cnpjAt < 0 || nameAt < 0) continue;
    for (const line of lines.slice(1)) {
      if (!line.includes(cnpj)) continue;
      const fields = line.replace(/\r$/, "").split(";");
      if ((fields[cnpjAt] ?? "").replace(/\D/g, "") !== cnpj) continue;
      const info = {
        cnpj,
        name: (fields[nameAt] ?? "").replace(/\s+/g, " ").trim(),
        status: fields[statusAt] ?? "",
        kind: fields[kindAt] ?? "",
      };
      if (!found || (found.status === "Cancelado" && info.status !== "Cancelado")) found = info;
    }
    if (found && found.status !== "Cancelado") return found;
  }
  return found;
}
