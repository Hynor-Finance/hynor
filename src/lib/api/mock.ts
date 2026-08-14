/**
 * Dados de mock da fase 1.
 *
 * Os valores espelham o mockup de referencia, para que a conferencia visual
 * compare exatamente as mesmas cifras.
 *
 * Tudo que tem ruido usa PRNG **semeado**, nunca `Math.random` direto: series
 * que mudam a cada refetch inviabilizam comparar duas capturas de tela, e o
 * heatmap piscaria a cada revalidacao do TanStack Query.
 */

import type {
  ActivityEntry,
  AssetProtection,
  Decimal,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  TradingDay,
} from "@/types/domain";

// -------------------------------------------------------------------- aleatorio

/** mulberry32 — pequeno, rapido e determinístico a partir da semente. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;

  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toDecimal(value: number): Decimal {
  return value.toFixed(2);
}

const DAY_MS = 86_400_000;

/** Meia-noite local de hoje — âncora de todas as datas relativas dos mocks. */
function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function atLocalTime(daysAgo: number, hour: number, minute: number): string {
  const date = startOfToday();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

// ------------------------------------------------------- sentimento do mercado

export function mockMarketSentiment(): MarketSentiment {
  return {
    score: 68,
    interpretation: "Mercado caminhando para alta no curto prazo.",
  };
}

// ------------------------------------------------------ performance da carteira

const TOTAL_VALUE = 249196;

/**
 * Densidade e janela por período.
 *
 * ~120 amostras em 1M e intencional: o ruído natural da série precisa aparecer
 * como textura, não virar curva suave. É por isso que a interpolação do gráfico
 * é linear, nunca monotônica.
 */
const RANGE_SHAPE: Record<PerformanceRange, { points: number; days: number; seed: number }> = {
  "1d": { points: 96, days: 1, seed: 1101 },
  "7d": { points: 112, days: 7, seed: 2207 },
  "1m": { points: 120, days: 30, seed: 3301 },
  "1y": { points: 250, days: 365, seed: 4409 },
  all: { points: 300, days: 1095, seed: 5507 },
};

export function mockPerformance(range: PerformanceRange): PerformanceSeries {
  const { points, days, seed } = RANGE_SHAPE[range];
  const random = createRandom(seed);
  const end = Date.now();
  const span = days * DAY_MS;

  /**
   * Passeio aleatório sem tendência, depois reescalado para terminar no
   * patrimônio atual.
   *
   * O viés era de +0,04 por passo e produzia uma rampa quase monotônica. O
   * mockup mostra uma série que vagueia — sobe, corrige, volta — e é esse
   * vaivém que dá a textura de ruído real.
   */
  const walk: number[] = [];
  let level = 0;
  for (let i = 0; i < points; i += 1) {
    level += (random() - 0.5) * 0.02;
    walk.push(level);
  }

  const min = Math.min(...walk);
  const max = Math.max(...walk);
  const spread = max - min || 1;
  const amplitude = range === "1d" ? 0.012 : range === "7d" ? 0.035 : 0.18;
  const last = walk[walk.length - 1];

  return {
    range,
    points: walk.map((value, index) => ({
      at: new Date(end - span + (span * index) / (points - 1)).toISOString(),
      value: toDecimal(TOTAL_VALUE * (1 + ((value - last) / spread) * amplitude)),
    })),
  };
}

// -------------------------------------------------------------------- portfolio

export function mockPortfolio(): Portfolio {
  const random = createRandom(9001);
  const sparkline: Decimal[] = [];
  let level = 0.82;

  /**
   * Poucos pontos, de propósito.
   *
   * O sparkline resume a tendência; com 40 amostras a interpolação suave ainda
   * mostra cada solavanco e a curva sai serrilhada. Dezesseis pontos dão a onda
   * de poucas inflexões que o mockup exibe. O gráfico de performance é o
   * oposto: lá o ruído é o conteúdo.
   */
  for (let i = 0; i < 16; i += 1) {
    level += (random() - 0.42) * 0.035;
    sparkline.push(toDecimal(TOTAL_VALUE * level));
  }

  return {
    totalValue: toDecimal(TOTAL_VALUE),
    returnPercent: 17.85,
    returnLabel: "Rentabilidade no mês",
    sparkline,
    // As cinco fatias somam exatamente 249.196,00 — os percentuais do mockup
    // são arredondados para inteiro, então 15% não bate ao centavo.
    allocation: [
      { assetClass: "stocks", label: "Ações Brasil", share: 30, value: "74758.80" },
      { assetClass: "etf", label: "ETFs Internacionais", share: 15, value: "37389.60" },
      { assetClass: "reit", label: "FIIs", share: 25, value: "62299.00" },
      { assetClass: "fixed", label: "Renda Fixa", share: 25, value: "62299.00" },
      { assetClass: "crypto", label: "Cripto", share: 5, value: "12449.60" },
    ],
  };
}

// -------------------------------------------------------- proteção patrimonial

export function mockAssetProtection(): AssetProtection {
  return {
    active: true,
    statusLabel: "Proteção: Ativa",
    // Quebra manual em duas linhas, para preservar a silhueta do mockup.
    headline: ["Proteja seu", "patrimônio"],
    description: "Ative a proteção da sua conta com criptografia de nível institucional.",
    ctaLabel: "Ativar proteção",
  };
}

// ------------------------------------------------------ atividade de negociação

const HEATMAP_ROWS = 7;
const HEATMAP_COLUMNS = 30;
const MONTHS_ABBR = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export function mockTradingActivity(): TradingActivity {
  const random = createRandom(7331);
  const total = HEATMAP_ROWS * HEATMAP_COLUMNS;
  const firstDay = startOfToday();
  firstDay.setDate(firstDay.getDate() - (total - 1));

  const days: TradingDay[] = [];
  const monthLabels: { label: string; column: number }[] = [];
  let previousMonth = -1;

  for (let index = 0; index < total; index += 1) {
    const date = new Date(firstDay);
    date.setDate(date.getDate() + index);

    // Enviesado para baixo por uma potência de 2,1: reproduz o comportamento
    // real de um investidor — muitos dias vazios, poucos dias intensos. Uma
    // distribuição uniforme produz um retângulo visualmente morto.
    const level = Math.min(6, Math.floor(Math.pow(random(), 2.1) * 7));

    days.push({
      date: date.toISOString(),
      trades: level === 0 ? 0 : level * 2 + Math.floor(random() * 3),
      level,
    });

    // Rótulo de mês na coluna onde a primeira célula muda de mês.
    if (index % HEATMAP_ROWS === 0 && date.getMonth() !== previousMonth) {
      previousMonth = date.getMonth();
      monthLabels.push({
        label: MONTHS_ABBR[date.getMonth()],
        column: Math.floor(index / HEATMAP_ROWS),
      });
    }
  }

  return { rows: HEATMAP_ROWS, columns: HEATMAP_COLUMNS, days, monthLabels };
}

// ------------------------------------------------------- destaques do mercado

export function mockMarketHighlights(): MarketHighlight[] {
  return [
    { symbol: "IBOV", name: "Ibovespa", value: 126102, unit: "points", changePercent: 1.25, avatar: "🇧🇷" },
    { symbol: "DÓLAR", name: "Dólar comercial", value: 5.12, unit: "currency", changePercent: -0.35, avatar: "💲" },
    { symbol: "IFIX", name: "Índice de fundos imobiliários", value: 3267, unit: "points", changePercent: 0.78, avatar: "📊" },
    { symbol: "S&P 500", name: "Standard & Poor's 500", value: 5221, unit: "points", changePercent: 0.91, avatar: "🇺🇸" },
  ];
}

// -------------------------------------------------------- últimas atividades

export function mockRecentActivity(limit: number): ActivityEntry[] {
  const entries: ActivityEntry[] = [
    {
      id: "act-1",
      symbol: "MXRF11",
      description: "Fundo Imobiliário",
      amount: "1250.00",
      occurredAt: atLocalTime(0, 10, 35),
      avatar: "🏢",
    },
    {
      id: "act-2",
      symbol: "ITUB4",
      description: "Itaú Unibanco",
      amount: "-980.00",
      occurredAt: atLocalTime(1, 14, 22),
      avatar: "🏦",
    },
    {
      id: "act-3",
      symbol: "Compra BTC",
      description: "Criptomoeda",
      amount: "-500.00",
      occurredAt: atLocalTime(1, 9, 15),
      avatar: "₿",
    },
    {
      id: "act-4",
      symbol: "XPML11",
      description: "Fundo Imobiliário",
      amount: "320.00",
      occurredAt: atLocalTime(83, 16, 45),
      avatar: "🏬",
    },
  ];

  return entries.slice(0, limit);
}
