"use client";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { AssetLogo } from "@/components/ui/AssetLogo";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useDividends } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";
import type { DividendsReport } from "@/types/domain";

function ByAssetSkeleton() {
  return (
    <ul className="flex flex-1 flex-col justify-between">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <li key={row} className="flex items-center gap-3">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <Skeleton className="h-3.5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-3.5 w-24 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Quem paga o que.
 *
 * Ordenado por valor recebido, com barra proporcional na cor da classe: e a
 * resposta para "de onde vem a minha renda", que nao aparece nem no grafico
 * mensal nem na agenda. Conta so o que **caiu na conta** nos doze meses —
 * anunciado ainda nao e renda.
 */
export function DividendsByAsset({ className }: { className?: string }) {
  const query = useDividends();

  return (
    <Widget<DividendsReport>
      title="Por ativo"
      query={query}
      skeleton={<ByAssetSkeleton />}
      className={className}
    >
      {(report) => {
        // Escala relativa ao maior: com 2,5% do total, a barra do menor ficaria
        // invisível se a régua fosse 100%.
        const maior = Math.max(...report.bySymbol.map((item) => item.share), 1);

        return (
          /*
            `gap-4` e não `justify-between`: este card não tem a altura própria,
            herda a da agenda ao lado. Espalhar sete linhas nessa altura afasta
            o nome da barra até parecer erro de renderização.
          */
          <ul className="flex flex-1 flex-col gap-4">
            {report.bySymbol.map((item) => (
              <li key={item.symbol} className="flex items-center gap-3">
                <AssetLogo assetClass={item.assetClass} symbol={item.symbol} />

                <span className="min-w-0 flex-1">
                  <span className="text-14 block font-medium">{item.symbol}</span>
                  <span
                    aria-hidden
                    className="bg-surface-sunken mt-1.5 block h-1 w-full overflow-hidden rounded-full"
                  >
                    <span
                      className={cn("block h-full rounded-full", ASSET_COLOR[item.assetClass])}
                      style={{ width: `${(item.share / maior) * 100}%` }}
                    />
                  </span>
                </span>

                <span className="shrink-0 text-right">
                  <span data-sensitive className="text-14 block font-medium">
                    {formatCurrency(item.total)}
                  </span>
                  <span data-sensitive className="text-12 text-text-muted block">
                    {formatShare(item.share, 1)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        );
      }}
    </Widget>
  );
}
