"use client";

import { ChevronDown, Wallet as WalletIcon } from "lucide-react";
import { useState } from "react";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { SignedCurrency, Variation } from "@/components/ui/Variation";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useWallet } from "@/hooks/queries";
import { ASSET_CLASS_ORDER, labelOf } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatShare } from "@/lib/format";
import { mergeClassRows, targetPerPosition } from "@/lib/target-allocation";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";
import type { AssetClass, Position, Wallet } from "@/types/domain";

/** Cripto precisa de casas; ação e cota, não. */
function quantityOf(position: Position) {
  return formatQuantity(position.quantity, position.assetClass === "crypto" ? 8 : 0);
}

function PositionsSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <Skeleton className="size-4 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-32 rounded-full" />
            <Skeleton className="h-3 w-16 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-28 shrink-0 rounded-full" />
          <Skeleton className="h-3.5 w-24 shrink-0 rounded-full max-lg:hidden" />
          <Skeleton className="h-3.5 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Cabeçalho de coluna numérica: alinhado à direita, como os valores abaixo. */
const NUMERIC = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";
/** Célula numérica das linhas. */
const CELL = "text-14 py-3 pl-4 text-right whitespace-nowrap";
/** Coluna que só existe para a posição: na linha da classe ela não se aplica. */
const NOT_APPLICABLE = "text-14 text-text-muted py-3 pl-4 text-right";

/**
 * Barra de participação da classe.
 *
 * Trilho fixo com o preenchimento proporcional, na cor da própria classe — a
 * mesma que pinta a fatia do donut e a bolinha da legenda. É o que permite
 * comparar duas classes de relance, antes de ler os números.
 */
function ShareBar({
  share,
  target,
  assetClass,
}: {
  share: number;
  target: number | null;
  assetClass: AssetClass;
}) {
  return (
    <span aria-hidden className="bg-surface-sunken relative block h-1 w-14 rounded-full">
      <span
        className={cn("block h-full rounded-full", ASSET_COLOR[assetClass])}
        style={{ width: `${Math.min(100, share)}%` }}
      />

      {/*
        Risco branco na posição da meta. É o que transforma a barra numa
        comparação em vez de num enfeite: dá para ver se a classe passou do
        alvo antes de ler os dois números ao lado.
      */}
      {target !== null && (
        <span
          className="bg-text absolute inset-y-[-2px] w-px rounded-full"
          style={{ left: `${Math.min(100, target)}%` }}
        />
      )}
    </span>
  );
}

export function PositionsTable({ className }: { className?: string }) {
  const query = useWallet();

  /**
   * A meta vem do dispositivo, as posições vêm da API. Cruzar as duas aqui é o
   * que faz a coluna "Ideal" existir sem que o back precise saber da
   * configuração — e é o que traz para a tabela a classe que tem meta e ainda
   * não tem posição nenhuma.
   */
  const targets = useTargetAllocationStore((state) => state.targets);

  /**
   * Todos os grupos fechados na abertura. A tabela abre como um resumo de
   * cinco linhas — a leitura que importa primeiro é a composição da carteira,
   * não as oito posições de uma vez.
   */
  const [open, setOpen] = useState<ReadonlySet<AssetClass>>(new Set());

  function toggle(assetClass: AssetClass) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(assetClass)) next.add(assetClass);
      return next;
    });
  }

  return (
    <Widget<Wallet>
      title="Meus ativos"
      action={<WidgetLink href="/historico">Ver histórico</WidgetLink>}
      query={query}
      skeleton={<PositionsSkeleton />}
      className={className}
    >
      {(wallet) =>
        wallet.positions.length === 0 ? (
          <EmptyState
            icon={WalletIcon}
            title="Nenhuma posição ainda"
            description="Quando você fizer o primeiro aporte, seus ativos aparecem aqui com custo e resultado."
          />
        ) : (
          /*
            Rolagem horizontal em vez de compressão: com sete colunas de
            números, apertar a tabela quebra "R$ 249.196,00" no meio e destrói
            a leitura da coluna. `-mx-1 px-1` dá folga para o contorno de foco
            não ser cortado pela rolagem.
          */
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <caption className="sr-only">
                Ativos agrupados por classe. Cada classe abre para mostrar suas posições, com
                quantidade, preço médio, cotação, valor, resultado não realizado, participação atual
                e participação ideal.
              </caption>

              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Classe e ativos
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Quantidade
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Preço médio
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Cotação
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Valor
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Resultado
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Participação
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Ideal
                  </th>
                </tr>
              </thead>

              {/*
                Um `<tbody>` por classe. Além de agrupar de verdade em vez de
                fingir hierarquia com recuo, dá ao leitor de tela a fronteira
                entre um grupo e o seguinte.
              */}
              {mergeClassRows(
                wallet.groups,
                targets,
                labelOf,
                (assetClass) => ASSET_CLASS_ORDER[assetClass],
              ).map((group) => {
                const positions = wallet.positions.filter(
                  (position) => position.assetClass === group.assetClass,
                );
                const expanded = open.has(group.assetClass) && positions.length > 0;
                const idealPerPosition = targetPerPosition(group.target, group.count);

                return (
                  <tbody key={group.assetClass} className="border-border border-b last:border-b-0">
                    <tr>
                      <th scope="row" className="py-3 pr-4 font-normal">
                        <button
                          type="button"
                          onClick={() => toggle(group.assetClass)}
                          aria-expanded={expanded}
                          /* Classe com meta e sem posição não tem o que abrir. */
                          disabled={positions.length === 0}
                          className="group/row flex w-full items-center gap-3 text-left disabled:cursor-default"
                        >
                          <ChevronDown
                            size={16}
                            strokeWidth={2}
                            aria-hidden
                            className={cn(
                              "text-text-muted group-hover/row:text-text shrink-0 transition-transform",
                              expanded && "rotate-180",
                              positions.length === 0 && "opacity-0",
                            )}
                          />
                          <span
                            aria-hidden
                            className={cn("size-2 shrink-0 rounded-full", ASSET_COLOR[group.assetClass])}
                          />
                          <span className="min-w-0">
                            <span className="text-14 block font-medium">{group.label}</span>
                            <span className="text-13 text-text-muted block">
                              {group.count} {group.count === 1 ? "ativo" : "ativos"}
                            </span>
                          </span>
                        </button>
                      </th>

                      {/* Quantidade, preço médio e cotação não existem para um
                          conjunto de ativos de unidades diferentes. */}
                      <td className={NOT_APPLICABLE}>—</td>
                      <td className={NOT_APPLICABLE}>—</td>
                      <td className={NOT_APPLICABLE}>—</td>

                      <td data-sensitive className={cn(CELL, "font-medium")}>
                        {formatCurrency(group.value)}
                      </td>
                      {group.count === 0 ? (
                        <td className={NOT_APPLICABLE}>—</td>
                      ) : (
                        <td className="py-3 pl-4 text-right whitespace-nowrap">
                          <span className="flex flex-col items-end">
                            <SignedCurrency value={group.profit} />
                            <Variation value={group.profitPercent} />
                          </span>
                        </td>
                      )}

                      <td className={CELL}>
                        <span className="flex items-center justify-end gap-2">
                          <span data-sensitive className="font-medium">
                            {formatShare(group.share, 1)}
                          </span>
                          <ShareBar
                            share={group.share}
                            target={group.target}
                            assetClass={group.assetClass}
                          />
                        </span>
                      </td>

                      {/*
                        Meta da classe. Sem meta definida a célula fica com um
                        traço — dizer "0%" afirmaria uma decisão que ninguém
                        tomou.
                      */}
                      <td className={cn(CELL, "text-text-muted")}>
                        {group.target === null ? "—" : formatShare(group.target, 1)}
                      </td>
                    </tr>

                    {expanded &&
                      positions.map((position) => (
                        <tr key={position.id} className="border-border border-t">
                          <th scope="row" className="py-3 pr-4 pl-7 font-normal">
                            <span className="flex items-center gap-3">
                              <Avatar>{position.avatar}</Avatar>
                              <span className="min-w-0">
                                <span className="text-14 block font-medium">{position.symbol}</span>
                                <span className="text-13 text-text-muted block truncate">
                                  {position.name}
                                </span>
                              </span>
                            </span>
                          </th>

                          <td data-sensitive className={CELL}>
                            {quantityOf(position)}
                          </td>
                          <td data-sensitive className={CELL}>
                            {formatCurrency(position.averagePrice)}
                          </td>
                          <td className={CELL}>
                            {/* Cotação é preço público de mercado: sem `data-sensitive`. */}
                            {formatCurrency(position.lastPrice)}
                          </td>
                          <td data-sensitive className={cn(CELL, "font-medium")}>
                            {formatCurrency(position.value)}
                          </td>
                          <td className="py-3 pl-4 text-right whitespace-nowrap">
                            <span className="flex flex-col items-end">
                              <SignedCurrency value={position.profit} />
                              <Variation value={position.profitPercent} />
                            </span>
                          </td>
                          <td data-sensitive className={CELL}>
                            {formatShare(position.share, 1)}
                          </td>
                          {/*
                            A meta é da classe, dividida por igual entre suas
                            posições: sete ações com meta de 30% dão 4,29% cada.
                            É convenção — o produto não sabe qual ação deveria
                            pesar mais —, mas é a única divisão que não inventa
                            preferência.
                          */}
                          <td className={cn(CELL, "text-text-muted")}>
                            {idealPerPosition === null ? "—" : formatShare(idealPerPosition, 2)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )
      }
    </Widget>
  );
}
