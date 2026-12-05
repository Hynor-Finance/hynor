/**
 * Modelos de distribuição por perfil.
 *
 * Pontos de partida, não recomendação: o painel não conhece a vida de quem o
 * usa, e por isso a tela diz isso. Servem para comparar a carteira com uma
 * referência e, se a pessoa quiser, virar a distribuição-alvo de uma vez.
 * Conteúdo do repositório: muda por commit, revisado como código.
 */

import type { RecommendedPortfolio } from "@/types/domain";

export const MODEL_PORTFOLIOS: readonly RecommendedPortfolio[] = [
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
