"use client";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { Gauge } from "@/components/widgets/MarketSentiment/Gauge";
import { useMarketSentiment } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";

function SentimentSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <Skeleton className="h-12 w-28 rounded-2xl" />
      <Skeleton className="mt-8 h-40 w-full rounded-t-full" />
    </div>
  );
}

/**
 * Sentimento do mercado.
 *
 * Nao usa `Widget` porque o cabecalho aqui e diferente: o numero fica logo
 * abaixo do titulo, no canto superior esquerdo, e o arco ocupa o resto do card
 * sangrando ate as bordas.
 */
export function MarketSentiment({ className }: { className?: string }) {
  const query = useMarketSentiment();

  return (
    // `overflow-hidden` não é decorativo: é o que corta a ponta inferior
    // esquerda do arco, exatamente como no mockup.
    <Card className={cn("relative flex flex-col overflow-hidden", className)}>
      <h2 className="text-16 relative z-10 font-medium">Sentimento do mercado</h2>

      {query.isPending ? (
        <SentimentSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <p
            data-sensitive
            className="text-48 relative z-10 mt-3 flex items-start font-light"
            role="img"
            aria-label={`Sentimento do mercado: ${formatPercent(query.data.score)}. ${query.data.interpretation}`}
          >
            {query.data.score}
            {/* O "%" alinha ao topo do número, não ao baseline. */}
            <span className="text-22 mt-1 ml-0.5 font-light">%</span>
          </p>

          <Gauge value={query.data.score} className="absolute inset-x-0 bottom-0 w-full" />

          <p className="text-13 text-text-muted absolute bottom-[14%] left-1/2 z-10 w-[170px] -translate-x-1/2">
            {query.data.interpretation}
          </p>
        </>
      )}
    </Card>
  );
}
