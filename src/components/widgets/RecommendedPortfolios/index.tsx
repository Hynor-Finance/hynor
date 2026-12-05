"use client";

import { Check, Target } from "lucide-react";
import { useState } from "react";

import { AllocationBar } from "@/components/ui/Allocation";
import { AssetIcon } from "@/components/ui/AssetIcon";
import { Pill } from "@/components/ui/Pill";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useRecommendedPortfolios, useWallet } from "@/hooks/queries";
import { labelOf } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatShare, formatSignedPercent } from "@/lib/format";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";
import type { PortfolioProfile, RecommendedPortfolio } from "@/types/domain";

function PortfoliosSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <Skeleton className="h-3 w-full rounded-full" />
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="flex flex-1 flex-col gap-4">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <Skeleton className="size-5 shrink-0 rounded-full" />
            <Skeleton className="h-3.5 w-32 rounded-full" />
            <Skeleton className="ml-auto h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

/**
 * Modelos de distribuição por perfil, comparados com a sua carteira. São
 * referência, não recomendação: o painel não conhece a vida de quem o usa.
 *
 * A comparacao usa a **participacao real** da carteira, e nao a meta que o
 * usuario definiu: a pergunta aqui e "quao longe estou deste perfil", nao "quao
 * longe estou de mim mesmo".
 *
 * "Usar como minha meta" grava o perfil inteiro na distribuicao-alvo de uma vez.
 * Aplicar classe por classe deixaria estados intermediarios somando 130% no
 * caminho, e a carteira mostraria meta errada no meio da operacao.
 */
export function RecommendedPortfolios({ className }: { className?: string }) {
  const query = useRecommendedPortfolios();
  const wallet = useWallet();
  const replace = useTargetAllocationStore((state) => state.replace);

  const [profile, setProfile] = useState<PortfolioProfile>("moderada");
  const [applied, setApplied] = useState<PortfolioProfile | null>(null);

  return (
    <Widget<RecommendedPortfolio[]>
      title="Modelos de distribuição"
      query={query}
      skeleton={<PortfoliosSkeleton />}
      className={className}
    >
      {(portfolios) => {
        const chosen =
          portfolios.find((item) => item.profile === profile) ?? portfolios[0];

        /** Participação real por classe, para a coluna "sua". */
        const mine = new Map(
          (wallet.data?.groups ?? []).map((group) => [group.assetClass, group.share]),
        );

        return (
          <div className="flex flex-1 flex-col">
            <SegmentedControl
              options={portfolios.map((item) => ({ value: item.profile, label: item.label }))}
              value={chosen.profile}
              onChange={(value) => setProfile(value)}
              label="Perfil do modelo"
              className="w-full"
            />

            <p className="text-13 text-text-muted mt-4">{chosen.description}</p>
            <p className="text-12 text-text-muted mt-2">
              Ponto de partida, não recomendação: ajuste à sua reserva, aos seus prazos e ao que você já tem.
            </p>

            <p className="mt-3 flex flex-wrap items-center gap-2">
              <Pill className="text-text-muted bg-surface-sunken">
                Volatilidade {chosen.volatility}
              </Pill>
              <Pill className="text-text-muted bg-surface-sunken">
                Horizonte de {chosen.horizonYears} anos
              </Pill>
            </p>

            <div className="mt-5">
              <AllocationBar
                allocation={chosen.allocation.map((slice) => ({
                  assetClass: slice.assetClass,
                  label: labelOf(slice.assetClass),
                  share: slice.percent,
                  value: "0.00",
                }))}
              />
            </div>

            {/*
              Tabela de verdade: são três colunas de números comparáveis, e
              comparar é justamente o que a tela pede.
            */}
            <table className="mt-5 w-full border-collapse text-left">
              <caption className="sr-only">
                Participação do modelo por classe, a sua participação atual e a diferença entre
                as duas.
              </caption>
              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Classe
                  </th>
                  <th scope="col" className="text-12 text-text-muted py-2 text-right font-normal">
                    Modelo
                  </th>
                  <th scope="col" className="text-12 text-text-muted py-2 text-right font-normal">
                    Sua
                  </th>
                  <th scope="col" className="text-12 text-text-muted py-2 text-right font-normal">
                    Diferença
                  </th>
                </tr>
              </thead>
              <tbody>
                {chosen.allocation.map((slice) => {
                  const yours = mine.get(slice.assetClass) ?? 0;
                  const drift = Math.round((yours - slice.percent) * 100) / 100;

                  return (
                    <tr key={slice.assetClass} className="border-border border-b last:border-b-0">
                      <th scope="row" className="py-2.5 font-normal">
                        <span className="flex items-center gap-2.5">
                          <AssetIcon assetClass={slice.assetClass} className="size-4" />
                          <span className="text-14">{labelOf(slice.assetClass)}</span>
                        </span>
                      </th>
                      <td className="text-14 py-2.5 text-right font-medium">
                        {formatShare(slice.percent)}
                      </td>
                      <td data-sensitive className="text-14 py-2.5 text-right">
                        {formatShare(yours, 1)}
                      </td>
                      {/*
                        Sinal aritmético, não seta: aqui não há alta nem baixa,
                        há acima e abaixo de uma meta. E em pontos percentuais,
                        não em por cento — a diferença entre 30% e 20% é de dez
                        pontos, não de dez por cento.
                      */}
                      <td
                        data-sensitive
                        className={cn(
                          "text-14 py-2.5 text-right",
                          drift === 0 ? "text-text-muted" : drift > 0 ? "text-up" : "text-down",
                        )}
                      >
                        {drift === 0 ? "—" : `${formatSignedPercent(drift).replace("%", "")} p.p.`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <button
              type="button"
              onClick={() => {
                replace(
                  chosen.allocation.map((slice) => ({
                    assetClass: slice.assetClass,
                    percent: slice.percent,
                  })),
                );
                setApplied(chosen.profile);
              }}
              className="text-13 border-border bg-surface-sunken hover:border-focus mt-6 flex h-11 items-center justify-center gap-2 rounded-full border font-medium press"
            >
              {applied === chosen.profile ? (
                <>
                  <Check size={16} strokeWidth={2.5} aria-hidden className="text-up" />
                  Aplicada como sua meta
                </>
              ) : (
                <>
                  <Target size={16} strokeWidth={2} aria-hidden />
                  Usar a {chosen.label.toLowerCase()} como minha meta
                </>
              )}
            </button>
          </div>
        );
      }}
    </Widget>
  );
}
