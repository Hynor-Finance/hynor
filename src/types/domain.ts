/**
 * Tipos de dominio.
 *
 * Todo valor monetario e `string`, nao `number`: e o formato que o driver do
 * Postgres devolve para colunas `numeric` e o unico que preserva a precisao
 * exata ate a camada de apresentacao. Ver regra 9 em CLAUDE.md.
 */

/** Valor monetario exato, como vem de uma coluna `numeric`. Ex.: `"249196.00"`. */
export type Decimal = string;

/** Instante em UTC, ISO 8601. A conversao de fuso acontece na apresentacao. */
export type Timestamp = string;

// ------------------------------------------------------- sentimento do mercado

export type SentimentReading = {
  key: "trend" | "rsi" | "range" | "volatility" | "dollar" | "global";
  label: string;
  /** 0 (medo) a 100 (euforia). */
  score: number;
  /** O que foi medido, por extenso. */
  detail: string;
};

/**
 * Índice Hynor de sentimento: composto de seis leituras públicas (tendência,
 * IFR, máximas e mínimas, volatilidade do Ibovespa, dólar e VIX). Ver
 * `api/src/market/overview.ts`.
 */
export type MarketSentiment = {
  /** 0 a 100. */
  score: number;
  label: "Medo extremo" | "Medo" | "Neutro" | "Otimismo" | "Euforia";
  /** Frase curta ancorada no canto inferior direito do card. */
  interpretation: string;
  readings: SentimentReading[];
  /** Último fechamento do Ibovespa usado. `AAAA-MM-DD`. */
  date: string | null;
};

// ------------------------------------------------------ performance da carteira

export const PERFORMANCE_RANGES = ["1d", "7d", "1m", "1y", "all"] as const;
export type PerformanceRange = (typeof PERFORMANCE_RANGES)[number];

export type PerformancePoint = {
  at: Timestamp;
  value: Decimal;
};

export type PerformanceSeries = {
  range: PerformanceRange;
  points: PerformancePoint[];
};

// ------------------------------------------------- comparação com referências

export const BENCHMARK_PERIODS = ["mtd", "ytd", "12m", "all"] as const;
export type BenchmarkPeriod = (typeof BENCHMARK_PERIODS)[number];

export type BenchmarkPoint = {
  /** `AAAA-MM-DD`. */
  date: string;
  /** Retornos acumulados desde a base, em pontos percentuais. */
  portfolio: number;
  cdi: number | null;
  ibovespa: number | null;
};

/**
 * A carteira contra CDI e Ibovespa num período.
 *
 * `twr` é a rentabilidade da carteira (aportes não contam como ganho) — a que
 * se compara com índice. `irr` é a TIR: o retorno do dinheiro, pesando quando
 * cada real entrou. `irrAnnual` só vem com período de um ano ou mais.
 */
export type BenchmarkComparison =
  | { period: BenchmarkPeriod; available: false; reason?: "off" | "empty" }
  | {
      period: BenchmarkPeriod;
      available: true;
      base: string;
      end: string;
      portfolio: { twr: number | null; irr: number | null; irrAnnual: number | null };
      cdi: number | null;
      ibovespa: number | null;
      /** Quanto do CDI a carteira entregou, em %. `null` se o CDI do período não é positivo. */
      percentOfCdi: number | null;
      series: BenchmarkPoint[];
    };

// ---------------------------------------------------------------- cotações

export type PriceSource = "quote" | "last-trade";

export type MarketAssetStatus = {
  symbol: string;
  /**
   * `quoted`: preço vem da fonte. `no-source`: classe sem cotação gratuita
   * (Tesouro, renda fixa, fundos). `unavailable`: a fonte não conhece o ticker.
   */
  status: "quoted" | "pending" | "no-source" | "unavailable" | "error" | "off";
  lastDate: string | null;
};

/** Um ativo achado pela busca, já com a classe que a carteira usa. */
export type TickerSuggestion = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  market: "B3" | "EUA" | "Cripto" | "Tesouro";
};

/** Fechamento de um ativo numa data, em reais — sugestão de preço do formulário. */
export type PriceOnDate =
  | {
      available: true;
      price: Decimal;
      /** O pregão usado: o último até a data pedida. */
      date: string;
      source: "yahoo" | "coingecko" | "cvm" | "tesouro";
      /** Ativo em dólar: o preço original e a PTAX usada. */
      usd?: { price: Decimal; rate: Decimal };
    }
  | { available: false; reason: "no-source" | "not-found" | "too-old" | "off" | "error" };

/** Um fundo no cadastro da CVM, achado pelo CNPJ. */
export type FundLookup = {
  /** `null`: a CVM não conhece o CNPJ, ou ele é inválido. */
  fund: { cnpj: string; cnpjFormatted: string; name: string; status: string; kind: string } | null;
  /** `false`: a CVM não respondeu agora. */
  available: boolean;
};

export type MarketStatus = {
  enabled: boolean;
  updatedAt: Timestamp | null;
  assets: MarketAssetStatus[];
  benchmarks: { name: "cdi" | "ibovespa"; status: string; lastDate: string | null }[];
};

// -------------------------------------------------------------------- portfolio

/**
 * Classes de ativo do produto, na ordem de exibição.
 *
 * As cinco primeiras são as que a carteira tem hoje e as únicas que o mockup
 * desenha. As demais existem para a configuração de distribuição: dá para
 * definir meta para uma classe antes de ter qualquer posição nela.
 */
export const ASSET_CLASSES = [
  "stocks",
  "etf",
  "reit",
  "fixed",
  "crypto",
  "bdr",
  "stocks-us",
  "reits-us",
  "funds",
  "pension",
  "treasury",
  "cash",
  "other",
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type AllocationSlice = {
  assetClass: AssetClass;
  label: string;
  /** Pontos percentuais, 0 a 100. */
  share: number;
  value: Decimal;
};

export type Portfolio = {
  totalValue: Decimal;
  /** Pontos percentuais. */
  returnPercent: number;
  returnLabel: string;
  /** Série curta do sparkline, já na ordem cronológica. */
  sparkline: Decimal[];
  allocation: AllocationSlice[];
};

// ---------------------------------------------------------------------- carteira

export type Position = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Cotas ou unidades. Cripto tem casas decimais; ação, não. */
  quantity: Decimal;
  /** Preço médio de aquisição, por unidade. */
  averagePrice: Decimal;
  /** Cotação atual, por unidade. */
  lastPrice: Decimal;
  /** Fechamento anterior, por unidade — base da variação do dia. */
  previousClose: Decimal;
  /**
   * Variação do dia, em pontos percentuais. Assinado.
   *
   * Não é a mesma coisa que `profitPercent`: uma compara com o fechamento de
   * ontem, a outra com o preço médio de aquisição. Uma posição pode cair no
   * dia e continuar no lucro.
   */
  dailyChangePercent: number;
  /** `quantity × lastPrice`, calculado na origem — nunca no componente. */
  value: Decimal;
  /** Custo total da posição: `quantity × averagePrice`. */
  cost: Decimal;
  /** Resultado não realizado em reais. Assinado. */
  profit: Decimal;
  /** Resultado não realizado em pontos percentuais. Assinado. */
  profitPercent: number;
  /** Participação na carteira, em pontos percentuais. */
  share: number;
  /** Emoji usado como avatar enquanto não há logo real. */
  avatar: string;
  /** Data do preço usado na avaliação, `AAAA-MM-DD`. */
  priceDate?: string;
  /** `quote` = fechamento da fonte; `last-trade` = último preço lançado. */
  priceSource?: PriceSource;
  /**
   * Desdobramento que a fonte informa e que não foi lançado: a quantidade
   * provavelmente está errada a partir dessa data.
   */
  pendingSplit?: { date: string; from: number; to: number } | null;
  /** Renda fixa bancária: o contrato de onde sai a curva do preço. */
  fixedIncome?: FixedIncomeTerms | null;
};

export const FIXED_INCOME_PRODUCTS = ["cdb", "lci", "lca", "lc"] as const;
/** Contas de caixa: remunerada (% do CDI), poupança ou dinheiro parado. */
export const CASH_KINDS = ["account", "savings", "idle"] as const;
export type CashKind = (typeof CASH_KINDS)[number];
export type FixedIncomeProduct = (typeof FIXED_INCOME_PRODUCTS)[number] | CashKind;

export const FIXED_INCOME_INDEXERS = ["cdi", "pre", "ipca"] as const;
export type FixedIncomeIndexer = (typeof FIXED_INCOME_INDEXERS)[number] | "savings";

export type FixedIncomeTerms = {
  product: FixedIncomeProduct;
  issuer: string;
  indexer: FixedIncomeIndexer;
  /** % do CDI, % a.a. prefixado, ou spread sobre o IPCA. */
  rate: number;
  /** Data da aplicação, `AAAA-MM-DD`. */
  start: string;
  maturity: string | null;
  /** LCI e LCA: isentas de IR para pessoa física. */
  taxExempt: boolean;
  /** IR estimado num resgate total hoje. */
  incomeTax: Decimal;
};

/** Uma aplicação nova em CDB, LCI, LCA ou LC. */
export type NewApplication = {
  product: FixedIncomeProduct;
  issuer: string;
  indexer: FixedIncomeIndexer;
  rate: Decimal;
  date: string;
  maturity: string | null;
  amount: Decimal;
};

/** Conta nova de caixa e reserva, já com o primeiro depósito. */
export type NewCashAccount = {
  kind: CashKind;
  institution: string;
  /** % do CDI; só na conta remunerada. */
  rate?: Decimal;
  date: string;
  amount: Decimal;
};

/** Resgate: valor bruto, ou tudo quando `amount` não vem. */
export type RedemptionRequest = { date: string; amount?: Decimal };

export type RedemptionPreview = {
  /** PU na curva, na data. */
  unitPrice: Decimal;
  quantity: Decimal;
  /** Saldo bruto na data. */
  available: Decimal;
  gross: Decimal;
  cost: Decimal;
  incomeTax: Decimal;
  net: Decimal;
  /** O resgate leva a aplicação inteira. */
  total: boolean;
};

/**
 * Uma classe de ativo consolidada.
 *
 * Estruturalmente compatível com `AllocationSlice` — tem `assetClass`, `label`,
 * `share` e `value` —, então serve direto à barra e ao donut de alocação sem
 * precisar de uma segunda lista no payload.
 */
export type WalletClassGroup = {
  assetClass: AssetClass;
  label: string;
  /** Quantas posições a classe reúne. */
  count: number;
  value: Decimal;
  cost: Decimal;
  profit: Decimal;
  /** Rentabilidade da classe, em pontos percentuais. Assinado. */
  profitPercent: number;
  /** Variação do dia da classe, ponderada por valor. Assinado. */
  dailyChangePercent: number;
  /** Participação na carteira, em pontos percentuais. */
  share: number;
};

/** Ativo que pode receber lançamento — o que existe para escolher no formulário. */
export type AssetOption = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Cotação atual, usada como sugestão de preço no lançamento. */
  lastPrice: Decimal;
  avatar: string;
  /** Quanto se tem hoje — o formulário avisa antes de uma venda maior. */
  quantity: Decimal;
  /** Renda fixa bancária: resgata-se por valor, não por quantidade e preço. */
  fixedIncome: { product: FixedIncomeProduct; maturity: string | null } | null;
};

export const ENTRY_TYPES = ["buy", "sell", "split"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/** Desdobramento (`from` 1 → `to` 2) ou grupamento (`from` 10 → `to` 1). */
export type SplitRatio = { from: number; to: number };

/**
 * Um lançamento: compra, venda ou desdobramento registrado pelo usuário.
 *
 * Não é uma ordem — nada é executado. É o registro do que já aconteceu na
 * corretora, e é dele que saem quantidade e preço médio de cada posição.
 */
export type WalletEntry = {
  id: string;
  type: EntryType;
  symbol: string;
  assetClass: AssetClass;
  /** Data da transação, `AAAA-MM-DD`. Sem hora: a bolsa não fecha em fusos. */
  date: string;
  quantity: Decimal;
  /** Preço unitário praticado. */
  price: Decimal;
  /** Corretagem, emolumentos e afins. Entra no custo da posição. */
  fees: Decimal;
  /** Só em desdobramento; quantidade, preço e taxas vêm zerados. */
  ratio: SplitRatio | null;
};

type NewEntryBase = {
  symbol: string;
  assetClass: AssetClass;
  /** Nome do ativo, só usado quando o ticker aparece pela primeira vez. */
  name?: string;
  date: string;
};

export type NewWalletEntry =
  | (NewEntryBase & { type: "buy" | "sell"; quantity: Decimal; price: Decimal; fees: Decimal })
  | (NewEntryBase & { type: "split"; ratio: SplitRatio });

export type Wallet = {
  /** Soma das posições. Não inclui o caixa. */
  totalValue: Decimal;
  /** Quanto custou o que está em carteira hoje. */
  investedValue: Decimal;
  profit: Decimal;
  profitPercent: number;
  /** Saldo parado, fora das posições. `null` enquanto o caixa não é controlado. */
  cash: Decimal | null;
  /** Resultado das vendas já feitas: o que entrou menos o custo do que saiu. */
  realizedProfit: Decimal;
  /** Variação do dia em reais e em pontos percentuais, só sobre o que tem cotação. */
  dailyChange?: Decimal;
  dailyChangePercent?: number;
  /**
   * De onde vem o preço das posições: todas cotadas, algumas, ou nenhuma
   * (último preço lançado).
   */
  priceSource: "last-trade" | "quotes" | "mixed";
  positions: Position[];
  /** Mesma quebra por classe do card de portfólio, na ordem de `ASSET_CLASSES`. */
  groups: WalletClassGroup[];
};

// ------------------------------------------------------ atividade de negociação

export type TradingDay = {
  date: Timestamp;
  trades: number;
  /** 0 a 6 — índice na escala de sete níveis do heatmap. */
  level: number;
};

export type TradingActivity = {
  rows: number;
  columns: number;
  /** `rows * columns` células, em ordem de coluna. */
  days: TradingDay[];
  /** Abreviações distribuídas sob o grid, com a coluna onde cada mês começa. */
  monthLabels: { label: string; column: number }[];
};

// ------------------------------------------------------- destaques do mercado

export type MarketHighlightId = "ibov" | "usd" | "ifix" | "spx";

export type MarketHighlight = {
  id: MarketHighlightId;
  symbol: string;
  name: string;
  value: number;
  unit: "points" | "currency";
  /** Pontos percentuais. */
  changePercent: number;
  /** Data do último fechamento (o de hoje, com o pregão aberto). */
  date: string;
};

// -------------------------------------------------------- últimas atividades

/** Uma operação — compra ou venda. Desdobramentos ficam só no histórico. */
export type ActivityEntry = {
  id: string;
  symbol: string;
  type: "buy" | "sell";
  description: string;
  quantity: Decimal;
  price: Decimal;
  /** Valor da operação, custos incluídos. Sem sinal: `type` diz a direção. */
  amount: Decimal;
  /** Data da operação, `AAAA-MM-DD`. */
  date: string;
  /** Quando foi registrada. */
  occurredAt: Timestamp;
  assetClass: AssetClass;
  avatar: string;
};

// ---------------------------------------------------------------------- histórico

/**
 * Um lançamento já consolidado, como o histórico o exibe.
 *
 * Difere de `WalletEntry` por trazer o que a origem calcula — nome do ativo e
 * total da operação —, para a tabela não refazer conta nenhuma.
 */
export type Transaction = {
  id: string;
  type: EntryType;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Data da operação, `AAAA-MM-DD`. */
  date: string;
  quantity: Decimal;
  price: Decimal;
  fees: Decimal;
  /** `quantidade × preço`, com as taxas somadas na compra e subtraídas na venda. */
  total: Decimal;
  ratio: SplitRatio | null;
};

export type HistorySummary = {
  /** Quanto entrou em compras no período. */
  invested: Decimal;
  /** Quanto saiu em vendas. */
  divested: Decimal;
  fees: Decimal;
  transactions: Transaction[];
};

// --------------------------------------------------------------------- relatórios

export type DividendMonth = {
  /** `AAAA-MM`. */
  month: string;
  /** Creditado no mês. */
  value: Decimal;
  /**
   * Só no mês corrente: o total esperado — creditado, anunciado e a
   * estimativa de quem paga todo mês. Nunca menor que `value`.
   */
  projected?: Decimal;
  /** Parte de `projected` que é estimativa (ainda não anunciada). */
  estimated?: Decimal;
};

export const DIVIDEND_KINDS = ["dividendo", "jcp", "rendimento", "juros"] as const;
/**
 * Natureza do provento.
 *
 * Não é detalhe cosmético: dividendo é isento, JCP tem 15% retido na fonte, e
 * rendimento de FII é isento para pessoa física. O rótulo é o que permite
 * conferir o informe de rendimentos.
 */
export type DividendKind = (typeof DIVIDEND_KINDS)[number];

export type DividendPayment = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  kind: DividendKind;
  /**
   * Data-com: último dia para ter o ativo e receber. `AAAA-MM-DD`.
   *
   * Quem compra depois dela não recebe este provento — é a data que decide, e
   * não a do pagamento.
   */
  exDate: string;
  /**
   * Data do crédito em conta. `AAAA-MM-DD`. `null` quando a fonte ainda não
   * marcou (anúncio sem data) ou não publica (dividendo americano, só data-com).
   */
  payDate: string | null;
  /** Valor por cota ou ação, em reais (dólar convertido pela PTAX). */
  perShare: Decimal;
  /** Quantidade em carteira no fim da data-com. */
  quantity: Decimal;
  /** Quantidade × valor por cota. */
  gross: Decimal;
  /** IR retido na fonte: 15% no JCP, 30% no dividendo americano. */
  withholding: Decimal;
  /** O que cai na conta: bruto menos retido. */
  total: Decimal;
  currency: "BRL" | "USD";
  /** `announced` = data-com no futuro, ainda não creditado. */
  status: "paid" | "announced";
};

export type DividendBySymbol = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Recebido nos últimos doze meses. */
  total: Decimal;
  /** Participação no total de proventos, em pontos percentuais. */
  share: number;
};

export type DividendsReport = {
  /** `false` com as cotações desligadas (`MARKET_DATA=off`): não há fonte de proventos. */
  available: boolean;
  reason?: "off";
  months: DividendMonth[];
  /** Soma dos doze meses. */
  total: Decimal;
  /** Média mensal do período. */
  average: Decimal;
  /** Rendimento sobre o custo da carteira, em pontos percentuais. */
  yieldOnCost: number;
  /** Pagamentos, do mais recente ao mais antigo — anunciados primeiro. */
  payments: DividendPayment[];
  /** Consolidado por ativo nos doze meses, do maior para o menor. */
  bySymbol: DividendBySymbol[];
};

// ----------------------------------------------------------------------- educação

/** Nível de profundidade do conteúdo, do guia introdutório ao estudo de caso. */
export type GlossaryTerm = {
  id: string;
  term: string;
  definition: string;
  category: string;
};

export const PORTFOLIO_PROFILES = ["conservadora", "moderada", "arrojada"] as const;
export type PortfolioProfile = (typeof PORTFOLIO_PROFILES)[number];

/**
 * Modelo de distribuição por perfil (`src/content/model-portfolios.ts`).
 *
 * Sem projeção de retorno: número de rentabilidade futura em produto
 * financeiro é promessa, e promessa não se desenha. O que caracteriza o perfil
 * é a volatilidade esperada, qualitativa, e o horizonte sugerido.
 */
export type RecommendedPortfolio = {
  profile: PortfolioProfile;
  label: string;
  description: string;
  volatility: "baixa" | "média" | "alta";
  /** Horizonte sugerido, em anos. */
  horizonYears: number;
  allocation: { assetClass: AssetClass; percent: number }[];
};

// ------------------------------------------------------------------------- perfil

export type Profile = {
  name: string;
  email: string;
  planLabel: string;
  /** Desde quando é cliente, ISO. */
  memberSince: Timestamp;
  /** Iniciais usadas enquanto não há foto. */
  initials: string;
  twoFactorEnabled: boolean;
  /** Corretoras conectadas. */
  brokers: { id: string; name: string; connectedAt: Timestamp }[];
};

// ------------------------------------------------------------------------- acesso

/** Antes de qualquer login: há sessão neste navegador? */
export type AuthStatus = {
  authenticated: boolean;
};

/** Produtos que um plano libera (`api/src/billing/plans.ts`). */
export type Module = "financas" | "investimentos";
/** O que se compra: Finanças, Investimentos ou os dois (`personal`, o Conjunto). */
export type Offer = "financas" | "investimentos" | "personal";
export type CloudPlan = `${Offer}-${"monthly" | "yearly"}`;

/** A assinatura da conta, como `/billing` devolve. */
export type Billing = {
  plan: CloudPlan;
  status: "pending" | "active" | "past_due" | "canceled";
  /** ISO. Até quando está pago; `null` enquanto pendente. */
  currentPeriodEnd: string | null;
  access: "active" | "grace" | "pending" | "expired";
  allowed: boolean;
  /** Produtos liberados agora: vazio sem acesso. */
  modules: Module[];
  provider: string;
  plans: Record<CloudPlan, { offer: Offer; label: string; amount: Decimal; interval: "month" | "year"; months: number }>;
  offers: Record<Offer, { label: string; modules: Module[]; description: string }>;
};

/** A conta logada, como `/auth/me` a devolve. Nunca carrega hash nem segredo. */
export type Account = {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: "owner" | "member";
  twoFactorEnabled: boolean;
  /** Códigos de recuperação ainda não usados. */
  recoveryCodesLeft: number;
  memberSince: Timestamp;
};

export type LoginOutcome = { status: "authenticated" } | { status: "mfa_required" };

/** Chave nova do autenticador, pendente até o primeiro código confirmar. */
export type MfaEnrollment = {
  /** Base32, para digitar à mão quando a câmera não lê o QR. */
  secret: string;
  otpauthUri: string;
  /** SVG do QR code, gerado pela API. */
  qrSvg: string;
};

// ------------------------------------------------------------- importação

export type ImportRow = {
  /** Linha no arquivo, contando o cabeçalho — a que a planilha mostra. */
  line: number;
  date: string;
  symbol: string;
  type: "buy" | "sell";
  quantity: Decimal;
  price: Decimal;
  fees: Decimal;
  assetClass: AssetClass;
  /** Ticker que ainda não está na carteira. */
  isNewAsset: boolean;
  /** Idêntico a um lançamento já gravado; não entra de novo. */
  duplicate: boolean;
};

export type ImportPreview = {
  rows: ImportRow[];
  newAssets: { symbol: string; name: string; assetClass: AssetClass }[];
  errors: { line: number; message: string }[];
  /** Se gravar quebraria a carteira (venda sem compra), o motivo. */
  problem: string | null;
};

export type ImportRequest = {
  csv: string;
  filename: string;
  /** Classe escolhida na prévia para cada ticker novo. */
  classes: Record<string, AssetClass>;
};

export type ImportResult = { importId: string; imported: number; skipped: number; newAssets: number };

export type ImportBatch = { id: string; filename: string; entryCount: number; createdAt: Timestamp };

// ------------------------------------------------------------------ metas

/** Meta de uma classe na distribuição-alvo, em pontos percentuais inteiros. */
export type TargetSliceInput = { assetClass: AssetClass; percent: number };

export type InvestorGoals = {
  /** Renda passiva mensal desejada. */
  passiveIncome: Decimal | null;
  /** Patrimônio investido desejado até uma data. */
  wealth: { amount: Decimal; date: string } | null;
  /** Aporte planejado para todo mês. */
  monthlyContribution: Decimal | null;
};

/** O que está gravado na API. `targets` nulo: nunca salvo, vale o padrão do painel. */
/** Layout do painel inicial, gravado por conta. */
export type DashboardLayout = {
  order: string[];
  hidden: string[];
  spans: Partial<Record<"left" | "center" | "right", number>>;
  heights: Record<string, number>;
  /** Colunas livres: largura e pilha de cards (altura em linhas). Ausente em layout antigo. */
  columns?: { w: number; cards: { id: string; h: number }[] }[];
};

export type InvestorPlan = {
  targets: TargetSliceInput[] | null;
  /** Quando a pessoa gravou a meta. Nulo = nunca confirmou: só a composição aparece. */
  targetsConfirmedAt: string | null;
  /** Distância permitida da meta, em pontos percentuais. */
  tolerance: number;
  goals: InvestorGoals;
  layout: DashboardLayout | null;
};

/**
 * Backup da conta. O painel só baixa e devolve o arquivo: quem lê e valida é
 * a API. Por isso o conteúdo fica opaco aqui.
 */
export type BackupFile = { format: "hynor-backup"; version: number; exportedAt: string; assets: unknown[]; entries: unknown[] };

export type RestoreResult = { assets: number; entries: number };

/** Cada meta contra a carteira. Meta não definida vem nula. */
export type GoalProgress = {
  passiveIncome: {
    target: Decimal;
    /** Média mensal de proventos dos últimos doze meses. */
    current: Decimal;
    progress: number;
    /** Sem cotações ligadas, não há proventos: a média é desconhecida, não zero. */
    available: boolean;
  } | null;
  wealth: {
    target: Decimal;
    date: string;
    current: Decimal;
    missing: Decimal;
    progress: number;
    monthsLeft: number;
    /** Aporte mensal que fecha a diferença até a data, sem contar rendimento. */
    neededPerMonth: Decimal | null;
    reached: boolean;
  } | null;
  monthlyContribution: {
    target: Decimal;
    /** Aportes do mês, menos vendas e resgates. Pode ser negativo. */
    thisMonth: Decimal;
    progress: number;
    average: Decimal;
    /** Meses dos últimos doze em que o aporte bateu a meta. */
    monthsMet: number;
    months: { month: string; value: Decimal }[];
  } | null;
};

/** Um mês de apuração de renda variável. Dinheiro em reais, texto decimal. */
export type IncomeTaxMonth = {
  month: string;
  sharesSales: Decimal;
  sharesResult: Decimal;
  /** Vendas de ações até R$ 20 mil com lucro: o ganho é isento. */
  sharesExempt: boolean;
  commonSales: Decimal;
  commonResult: Decimal;
  fiiSales: Decimal;
  fiiResult: Decimal;
  daytradeResult: Decimal;
  cryptoSales: Decimal;
  cryptoResult: Decimal;
  tax: Decimal;
  irrf: Decimal;
  /** DARF 6015 (bolsa). */
  darf: Decimal;
  /** DARF 4600 (cripto). */
  darfCrypto: Decimal;
  /** Abaixo de R$ 10: vai para o DARF do mês seguinte. */
  carried: Decimal;
  due: string;
};

export type DeclaredAsset = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  classLabel: string;
  /** Grupo-código de Bens e Direitos; nulo quando depende do produto. */
  code: string | null;
  abroad: boolean;
  description: string;
  previous: Decimal;
  current: Decimal;
};

export type IncomeLine = { code: string | null; label: string; amount: Decimal };

export type IncomeTaxReport = {
  year: number;
  years: number[];
  months: IncomeTaxMonth[];
  totals: { tax: Decimal; darf: Decimal };
  losses: { common: Decimal; fii: Decimal; daytrade: Decimal };
  assets: DeclaredAsset[];
  income: { exempt: IncomeLine[]; exclusive: IncomeLine[] };
  abroad: { gains: Decimal; dividends: Decimal; withheld: Decimal; lossCarried: Decimal; tax: Decimal };
};

// ---------------------------------------------------------------------- terminal

/** Abas do terminal. */
export type TerminalUniverse = "acoes" | "fiis" | "etfs" | "cripto" | "bdrs" | "stocks" | "reits" | "indices";

/** Listas de maiores altas e baixas: índices da B3, ETFs e cripto. */
export type MoverList = "IBOV" | "IBRA" | "SMLL" | "IFIX" | "BDRX" | "ETFS" | "CRIPTO" | "STOCKS" | "REITS";

/** Classes que o terminal abre. `index` é só do terminal: índices e moedas. */
export type TerminalClass = "stocks" | "reit" | "etf" | "bdr" | "stocks-us" | "reits-us" | "crypto" | "index";

export type TerminalRange = "1d" | "7d" | "1m" | "1y" | "max";

export type TerminalQuote = {
  symbol: string;
  name: string;
  price: Decimal;
  /** Pontos percentuais contra o fechamento anterior (cripto: contra 24 h atrás). */
  changePercent: number;
  currency: string;
  /** Volume financeiro do dia, quando a fonte informa. */
  volume: Decimal | null;
};

export type TerminalDividend = {
  value: Decimal;
  exDate: string;
  payDate: string | null;
  kind: DividendKind;
};

export type TerminalAsset = {
  symbol: string;
  name: string;
  assetClass: TerminalClass;
  currency: string;
  price: Decimal;
  changePercent: number;
  previousClose: Decimal | null;
  open: Decimal | null;
  high: Decimal | null;
  low: Decimal | null;
  /** Ações ou moedas negociadas na última sessão. */
  volume: number | null;
  /** Volume financeiro da última sessão. */
  turnover: Decimal | null;
  week52: { low: Decimal; high: Decimal } | null;
  /** Data da última sessão, `AAAA-MM-DD`. */
  date: string | null;
  /** Setor na classificação da B3. */
  sector: string | null;
  /** Índices da B3 de que faz parte, com o peso em cada um (%). */
  indexes: { index: string; weight: number }[];
  dividends: {
    yield12m: number | null;
    last: TerminalDividend | null;
    upcoming: TerminalDividend[];
    /** Proventos dos últimos 24 meses já com data-com, do mais recente ao mais antigo. */
    history: TerminalDividend[];
  } | null;
};

export type TerminalChart = {
  range: TerminalRange;
  currency: string;
  /** Base da variação: fechamento anterior no 1D, primeiro ponto nos demais. */
  baseline: number | null;
  points: { at: number; value: number }[];
};

export type TerminalMovers = {
  list: MoverList;
  assetClass: TerminalClass;
  gainers: TerminalQuote[];
  losers: TerminalQuote[];
};

export type TerminalSector = { sector: string; changePercent: number; weight: number; count: number };

export type TerminalScreenerRow = {
  symbol: string;
  name: string;
  assetClass: TerminalClass;
  price: Decimal;
  changePercent: number;
  /** `PTS` para índices em pontos. */
  currency: string;
  turnover: Decimal | null;
  yield12m: number | null;
  /** Peso no índice (%); `null` fora dos índices da B3. */
  weight: number | null;
};

export type TerminalRate = { id: string; label: string; value: number; unit: string; date: string };

/** Divulgação do calendário econômico. */
export type EconomicEvent = {
  /** `AAAA-MM-DD`. */
  date: string;
  /** Horário de Brasília, `HH:MM`; `null` quando sai no fim do dia (Copom). */
  time: string | null;
  country: "BR" | "US";
  title: string;
  detail: string;
  /** 3 = mexe com o mercado todo (IPCA, Copom, FOMC, PIB). */
  importance: 1 | 2 | 3;
  /** Último dado publicado, em `unit`. */
  previous: number | null;
  /** Mediana do boletim Focus do Banco Central. */
  forecast: number | null;
  unit: "%" | "% a.a." | null;
};

export type WatchItem = { symbol: string; assetClass: TerminalClass };

export type Watchlist = {
  items: WatchItem[];
  /** `true` enquanto a pessoa nunca editou: a lista é a sugestão (cinco maiores do Ibovespa). */
  suggested: boolean;
  quotes: (TerminalQuote & { assetClass: TerminalClass })[];
};

/** Linha da lista completa de uma aba do terminal. */
export type TerminalAssetRow = {
  symbol: string;
  name: string;
  assetClass: TerminalClass;
  /** Setor (macro) da B3, só para ações. */
  sector: string | null;
  /** Subsetor da B3 ("Interms Financs"). */
  segment: string | null;
  indexes: { index: string; weight: number }[];
  price: Decimal;
  currency: string;
  changePercent: number;
  change1m: number | null;
  changeYtd: number | null;
  change12m: number | null;
  turnover: Decimal | null;
  /** Fechamentos do último mês, para a minilinha. */
  spark: number[];
};

export type ReturnPeriod = { id: "1m" | "3m" | "6m" | "ytd" | "12m" | "5y"; label: string; value: number | null };

export type TerminalPerformance = {
  periods: ReturnPeriod[];
  /** Ibovespa para a B3, S&P 500 para os EUA; `null` para cripto e índices. */
  benchmark: { name: string; periods: ReturnPeriod[] } | null;
};

// ------------------------------------------------- conferência (investimentos)

/** O estado de um provento: o calendário diz o previsto; só extrato ou confirmação manual dizem o recebido. */
export type CreditStatus =
  | { status: "announced" }
  | { status: "no-date" }
  | { status: "confirmed"; source: "statement" | "manual"; amount: string; date: string; difference: string; lineId?: string; note?: string | null }
  | { status: "difference"; amount: string; lineId: string }
  | { status: "missing" }
  | { status: "awaiting-statement" };

export type CashStatement = { id: string; broker: string; filename: string; periodStart: string; periodEnd: string; lineCount: number; createdAt: string };

export type StatementLineKind = "deposit" | "withdrawal" | "trade" | "cost" | "income" | "other";

export type StatementPreview = {
  broker: string;
  period: { start: string; end: string };
  errors: string[];
  rows: { date: string; description: string; amount: string; externalId: string; kind: StatementLineKind; duplicate: boolean }[];
};

export type PortfolioVariation = {
  month: string;
  from: string;
  to: string;
  start: string;
  end: string;
  bought: string;
  sold: string;
  newMoney: string;
  newMoneySource: "statement" | "trades";
  toCash: string;
  proventos: string;
  market: string;
  result: string;
  twr: number | null;
  partial: boolean;
};

export type TargetDrift = {
  status: "no-target" | "suspended" | "inside" | "outside";
  tolerance: number;
  asOf: string | null;
  confirmedAt: string | null;
  rows: { assetClass: string; label: string; share: number; target: number | null; deviation: number | null; outside: boolean }[];
};

export type InvestConferencia = {
  summary: { linked: number; opened: number; resolved: number } | null;
  issues: import("@/types/finance").ConferenceIssue[];
  statements: CashStatement[];
  links: (import("@/types/finance").ConferenceLink & { title: string })[];
  credits: Record<string, CreditStatus>;
  month: { month: string; expected: string; confirmed: string; toCheck: string; upcoming: string; upcomingDays: string[] };
  targets: TargetDrift;
  variation: PortfolioVariation[];
};

/** O vínculo opcional entre Finanças e Investimentos (F5, plano Conjunto). */
export type VinculoTransfer = {
  id: string;
  kind: "investment" | "expense";
  date: string;
  amount: string;
  description: string;
  accountName: string;
  status: "confirmed" | "in-transit" | "missing" | "ambiguous";
  deposit: { id: string; broker: string; date: string; amount: string; description: string } | null;
  linkId: string | null;
  origin: "automatic" | "user" | null;
};

export type VinculoGoal =
  | { status: "no-goal" }
  | { status: "met"; goal: string; confirmed: string; inTransit: string; remaining: string }
  | { status: "awaiting"; goal: string; confirmed: string; inTransit: string; remaining: string; sentence: string }
  | { status: "fits"; goal: string; confirmed: string; inTransit: string; remaining: string; margin: string; lowestAfter: string; sentence: string }
  | {
      status: "short";
      goal: string;
      confirmed: string;
      inTransit: string;
      remaining: string;
      margin: string;
      lowestAfter: string;
      below: string;
      criticalDay: string;
      sentence: string;
    };

export type Vinculo = {
  enabled: boolean;
  enabledAt: string | null;
  disabledAt: string | null;
  joint: {
    month: { month: string; confirmed: string; inTransit: string };
    goal: VinculoGoal;
    margin: { margin: string; floor: string; lowest: { date: string; balance: string } };
    transfers: VinculoTransfer[];
    issues: import("./finance").ConferenceIssue[];
  } | null;
};

export type VinculoSimulation = { date: string; amount: string; lowest: { date: string; balance: string }; floor: string; below: string | null };

/** Relatório mensal (REV05 p. 27): só números já conferidos. */
export type MonthlyReport = {
  id: string;
  version: number;
  createdAt: string;
  period: string;
  status: "preview" | "closed";
  title: string;
  cutoff: string;
  scope: string;
  pending: string | null;
  figures: { label: string; value: string; unit: "brl" | "percent" }[];
  work: { title: string; text: string }[];
  nextAction: { title: string; detail: string } | null;
  note: string;
};

export type ReportOverview = {
  current: MonthlyReport;
  previous: MonthlyReport;
  history: { id: string; period: string; version: number; status: "preview" | "closed"; createdAt: string }[];
  deliveries: { period: string; status: "queued" | "sending" | "sent" | "canceled" | "failed"; sentAt: string | null; error: string | null }[];
  email: { granted: boolean; configured: boolean };
};

export type Authorization = {
  kind: "assistant" | "email-summary" | "vinculo";
  label: string;
  purpose: string;
  data: string;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
};

export type AssistantAnswer = {
  text: string;
  source: "model" | "standard";
  reason: "no-model" | "blocked" | "refused" | "error" | "limit" | null;
};
