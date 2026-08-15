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
          {/*
            Sem `data-sensitive`: sentimento do mercado e dado publico, como
            os indices em Destaques do mercado — nao e patrimonio de ninguem.
            Marcar so o numero seria pior que nao marcar nada, porque o arco
            logo abaixo desenha o mesmo valor e nao borra junto.
          */}
          <p
            className="text-48 relative z-10 mt-3 flex items-start font-light"
            role="img"
            aria-label={`Sentimento do mercado: ${formatPercent(query.data.score)}. ${query.data.interpretation}`}
          >
            {query.data.score}
            {/* O "%" alinha ao topo do número, não ao baseline. */}
            <span className="text-22 mt-1 ml-0.5 font-light">%</span>
          </p>

          {/*
            O arco sangra ate as bordas so a partir de `lg`, onde o card tem os
            328px do mockup. Abaixo disso ele volta a 220px de largura e para
            de engolir o titulo e o numero — a linha do bento fica em torno de
            190px de altura, e um arco de 213 nao cabe ali de jeito nenhum.
          */}
          <Gauge
            value={query.data.score}
            className="absolute inset-x-0 bottom-0 mx-auto w-[220px] lg:w-full"
          />

          {/*
            A frase e absoluta sobre o arco so a partir de `lg`. Abaixo disso
            ela volta ao fluxo, logo depois do numero: escondê-la resolveria o
            espaco, mas ela e a leitura do valor — e o unico texto que diz o que
            68% significa.
          */}
          <p className="text-13 text-text-muted relative z-10 mt-2 max-w-[170px] lg:absolute lg:bottom-[14%] lg:left-1/2 lg:mt-0 lg:w-[170px] lg:max-w-none lg:-translate-x-1/2">
            {query.data.interpretation}
          </p>

          {/*
            Reserva a altura do arco reduzido (220 x 215/410 = 115px). Ele e
            absoluto, entao sem este espacador o card encolheria ate o texto e o
            arco vazaria por baixo.
          */}
          <div aria-hidden className="mt-auto h-[115px] lg:hidden" />
        </>
      )}
    </Card>
  );
}
