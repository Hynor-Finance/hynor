"use client";

import { useState } from "react";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { AllocationDonut } from "@/components/widgets/AllocationBreakdown/Donut";
import { useWallet } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";
import type { AssetClass, Wallet } from "@/types/domain";

function AllocationSkeleton() {
  return (
    <div className="flex flex-1 items-center gap-5">
      <Skeleton className="size-[132px] shrink-0 rounded-full" />
      <div className="flex flex-1 flex-col gap-4">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <Skeleton className="size-2 shrink-0 rounded-full" />
            <Skeleton className="h-3.5 flex-1 rounded-full" />
            <Skeleton className="h-3.5 w-10 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Alocacao por classe.
 *
 * Donut e legenda lado a lado. O valor em reais de cada classe saiu daqui: ele
 * agora abre cada grupo da tabela de ativos, e repeti-lo gastaria a largura de
 * que a legenda precisa para nao truncar "ETFs Internacionais".
 *
 * **O valor volta no hover.** Apontar uma fatia — ou a linha correspondente da
 * legenda — apaga as outras, destaca a linha e troca o miolo do donut pelo que
 * aquela fatia e: nome, participacao e valor. E a informacao que a legenda
 * compacta deixou de fora, sem gastar largura fixa com ela.
 *
 * O percentual leva uma casa decimal, ao contrario do card do painel: aqui os
 * numeros vem das posicoes reais, e arredondar 12,9% e 13,4% para "13%"
 * apagaria a diferenca entre duas fatias.
 */
export function AllocationBreakdown({ className }: { className?: string }) {
  const query = useWallet();
  const [active, setActive] = useState<AssetClass | null>(null);

  return (
    <Widget<Wallet>
      title="Alocação por classe"
      query={query}
      skeleton={<AllocationSkeleton />}
      className={className}
    >
      {(wallet) => {
        const highlighted = wallet.groups.find((group) => group.assetClass === active) ?? null;

        return (
          <div className="flex flex-1 items-center gap-5">
            <div
              data-sensitive
              className="relative size-[132px] shrink-0"
              onMouseLeave={() => setActive(null)}
            >
              <AllocationDonut
                allocation={wallet.groups}
                active={active}
                onHover={setActive}
                className="size-full"
              />

              {/*
                O miolo tem 88px de diâmetro. Cabe o rótulo curto, o percentual
                e o valor — nesta ordem, porque a pergunta é "o que é isto?"
                antes de "quanto é?".
              */}
              <p className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                {highlighted ? (
                  // O vão interno tem 93px; o texto para antes do anel.
                  <span className="w-[90px]">
                    <span className="text-11 text-text-muted block truncate">
                      {highlighted.label}
                    </span>
                    <span className="text-16 block font-semibold">
                      {formatShare(highlighted.share, 1)}
                    </span>
                    <span className="text-11 text-text-muted block truncate">
                      {formatCurrency(highlighted.value)}
                    </span>
                  </span>
                ) : (
                  <span className="text-12 text-text-muted">{wallet.groups.length} classes</span>
                )}
              </p>
            </div>

            <ul className="flex flex-1 flex-col justify-center gap-1">
              {wallet.groups.map((group) => (
                <li key={group.assetClass}>
                  {/*
                    A linha da legenda é o mesmo gatilho da fatia: quem aponta
                    o nome quer o mesmo detalhe de quem aponta o desenho. Não é
                    botão — não há ação, só destaque —, então recebe o realce
                    por hover e nada mais.
                  */}
                  <span
                    onMouseEnter={() => setActive(group.assetClass)}
                    onMouseLeave={() => setActive(null)}
                    className={cn(
                      "-mx-2 flex items-center gap-3 rounded-full px-2 py-1 transition-colors",
                      active === group.assetClass && "bg-surface-sunken",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        ASSET_COLOR[group.assetClass],
                      )}
                    />
                    <span className="text-14 min-w-0 flex-1 truncate">{group.label}</span>
                    <span data-sensitive className="text-14 shrink-0 font-medium">
                      {formatShare(group.share, 1)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Widget>
  );
}
