import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  sumDecimals,
  describeDate,
  describeVariation,
  formatAxisDate,
  formatCurrency,
  formatPerShare,
  formatMonthAbbr,
  formatPercent,
  formatPoints,
  formatQuantity,
  formatRelativeDateTime,
  formatShare,
  parseAmount,
  multiplyToCents,
  divideToQuantity,
  centsToDecimal,
  formatSignedCurrency,
  formatSignedPercent,
  trendOf,
} from "./format.ts";

/** `Intl` separa "R$" do número com espaço inquebrável, não espaço comum. */
const NB = " ";
/** Sinal de menos tipográfico U+2212. */
const MINUS = "−";

const SP = "America/Sao_Paulo";

describe("formatCurrency", () => {
  it("formata no padrão pt-BR com duas casas", () => {
    assert.equal(formatCurrency(249196), `R$${NB}249.196,00`);
    assert.equal(formatCurrency(74758.8), `R$${NB}74.758,80`);
    assert.equal(formatCurrency(0), `R$${NB}0,00`);
  });

  it("aceita string decimal, que é como o Postgres devolve numeric", () => {
    assert.equal(formatCurrency("249196.00"), `R$${NB}249.196,00`);
    assert.equal(formatCurrency("12449.60"), `R$${NB}12.449,60`);
  });

  it("usa o sinal de menos tipográfico, não o hífen do ASCII", () => {
    const negativo = formatCurrency(-980);
    assert.ok(
      negativo.startsWith(MINUS),
      `esperava U+2212, recebi ${JSON.stringify(negativo)}`,
    );
    assert.ok(!negativo.includes("-"));
  });

  it("rejeita entrada inválida em vez de renderizar NaN", () => {
    assert.throws(() => formatCurrency("abc"), TypeError);
    assert.throws(() => formatCurrency(Number.NaN), TypeError);
    assert.throws(() => formatCurrency(Number.POSITIVE_INFINITY), TypeError);
  });
});

describe("formatSignedCurrency", () => {
  it("põe o sinal antes do símbolo da moeda", () => {
    assert.equal(formatSignedCurrency(1250), `+R$${NB}1.250,00`);
    assert.equal(formatSignedCurrency(-980), `${MINUS}R$${NB}980,00`);
  });

  it("não coloca sinal em zero", () => {
    assert.equal(formatSignedCurrency(0), `R$${NB}0,00`);
  });
});

describe("formatPercent", () => {
  it("usa vírgula decimal e duas casas", () => {
    assert.equal(formatPercent(17.85), "17,85%");
    assert.equal(formatPercent(1.25), "1,25%");
    assert.equal(formatPercent(0.7), "0,70%");
  });

  it("descarta o sinal, porque a seta direcional já carrega a direção", () => {
    assert.equal(formatPercent(-0.35), "0,35%");
  });
});

describe("formatSignedPercent", () => {
  it("aplica sinal explícito nos dois sentidos", () => {
    assert.equal(formatSignedPercent(17.85), "+17,85%");
    assert.equal(formatSignedPercent(-0.35), `${MINUS}0,35%`);
    assert.equal(formatSignedPercent(0), "0,00%");
  });
});

describe("formatShare e formatPoints", () => {
  it("proporções da barra de alocação saem sem casas decimais", () => {
    assert.equal(formatShare(30), "30%");
    assert.equal(formatShare(5), "5%");
  });

  it("uma casa decimal quando pedida, com zero à direita preservado", () => {
    assert.equal(formatShare(12.9, 1), "12,9%");
    // Sem `minimumFractionDigits` isto sairia "5%" e desalinharia a coluna.
    assert.equal(formatShare(5, 1), "5,0%");
    assert.equal(formatShare(24.98, 1), "25,0%");
  });

  it("índices levam separador de milhar e sufixo", () => {
    assert.equal(formatPoints(126102), `126.102${NB}pts`);
    assert.equal(formatPoints(3267), `3.267${NB}pts`);
  });
});

describe("formatQuantity", () => {
  it("preserva as 8 casas que cripto exige", () => {
    assert.equal(formatQuantity(0.00123456), "0,00123456");
    assert.equal(formatQuantity("1.5"), "1,5");
  });

  it("não force casas decimais em quantidades inteiras", () => {
    assert.equal(formatQuantity(100), "100");
  });
});

describe("trendOf", () => {
  it("classifica direção incluindo o caso estável", () => {
    assert.equal(trendOf(1.25), "up");
    assert.equal(trendOf(-0.35), "down");
    assert.equal(trendOf(0), "flat");
  });
});

describe("describeVariation", () => {
  it("diz a direção por extenso, porque leitor de tela não anuncia seta", () => {
    assert.equal(describeVariation(1.25), "alta de 1,25 por cento");
    assert.equal(describeVariation(-0.35), "baixa de 0,35 por cento");
    assert.equal(describeVariation(0), "estável em 0,00 por cento");
  });

  it("aceita unidade monetária", () => {
    assert.equal(
      describeVariation(1250, "currency"),
      `alta de R$${NB}1.250,00`,
    );
  });
});

describe("formatRelativeDateTime", () => {
  // 14/08/2026 às 18:00 em São Paulo (UTC-3) = 21:00Z.
  const now = new Date("2026-08-14T21:00:00Z");

  it("rotula o dia corrente como Hoje", () => {
    assert.equal(
      formatRelativeDateTime("2026-08-14T13:35:00Z", { now, timeZone: SP }),
      "Hoje, 10:35",
    );
  });

  it("rotula o dia anterior como Ontem", () => {
    assert.equal(
      formatRelativeDateTime("2026-08-13T17:22:00Z", { now, timeZone: SP }),
      "Ontem, 14:22",
    );
  });

  it("cai para dia e mês abreviado a partir de dois dias", () => {
    assert.equal(
      formatRelativeDateTime("2026-05-23T19:45:00Z", { now, timeZone: SP }),
      "23 Mai, 16:45",
    );
  });

  it("zera o dia à esquerda para manter a coluna alinhada", () => {
    assert.equal(
      formatRelativeDateTime("2026-05-03T19:45:00Z", { now, timeZone: SP }),
      "03 Mai, 16:45",
    );
  });

  /**
   * O caso que quebra qualquer implementação que compare campos UTC: às 02:00Z
   * do dia 15, São Paulo ainda está no dia 14 — o mesmo dia do `now`. Lido em
   * UTC o mesmo instante já é o dia 15, um dia à frente do `now`, e sai como
   * data absoluta. Mesmo instante, rótulos diferentes: é o fuso que decide.
   */
  it("decide Hoje/Ontem no fuso do usuário, não em UTC", () => {
    const madrugada = "2026-08-15T02:00:00Z";
    assert.equal(
      formatRelativeDateTime(madrugada, { now, timeZone: SP }),
      "Hoje, 23:00",
    );
    assert.equal(
      formatRelativeDateTime(madrugada, { now, timeZone: "UTC" }),
      "15 Ago, 02:00",
    );
  });

  it("mostra data absoluta para instantes no futuro, sem inventar rótulo", () => {
    assert.equal(
      formatRelativeDateTime("2026-08-20T15:00:00Z", { now, timeZone: SP }),
      "20 Ago, 12:00",
    );
  });

  it("trata a virada do mês sem escorregar para o mês errado", () => {
    const virada = new Date("2026-09-01T15:00:00Z");
    assert.equal(
      formatRelativeDateTime("2026-08-31T15:00:00Z", {
        now: virada,
        timeZone: SP,
      }),
      "Ontem, 12:00",
    );
  });

  it("trata a virada do ano", () => {
    const anoNovo = new Date("2027-01-01T15:00:00Z");
    assert.equal(
      formatRelativeDateTime("2026-12-31T15:00:00Z", {
        now: anoNovo,
        timeZone: SP,
      }),
      "Ontem, 12:00",
    );
  });

  it("mostra meia-noite como 00, nunca 24", () => {
    assert.equal(
      formatRelativeDateTime("2026-08-14T03:00:00Z", { now, timeZone: SP }),
      "Hoje, 00:00",
    );
  });

  it("rejeita data inválida", () => {
    assert.throws(() => formatRelativeDateTime("não é data"), TypeError);
  });
});

describe("formatAxisDate e formatMonthAbbr", () => {
  it("produz os rótulos do eixo como no mockup", () => {
    assert.equal(
      formatAxisDate("2026-04-12T12:00:00Z", { timeZone: SP }),
      "12 Abr",
    );
    assert.equal(
      formatAxisDate("2026-05-03T12:00:00Z", { timeZone: SP }),
      "03 Mai",
    );
  });

  it("abrevia mês capitalizado e sem ponto, diferente do Intl", () => {
    assert.equal(
      formatMonthAbbr("2026-05-10T12:00:00Z", { timeZone: SP }),
      "Mai",
    );
    assert.equal(
      formatMonthAbbr("2026-12-10T12:00:00Z", { timeZone: SP }),
      "Dez",
    );
  });
});

describe("describeDate", () => {
  it("escreve a data por extenso para o rótulo do heatmap", () => {
    assert.equal(
      describeDate("2026-03-12T15:00:00Z", { timeZone: SP }),
      "12 de março de 2026",
    );
  });
});

describe("parseAmount", () => {
  it("aceita o formato que o brasileiro digita", () => {
    assert.equal(parseAmount("32,15"), "32.15");
    assert.equal(parseAmount("1.234,56"), "1234.56");
    assert.equal(parseAmount("1.500"), "1500");
    assert.equal(parseAmount("249.196,00"), "249196.00");
  });

  it("aceita ponto decimal quando não há agrupamento", () => {
    // "1.5" não tem forma de milhar: o ponto só pode ser decimal.
    assert.equal(parseAmount("1.5"), "1.5");
    assert.equal(parseAmount("0.02"), "0.02");
    assert.equal(parseAmount("0.002"), "0.002");
    assert.equal(parseAmount("0.500"), "0.500");
    assert.equal(parseAmount("0,00000001"), "0.00000001");
  });

  it("ignora espaços", () => {
    assert.equal(parseAmount(" 32,15 "), "32.15");
  });

  it("devolve null para o que não é número", () => {
    // `null` e não `NaN`: quem chama precisa separar vazio de zero.
    assert.equal(parseAmount(""), null);
    assert.equal(parseAmount("abc"), null);
    assert.equal(parseAmount("R$ 32,15"), null);
    assert.equal(parseAmount("-5"), null);
    assert.equal(parseAmount("1,2,3"), null);
  });
});

describe("divideToQuantity", () => {
  it("cotas de um valor, em oito casas, sem float", () => {
    assert.equal(divideToQuantity("1000.00", "45.685915"), "21.88858426");
    assert.equal(divideToQuantity("100", "1"), "100");
    assert.equal(divideToQuantity("0.01", "3"), "0.00333333");
    assert.equal(divideToQuantity("10", "0"), null);
  });
});

describe("multiplyToCents", () => {
  it("multiplica sem float e arredonda o meio centavo para longe do zero", () => {
    assert.equal(multiplyToCents("3", "33.333333"), 10000n);
    assert.equal(multiplyToCents("0.1", "0.2"), 2n);
    assert.equal(multiplyToCents("0.00012345", "500000"), 6173n);
    assert.equal(multiplyToCents("1", "0.005"), 1n);
    assert.equal(centsToDecimal(10000n), "100.00");
    assert.equal(centsToDecimal(-5n), "-0.05");
  });
});

describe("formatPerShare", () => {
  it("abaixo de R$ 1 mostra o valor declarado, até oito casas", () => {
    assert.equal(formatPerShare("0.0242425"), "R$ 0,0242425");
    assert.equal(formatPerShare("0.10"), "R$ 0,10");
  });
  it("de R$ 1 em diante, centavos", () => {
    assert.equal(formatPerShare("1.05610816"), "R$ 1,06");
  });
});

it("sumDecimals: soma exata, sem erro de float", () => {
  assert.equal(sumDecimals(["0.16834338", "0.12491079"]), "0.29325417");
  assert.equal(sumDecimals(["0.1", "0.2"]), "0.3");
  assert.equal(sumDecimals(["1", "-0.5"]), "0.5");
  assert.equal(sumDecimals([]), "0");
});
