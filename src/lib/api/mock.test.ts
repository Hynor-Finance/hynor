import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mockMarketHighlights,
  mockMarketSentiment,
  mockPerformance,
  mockPortfolio,
  mockRecentActivity,
  mockAnalysisPosts,
  mockDividends,
  mockGlossary,
  mockGuides,
  mockHistory,
  mockProfile,
  mockRecommendedPortfolios,
  mockReports,
  mockTradingActivity,
  mockWallet,
} from "./mock.ts";

describe("mockPortfolio", () => {
  it("as fatias somam exatamente o patrimônio total", () => {
    const portfolio = mockPortfolio();
    const soma = portfolio.allocation.reduce((total, slice) => total + Number(slice.value), 0);

    // Comparação em centavos: somar floats e comparar com === falharia por
    // representação binária, que é exatamente o motivo de o valor ser string.
    assert.equal(Math.round(soma * 100), Math.round(Number(portfolio.totalValue) * 100));
  });

  it("os percentuais somam 100", () => {
    const soma = mockPortfolio().allocation.reduce((total, slice) => total + slice.share, 0);
    assert.equal(soma, 100);
  });

  it("cobre as cinco classes de ativo, sem repetir", () => {
    const classes = mockPortfolio().allocation.map((slice) => slice.assetClass);
    assert.deepEqual([...classes].sort(), ["crypto", "etf", "fixed", "reit", "stocks"]);
  });

  it("é determinístico — duas chamadas produzem o mesmo sparkline", () => {
    assert.deepEqual(mockPortfolio().sparkline, mockPortfolio().sparkline);
  });

  it("todo valor monetário tem duas casas decimais", () => {
    const portfolio = mockPortfolio();
    for (const value of [portfolio.totalValue, ...portfolio.allocation.map((s) => s.value)]) {
      assert.match(value, /^-?\d+\.\d{2}$/, `valor fora do formato numeric: ${value}`);
    }
  });
});

describe("mockPerformance", () => {
  it("entrega ~120 amostras em 1M, densidade suficiente para o ruído virar textura", () => {
    assert.equal(mockPerformance("1m").points.length, 120);
  });

  it("cada período tem sua própria densidade", () => {
    assert.equal(mockPerformance("1d").points.length, 96);
    assert.equal(mockPerformance("1y").points.length, 250);
    assert.equal(mockPerformance("all").points.length, 300);
  });

  it("os pontos vêm em ordem cronológica", () => {
    const points = mockPerformance("1m").points;
    for (let i = 1; i < points.length; i += 1) {
      assert.ok(
        Date.parse(points[i].at) > Date.parse(points[i - 1].at),
        `ponto ${i} não é posterior ao anterior`,
      );
    }
  });

  it("termina no patrimônio atual", () => {
    const points = mockPerformance("1m").points;
    assert.equal(Number(points[points.length - 1].value), 249196);
  });

  it("é determinístico por período", () => {
    assert.deepEqual(
      mockPerformance("1m").points.map((p) => p.value),
      mockPerformance("1m").points.map((p) => p.value),
    );
  });

  it("períodos diferentes produzem séries diferentes", () => {
    assert.notDeepEqual(
      mockPerformance("1m").points.map((p) => p.value),
      mockPerformance("1y").points.map((p) => p.value),
    );
  });

  it("a série tem variação real, não é uma linha reta", () => {
    const valores = mockPerformance("1m").points.map((p) => Number(p.value));
    const amplitude = Math.max(...valores) - Math.min(...valores);
    assert.ok(amplitude > 1000, `amplitude pequena demais: ${amplitude}`);
  });
});

describe("mockTradingActivity", () => {
  it("monta 7 linhas por 30 colunas", () => {
    const activity = mockTradingActivity();
    assert.equal(activity.rows, 7);
    assert.equal(activity.columns, 30);
    assert.equal(activity.days.length, 210);
  });

  it("todo nível cai na escala de sete tons", () => {
    for (const day of mockTradingActivity().days) {
      assert.ok(day.level >= 0 && day.level <= 6, `nível fora da escala: ${day.level}`);
      assert.ok(Number.isInteger(day.level));
    }
  });

  /**
   * A distribuição é enviesada por uma potência de 2,1 justamente para
   * reproduzir o comportamento real: muitos dias vazios, poucos intensos. Uma
   * distribuição uniforme daria ~14,3% em cada nível e um retângulo morto.
   *
   * Para `floor(r^2.1 · 7)` a teoria dá 39,6% no nível 0 e 7,1% no nível 6. As
   * margens abaixo são folgadas de propósito: com 210 amostras o desvio padrão
   * de cada fatia beira 2,5 pontos percentuais, e um teste colado na média
   * teórica falha por ruído, não por defeito.
   */
  it("a distribuição é enviesada para baixo, não uniforme", () => {
    const days = mockTradingActivity().days;
    const share = (predicate: (level: number) => boolean) =>
      days.filter((d) => predicate(d.level)).length / days.length;

    const vazios = share((l) => l === 0);
    const intensos = share((l) => l === 6);

    assert.ok(vazios > 0.28, `poucos dias vazios: ${(vazios * 100).toFixed(1)}%`);
    assert.ok(
      vazios > intensos * 2,
      `esperava nível 0 dominando o nível 6, obtive ${(vazios * 100).toFixed(1)}% vs ${(intensos * 100).toFixed(1)}%`,
    );
    assert.ok(share((l) => l <= 1) > 0.45, "metade dos dias deveria ser fraca");
  });

  it("dia sem nível é dia sem operação", () => {
    for (const day of mockTradingActivity().days) {
      if (day.level === 0) assert.equal(day.trades, 0);
      else assert.ok(day.trades > 0);
    }
  });

  it("os dias são consecutivos e terminam hoje", () => {
    const days = mockTradingActivity().days;
    const ultimo = new Date(days[days.length - 1].date);
    const hoje = new Date();
    assert.equal(ultimo.toDateString(), hoje.toDateString());

    for (let i = 1; i < days.length; i += 1) {
      const delta = Date.parse(days[i].date) - Date.parse(days[i - 1].date);
      assert.ok(delta > 0 && delta <= 2 * 86_400_000, `salto de dia no índice ${i}`);
    }
  });

  it("rotula os sete meses cobertos pelo grid", () => {
    const labels = mockTradingActivity().monthLabels;
    assert.ok(labels.length >= 7 && labels.length <= 8, `rótulos: ${labels.length}`);
    for (const label of labels) {
      assert.ok(label.column >= 0 && label.column < 30);
    }
  });

  it("é determinístico", () => {
    assert.deepEqual(
      mockTradingActivity().days.map((d) => d.level),
      mockTradingActivity().days.map((d) => d.level),
    );
  });
});

describe("mockMarketHighlights", () => {
  it("traz as quatro linhas do mockup", () => {
    const highlights = mockMarketHighlights();
    assert.equal(highlights.length, 4);
    assert.deepEqual(
      highlights.map((h) => h.symbol),
      ["IBOV", "DÓLAR", "IFIX", "S&P 500"],
    );
  });

  it("carrega altas e baixas, para exercitar as duas cores", () => {
    const changes = mockMarketHighlights().map((h) => h.changePercent);
    assert.ok(changes.some((c) => c > 0));
    assert.ok(changes.some((c) => c < 0));
  });
});

describe("mockRecentActivity", () => {
  it("respeita o limite pedido", () => {
    assert.equal(mockRecentActivity(2).length, 2);
    assert.equal(mockRecentActivity(4).length, 4);
  });

  it("cobre entrada e saída", () => {
    const valores = mockRecentActivity(4).map((e) => Number(e.amount));
    assert.ok(valores.some((v) => v > 0));
    assert.ok(valores.some((v) => v < 0));
  });

  /** Exercita os três ramos de `formatRelativeDateTime`: hoje, ontem e absoluto. */
  it("cobre hoje, ontem e uma data antiga", () => {
    const entries = mockRecentActivity(4);
    const hoje = new Date().toDateString();
    const ontem = new Date(Date.now() - 86_400_000).toDateString();

    assert.ok(entries.some((e) => new Date(e.occurredAt).toDateString() === hoje));
    assert.ok(entries.some((e) => new Date(e.occurredAt).toDateString() === ontem));
    assert.ok(entries.some((e) => Date.now() - Date.parse(e.occurredAt) > 30 * 86_400_000));
  });

  it("os instantes são ISO em UTC", () => {
    for (const entry of mockRecentActivity(4)) {
      assert.match(entry.occurredAt, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    }
  });
});

describe("mockMarketSentiment", () => {
  it("devolve o valor do mockup dentro da escala", () => {
    const sentiment = mockMarketSentiment();
    assert.equal(sentiment.score, 68);
    assert.ok(sentiment.score >= 0 && sentiment.score <= 100);
    assert.ok(sentiment.interpretation.length > 0);
  });
});

/** Centavos inteiros: comparar reais em ponto flutuante com `===` falha sozinho. */
const cents = (value: string | number) => Math.round(Number(value) * 100);

describe("mockWallet", () => {
  it("as posições somam exatamente o patrimônio total", () => {
    const wallet = mockWallet();
    const soma = wallet.positions.reduce((total, p) => total + cents(p.value), 0);

    assert.equal(soma, cents(wallet.totalValue));
  });

  it("resultado é a diferença entre valor de mercado e custo", () => {
    const wallet = mockWallet();

    assert.equal(cents(wallet.profit), cents(wallet.totalValue) - cents(wallet.investedValue));
    assert.equal(
      wallet.positions.reduce((total, p) => total + cents(p.cost), 0),
      cents(wallet.investedValue),
    );
  });

  it("valor e custo de cada posição saem de um único arredondamento", () => {
    for (const position of mockWallet().positions) {
      const quantidade = Number(position.quantity);

      assert.equal(cents(position.value), Math.round(quantidade * cents(position.lastPrice)));
      assert.equal(cents(position.cost), Math.round(quantidade * cents(position.averagePrice)));
      assert.equal(cents(position.profit), cents(position.value) - cents(position.cost));
    }
  });

  it("o sinal do percentual acompanha o do resultado", () => {
    for (const position of mockWallet().positions) {
      assert.equal(Math.sign(position.profitPercent), Math.sign(cents(position.profit)));
    }

    // A carteira tem ganho e perda: sem os dois, a tabela nunca exerceria a
    // seta para baixo nem a cor de queda.
    const percentuais = mockWallet().positions.map((p) => p.profitPercent);
    assert.ok(percentuais.some((p) => p > 0));
    assert.ok(percentuais.some((p) => p < 0));
  });

  it("as participações somam 100% dentro do erro de arredondamento", () => {
    const wallet = mockWallet();
    const soma = wallet.positions.reduce((total, p) => total + p.share, 0);

    // Oito arredondamentos de duas casas: no pior caso 8 x 0,005.
    assert.ok(Math.abs(soma - 100) <= 0.04, `soma das participações: ${soma}`);
  });

  it("cada grupo soma as posições da própria classe", () => {
    const wallet = mockWallet();

    for (const group of wallet.groups) {
      const membros = wallet.positions.filter((p) => p.assetClass === group.assetClass);

      assert.equal(group.count, membros.length);
      assert.equal(
        membros.reduce((total, p) => total + cents(p.value), 0),
        cents(group.value),
      );
      assert.equal(
        membros.reduce((total, p) => total + cents(p.cost), 0),
        cents(group.cost),
      );
      assert.equal(cents(group.profit), cents(group.value) - cents(group.cost));
    }
  });

  it("a quebra por classe reproduz a do card de portfólio", () => {
    const wallet = mockWallet();
    const portfolio = mockPortfolio();

    // As duas telas mostram o mesmo patrimônio. Se este teste quebrar, o
    // usuário vê dois totais diferentes conforme a página que abrir.
    assert.equal(cents(wallet.totalValue), cents(portfolio.totalValue));

    for (const slice of portfolio.allocation) {
      const espelho = wallet.groups.find((s) => s.assetClass === slice.assetClass);
      assert.ok(espelho, `classe ausente na carteira: ${slice.assetClass}`);
      assert.equal(cents(espelho.value), cents(slice.value));
    }
  });

  it("toda posição pertence a uma classe presente na alocação", () => {
    const wallet = mockWallet();
    const classes = new Set(wallet.groups.map((group) => group.assetClass));

    for (const position of wallet.positions) {
      assert.ok(classes.has(position.assetClass), position.symbol);
    }
  });

  it("todo valor monetário é string com duas casas", () => {
    const wallet = mockWallet();
    const monetarios = [
      wallet.totalValue,
      wallet.investedValue,
      wallet.profit,
      wallet.cash,
      ...wallet.positions.flatMap((p) => [p.value, p.cost, p.profit, p.averagePrice, p.lastPrice]),
      ...wallet.groups.flatMap((g) => [g.value, g.cost, g.profit]),
    ];

    for (const valor of monetarios) {
      assert.equal(typeof valor, "string");
      assert.match(valor, /^-?\d+\.\d{2}$/);
    }
  });
});

describe("mockHistory", () => {
  it("soma compras e vendas separadamente", () => {
    const history = mockHistory();

    const somaPorTipo = (tipo: "buy" | "sell") =>
      history.transactions
        .filter((t) => t.type === tipo)
        .reduce((total, t) => total + cents(t.total), 0);

    assert.equal(somaPorTipo("buy"), cents(history.invested));
    assert.equal(somaPorTipo("sell"), cents(history.divested));
  });

  it("vem do mais recente para o mais antigo", () => {
    const datas = mockHistory().transactions.map((t) => t.date);
    assert.deepEqual(datas, [...datas].sort().reverse());
  });

  it("o total de cada lançamento é quantidade × preço, com as taxas", () => {
    for (const t of mockHistory().transactions) {
      const bruto = Math.round(Number(t.quantity) * cents(t.price));
      const taxas = cents(t.fees);
      assert.equal(cents(t.total), t.type === "buy" ? bruto + taxas : bruto - taxas);
    }
  });

  it("todo valor monetário é string com duas casas", () => {
    const history = mockHistory();
    for (const valor of [
      history.invested,
      history.divested,
      history.fees,
      ...history.transactions.flatMap((t) => [t.price, t.fees, t.total]),
    ]) {
      assert.match(valor, /^-?\d+\.\d{2}$/);
    }
  });
});

describe("mockDividends", () => {
  it("doze meses em ordem cronológica, sem repetir", () => {
    const meses = mockDividends().months.map((m) => m.month);

    assert.equal(meses.length, 12);
    assert.deepEqual(meses, [...meses].sort());
    assert.equal(new Set(meses).size, 12);
    for (const mes of meses) assert.match(mes, /^\d{4}-\d{2}$/);
  });

  it("total e média saem dos próprios meses", () => {
    const report = mockDividends();
    const soma = report.months.reduce((total, m) => total + cents(m.value), 0);

    assert.equal(soma, cents(report.total));
    assert.equal(cents(report.average), Math.round(soma / 12));
  });

  it("o rendimento sobre o custo é positivo e plausível", () => {
    const { yieldOnCost } = mockDividends();
    assert.ok(yieldOnCost > 0 && yieldOnCost < 100, `${yieldOnCost}`);
  });

  it("cada barra é a soma dos pagamentos creditados naquele mês", () => {
    const report = mockDividends();

    /*
      É a garantia que sustenta a interação: clicar num mês do gráfico filtra a
      agenda por ele, e as duas leituras têm de fechar no mesmo número. Enquanto
      a série era um array de constantes, não fechavam.
    */
    for (const month of report.months) {
      const creditados = report.payments.filter(
        (payment) => payment.status === "paid" && payment.payDate.startsWith(month.month),
      );

      assert.equal(
        creditados.reduce((total, payment) => total + cents(payment.total), 0),
        cents(month.value),
        `mês ${month.month}`,
      );
    }
  });

  it("provento anunciado não entra na série nem no total", () => {
    const report = mockDividends();
    const anunciados = report.payments.filter((payment) => payment.status === "announced");

    // A carteira tem sempre algo anunciado: FII paga todo mês.
    assert.ok(anunciados.length > 0);
    for (const payment of anunciados) {
      const mes = report.months.find((month) => payment.payDate.startsWith(month.month));
      if (!mes) continue;
      // Se o crédito futuro cai num mês da janela, ele não pode ter sido somado.
      const pagos = report.payments.filter(
        (outro) => outro.status === "paid" && outro.payDate.startsWith(mes.month),
      );
      assert.equal(
        pagos.reduce((total, outro) => total + cents(outro.total), 0),
        cents(mes.value),
      );
    }
  });

  it("o total de cada pagamento é quantidade × valor por cota", () => {
    for (const payment of mockDividends().payments) {
      assert.equal(
        cents(payment.total),
        Math.round(Number(payment.quantity) * cents(payment.perShare)),
        payment.id,
      );
    }
  });

  it("a data-com nunca é posterior ao pagamento", () => {
    for (const payment of mockDividends().payments) {
      assert.ok(payment.exDate <= payment.payDate, payment.id);
    }
  });

  it("o consolidado por ativo soma só o que foi creditado", () => {
    const report = mockDividends();
    const pagos = report.payments.filter((payment) => payment.status === "paid");

    for (const item of report.bySymbol) {
      assert.equal(
        pagos
          .filter((payment) => payment.symbol === item.symbol)
          .reduce((total, payment) => total + cents(payment.total), 0),
        cents(item.total),
        item.symbol,
      );
    }

    const soma = report.bySymbol.reduce((total, item) => total + item.share, 0);
    assert.ok(Math.abs(soma - 100) <= 0.1, `soma das participações: ${soma}`);
  });
});

describe("mockReports", () => {
  it("todo relatório tem formato conhecido", () => {
    for (const report of mockReports()) {
      assert.ok(["pdf", "csv", "xlsx"].includes(report.format), report.format);
    }
  });
});

describe("mockProfile", () => {
  it("traz conta, corretoras e datas em ISO", () => {
    const profile = mockProfile();

    assert.match(profile.email, /@/);
    assert.equal(profile.initials.length, 2);
    assert.ok(profile.brokers.length > 0);
    for (const instante of [profile.memberSince, ...profile.brokers.map((b) => b.connectedAt)]) {
      assert.match(instante, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    }
  });
});

describe("biblioteca de educação", () => {
  it("todo guia tem nível conhecido, tempo e categoria", () => {
    for (const guide of mockGuides()) {
      assert.ok(["iniciante", "intermediario", "avancado"].includes(guide.level), guide.level);
      assert.ok(guide.minutes > 0);
      assert.ok(guide.category.length > 0);
      assert.ok(guide.description.length > 0);
    }
  });

  it("há guia exclusivo e guia aberto", () => {
    const guides = mockGuides();
    // O selo só significa algo se não estiver em todos.
    assert.ok(guides.some((guide) => guide.exclusive));
    assert.ok(guides.some((guide) => !guide.exclusive));
  });

  it("o glossário não repete termo e define todos", () => {
    const terms = mockGlossary();
    const nomes = terms.map((item) => item.term.toLowerCase());

    assert.equal(new Set(nomes).size, nomes.length);
    for (const item of terms) {
      assert.ok(item.definition.length > 20, item.term);
      assert.ok(item.category.length > 0, item.term);
    }
  });
});

describe("mockAnalysisPosts", () => {
  it("toda análise tem slug único, corpo e pontos-chave", () => {
    const posts = mockAnalysisPosts();
    const slugs = posts.map((post) => post.slug);

    assert.equal(new Set(slugs).size, slugs.length);
    for (const post of posts) {
      assert.match(post.slug, /^[a-z0-9-]+$/);
      assert.ok(post.body.length >= 3, post.slug);
      assert.ok(post.takeaways.length >= 2, post.slug);
      assert.ok(post.minutes > 0);
      assert.ok(post.tags.length > 0, post.slug);
    }
  });

  it("toda análise é assinada e datada", () => {
    for (const post of mockAnalysisPosts()) {
      assert.ok(post.author.name.length > 0, post.slug);
      assert.equal(post.author.initials.length, 2, post.slug);
      // Sem assinatura e sem data, análise vira boato.
      assert.match(post.publishedAt, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    }
  });

  it("a direção é uma das três leituras possíveis", () => {
    for (const post of mockAnalysisPosts()) {
      assert.ok(["alta", "baixa", "neutro"].includes(post.direction), post.direction);
    }
  });

  it("vem da mais recente para a mais antiga", () => {
    const datas = mockAnalysisPosts().map((post) => post.publishedAt);
    assert.deepEqual(datas, [...datas].sort().reverse());
  });
});

describe("mockRecommendedPortfolios", () => {
  it("os três perfis existem, sem repetir", () => {
    const perfis = mockRecommendedPortfolios().map((item) => item.profile);
    assert.deepEqual([...perfis].sort(), ["arrojada", "conservadora", "moderada"]);
  });

  it("cada carteira recomendada soma exatamente 100%", () => {
    for (const portfolio of mockRecommendedPortfolios()) {
      assert.equal(
        portfolio.allocation.reduce((total, slice) => total + slice.percent, 0),
        100,
        portfolio.profile,
      );
    }
  });

  it("nenhuma classe aparece duas vezes na mesma carteira", () => {
    for (const portfolio of mockRecommendedPortfolios()) {
      const classes = portfolio.allocation.map((slice) => slice.assetClass);
      assert.equal(new Set(classes).size, classes.length, portfolio.profile);
    }
  });

  it("o risco cresce do conservador ao arrojado", () => {
    const porPerfil = new Map(
      mockRecommendedPortfolios().map((item) => [item.profile, item]),
    );
    const bolsa = (perfil: "conservadora" | "moderada" | "arrojada") => {
      const carteira = porPerfil.get(perfil);
      return (
        carteira?.allocation
          .filter((slice) => ["stocks", "etf", "crypto"].includes(slice.assetClass))
          .reduce((total, slice) => total + slice.percent, 0) ?? 0
      );
    };

    // Se esta ordem se invertesse, os rótulos estariam mentindo.
    assert.ok(bolsa("conservadora") < bolsa("moderada"));
    assert.ok(bolsa("moderada") < bolsa("arrojada"));

    const horizonte = (perfil: "conservadora" | "moderada" | "arrojada") =>
      porPerfil.get(perfil)?.horizonYears ?? 0;
    assert.ok(horizonte("conservadora") < horizonte("moderada"));
    assert.ok(horizonte("moderada") < horizonte("arrojada"));
  });
});
