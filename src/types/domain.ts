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

export type MarketSentiment = {
  /** 0 a 100. */
  score: number;
  /** Frase curta ancorada no canto inferior direito do card. */
  interpretation: string;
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
  "treasury",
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
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Cotação atual, usada como sugestão de preço no lançamento. */
  lastPrice: Decimal;
  avatar: string;
};

export const ENTRY_TYPES = ["buy", "sell"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/**
 * Um lançamento: compra ou venda registrada pelo usuário.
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
};

export type NewWalletEntry = Omit<WalletEntry, "id">;

export type Wallet = {
  /** Soma das posições. Não inclui o caixa. */
  totalValue: Decimal;
  /** Quanto custou o que está em carteira hoje. */
  investedValue: Decimal;
  profit: Decimal;
  profitPercent: number;
  /** Saldo parado, fora das posições. */
  cash: Decimal;
  positions: Position[];
  /** Mesma quebra por classe do card de portfólio, na ordem de `ASSET_CLASSES`. */
  groups: WalletClassGroup[];
};

// -------------------------------------------------------- proteção patrimonial

export type AssetProtection = {
  active: boolean;
  statusLabel: string;
  headline: string[];
  description: string;
  ctaLabel: string;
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

export type MarketHighlight = {
  symbol: string;
  name: string;
  value: number;
  unit: "points" | "currency";
  /** Pontos percentuais. */
  changePercent: number;
  /** Emoji usado como avatar enquanto não há logo real. */
  avatar: string;
};

// -------------------------------------------------------- últimas atividades

export type ActivityEntry = {
  id: string;
  symbol: string;
  description: string;
  /** Assinado: negativo é saída. */
  amount: Decimal;
  occurredAt: Timestamp;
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
  value: Decimal;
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
  /** Data do crédito em conta. `AAAA-MM-DD`. */
  payDate: string;
  /** Valor por cota ou ação. */
  perShare: Decimal;
  /** Quantidade em carteira na data-com. */
  quantity: Decimal;
  total: Decimal;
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

export const REPORT_FORMATS = ["pdf", "csv", "xlsx"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export type ReportFile = {
  id: string;
  title: string;
  description: string;
  /** Rótulo do período coberto, ex. "2025" ou "Julho de 2026". */
  period: string;
  format: ReportFormat;
  /** Tamanho aproximado, já formatado. */
  size: string;
};

// ----------------------------------------------------------------------- educação

/** Nível de profundidade do conteúdo, do guia introdutório ao estudo de caso. */
export const CONTENT_LEVELS = ["iniciante", "intermediario", "avancado"] as const;
export type ContentLevel = (typeof CONTENT_LEVELS)[number];

/**
 * Guia da biblioteca.
 *
 * `exclusive` marca o que só existe aqui — é o que diferencia a biblioteca de
 * uma busca na internet, e por isso vira selo na tela.
 */
export type Guide = {
  id: string;
  title: string;
  description: string;
  /** Rótulo curto do assunto: "Ações", "FIIs", "Renda fixa"… */
  category: string;
  level: ContentLevel;
  minutes: number;
  exclusive: boolean;
};

export type GlossaryTerm = {
  id: string;
  term: string;
  definition: string;
  category: string;
};

export const ANALYSIS_DIRECTIONS = ["alta", "baixa", "neutro"] as const;
/** Leitura da análise sobre o ativo. Vira selo e desenho da capa. */
export type AnalysisDirection = (typeof ANALYSIS_DIRECTIONS)[number];

export type AnalysisAuthor = {
  name: string;
  role: string;
  /** Iniciais usadas enquanto não há foto. */
  initials: string;
};

/**
 * Análise publicada pela equipe.
 *
 * `cover` é a URL da imagem de capa quando existir. Enquanto não existe, a
 * capa é **desenhada** a partir do ativo e da direção — ver `PostCover`. O
 * campo já está aqui para que subir uma imagem na fase 2 não mexa em tipo,
 * componente nem tela.
 */
export type AnalysisPost = {
  id: string;
  /** Identificador da URL: `/analises/<slug>`. */
  slug: string;
  title: string;
  excerpt: string;
  /** Corpo em parágrafos. Markdown seria peso sem uso nesta fase. */
  body: string[];
  /** O que a análise sustenta, em frases curtas. */
  takeaways: string[];
  /** Ativo analisado, quando a análise é sobre um. */
  symbol?: string;
  assetClass?: AssetClass;
  direction: AnalysisDirection;
  author: AnalysisAuthor;
  publishedAt: Timestamp;
  minutes: number;
  cover?: string;
  tags: string[];
};

export const PORTFOLIO_PROFILES = ["conservadora", "moderada", "arrojada"] as const;
export type PortfolioProfile = (typeof PORTFOLIO_PROFILES)[number];

/**
 * Carteira recomendada por perfil.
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
