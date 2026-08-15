"use client";

import { ASSET_COLOR, AllocationBar } from "@/components/ui/Allocation";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useWallet } from "@/hooks/queries";
import { formatCurrency, formatShare } from "@/lib/format";
import type { Wallet } from "@/types/domain";

function AllocationSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="mt-5 flex flex-1 flex-col justify-between">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="ml-auto h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Alocacao por classe.
 *
 * A mesma barra e a mesma legenda do card de portfolio, com uma casa decimal
 * a mais no percentual: aqui os numeros vem das posicoes reais, e arredondar
 * 12,9% e 13,4% para "13%" apagaria a diferenca entre duas linhas.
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
        <div className="flex flex-1 flex-col">
          <div data-sensitive>
            <AllocationBar allocation={wallet.allocation} />
          </div>

          <ul className="mt-5 flex flex-1 flex-col justify-between">
            {wallet.allocation.map((slice) => (
              <li key={slice.assetClass} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={`size-2 shrink-0 rounded-full ${ASSET_COLOR[slice.assetClass]}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate font-medium">{slice.label}</p>
                  <p data-sensitive className="text-12 text-text-muted">
                    {formatShare(slice.share, 1)}
                  </p>
                </div>
                <p data-sensitive className="text-14 shrink-0">
                  {formatCurrency(slice.value)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Widget>
  );
}
