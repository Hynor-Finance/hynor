/**
 * Glossário.
 *
 * Definições curtas dos termos que o painel usa, versionadas no repositório:
 * uma correção é um commit, revisado como código. Cada definição diz o que o
 * termo é e, quando ajuda, como o Hynor o calcula.
 */

import type { GlossaryTerm } from "@/types/domain";

export const GLOSSARY: readonly GlossaryTerm[] = [
  // Proventos
  {
    id: "glo-data-com",
    term: "Data-com",
    definition: "Último dia para ter o ativo em carteira e receber o provento anunciado. Quem compra depois dela não recebe.",
    category: "Proventos",
  },
  {
    id: "glo-dividendo",
    term: "Dividendo",
    definition: "Parte do lucro distribuída aos acionistas. Para a pessoa física no Brasil, isento de imposto de renda até o limite da lei.",
    category: "Proventos",
  },
  {
    id: "glo-jcp",
    term: "JCP",
    definition: "Juros sobre capital próprio. Remunera o acionista como o dividendo, mas chega com 15% de imposto retido na fonte.",
    category: "Proventos",
  },
  {
    id: "glo-rendimento-fii",
    term: "Rendimento de FII",
    definition: "Distribuição mensal de um fundo imobiliário, vinda de aluguéis ou juros de recebíveis. Isento para a pessoa física nas condições da lei.",
    category: "Proventos",
  },
  {
    id: "glo-dy",
    term: "Dividend yield",
    definition: "Proventos dos últimos doze meses divididos pelo preço. Sobe quando o provento cresce, mas também quando o preço cai.",
    category: "Proventos",
  },
  {
    id: "glo-yield-on-cost",
    term: "Yield on cost",
    definition: "Proventos dos últimos doze meses divididos pelo que você pagou nas posições abertas, não pelo preço de hoje.",
    category: "Proventos",
  },

  // Carteira
  {
    id: "glo-preco-medio",
    term: "Preço médio",
    definition: "Custo total da posição, taxas incluídas, dividido pela quantidade. Vender não muda o preço médio do que sobrou.",
    category: "Carteira",
  },
  {
    id: "glo-desdobramento",
    term: "Desdobramento e grupamento",
    definition: "Troca de uma ação por várias (desdobramento) ou de várias por uma (grupamento). Muda a quantidade e o preço, não o custo total.",
    category: "Carteira",
  },
  {
    id: "glo-rebalanceamento",
    term: "Rebalanceamento",
    definition: "Voltar cada classe à participação-alvo, comprando o que ficou abaixo ou vendendo o que passou.",
    category: "Carteira",
  },
  {
    id: "glo-diversificacao",
    term: "Diversificação",
    definition: "Repartir o patrimônio entre riscos que não andam juntos. Dez ações do mesmo setor não diversificam.",
    category: "Carteira",
  },
  {
    id: "glo-twr",
    term: "Rentabilidade ponderada no tempo",
    definition: "Rentabilidade que ignora o efeito de aportes e resgates: mede a escolha dos ativos, não o momento em que o dinheiro entrou. É a usada para comparar com CDI e Ibovespa.",
    category: "Carteira",
  },
  {
    id: "glo-tir",
    term: "TIR",
    definition: "Taxa interna de retorno: a taxa que iguala tudo o que entrou ao que saiu e ao que a carteira vale hoje. Mede o resultado do seu dinheiro, com o momento de cada aporte.",
    category: "Carteira",
  },

  // Renda fixa e Tesouro
  {
    id: "glo-cdi",
    term: "CDI",
    definition: "Taxa média dos empréstimos de um dia entre bancos, divulgada pelo Banco Central. É a régua da renda fixa pós-fixada.",
    category: "Renda fixa",
  },
  {
    id: "glo-ipca",
    term: "IPCA",
    definition: "Índice oficial de inflação, medido pelo IBGE. Título indexado a ele paga a inflação mais uma taxa.",
    category: "Renda fixa",
  },
  {
    id: "glo-marcacao",
    term: "Marcação a mercado",
    definition: "Avaliar um título pelo preço de hoje, não pela taxa contratada. Título prefixado ou IPCA+ oscila quando os juros mudam, mesmo que o vencimento pague o combinado.",
    category: "Renda fixa",
  },
  {
    id: "glo-tesouro-selic",
    term: "Tesouro Selic",
    definition: "Título público que rende a Selic do dia. É o de menor oscilação de preço da renda fixa pública.",
    category: "Renda fixa",
  },
  {
    id: "glo-cupom",
    term: "Cupom semestral",
    definition: "Juros pagos a cada seis meses por títulos com juros semestrais (Prefixado e IPCA+). Têm imposto retido e o painel os mostra como proventos.",
    category: "Renda fixa",
  },
  {
    id: "glo-vna",
    term: "VNA",
    definition: "Valor nominal atualizado: R$ 1.000 de julho de 2000 corrigidos pelo IPCA. É a base dos cupons do Tesouro IPCA+ com juros semestrais.",
    category: "Renda fixa",
  },
  {
    id: "glo-fgc",
    term: "FGC",
    definition: "Fundo Garantidor de Créditos. Cobre CDB, LCI, LCA e poupança até R$ 250 mil por CPF e instituição. Não cobre Tesouro, que é garantido pelo governo.",
    category: "Renda fixa",
  },

  // Impostos
  {
    id: "glo-ir-regressivo",
    term: "IR regressivo",
    definition: "Tabela da renda fixa e do Tesouro: 22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% depois. Cada compra conta a própria idade.",
    category: "Impostos",
  },
  {
    id: "glo-darf",
    term: "DARF",
    definition: "Guia para pagar o imposto de vendas na bolsa (código 6015) ou de cripto (4600). Vence no último dia útil do mês seguinte à venda.",
    category: "Impostos",
  },
  {
    id: "glo-isencao-20mil",
    term: "Isenção de R$ 20 mil",
    definition: "Lucro com ações à vista é isento no mês em que as vendas de ações somam até R$ 20 mil. Não vale para ETF, BDR, units nem FII.",
    category: "Impostos",
  },
  {
    id: "glo-day-trade",
    term: "Day trade",
    definition: "Compra e venda do mesmo ativo no mesmo dia. Paga 20% sobre o lucro e o prejuízo só compensa lucro de day trade.",
    category: "Impostos",
  },
  {
    id: "glo-dedo-duro",
    term: "IRRF (dedo-duro)",
    definition: "Imposto retido pela corretora na venda: 0,005% do valor vendido, ou 1% do lucro em day trade. É descontado do DARF.",
    category: "Impostos",
  },
  {
    id: "glo-come-cotas",
    term: "Come-cotas",
    definition: "Antecipação de imposto dos fundos abertos em maio e novembro, feita pela redução da quantidade de cotas.",
    category: "Impostos",
  },

  // Internacional e risco
  {
    id: "glo-bdr",
    term: "BDR",
    definition: "Recibo negociado na B3 que representa ação ou ETF estrangeiro. É tributado como mercado comum, sem a isenção de R$ 20 mil.",
    category: "Internacional",
  },
  {
    id: "glo-etf",
    term: "ETF",
    definition: "Fundo negociado em bolsa que replica um índice. Uma cota compra a carteira inteira do índice.",
    category: "Internacional",
  },
  {
    id: "glo-ptax",
    term: "PTAX",
    definition: "Taxa de câmbio oficial do Banco Central. O painel converte ativos e proventos em dólar pela PTAX de venda do dia.",
    category: "Internacional",
  },
  {
    id: "glo-volatilidade",
    term: "Volatilidade",
    definition: "Intensidade da oscilação do preço. Mede sacolejo, não perda: cair e voltar é volatilidade, não prejuízo.",
    category: "Risco",
  },
  {
    id: "glo-liquidez",
    term: "Liquidez",
    definition: "Facilidade de virar dinheiro sem derrubar o preço. Um ativo ilíquido só tem o preço que aparece no dia da venda.",
    category: "Risco",
  },
];
