import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { deflateRawSync } from "node:zlib";

import {
  findInRegistry,
  formatCnpj,
  monthsBetween,
  monthUrl,
  normalizeCnpj,
  parseDailyReport,
  toMarketScale,
  unzip,
} from "./cvm.ts";

/** Real rows of December 2026's daily report, plus one class row added to test the subclass rule. */
const fixture = readFileSync(new URL("./fixtures/cvm-inf-diario-202612.zip", import.meta.url));

describe("CNPJ", () => {
  test("validates check digits and normalizes any typing", () => {
    assert.equal(normalizeCnpj("00.017.024/0001-53"), "00017024000153");
    assert.equal(normalizeCnpj("00017024000153"), "00017024000153");
    assert.equal(normalizeCnpj("00.017.024/0001-54"), null);
    assert.equal(normalizeCnpj("11.111.111/1111-11"), null);
    assert.equal(normalizeCnpj("123"), null);
  });

  test("formats", () => {
    assert.equal(formatCnpj("00017024000153"), "00.017.024/0001-53");
  });
});

describe("months", () => {
  test("walks across years", () => {
    assert.deepEqual(monthsBetween("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
    assert.deepEqual(monthsBetween("2026-03", "2026-02"), []);
    assert.equal(monthUrl("2026-12"), "https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_202612.zip");
  });
});

describe("unzip", () => {
  test("reads the CVM's deflated entry", () => {
    const files = unzip(fixture);
    assert.deepEqual([...files.keys()], ["inf_diario_fi_202612.csv"]);
    assert.ok(files.get("inf_diario_fi_202612.csv")!.toString("utf8").startsWith("TP_FUNDO_CLASSE;CNPJ_FUNDO_CLASSE;"));
  });

  test("refuses what is not a zip", () => {
    assert.throws(() => unzip(Buffer.from("<html>not found</html>")), /zip válido/);
  });

  test("handles several entries", () => {
    // A zip built by hand: two deflated entries, the shape of the registry file.
    const entries = [
      { name: "a.csv", data: Buffer.from("x;y\n1;2\n") },
      { name: "b.csv", data: Buffer.from("z\n3\n") },
    ];
    const locals: Buffer[] = [];
    const centrals: Buffer[] = [];
    let offset = 0;
    for (const entry of entries) {
      const compressed = deflateRawSync(entry.data);
      const name = Buffer.from(entry.name);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(8, 8);
      local.writeUInt32LE(compressed.length, 18);
      local.writeUInt32LE(entry.data.length, 22);
      local.writeUInt16LE(name.length, 26);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(8, 10);
      central.writeUInt32LE(compressed.length, 20);
      central.writeUInt32LE(entry.data.length, 24);
      central.writeUInt16LE(name.length, 28);
      central.writeUInt32LE(offset, 42);
      locals.push(local, name, compressed);
      centrals.push(central, name);
      offset += 30 + name.length + compressed.length;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    const files = unzip(Buffer.concat([...locals, directory, end]));
    assert.equal(files.get("a.csv")!.toString(), "x;y\n1;2\n");
    assert.equal(files.get("b.csv")!.toString(), "z\n3\n");
  });
});

describe("daily report", () => {
  const csv = unzip(fixture).get("inf_diario_fi_202612.csv")!.toString("utf8");

  test("keeps only the wanted funds, quota at scale 8", () => {
    const quotas = parseDailyReport(csv, new Set(["00017024000153"]));
    assert.deepEqual([...quotas.keys()], ["00017024000153"]);
    assert.deepEqual(quotas.get("00017024000153"), [
      { date: "2026-12-01", value: "45.68591540" },
      { date: "2026-12-02", value: "45.70349950" },
    ]);
  });

  test("the class row wins over its subclasses", () => {
    const quotas = parseDailyReport(csv, new Set(["00832435000100"]));
    assert.deepEqual(quotas.get("00832435000100"), [{ date: "2026-12-01", value: "6100.12345679" }]);
  });

  test("a fund not in the file is simply absent", () => {
    assert.equal(parseDailyReport(csv, new Set(["11222333000181"])).size, 0);
  });

  test("the pre-175 column name works", () => {
    const old = "CNPJ_FUNDO;DT_COMPTC;VL_TOTAL;VL_QUOTA\n00.017.024/0001-53;2020-01-02;1;10.5\n";
    assert.deepEqual(parseDailyReport(old, new Set(["00017024000153"])).get("00017024000153"), [
      { date: "2020-01-02", value: "10.50000000" },
    ]);
  });

  test("rounding to scale 8 without floats", () => {
    assert.equal(toMarketScale("1.000000004999"), "1.00000000");
    assert.equal(toMarketScale("1.000000005"), "1.00000001");
    assert.equal(toMarketScale("123456789.123456789123"), "123456789.12345679");
    assert.equal(toMarketScale("abc"), null);
  });
});

describe("registry", () => {
  const latin1 = (text: string) => Buffer.from(text, "latin1");

  test("finds the class, in Latin-1, preferring an active entry", () => {
    const files = new Map([
      [
        "registro_classe.csv",
        latin1(
          "ID_Registro_Fundo;ID_Registro_Classe;CNPJ_Classe;Tipo_Classe;Denominacao_Social;Situacao\n" +
            "1;2;00017024000153;Classes de Cotas de Fundos FIF;FUNDO  VELHO;Cancelado\n" +
            "1;3;00017024000153;Classes de Cotas de Fundos FIF;PREVIDÊNCIA RENDA FIXA FIF;Em Funcionamento Normal\n",
        ),
      ],
    ]);
    assert.deepEqual(findInRegistry(files, "00017024000153"), {
      cnpj: "00017024000153",
      name: "PREVIDÊNCIA RENDA FIXA FIF",
      status: "Em Funcionamento Normal",
      kind: "Classes de Cotas de Fundos FIF",
    });
  });

  test("falls back to the fund file", () => {
    const files = new Map([
      ["registro_classe.csv", latin1("CNPJ_Classe;Tipo_Classe;Denominacao_Social;Situacao\n")],
      ["registro_fundo.csv", latin1("CNPJ_Fundo;Tipo_Fundo;Denominacao_Social;Situacao\n08070838000163;FI;FUNDO X;Em Funcionamento Normal\n")],
    ]);
    assert.equal(findInRegistry(files, "08070838000163")?.name, "FUNDO X");
    assert.equal(findInRegistry(files, "00017024000153"), null);
  });
});
