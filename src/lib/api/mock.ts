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
  AssetClass,
  AssetProtection,
  Decimal,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  TradingDay,
  Wallet,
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

// ---------------------------------------------------------------------- carteira

/**
 * Posições da carteira.
 *
 * **Toda a aritmética acontece em centavos inteiros**, e o arredondamento é
 * único, no produto `quantidade × preço`. Multiplicar reais em ponto flutuante
 * e só depois arredondar é exatamente o defeito que a regra 9 existe para
 * impedir: `0.1 * 3` não é `0.3`, e num extrato de oito linhas a soma das
 * partes deixa de bater com o total exibido.
 *
 * Os subtotais por classe reproduzem os do card de portfólio — 74.758,80 em
 * ações, 37.389,60 em ETFs, 62.299,00 em FIIs, 62.299,00 em renda fixa e
 * 12.449,60 em cripto. Quem abrir as duas telas lado a lado vê o mesmo
 * patrimônio, não duas verdades.
 */
type PositionSeed = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  quantity: number;
  /** Em centavos, por unidade. */
  averagePriceCents: number;
  lastPriceCents: number;
  /** Fechamento anterior, em centavos — a variação do dia sai daqui. */
  previousCloseCents: number;
  avatar: string;
};

const POSITION_SEEDS: PositionSeed[] = [
  {
    id: "pos-itub4",
    symbol: "ITUB4",
    name: "Itaú Unibanco PN",
    assetClass: "stocks",
    quantity: 1000,
    averagePriceCents: 2680,
    lastPriceCents: 3215,
    previousCloseCents: 3198,
    avatar: "🏦",
  },
  {
    id: "pos-petr4",
    symbol: "PETR4",
    name: "Petrobras PN",
    assetClass: "stocks",
    quantity: 800,
    averagePriceCents: 3610,
    lastPriceCents: 3473,
    previousCloseCents: 3512,
    avatar: "🛢️",
  },
  {
    id: "pos-vale3",
    symbol: "VALE3",
    name: "Vale ON",
    assetClass: "stocks",
    quantity: 240,
    averagePriceCents: 5844,
    lastPriceCents: 6177,
    previousCloseCents: 6135,
    avatar: "⛏️",
  },
  {
    id: "pos-ivvb11",
    symbol: "IVVB11",
    name: "iShares S&P 500",
    assetClass: "etf",
    quantity: 240,
    averagePriceCents: 13120,
    lastPriceCents: 15579,
    previousCloseCents: 15498,
    avatar: "🇺🇸",
  },
  {
    id: "pos-mxrf11",
    symbol: "MXRF11",
    name: "Maxi Renda FII",
    assetClass: "reit",
    quantity: 3400,
    averagePriceCents: 988,
    lastPriceCents: 1039,
    previousCloseCents: 1041,
    avatar: "🏢",
  },
  {
    id: "pos-xpml11",
    symbol: "XPML11",
    name: "XP Malls FII",
    assetClass: "reit",
    quantity: 300,
    averagePriceCents: 9450,
    lastPriceCents: 8991,
    previousCloseCents: 8955,
    avatar: "🏬",
  },
  {
    id: "pos-selic29",
    symbol: "SELIC 2029",
    name: "Tesouro Selic 2029",
    assetClass: "fixed",
    quantity: 4,
    averagePriceCents: 1_398_000,
    lastPriceCents: 1_557_475,
    previousCloseCents: 1_557_060,
    avatar: "🏛️",
  },
  {
    id: "pos-btc",
    symbol: "BTC",
    name: "Bitcoin",
    assetClass: "crypto",
    // Fracionária de propósito: é a linha que prova a coluna de quantidade
    // com casas decimais, e a única em que `quantity × preço` não é inteiro.
    quantity: 0.02,
    averagePriceCents: 41_000_000,
    lastPriceCents: 62_248_000,
    previousCloseCents: 61_790_000,
    avatar: "₿",
  },
];

/**
 * Rotulos e **ordem de exibicao** das classes, na mesma sequencia de
 * `ASSET_CLASSES`. A ordem sai daqui, e nao de um import daquela constante,
 * porque este modulo e importado direto pelo runner de teste do Node: um
 * import de valor pelo alias `@/` nao resolve fora do bundler, enquanto o
 * import de tipo desaparece na remocao de tipos.
 */
const CLASS_LABEL = {
  stocks: "Ações Brasil",
  etf: "ETFs Internacionais",
  reit: "FIIs",
  fixed: "Renda Fixa",
  crypto: "Cripto",
} as const satisfies Partial<Record<AssetClass, string>>;

/** Centavos -> `"1234.56"`. Divisão só aqui, na borda da serialização. */
function centsToDecimal(cents: number): Decimal {
  return (cents / 100).toFixed(2);
}

export function mockWallet(): Wallet {
  const priced = POSITION_SEEDS.map((seed) => {
    // Um arredondamento só, no produto — como faria a coluna `numeric`.
    const valueCents = Math.round(seed.quantity * seed.lastPriceCents);
    const costCents = Math.round(seed.quantity * seed.averagePriceCents);
    const previousCents = Math.round(seed.quantity * seed.previousCloseCents);
    return { seed, valueCents, costCents, previousCents };
  });

  const totalCents = priced.reduce((sum, item) => sum + item.valueCents, 0);
  const investedCents = priced.reduce((sum, item) => sum + item.costCents, 0);

  const positions = priced.map(({ seed, valueCents, costCents }) => ({
    id: seed.id,
    symbol: seed.symbol,
    name: seed.name,
    assetClass: seed.assetClass,
    quantity: String(seed.quantity),
    averagePrice: centsToDecimal(seed.averagePriceCents),
    lastPrice: centsToDecimal(seed.lastPriceCents),
    previousClose: centsToDecimal(seed.previousCloseCents),
    dailyChangePercent: round2(
      ((seed.lastPriceCents - seed.previousCloseCents) / seed.previousCloseCents) * 100,
    ),
    value: centsToDecimal(valueCents),
    cost: centsToDecimal(costCents),
    profit: centsToDecimal(valueCents - costCents),
    profitPercent: round2(((valueCents - costCents) / costCents) * 100),
    share: round2((valueCents / totalCents) * 100),
    avatar: seed.avatar,
  }));

  /** Agrega por classe preservando a ordem de `ASSET_CLASSES`. */
  const held = Object.keys(CLASS_LABEL) as (keyof typeof CLASS_LABEL)[];

  const groups = held.flatMap((assetClass) => {
    const members = priced.filter((item) => item.seed.assetClass === assetClass);
    if (members.length === 0) return [];

    const valueCents = members.reduce((sum, item) => sum + item.valueCents, 0);
    const costCents = members.reduce((sum, item) => sum + item.costCents, 0);
    // Variação da classe ponderada por valor, não média simples: uma posição
    // de R$ 60 mil não pode pesar o mesmo que uma de R$ 12 mil.
    const previousCents = members.reduce((sum, item) => sum + item.previousCents, 0);

    return [
      {
        assetClass,
        label: CLASS_LABEL[assetClass],
        count: members.length,
        value: centsToDecimal(valueCents),
        cost: centsToDecimal(costCents),
        profit: centsToDecimal(valueCents - costCents),
        profitPercent: round2(((valueCents - costCents) / costCents) * 100),
        dailyChangePercent: round2(((valueCents - previousCents) / previousCents) * 100),
        share: round2((valueCents / totalCents) * 100),
      },
    ];
  });

  return {
    totalValue: centsToDecimal(totalCents),
    investedValue: centsToDecimal(investedCents),
    profit: centsToDecimal(totalCents - investedCents),
    profitPercent: round2(((totalCents - investedCents) / investedCents) * 100),
    cash: centsToDecimal(431_275),
    positions,
    groups,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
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
