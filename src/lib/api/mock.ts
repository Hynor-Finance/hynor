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
  AnalysisPost,
  AssetOption,
  Guide,
  GlossaryTerm,
  AssetClass,
  AssetProtection,
  Decimal,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  DividendBySymbol,
  DividendKind,
  DividendMonth,
  DividendPayment,
  DividendsReport,
  HistorySummary,
  NewWalletEntry,
  Profile,
  RecommendedPortfolio,
  ReportFile,
  TradingDay,
  Transaction,
  Wallet,
  WalletEntry,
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
 *
 * Precisa cobrir **todas** as classes, nao so as que a carteira inicial tem:
 * um lancamento pode criar a primeira posicao de qualquer uma delas, e sem o
 * rotulo aqui a classe nova ficaria fora dos subtotais.
 */
const CLASS_LABEL = {
  stocks: "Ações Brasil",
  etf: "ETFs Internacionais",
  reit: "FIIs",
  fixed: "Renda Fixa",
  crypto: "Cripto",
  bdr: "BDRs",
  "stocks-us": "Stocks",
  "reits-us": "REITs",
  funds: "Fundos de Investimentos",
  treasury: "Tesouro Direto",
  other: "Outros",
} as const satisfies Record<AssetClass, string>;

/** Centavos -> `"1234.56"`. Divisão só aqui, na borda da serialização. */
function centsToDecimal(cents: number): Decimal {
  return (cents / 100).toFixed(2);
}

/**
 * Ativos que existem para lançar, além dos que já estão em carteira.
 *
 * Sem eles o formulário só deixaria registrar compra do que já se tem, que é
 * o oposto do caso mais comum. Preço médio e fechamento anterior valem o
 * mesmo do último preço: um ativo que ainda não está na carteira não tem
 * histórico nesta base.
 */
const CATALOG_EXTRAS: PositionSeed[] = [
  { id: "cat-bbas3", symbol: "BBAS3", name: "Banco do Brasil ON", assetClass: "stocks", quantity: 0, averagePriceCents: 2789, lastPriceCents: 2789, previousCloseCents: 2762, avatar: "🏦" },
  { id: "cat-wege3", symbol: "WEGE3", name: "WEG ON", assetClass: "stocks", quantity: 0, averagePriceCents: 5312, lastPriceCents: 5312, previousCloseCents: 5348, avatar: "⚙️" },
  { id: "cat-bova11", symbol: "BOVA11", name: "iShares Ibovespa", assetClass: "etf", quantity: 0, averagePriceCents: 12890, lastPriceCents: 12890, previousCloseCents: 12834, avatar: "📈" },
  { id: "cat-hglg11", symbol: "HGLG11", name: "CSHG Logística FII", assetClass: "reit", quantity: 0, averagePriceCents: 16240, lastPriceCents: 16240, previousCloseCents: 16198, avatar: "🏭" },
  { id: "cat-ipca35", symbol: "IPCA+ 2035", name: "Tesouro IPCA+ 2035", assetClass: "fixed", quantity: 0, averagePriceCents: 421_530, lastPriceCents: 421_530, previousCloseCents: 421_180, avatar: "🏛️" },
  { id: "cat-selic31", symbol: "SELIC 2031", name: "Tesouro Selic 2031", assetClass: "treasury", quantity: 0, averagePriceCents: 1_421_870, lastPriceCents: 1_421_870, previousCloseCents: 1_421_240, avatar: "🏛️" },
  { id: "cat-eth", symbol: "ETH", name: "Ethereum", assetClass: "crypto", quantity: 0, averagePriceCents: 2_148_000, lastPriceCents: 2_148_000, previousCloseCents: 2_131_500, avatar: "◆" },
];

const ALL_ASSETS: PositionSeed[] = [...POSITION_SEEDS, ...CATALOG_EXTRAS];

export function mockAssetCatalog(): AssetOption[] {
  return ALL_ASSETS.map((seed) => ({
    symbol: seed.symbol,
    name: seed.name,
    assetClass: seed.assetClass,
    lastPrice: centsToDecimal(seed.lastPriceCents),
    avatar: seed.avatar,
  }));
}

// ------------------------------------------------------------------ lançamentos

const ENTRIES_STORAGE_KEY = "madsen:mock-entries:v1";

/**
 * Lançamentos registrados.
 *
 * Estado do **servidor de mentira**, não do cliente: os componentes nunca leem
 * daqui, só através de `mockWallet()`. Fica no `localStorage` porque a fase 1
 * roda inteira no navegador e um lançamento que some ao recarregar não deixa
 * ninguém conferir o resultado. Na fase 2 isto vira tabela, e some daqui.
 */
let entries: WalletEntry[] | null = null;

function loadEntries(): WalletEntry[] {
  if (entries) return entries;

  entries = [];
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
      if (raw) entries = JSON.parse(raw) as WalletEntry[];
    } catch {
      // Armazenamento corrompido não pode derrubar a carteira inteira.
      entries = [];
    }
  }
  return entries;
}

function persistEntries(next: WalletEntry[]) {
  entries = next;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(next));
  }
}

export function mockWalletEntries(): WalletEntry[] {
  return [...loadEntries()];
}

export function mockAddWalletEntry(input: NewWalletEntry): WalletEntry {
  const entry: WalletEntry = {
    ...input,
    id: `ent-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
  };

  persistEntries([...loadEntries(), entry]);
  return entry;
}

/** Usado só pelos testes: o estado é de módulo e vaza de um caso para o outro. */
export function mockResetWalletEntries() {
  persistEntries([]);
}

type Holding = {
  seed: PositionSeed;
  quantity: number;
  /** Custo acumulado — a verdade do que foi pago, incluindo taxas. */
  costCents: number;
};

/**
 * Aplica os lançamentos sobre as posições iniciais.
 *
 * **Compra** soma quantidade e custo, taxas incluídas; o preço médio é o
 * quociente dos dois. **Venda** reduz a quantidade e retira do custo a fatia
 * proporcional, que é o que preserva o preço médio — vender não muda quanto
 * custou o que sobrou.
 *
 * Posição zerada sai da carteira: manter uma linha de quantidade zero
 * distorceria a participação de todas as outras.
 */
function applyEntries(list: WalletEntry[]): Holding[] {
  const bySymbol = new Map<string, Holding>(
    POSITION_SEEDS.map((seed) => [
      seed.symbol,
      {
        seed,
        quantity: seed.quantity,
        costCents: Math.round(seed.quantity * seed.averagePriceCents),
      },
    ]),
  );

  const ordered = [...list].sort((a, b) => a.date.localeCompare(b.date));

  for (const entry of ordered) {
    const known = ALL_ASSETS.find((seed) => seed.symbol === entry.symbol);
    if (!known) continue;

    const holding = bySymbol.get(entry.symbol) ?? {
      seed: known,
      quantity: 0,
      costCents: 0,
    };

    const quantity = Number(entry.quantity);
    const priceCents = Math.round(Number(entry.price) * 100);
    const feesCents = Math.round(Number(entry.fees) * 100);

    if (entry.type === "buy") {
      holding.quantity += quantity;
      holding.costCents += Math.round(quantity * priceCents) + feesCents;
    } else {
      const sold = Math.min(quantity, holding.quantity);
      if (holding.quantity > 0) {
        holding.costCents -= Math.round(holding.costCents * (sold / holding.quantity));
      }
      holding.quantity -= sold;
    }

    bySymbol.set(entry.symbol, holding);
  }

  return [...bySymbol.values()].filter((holding) => holding.quantity > 0);
}

export function mockWallet(): Wallet {
  const priced = applyEntries(loadEntries()).map(({ seed, quantity, costCents }) => {
    // Um arredondamento só, no produto — como faria a coluna `numeric`.
    const valueCents = Math.round(quantity * seed.lastPriceCents);
    const previousCents = Math.round(quantity * seed.previousCloseCents);
    const averagePriceCents = Math.round(costCents / quantity);
    return { seed: { ...seed, quantity, averagePriceCents }, valueCents, costCents, previousCents };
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


// ---------------------------------------------------------------------- histórico

/**
 * Histórico de operações.
 *
 * As compras que formaram a carteira inicial, distribuídas ao longo dos
 * últimos meses, mais os lançamentos que o usuário registrou. Os seis meses de
 * espaçamento e as datas fixas mantêm a tabela igual entre duas capturas —
 * mesma razão do PRNG semeado do resto do mock.
 */
const SEED_TRANSACTIONS: { symbol: string; daysAgo: number; quantity: number; priceCents: number }[] =
  [
    { symbol: "ITUB4", daysAgo: 214, quantity: 600, priceCents: 2540 },
    { symbol: "MXRF11", daysAgo: 198, quantity: 2000, priceCents: 968 },
    { symbol: "SELIC 2029", daysAgo: 181, quantity: 3, priceCents: 1_372_000 },
    { symbol: "IVVB11", daysAgo: 154, quantity: 140, priceCents: 12_480 },
    { symbol: "PETR4", daysAgo: 132, quantity: 500, priceCents: 3_680 },
    { symbol: "ITUB4", daysAgo: 118, quantity: 400, priceCents: 2_890 },
    { symbol: "XPML11", daysAgo: 96, quantity: 300, priceCents: 9_450 },
    { symbol: "BTC", daysAgo: 84, quantity: 0.02, priceCents: 41_000_000 },
    { symbol: "MXRF11", daysAgo: 61, quantity: 1400, priceCents: 1_017 },
    { symbol: "VALE3", daysAgo: 47, quantity: 240, priceCents: 5_844 },
    { symbol: "PETR4", daysAgo: 33, quantity: 300, priceCents: 3_493 },
    { symbol: "IVVB11", daysAgo: 12, quantity: 100, priceCents: 14_016 },
    { symbol: "SELIC 2029", daysAgo: 5, quantity: 1, priceCents: 1_476_000 },
  ];

/** `AAAA-MM-DD` de N dias atrás, no fuso do usuário. */
function dateDaysAgo(days: number): string {
  const date = startOfToday();
  date.setDate(date.getDate() - days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function mockHistory(): HistorySummary {
  const fromSeeds: Transaction[] = SEED_TRANSACTIONS.map((seed, index) => {
    const asset = ALL_ASSETS.find((item) => item.symbol === seed.symbol);
    const totalCents = Math.round(seed.quantity * seed.priceCents);

    return {
      id: `tx-${index}`,
      type: "buy" as const,
      symbol: seed.symbol,
      name: asset?.name ?? seed.symbol,
      assetClass: asset?.assetClass ?? "other",
      date: dateDaysAgo(seed.daysAgo),
      quantity: String(seed.quantity),
      price: centsToDecimal(seed.priceCents),
      fees: "0.00",
      total: centsToDecimal(totalCents),
    };
  });

  const fromEntries: Transaction[] = loadEntries().map((entry) => {
    const asset = ALL_ASSETS.find((item) => item.symbol === entry.symbol);
    const quantity = Number(entry.quantity);
    const grossCents = Math.round(quantity * Math.round(Number(entry.price) * 100));
    const feesCents = Math.round(Number(entry.fees) * 100);

    return {
      id: entry.id,
      type: entry.type,
      symbol: entry.symbol,
      name: asset?.name ?? entry.symbol,
      assetClass: entry.assetClass,
      date: entry.date,
      quantity: entry.quantity,
      price: entry.price,
      fees: centsToDecimal(feesCents),
      // Taxas somam no que se paga e descontam do que se recebe.
      total: centsToDecimal(
        entry.type === "buy" ? grossCents + feesCents : grossCents - feesCents,
      ),
    };
  });

  // Mais recente primeiro: o histórico se lê de trás para frente.
  const transactions = [...fromSeeds, ...fromEntries].sort((a, b) => b.date.localeCompare(a.date));

  const sum = (type: "buy" | "sell") =>
    transactions
      .filter((transaction) => transaction.type === type)
      .reduce((total, transaction) => total + Math.round(Number(transaction.total) * 100), 0);

  return {
    invested: centsToDecimal(sum("buy")),
    divested: centsToDecimal(sum("sell")),
    fees: centsToDecimal(
      transactions.reduce((total, t) => total + Math.round(Number(t.fees) * 100), 0),
    ),
    transactions,
  };
}

// --------------------------------------------------------------------- relatórios

/**
 * Proventos pagos e anunciados.
 *
 * Gerados por regra, nao a mao: FII paga todo mes, acao paga por trimestre e
 * titulo publico paga juros semestrais. Treze meses de janela — doze fechados
 * mais o corrente — para o grafico ter os doze pontos que promete e a agenda
 * ter o que mostrar em qualquer mes que o usuario clicar.
 *
 * Tudo deriva da data de hoje e de constantes fixas, sem `Math.random`: duas
 * capturas de tela do mesmo dia saem iguais.
 */
type PaymentRule = {
  symbol: string;
  kind: DividendKind;
  /** Meses em que paga. `1` = todo mes; `3` = trimestral; `6` = semestral. */
  everyMonths: number;
  /** Deslocamento do ciclo, para os trimestrais nao cairem todos no mesmo mes. */
  offset: number;
  /** Dia do mes da data-com. */
  exDay: number;
  /** Dias entre a data-com e o credito. */
  settleDays: number;
  /** Valor por cota em centavos, e a variacao que ele ganha por mes de ciclo. */
  perShareCents: number;
  perShareStep: number;
  quantity: number;
};

/**
 * Quantidade: a posicao de hoje, nao a da epoca.
 *
 * Reconstruir a carteira em cada data-com exigiria replicar aqui a conta de
 * `applyEntries` sobre o historico — precisao que nao muda nada na leitura da
 * tela e que a fase 2 vai resolver com um `join` no banco.
 */
const PAYMENT_RULES: PaymentRule[] = [
  { symbol: "MXRF11", kind: "rendimento", everyMonths: 1, offset: 0, exDay: 21, settleDays: 8, perShareCents: 10, perShareStep: 0, quantity: 3400 },
  { symbol: "XPML11", kind: "rendimento", everyMonths: 1, offset: 0, exDay: 17, settleDays: 12, perShareCents: 74, perShareStep: 1, quantity: 300 },
  { symbol: "ITUB4", kind: "jcp", everyMonths: 3, offset: 1, exDay: 13, settleDays: 26, perShareCents: 21, perShareStep: 1, quantity: 1000 },
  { symbol: "PETR4", kind: "dividendo", everyMonths: 3, offset: 2, exDay: 9, settleDays: 34, perShareCents: 138, perShareStep: 4, quantity: 800 },
  { symbol: "VALE3", kind: "dividendo", everyMonths: 6, offset: 0, exDay: 4, settleDays: 21, perShareCents: 212, perShareStep: 6, quantity: 240 },
  { symbol: "SELIC 2029", kind: "juros", everyMonths: 6, offset: 3, exDay: 26, settleDays: 2, perShareCents: 17_920, perShareStep: 720, quantity: 4 },
  { symbol: "IVVB11", kind: "rendimento", everyMonths: 6, offset: 1, exDay: 12, settleDays: 15, perShareCents: 92, perShareStep: 4, quantity: 140 },
];

/** Janela do relatorio: doze meses fechados mais o corrente. */
const DIVIDEND_MONTHS = 13;

/** `AAAA-MM-DD` de uma data local, sem passar por UTC. */
function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function mockDividendPayments(): DividendPayment[] {
  const today = startOfToday();
  const payments: DividendPayment[] = [];

  for (let back = DIVIDEND_MONTHS - 1; back >= 0; back -= 1) {
    const cycle = DIVIDEND_MONTHS - 1 - back;

    for (const rule of PAYMENT_RULES) {
      if ((cycle + rule.offset) % rule.everyMonths !== 0) continue;

      const exDate = new Date(today.getFullYear(), today.getMonth() - back, rule.exDay);
      const payDate = new Date(exDate);
      payDate.setDate(payDate.getDate() + rule.settleDays);

      const perShareCents =
        rule.perShareCents + rule.perShareStep * Math.floor(cycle / rule.everyMonths);
      const totalCents = Math.round(rule.quantity * perShareCents);

      payments.push({
        id: `div-${rule.symbol}-${isoDate(exDate)}`,
        symbol: rule.symbol,
        name: ALL_ASSETS.find((item) => item.symbol === rule.symbol)?.name ?? rule.symbol,
        assetClass: ALL_ASSETS.find((item) => item.symbol === rule.symbol)?.assetClass ?? "other",
        kind: rule.kind,
        exDate: isoDate(exDate),
        payDate: isoDate(payDate),
        perShare: centsToDecimal(perShareCents),
        quantity: String(rule.quantity),
        total: centsToDecimal(totalCents),
        /*
          O que separa anunciado de pago e a **data de pagamento**, nao a
          data-com. Passar a data-com so garante o direito: enquanto o credito
          nao cai, o dinheiro nao esta na conta.
        */
        status: payDate > today ? "announced" : "paid",
      });
    }
  }

  // Anunciados primeiro, e dentro de cada bloco do mais recente ao mais antigo.
  return payments.sort((a, b) => {
    if (a.status !== b.status) return a.status === "announced" ? -1 : 1;
    return b.payDate.localeCompare(a.payDate);
  });
}

function mockDividendsBySymbol(payments: DividendPayment[]): DividendBySymbol[] {
  const pagos = payments.filter((payment) => payment.status === "paid");
  const totalCents = pagos.reduce((sum, payment) => sum + Math.round(Number(payment.total) * 100), 0);

  const porSimbolo = new Map<string, { payment: DividendPayment; cents: number }>();
  for (const payment of pagos) {
    const atual = porSimbolo.get(payment.symbol);
    porSimbolo.set(payment.symbol, {
      payment,
      cents: (atual?.cents ?? 0) + Math.round(Number(payment.total) * 100),
    });
  }

  return [...porSimbolo.values()]
    .map(({ payment, cents }) => ({
      symbol: payment.symbol,
      name: payment.name,
      assetClass: payment.assetClass,
      total: centsToDecimal(cents),
      share: totalCents === 0 ? 0 : round2((cents / totalCents) * 100),
    }))
    .sort((a, b) => Number(b.total) - Number(a.total));
}

export function mockDividends(): DividendsReport {
  const today = startOfToday();
  const payments = mockDividendPayments();

  /**
   * A serie mensal sai dos proprios pagamentos, agrupados pela data de
   * **credito**.
   *
   * Antes era um array de doze constantes, sem relacao com a agenda: clicar
   * numa barra mostraria pagamentos que nao somavam aquele valor. Derivar da
   * mesma origem e o que permite a barra e a lista contarem a mesma historia.
   */
  const bucket = new Map<string, number>();
  for (let back = 11; back >= 0; back -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth() - back, 1);
    bucket.set(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`, 0);
  }

  for (const payment of payments) {
    if (payment.status !== "paid") continue;
    const key = payment.payDate.slice(0, 7);
    if (!bucket.has(key)) continue;
    bucket.set(key, (bucket.get(key) ?? 0) + Math.round(Number(payment.total) * 100));
  }

  const months: DividendMonth[] = [...bucket.entries()].map(([month, cents]) => ({
    month,
    value: centsToDecimal(cents),
  }));

  const totalCents = [...bucket.values()].reduce((sum, cents) => sum + cents, 0);
  // Sobre o custo da carteira, não sobre o valor de mercado: é o que mede o
  // rendimento do que se pagou, e não o do que o mercado decidiu hoje.
  const costCents = 22_725_560;

  return {
    months,
    total: centsToDecimal(totalCents),
    average: centsToDecimal(Math.round(totalCents / months.length)),
    yieldOnCost: Math.round((totalCents / costCents) * 10000) / 100,
    payments,
    bySymbol: mockDividendsBySymbol(payments),
  };
}

export function mockReports(): ReportFile[] {
  const year = startOfToday().getFullYear();

  return [
    {
      id: "rep-ir",
      title: "Informe de rendimentos",
      description: "Consolidado do ano para a declaração de imposto de renda.",
      period: String(year - 1),
      format: "pdf",
      size: "412 KB",
    },
    {
      id: "rep-extrato",
      title: "Extrato de operações",
      description: "Todas as compras e vendas, com preço e taxas por lançamento.",
      period: `Últimos 12 meses`,
      format: "csv",
      size: "86 KB",
    },
    {
      id: "rep-proventos",
      title: "Proventos recebidos",
      description: "Dividendos e juros sobre capital próprio, mês a mês e por ativo.",
      period: String(year),
      format: "xlsx",
      size: "124 KB",
    },
    {
      id: "rep-posicao",
      title: "Posição consolidada",
      description: "Quantidade, preço médio e valor de mercado na data de hoje.",
      period: "Hoje",
      format: "pdf",
      size: "238 KB",
    },
  ];
}

// ----------------------------------------------------------------------- educação

export function mockGuides(): Guide[] {
  return [
    {
      id: "gui-primeira-carteira",
      title: "Como montar a primeira carteira",
      description:
        "Do valor do primeiro aporte à escolha das classes, com um exemplo de R$ 1.000 por mês.",
      category: "Montar carteira",
      level: "iniciante",
      minutes: 14,
      exclusive: true,
    },
    {
      id: "gui-acoes",
      title: "Ações: o que você compra quando compra uma ação",
      description: "Tipos de ação, direitos do acionista e o que muda entre ON e PN.",
      category: "Ações",
      level: "iniciante",
      minutes: 11,
      exclusive: false,
    },
    {
      id: "gui-fiis",
      title: "FIIs de papel e de tijolo",
      description: "Como cada tipo ganha dinheiro, e por que o risco não é o mesmo.",
      category: "FIIs",
      level: "intermediario",
      minutes: 13,
      exclusive: false,
    },
    {
      id: "gui-etfs",
      title: "ETFs internacionais sem susto",
      description: "Câmbio, tributação e a diferença entre ETF lá fora e BDR de ETF aqui.",
      category: "ETFs",
      level: "intermediario",
      minutes: 16,
      exclusive: true,
    },
    {
      id: "gui-renda-fixa",
      title: "Renda fixa: pré, pós e híbrido",
      description: "Quando cada um protege e quando cada um decepciona.",
      category: "Renda fixa",
      level: "iniciante",
      minutes: 12,
      exclusive: false,
    },
    {
      id: "gui-indicadores",
      title: "Indicadores que dizem algo — e os que não dizem",
      description: "P/L, P/VP, dividend yield e ROE, com as armadilhas de cada um.",
      category: "Indicadores",
      level: "avancado",
      minutes: 19,
      exclusive: true,
    },
    {
      id: "gui-estudo-caso",
      title: "Estudo de caso: a carteira que dobrou e a que travou",
      description: "Duas carteiras reais de 2019 a 2026, lado a lado, com os erros no meio.",
      category: "Estudos de caso",
      level: "avancado",
      minutes: 22,
      exclusive: true,
    },
    {
      id: "gui-rebalanceamento",
      title: "Rebalancear sem quebrar a estratégia",
      description: "Por faixa ou por calendário: quando mexer, quanto mexer e o custo de mexer.",
      category: "Montar carteira",
      level: "intermediario",
      minutes: 15,
      exclusive: false,
    },
  ];
}

export function mockGlossary(): GlossaryTerm[] {
  return [
    { id: "glo-data-com", term: "Data-com", definition: "Último dia para ter o ativo em carteira e receber o provento anunciado. Quem compra depois não recebe.", category: "Proventos" },
    { id: "glo-jcp", term: "JCP", definition: "Juros sobre capital próprio. Remunera o acionista como o dividendo, mas com 15% retidos na fonte.", category: "Proventos" },
    { id: "glo-dy", term: "Dividend yield", definition: "Proventos dos últimos doze meses divididos pelo preço da ação. Olhar só para ele premia empresa que pagou demais.", category: "Indicadores" },
    { id: "glo-pl", term: "P/L", definition: "Preço dividido pelo lucro por ação. Quantos anos de lucro atual pagariam o preço de hoje.", category: "Indicadores" },
    { id: "glo-pvp", term: "P/VP", definition: "Preço sobre valor patrimonial. Em FII, mede quanto se paga acima ou abaixo do valor dos imóveis.", category: "Indicadores" },
    { id: "glo-roe", term: "ROE", definition: "Retorno sobre o patrimônio líquido. Quanto de lucro a empresa gera para cada real de capital próprio.", category: "Indicadores" },
    { id: "glo-preco-medio", term: "Preço médio", definition: "Custo total da posição dividido pela quantidade. Vender não muda o preço médio do que sobrou.", category: "Carteira" },
    { id: "glo-rebalanceamento", term: "Rebalanceamento", definition: "Voltar cada classe à participação-alvo, comprando o que ficou abaixo ou vendendo o que passou.", category: "Carteira" },
    { id: "glo-diversificacao", term: "Diversificação", definition: "Repartir o patrimônio entre riscos que não andam juntos. Ter dez ações do mesmo setor não diversifica.", category: "Carteira" },
    { id: "glo-cdi", term: "CDI", definition: "Taxa média dos empréstimos entre bancos. É a régua da renda fixa brasileira.", category: "Renda fixa" },
    { id: "glo-ipca", term: "IPCA", definition: "Índice oficial de inflação. Título indexado a ele protege o poder de compra.", category: "Renda fixa" },
    { id: "glo-tesouro-selic", term: "Tesouro Selic", definition: "Título público pós-fixado na Selic. É o de menor oscilação de preço da renda fixa pública.", category: "Renda fixa" },
    { id: "glo-bdr", term: "BDR", definition: "Recibo negociado na B3 que representa ação de empresa estrangeira.", category: "Internacional" },
    { id: "glo-etf", term: "ETF", definition: "Fundo negociado em bolsa que replica um índice. Uma cota compra a carteira inteira do índice.", category: "Internacional" },
    { id: "glo-volatilidade", term: "Volatilidade", definition: "Intensidade da oscilação do preço. Mede sacolejo, não perda: cair e voltar é volatilidade, não prejuízo.", category: "Risco" },
    { id: "glo-liquidez", term: "Liquidez", definition: "Facilidade de virar dinheiro sem derrubar o preço. Ativo ilíquido só tem o preço que aparece no dia da venda.", category: "Risco" },
  ];
}

const ANALYSIS_AUTHORS = {
  ana: { name: "Ana Ribeiro", role: "Análise de renda variável", initials: "AR" },
  caio: { name: "Caio Sampaio", role: "Macroeconomia", initials: "CS" },
  lia: { name: "Lia Fontes", role: "Fundos imobiliários", initials: "LF" },
} as const;

/**
 * Analises publicadas pela equipe.
 *
 * Sao o conteudo editorial do produto — nao indicador calculado, nao dado de
 * mercado: texto assinado, com data e leitura estimada. `cover` fica vazio
 * enquanto nao ha imagem carregada; a capa e desenhada a partir do ativo e da
 * direcao.
 */
export function mockAnalysisPosts(): AnalysisPost[] {
  return [
    {
      id: "ana-bbas3",
      slug: "queda-do-banco-do-brasil",
      title: "A queda do Banco do Brasil e o que ela diz sobre o crédito agrícola",
      excerpt:
        "BBAS3 caiu 27% em quatro meses. A inadimplência do agro explica parte, mas não tudo — e o que sobra é o que importa para quem tem o papel em carteira.",
      body: [
        "O Banco do Brasil fechou o trimestre com inadimplência de 3,9% na carteira agrícola, contra 2,1% um ano antes. O número em si não surpreende quem acompanha a safra: seca no Sul, preço de grão em queda e custo de insumo ainda alto formam a combinação que aperta o produtor.",
        "O que surpreendeu foi a provisão. O banco reforçou o colchão em R$ 4,2 bilhões no trimestre, e é essa linha — não a inadimplência — que derruba o lucro do período e, com ele, o preço da ação.",
        "Provisão, porém, é despesa que antecipa perda; não é perda realizada. Se a safra 2026/27 vier dentro da média, parte dela volta como reversão nos trimestres seguintes. É exatamente o que aconteceu no ciclo de 2016, quando o mesmo movimento derrubou o papel em 30% e o recuperou em dezoito meses.",
        "O risco de quem compra agora não é o resultado do trimestre passado: é a hipótese de a próxima safra também vir ruim. Duas safras ruins seguidas transformam provisão em prejuízo, e aí o preço de hoje deixa de ser desconto.",
      ],
      takeaways: [
        "A queda vem da provisão, não da inadimplência realizada.",
        "O ciclo de 2016 teve o mesmo formato e levou dezoito meses para se desfazer.",
        "O risco relevante é a safra seguinte, não o trimestre publicado.",
      ],
      symbol: "BBAS3",
      assetClass: "stocks",
      direction: "baixa",
      author: ANALYSIS_AUTHORS.ana,
      publishedAt: atLocalTime(1, 8, 30),
      minutes: 6,
      tags: ["Ações", "Bancos", "Resultado"],
    },
    {
      id: "ana-selic",
      slug: "selic-em-queda-o-que-muda-na-renda-fixa",
      title: "Selic em queda: o que muda na renda fixa da sua carteira",
      excerpt:
        "Com o ciclo de corte em andamento, pós-fixado deixa de ser o lugar confortável. O que fazer com o que vence em 2027.",
      body: [
        "O mercado já precifica Selic abaixo de dois dígitos no fim do ano que vem. Para quem tem Tesouro Selic, isso significa uma coisa simples: o mesmo título vai render menos a cada reunião de Copom que corta.",
        "A reação automática — correr para o prefixado — ignora que boa parte do corte já está no preço dos títulos longos. Comprar prefixado depois que a curva embutiu o ciclo inteiro é aceitar o risco de a inflação surpreender sem receber por isso.",
        "O híbrido, indexado ao IPCA, resolve o meio-termo: entrega juro real conhecido e transfere para o emissor o risco de a inflação voltar. É o instrumento que menos exige acerto de cenário.",
        "Para reserva de emergência, nada disso muda: o pós-fixado continua sendo o único que não oscila quando você precisa sacar. Render menos é o preço de estar disponível.",
      ],
      takeaways: [
        "Boa parte do corte já está na curva dos prefixados.",
        "O indexado ao IPCA é o que menos depende de acertar o cenário.",
        "Reserva de emergência segue em pós-fixado, mesmo rendendo menos.",
      ],
      assetClass: "fixed",
      direction: "neutro",
      author: ANALYSIS_AUTHORS.caio,
      publishedAt: atLocalTime(4, 9, 15),
      minutes: 8,
      tags: ["Renda fixa", "Macro", "Selic"],
    },
    {
      id: "ana-fiis-papel",
      slug: "fiis-de-papel-com-desconto",
      title: "FIIs de papel negociando abaixo do valor patrimonial",
      excerpt:
        "Quatro dos cinco maiores fundos de recebíveis estão abaixo de 1,00 de P/VP. Nem todo desconto é oportunidade.",
      body: [
        "Fundo de papel compra CRI, e CRI é dívida. Quando o mercado desconta a cota abaixo do valor patrimonial, está dizendo que duvida do valor com que a dívida está registrada — não que encontrou uma pechincha.",
        "A pergunta certa não é 'quanto está o P/VP', e sim 'quem deve, e quanto desse estoque está inadimplente'. Dois fundos da lista concentram mais de 20% da carteira em um único devedor do setor de shopping.",
        "O que separa desconto de armadilha é a marcação: fundo que marca a mercado já reconheceu a perda na cota; fundo que marca na curva ainda vai reconhecer.",
      ],
      takeaways: [
        "P/VP abaixo de 1,00 em fundo de papel é dúvida sobre o estoque, não desconto automático.",
        "Concentração em um devedor é o risco que o indicador não mostra.",
        "Marcação a mercado ou na curva muda o que já está no preço.",
      ],
      assetClass: "reit",
      direction: "baixa",
      author: ANALYSIS_AUTHORS.lia,
      publishedAt: atLocalTime(9, 14, 0),
      minutes: 7,
      tags: ["FIIs", "Crédito"],
    },
    {
      id: "ana-sp500",
      slug: "concentracao-do-sp-500",
      title: "Sete empresas, um terço do índice: o risco escondido no S&P 500",
      excerpt:
        "Comprar o índice deixou de ser diversificar. O que isso significa para quem tem ETF internacional como âncora da carteira.",
      body: [
        "As sete maiores companhias respondem por 34% do S&P 500 — a maior concentração desde 1970. Quem compra o índice hoje compra, na prática, uma carteira de tecnologia com um resto pendurado.",
        "Isso não é motivo para vender. É motivo para parar de tratar o ETF de índice como a parte diversificada da carteira: ele passou a ser uma aposta setorial com nome de índice.",
        "Para quem quer exposição internacional sem a concentração, o caminho é o índice equal-weight ou a combinação com um ETF de mercados desenvolvidos ex-EUA. Custa mais caro em taxa e rende menos em ano de alta de tecnologia — que é exatamente o preço de não depender dela.",
      ],
      takeaways: [
        "Sete empresas respondem por 34% do índice.",
        "O ETF de índice virou aposta setorial com nome de índice.",
        "Equal-weight e ex-EUA custam mais e rendem menos na alta — é o preço da diluição.",
      ],
      assetClass: "etf",
      direction: "alta",
      author: ANALYSIS_AUTHORS.caio,
      publishedAt: atLocalTime(16, 10, 45),
      minutes: 9,
      tags: ["ETFs", "Internacional"],
    },
    {
      id: "ana-dividendos",
      slug: "dividend-yield-alto-demais",
      title: "Quando o dividend yield alto é o aviso, e não o prêmio",
      excerpt:
        "Yield é fração: sobe quando o provento cresce, mas também quando o preço cai. Distinguir os dois casos é metade do trabalho.",
      body: [
        "Um yield de 14% pode significar duas coisas opostas. Ou a empresa distribuiu um provento extraordinário, ou o preço caiu tanto que o dividendo do ano passado virou uma fração enorme do valor de hoje.",
        "O primeiro caso não se repete: dividendo extraordinário vem de venda de ativo, não de operação. O segundo é pior — o preço caiu porque o mercado espera que o lucro que sustentava o dividendo não volte.",
        "O teste é simples: olhe o payout. Empresa distribuindo mais do que lucra está pagando com caixa ou com dívida, e nenhum dos dois dura.",
      ],
      takeaways: [
        "Yield sobe por provento maior ou por preço menor — as causas são opostas.",
        "Provento extraordinário não se repete: veio de venda de ativo.",
        "Payout acima de 100% é dividendo pago com caixa ou dívida.",
      ],
      assetClass: "stocks",
      direction: "neutro",
      author: ANALYSIS_AUTHORS.ana,
      publishedAt: atLocalTime(23, 11, 20),
      minutes: 5,
      tags: ["Ações", "Proventos", "Indicadores"],
    },
  ];
}

export function mockRecommendedPortfolios(): RecommendedPortfolio[] {
  return [
    {
      profile: "conservadora",
      label: "Conservadora",
      description:
        "Protege o principal e aceita render menos. A maior parte em renda fixa, com uma fatia pequena de bolsa para não ficar de fora.",
      volatility: "baixa",
      horizonYears: 2,
      allocation: [
        { assetClass: "fixed", percent: 45 },
        { assetClass: "treasury", percent: 25 },
        { assetClass: "reit", percent: 15 },
        { assetClass: "stocks", percent: 10 },
        { assetClass: "etf", percent: 5 },
      ],
    },
    {
      profile: "moderada",
      label: "Moderada",
      description:
        "Divide o risco entre bolsa e renda fixa. Aceita oscilação no meio do caminho em troca de mais retorno no fim dele.",
      volatility: "média",
      horizonYears: 5,
      allocation: [
        { assetClass: "stocks", percent: 30 },
        { assetClass: "reit", percent: 20 },
        { assetClass: "fixed", percent: 20 },
        { assetClass: "etf", percent: 20 },
        { assetClass: "crypto", percent: 5 },
        { assetClass: "treasury", percent: 5 },
      ],
    },
    {
      profile: "arrojada",
      label: "Arrojada",
      description:
        "Concentra em bolsa e internacional. Só faz sentido para quem não vai precisar do dinheiro na primeira queda.",
      volatility: "alta",
      horizonYears: 10,
      allocation: [
        { assetClass: "stocks", percent: 40 },
        { assetClass: "etf", percent: 25 },
        { assetClass: "reit", percent: 15 },
        { assetClass: "crypto", percent: 10 },
        { assetClass: "fixed", percent: 10 },
      ],
    },
  ];
}

// ------------------------------------------------------------------------- perfil

export function mockProfile(): Profile {
  return {
    name: "Ana Souza",
    email: "voce@exemplo.com",
    planLabel: "Plano Patrimônio",
    memberSince: atLocalTime(986, 10, 0),
    initials: "AS",
    twoFactorEnabled: true,
    brokers: [
      { id: "brk-1", name: "Clear Corretora", connectedAt: atLocalTime(212, 11, 20) },
      { id: "brk-2", name: "Rico Investimentos", connectedAt: atLocalTime(96, 16, 5) },
    ],
  };
}
