"use client";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { AllocationDonut } from "@/components/widgets/AllocationBreakdown/Donut";
import { useWallet } from "@/hooks/queries";
import { formatShare } from "@/lib/format";
import type { Wallet } from "@/types/domain";

function AllocationSkeleton() {
  return (
    <div className="flex flex-1 items-center gap-5">
      <Skeleton className="size-[120px] shrink-0 rounded-full" />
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
 * O percentual leva uma casa decimal, ao contrario do card do painel: aqui os
 * numeros vem das posicoes reais, e arredondar 12,9% e 13,4% para "13%"
 * apagaria a diferenca entre duas fatias.
 */
export function AllocationBreakdown({ className }: { className?: string }) {
  const query = useWallet();

  return (
    <Widget<Wallet>
      title="Alocação por classe"
      query={query}
      skeleton={<AllocationSkeleton />}
      className={className}
    >
      {(wallet) => (
        <div className="flex flex-1 items-center gap-5">
          <div data-sensitive className="relative size-[120px] shrink-0">
            <AllocationDonut allocation={wallet.groups} className="size-full" />
            {/*
              O miolo do donut tem 88px de diâmetro: cabe a contagem de
              classes, não "R$ 249.196,00". O patrimônio já está em 34px no
              card ao lado — repeti-lo aqui em corpo miúdo não somaria nada.
            */}
            <p className="text-12 text-text-muted absolute inset-0 grid place-items-center">
              {wallet.groups.length} classes
            </p>
          </div>

          <ul className="flex flex-1 flex-col justify-center gap-4">
            {wallet.groups.map((group) => (
              <li key={group.assetClass} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={`size-2 shrink-0 rounded-full ${ASSET_COLOR[group.assetClass]}`}
                />
                <p className="text-14 min-w-0 flex-1 truncate">{group.label}</p>
                <p data-sensitive className="text-14 shrink-0 font-medium">
                  {formatShare(group.share, 1)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Widget>
  );
}
