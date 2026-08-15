/**
 * Cruzamento entre o que a carteira tem e o que ela deveria ter.
 *
 * Puro e sem import de valor: a meta vem de um store no cliente e as posições
 * vêm da API, e é aqui que as duas origens viram uma linha só de tabela. Sem
 * dependência de React nem de `localStorage`, então dá para testar a regra
 * sozinha.
 */

import type { AssetClass, Decimal, WalletClassGroup } from "@/types/domain";

/** Meta de participação de uma classe, em pontos percentuais. */
export type TargetSlice = {
  assetClass: AssetClass;
  percent: number;
};

export type ClassRow = {
  assetClass: AssetClass;
  label: string;
  count: number;
  value: Decimal;
  cost: Decimal;
  profit: Decimal;
  profitPercent: number;
  /** Participação real, em pontos percentuais. */
  share: number;
  /** Meta definida na distribuição. `null` = classe sem meta. */
  target: number | null;
  /** Quanto a classe está acima (positivo) ou abaixo (negativo) da meta. */
  drift: number | null;
};

const ZERO: Decimal = "0.00";

/**
 * Une os grupos da carteira às metas configuradas.
 *
 * **Classe com meta e sem posição também vira linha**, com tudo zerado. É o
 * caso de quem define 10% em Tesouro Direto antes do primeiro aporte: sem a
 * linha, a meta ficaria invisível justamente para quem ainda não a cumpriu.
 *
 * Ordem: primeiro quem tem valor, depois quem só tem meta; dentro de cada
 * bloco, a ordem canônica das classes. Empurrar as vazias para o fim mantém o
 * topo da tabela com o que de fato existe.
 */
export function mergeClassRows(
  groups: readonly WalletClassGroup[],
  targets: readonly TargetSlice[],
  labelOf: (assetClass: AssetClass) => string,
  orderOf: (assetClass: AssetClass) => number,
): ClassRow[] {
  const targetOf = new Map(targets.map((target) => [target.assetClass, target.percent]));

  const held: ClassRow[] = groups.map((group) => {
    const target = targetOf.get(group.assetClass) ?? null;

    return {
      assetClass: group.assetClass,
      label: group.label,
      count: group.count,
      value: group.value,
      cost: group.cost,
      profit: group.profit,
      profitPercent: group.profitPercent,
      share: group.share,
      target,
      drift: target === null ? null : round2(group.share - target),
    };
  });

  const heldClasses = new Set(groups.map((group) => group.assetClass));

  const empty: ClassRow[] = targets
    .filter((target) => !heldClasses.has(target.assetClass))
    .map((target) => ({
      assetClass: target.assetClass,
      label: labelOf(target.assetClass),
      count: 0,
      value: ZERO,
      cost: ZERO,
      profit: ZERO,
      profitPercent: 0,
      share: 0,
      target: target.percent,
      drift: round2(-target.percent),
    }));

  const byOrder = (a: ClassRow, b: ClassRow) => orderOf(a.assetClass) - orderOf(b.assetClass);

  return [...held.sort(byOrder), ...empty.sort(byOrder)];
}

/**
 * Meta de uma posição dentro da classe.
 *
 * A meta é da classe, não do ativo: dividida por igual entre as posições que a
 * compõem. Sete ações com meta de 30% dão 4,29% cada. É uma convenção — o
 * produto não sabe qual ação deveria pesar mais —, mas é a única divisão que
 * não inventa preferência nenhuma.
 */
export function targetPerPosition(target: number | null, count: number): number | null {
  if (target === null || count <= 0) return null;
  return round2(target / count);
}

/** Soma das metas. 100 é o alvo; qualquer outro valor é configuração incompleta. */
export function totalTarget(targets: readonly TargetSlice[]): number {
  return round2(targets.reduce((sum, target) => sum + target.percent, 0));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
