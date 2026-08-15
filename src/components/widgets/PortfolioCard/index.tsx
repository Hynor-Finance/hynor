"use client";

import { ChevronRight, Plus } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { Variation } from "@/components/ui/Variation";
import { usePortfolio } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";
import type { AllocationSlice, AssetClass } from "@/types/domain";

/**
 * Classes escritas por extenso — o Tailwind não gera classe montada em tempo
 * de execução. A mesma cor serve à bolinha da legenda e ao segmento da barra,
 * que é o que permite ler um pelo outro.
 */
const ASSET_COLOR: Record<AssetClass, string> = {
  stocks: "bg-asset-stocks",
  etf: "bg-asset-etf",
  reit: "bg-asset-reit",
  fixed: "bg-asset-fixed",
  crypto: "bg-asset-crypto",
};

function PortfolioSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <Skeleton className="h-9 w-3/4 rounded-2xl" />
      <Skeleton className="h-[70px] w-full rounded-2xl" />
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="flex flex-1 flex-col justify-between">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="ml-auto h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

/**
 * Barra de alocação.
 *
 * Segmentos proporcionais, totalmente arredondados e **separados por gap** —
 * uma barra contínua lê muito pior. As larguras usam `flex-grow` com
 * `flex-basis: 0`, então o gap sai da largura total sem distorcer as
 * proporções entre segmentos.
 */
function AllocationBar({ allocation }: { allocation: AllocationSlice[] }) {
  return (
    <div className="flex h-2 gap-[3px]" aria-hidden>
      {allocation.map((slice) => (
        <span
          key={slice.assetClass}
          style={{ flexGrow: slice.share }}
          className={cn("basis-0 rounded-full", ASSET_COLOR[slice.assetClass])}
        />
      ))}
    </div>
  );
}

export function PortfolioCard({ className }: { className?: string }) {
  const query = usePortfolio();

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Meu portfólio</h2>
        <button
          type="button"
          className="text-13 border-border bg-surface-sunken hover:border-focus flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium transition-colors"
        >
          {/* Aqui o "+" vem antes do texto, ao contrário de "Adicionar widget". */}
          <Plus size={16} strokeWidth={2} aria-hidden />
          Depositar
        </button>
      </div>

      {query.isPending ? (
        <PortfolioSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <p data-sensitive className="text-34 font-semibold">
              {formatCurrency(query.data.totalValue)}
            </p>
            {/* Alinhada ao topo do valor, não ao centro. */}
            <Variation value={query.data.returnPercent} tone="tinted" className="mt-1" />
          </div>
          <p className="text-12 text-text-muted mt-1">{query.data.returnLabel}</p>

          {/*
            `aria-hidden` porque o sparkline e ilustracao do numero que esta
            logo acima, com a rentabilidade ao lado — nao ha informacao aqui
            que ja nao tenha sido dita. E `accessibilityLayer={false}` para o
            Recharts nao deixar o `<svg>` focavel: sem isto sobra uma parada de
            foco muda no meio do card, dentro de um no `aria-hidden`.
          */}
          <div data-sensitive aria-hidden className="mt-3 h-[70px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                accessibilityLayer={false}
                data={query.data.sparkline.map((value, index) => ({ index, value: Number(value) }))}
                margin={{ top: 6, right: 4, bottom: 6, left: 4 }}
              >
                {/*
                  Sem um YAxis explícito o Recharts ancora o domínio em zero, e
                  valores na casa dos 200 mil viram uma linha reta colada no
                  topo. O domínio precisa acompanhar os dados.
                */}
                <YAxis hide domain={["dataMin", "dataMax"]} />
                <Line
                  // Curva suave aqui, ao contrário do gráfico de performance:
                  // o sparkline resume a tendência, não mostra o ruído.
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-text)"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div data-sensitive className="mt-4">
            <AllocationBar allocation={query.data.allocation} />
          </div>

          <ul className="mt-5 flex flex-1 flex-col justify-between">
            {query.data.allocation.map((slice) => (
              <li key={slice.assetClass} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", ASSET_COLOR[slice.assetClass])}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate font-medium">{slice.label}</p>
                  <p data-sensitive className="text-12 text-text-muted">
                    {formatShare(slice.share)}
                  </p>
                </div>
                <p data-sensitive className="text-14 shrink-0">
                  {formatCurrency(slice.value)}
                </p>
              </li>
            ))}
          </ul>

          <a
            href="/carteira"
            className="text-13 bg-surface-sunken hover:text-text text-text-muted mt-5 flex h-11 items-center justify-center gap-2 rounded-full font-medium transition-colors"
          >
            Ver todos os ativos
            <ChevronRight size={16} strokeWidth={2} aria-hidden />
          </a>
        </>
      )}
    </Card>
  );
}
