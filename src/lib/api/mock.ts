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
  AnalysisPost,
  Guide,
  GlossaryTerm,
  AssetProtection,
  MarketHighlight,
  MarketSentiment,
  Profile,
  RecommendedPortfolio,
} from "@/types/domain";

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

// ------------------------------------------------------- destaques do mercado

export function mockMarketHighlights(): MarketHighlight[] {
  return [
    { symbol: "IBOV", name: "Ibovespa", value: 126102, unit: "points", changePercent: 1.25, avatar: "🇧🇷" },
    { symbol: "DÓLAR", name: "Dólar comercial", value: 5.12, unit: "currency", changePercent: -0.35, avatar: "💲" },
    { symbol: "IFIX", name: "Índice de fundos imobiliários", value: 3267, unit: "points", changePercent: 0.78, avatar: "📊" },
    { symbol: "S&P 500", name: "Standard & Poor's 500", value: 5221, unit: "points", changePercent: 0.91, avatar: "🇺🇸" },
  ];
}

// --------------------------------------------------------------------- relatórios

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
