"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";

import { ASSET_COLOR, AllocationBar } from "@/components/ui/Allocation";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { AddEntryModal } from "@/components/widgets/PositionsTable/AddEntryModal";
import { Variation } from "@/components/ui/Variation";
import { usePortfolio } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatShare } from "@/lib/format";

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

export function PortfolioCard({ className }: { className?: string }) {
  const query = usePortfolio();
  const [adding, setAdding] = useState(false);

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Meu portfólio</h2>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="text-13 border-border bg-surface-sunken hover:border-focus press flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium"
        >
          {/* Aqui o "+" vem antes do texto, ao contrário de "Adicionar widget". */}
          <Plus size={16} strokeWidth={2} aria-hidden />
          Aportar
        </button>
        <AddEntryModal open={adding} onClose={() => setAdding(false)} />
      </div>

      {query.isPending ? (
        <PortfolioSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <p data-sensitive className="text-34 min-w-0 font-semibold tabular-nums">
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
          {/*
            O sparkline absorve a sobra de altura do card (com piso de 56px), e
            a legenda fica com o espaço natural dela. Antes a legenda tinha
            `justify-between`: com duas classes, uma ia para o topo e a outra
            para o pé, com um buraco no meio.
          */}
          <div data-sensitive aria-hidden className="mt-3 min-h-14 w-full flex-1">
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

          <ul className="mt-5 flex max-h-[45%] shrink-0 flex-col gap-3 overflow-y-auto">
            {query.data.allocation.map((slice) => (
              <li key={slice.assetClass} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", ASSET_COLOR[slice.assetClass])}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate font-medium">{slice.label}</p>
                  <p data-sensitive className="text-12 text-text-muted tabular-nums">
                    {formatShare(slice.share)}
                  </p>
                </div>
                <p data-sensitive className="text-14 shrink-0 tabular-nums">
                  {formatCurrency(slice.value)}
                </p>
              </li>
            ))}
          </ul>

          <Link
            href="/investimentos/carteira"
            className="text-13 bg-surface-sunken hover:text-text text-text-muted press group/all mt-5 flex h-11 shrink-0 items-center justify-center gap-2 rounded-full font-medium"
          >
            Ver todos os ativos
            <ChevronRight
              size={16}
              strokeWidth={2}
              aria-hidden
              className="transition-transform duration-[var(--duration-hover)] group-hover/all:translate-x-0.5"
            />
          </Link>
        </>
      )}
    </Card>
  );
}
