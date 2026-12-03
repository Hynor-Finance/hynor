"use client";

import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";

import { AssetIcon } from "@/components/ui/AssetIcon";
import { Avatar } from "@/components/ui/Avatar";
import { Variation } from "@/components/ui/Variation";
import {
  AssetOptionsMenu,
  assetMenuItems,
} from "@/components/widgets/PositionsTable/AssetOptionsMenu";
import { RebalanceHint } from "@/components/widgets/PositionsTable/RebalanceHint";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatShare } from "@/lib/format";
import { targetPerPosition } from "@/lib/target-allocation";
import type { AssetClass, Decimal, Position } from "@/types/domain";

/**
 * Classes em que o ativo tem marca própria.
 *
 * Empresa tem logo; cota de fundo imobiliário, título público e criptomoeda
 * não têm — nesses casos o ícone da classe diz mais do que um emoji genérico
 * repetido linha após linha. O avatar de ação continua sendo emoji até os
 * logos existirem como asset; a forma e o tamanho já são os finais.
 */
const USES_LOGO = new Set<AssetClass>(["stocks", "stocks-us", "bdr"]);

const SHORT_DATE = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const shortDate = (date: string) => SHORT_DATE.format(new Date(`${date}T00:00:00Z`));

/** Cripto precisa de casas; ação e cota, não. */
function quantityOf(position: Position) {
  return formatQuantity(position.quantity, position.assetClass === "crypto" ? 8 : 0);
}

/**
 * Comprar ou não.
 *
 * A regra é a mesma da conta do balanceamento: abaixo da meta, comprar; em
 * cima ou acima, não. A palavra carrega a informação — a cor e o ícone só
 * repetem, como manda a regra de cor nunca sozinha.
 */
function BuyBadge({ shouldBuy }: { shouldBuy: boolean }) {
  const Icon = shouldBuy ? CircleCheck : CircleX;

  return (
    <span
      className={cn(
        "text-13 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium",
        shouldBuy ? "text-up bg-up/10" : "text-down bg-down/10",
      )}
    >
      <Icon size={14} strokeWidth={2} aria-hidden />
      {shouldBuy ? "Sim" : "Não"}
    </span>
  );
}

const HEAD = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap";

/**
 * Tabela de ativos de **uma** classe.
 *
 * Vive dentro do grupo expandido, e não no nível de cima: quantidade, preço
 * médio e cotação não existem para um conjunto de ativos de unidades
 * diferentes. A linha da classe mostra o que se consolida; aqui fica o que só
 * o ativo tem.
 */
export function AssetsTable({
  positions,
  total,
  target,
  label,
  onAddEntry,
}: {
  positions: Position[];
  /** Patrimônio total da carteira — base do rebalanceamento. */
  total: Decimal;
  /** Meta da classe, em pontos percentuais. */
  target: number | null;
  label: string;
  /** Abre o lançamento já configurado para o ativo da linha. */
  onAddEntry: (position: Position) => void;
}) {
  const router = useRouter();
  /**
   * A meta é da classe, dividida por igual entre as posições: sete ações com
   * meta de 30% dão 4,29% cada. É convenção — o produto não sabe qual ação
   * deveria pesar mais —, mas é a única divisão que não inventa preferência.
   */
  const perPosition = targetPerPosition(target, positions.length);

  return (
    <div className="border-border relative -mx-1 overflow-x-auto border-t px-1">
      <table className="w-full min-w-[960px] border-collapse text-left">
        <caption className="sr-only">Ativos em {label}</caption>

        <thead>
          <tr className="border-border border-b">
            <th scope="col" className="text-12 text-text-muted py-2 font-normal">
              Ativo
            </th>
            <th scope="col" className={HEAD}>
              Quant.
            </th>
            <th scope="col" className={HEAD}>
              Preço médio
            </th>
            <th scope="col" className={HEAD}>
              Preço atual
            </th>
            <th scope="col" className={HEAD}>
              Variação
            </th>
            <th scope="col" className={HEAD}>
              Rentabilidade
            </th>
            <th scope="col" className={HEAD}>
              Saldo
            </th>
            <th scope="col" className={HEAD}>
              % carteira
            </th>
            <th scope="col" className={HEAD}>
              % ideal
            </th>
            <th scope="col" className={HEAD}>
              Comprar?
            </th>
            <th scope="col" className={cn(HEAD, "pr-1 text-right")}>
              <span className="sr-only">Opções</span>
            </th>
          </tr>
        </thead>

        <tbody>
          {positions.map((position) => (
            <tr key={position.id} className="border-border border-b last:border-b-0">
              <th scope="row" className="py-3 pr-4 font-normal">
                <span className="flex items-center gap-3">
                  {USES_LOGO.has(position.assetClass) ? (
                    <Avatar>{position.avatar}</Avatar>
                  ) : (
                    <span className="grid size-8 shrink-0 place-items-center">
                      <AssetIcon assetClass={position.assetClass} className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="text-14 block font-medium">{position.symbol}</span>
                    <span className="text-13 text-text-muted block truncate">{position.name}</span>
                    {position.pendingSplit && (
                      <span className="text-12 text-text-muted mt-1 flex items-center gap-1">
                        <TriangleAlert size={12} strokeWidth={2} className="text-down shrink-0" aria-hidden />
                        Desdobramento {position.pendingSplit.from}:{position.pendingSplit.to} em{" "}
                        {shortDate(position.pendingSplit.date)} não lançado
                      </span>
                    )}
                  </span>
                </span>
              </th>

              <td data-sensitive className={CELL}>
                {quantityOf(position)}
              </td>
              <td data-sensitive className={CELL}>
                {formatCurrency(position.averagePrice)}
              </td>
              {/* Preço é dado público de mercado: sem `data-sensitive`. */}
              <td
                className={CELL}
                title={
                  position.priceSource === "last-trade" && position.priceDate
                    ? `Último preço lançado, em ${shortDate(position.priceDate)}`
                    : undefined
                }
              >
                {formatCurrency(position.lastPrice)}
                {position.priceSource === "last-trade" && position.priceDate && (
                  <span className="sr-only">, último preço lançado, em {shortDate(position.priceDate)}</span>
                )}
              </td>
              <td className={CELL}>
                <Variation value={position.dailyChangePercent} size="md" />
              </td>
              <td className={CELL}>
                <Variation value={position.profitPercent} size="md" />
              </td>
              <td data-sensitive className={cn(CELL, "font-medium")}>
                {formatCurrency(position.value)}
              </td>
              <td data-sensitive className={CELL}>
                {formatShare(position.share, 2)}
              </td>
              <td className={cn(CELL, "text-text-muted")}>
                <RebalanceHint value={position.value} total={total} target={perPosition} />
              </td>
              <td className={CELL}>
                {perPosition === null ? (
                  <span className="text-text-muted">—</span>
                ) : (
                  <BuyBadge shouldBuy={position.share < perPosition} />
                )}
              </td>
              <td className="py-3 pr-1 pl-4 text-right">
                <AssetOptionsMenu
                  label={position.symbol}
                  items={assetMenuItems(position.symbol, () => onAddEntry(position), router.push)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
