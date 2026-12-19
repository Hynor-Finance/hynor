"use client";

import { ChevronDown, Wallet as WalletIcon } from "lucide-react";
import { useState } from "react";

import { AssetIcon } from "@/components/ui/AssetIcon";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Variation } from "@/components/ui/Variation";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import {
  AddEntryModal,
  type EntryPreset,
} from "@/components/widgets/PositionsTable/AddEntryModal";
import { AssetsTable } from "@/components/widgets/PositionsTable/AssetsTable";
import { ShareVsTarget } from "@/components/widgets/PositionsTable/ShareVsTarget";
import { usePlan, useWallet } from "@/hooks/queries";
import { ASSET_CLASS_ORDER, labelOf } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";
import { mergeClassRows } from "@/lib/target-allocation";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";
import type { AssetClass, Wallet } from "@/types/domain";

function PositionsSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="border-border rounded-card flex items-center gap-4 border p-4">
          <Skeleton className="size-2 shrink-0 rounded-full" />
          <Skeleton className="h-3.5 w-32 rounded-full" />
          <div className="ml-auto flex items-center gap-8">
            {[0, 1, 2, 3].map((cell) => (
              <Skeleton key={cell} className="h-3.5 w-20 rounded-full max-lg:hidden" />
            ))}
            <Skeleton className="h-3.5 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Coluna da linha da classe: rotulo em cima, valor embaixo.
 *
 * O rotulo se repete em toda linha, e nao uma vez num cabecalho de tabela,
 * porque aqui nao ha tabela — cada classe e um bloco que abre. Sem o rotulo em
 * cada um, "3" e "R$ 74.758,80" ficariam soltos.
 */
function Stat({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("flex flex-col items-end gap-1 text-right", className)}>
      <span className="text-12 text-text-muted">{label}</span>
      <span className="text-14">{children}</span>
    </span>
  );
}

export function PositionsTable({ className }: { className?: string }) {
  const query = useWallet();

  /**
   * A meta vem do dispositivo, as posicoes vem da API. Cruzar as duas aqui e o
   * que faz a comparacao "30% / 20%" existir sem que o back precise saber da
   * configuracao — e e o que traz para a lista a classe que tem meta e ainda
   * nao tem posicao nenhuma.
   */
  const storeTargets = useTargetAllocationStore((state) => state.targets);
  // Só a meta que a pessoa gravou é meta (REV05 I02). Sem ela, a lista é a composição.
  const confirmed = Boolean(usePlan().data?.targetsConfirmedAt);
  const targets = confirmed ? storeTargets : [];

  /** Todos fechados na abertura: a lista abre como a composicao da carteira. */
  const [open, setOpen] = useState<ReadonlySet<AssetClass>>(new Set());

  /**
   * Um modal para o widget inteiro, nao um por linha: sao oito posicoes, e
   * cada `<dialog>` fechado ainda e um no na arvore. O ativo escolhido vira
   * `preset`, que o formulario reaplica a cada abertura.
   */
  const [preset, setPreset] = useState<EntryPreset | null>(null);

  function toggle(assetClass: AssetClass) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(assetClass)) next.add(assetClass);
      return next;
    });
  }

  const count = query.data?.positions.length;

  return (
    <Widget<Wallet>
      title={count === undefined ? "Meus ativos" : `Meus ativos (${count})`}
      action={<WidgetLink href="/investimentos/historico">Ver histórico</WidgetLink>}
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
          <ul className="flex flex-col gap-3">
            {mergeClassRows(wallet.groups, targets, labelOf, (assetClass) => ASSET_CLASS_ORDER[assetClass]).map(
              (group) => {
                const positions = wallet.positions.filter(
                  (position) => position.assetClass === group.assetClass,
                );
                const expanded = open.has(group.assetClass) && positions.length > 0;

                return (
                  <li
                    key={group.assetClass}
                    className="border-border rounded-card overflow-hidden border"
                  >
                    {/*
                      A linha inteira e o botao, nao so o chevron: alvo maior e
                      sem mira. O custo e nao poder por controle nenhum dentro
                      dela — dai a conta do rebalanceamento aparecer so na
                      tabela de dentro, onde as celulas sao celulas.
                    */}
                    <button
                      type="button"
                      onClick={() => toggle(group.assetClass)}
                      aria-expanded={expanded}
                      /*
                        Sem rotulo proprio, o nome acessivel do botao seria a
                        colagem de tudo que ele contem — "Ações BrasilAtivos3
                        Valor totalR$ 74.758,80…". Aqui a mesma informacao sai
                        como frase, com os rotulos que a tela mostra em cima
                        de cada numero.
                      */
                      aria-label={[
                        group.label,
                        `${group.count} ${group.count === 1 ? "ativo" : "ativos"}`,
                        formatCurrency(group.value),
                        `${formatShare(group.share, 1)} da carteira`,
                        group.target === null ? null : `meta de ${formatShare(group.target, 1)}`,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      disabled={positions.length === 0}
                      className="group/row flex w-full items-center gap-4 p-4 text-left disabled:cursor-default"
                    >
                      <AssetIcon assetClass={group.assetClass} className="size-5" />
                      <span className="text-14 min-w-0 flex-1 truncate font-medium">
                        {group.label}
                      </span>

                      <span className="flex items-center gap-6 lg:gap-10">
                        <Stat label="Ativos">{group.count}</Stat>

                        <Stat label="Valor total">
                          <span data-sensitive>{formatCurrency(group.value)}</span>
                        </Stat>

                        {/* Duas medidas diferentes: uma compara com o
                            fechamento de ontem, a outra com o preco medio. */}
                        <Stat label="Variação" className="max-lg:hidden">
                          {group.count === 0 ? (
                            <span className="text-text-muted">—</span>
                          ) : (
                            <Variation value={group.dailyChangePercent} size="md" />
                          )}
                        </Stat>

                        <Stat label="Rentabilidade" className="max-sm:hidden">
                          {group.count === 0 ? (
                            <span className="text-text-muted">—</span>
                          ) : (
                            <Variation value={group.profitPercent} size="md" />
                          )}
                        </Stat>

                        <Stat label="% na carteira">
                          <ShareVsTarget share={group.share} target={group.target} />
                        </Stat>
                      </span>

                      <ChevronDown
                        size={18}
                        strokeWidth={2}
                        aria-hidden
                        className={cn(
                          "text-text-muted group-hover/row:text-text shrink-0 transition-transform",
                          expanded && "rotate-180",
                          positions.length === 0 && "opacity-0",
                        )}
                      />
                    </button>

                    {/*
                      Abre por `grid-template-rows`, de 0fr a 1fr: e a unica
                      forma de animar ate a altura do conteudo sem media-la em
                      JavaScript. Exige o filho com `overflow-hidden`, senao a
                      tabela vaza durante a transicao.

                      A tabela fica montada mesmo fechada — desmontar mataria
                      a animacao de saida —, entao vai `inert` enquanto isso:
                      sem ele, sobrariam paradas de Tab dentro de um grupo que
                      ninguem ve.
                    */}
                    {positions.length > 0 && (
                      <div
                        className={cn(
                          "grid transition-[grid-template-rows] ease-[var(--ease-out-expressive)] duration-[var(--duration-disclosure)]",
                          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                        )}
                      >
                        <div inert={!expanded} className="overflow-hidden">
                          <AssetsTable
                            positions={positions}
                            total={wallet.totalValue}
                            target={group.target}
                            label={group.label}
                            onAddEntry={(position, type) =>
                              setPreset({ assetClass: position.assetClass, symbol: position.symbol, type })
                            }
                          />
                        </div>
                      </div>
                    )}
                  </li>
                );
              },
            )}

            <AddEntryModal
              /* Remonta a cada ativo escolhido — ver a nota no componente. */
              key={preset ? `${preset.assetClass}:${preset.symbol}:${preset.type ?? ""}` : "vazio"}
              open={preset !== null}
              onClose={() => setPreset(null)}
              preset={preset ?? undefined}
            />
          </ul>
        )
      }
    </Widget>
  );
}
