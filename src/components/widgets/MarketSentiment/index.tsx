"use client";

import { Info, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import type { MarketSentiment as Sentiment } from "@/types/domain";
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
/** `"2026-12-04"` -> `"04/12/2026"`. */
const brDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/**
 * Como o número foi formado: as seis leituras, cada uma na mesma escala de 0
 * a 100. `<dialog>` e não popover: o card corta o que sai dele (o arco sangra
 * pelas bordas com `overflow-hidden`).
 */
function ReadingsDialog({ open, onClose, sentiment }: { open: boolean; onClose: () => void; sentiment: Sentiment }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="sentiment-readings-title"
      className="bg-surface border-border text-text rounded-card m-auto w-[min(520px,92vw)] border p-0 backdrop:bg-overlay backdrop:backdrop-blur-sm"
    >
      <div className="border-border flex items-start justify-between gap-4 border-b px-6 py-4">
        <div>
          <h2 id="sentiment-readings-title" className="text-16 font-medium">
            Índice Hynor de sentimento
          </h2>
          <p className="text-13 text-text-muted mt-0.5">
            Média de seis leituras do mercado, de 0 (medo) a 100 (euforia)
            {sentiment.date ? `, com o fechamento de ${brDate(sentiment.date)}` : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="text-text-muted hover:text-text grid size-9 shrink-0 place-items-center rounded-full transition-colors"
        >
          <X size={18} strokeWidth={2} aria-hidden />
        </button>
      </div>

      <ul className="flex flex-col gap-4 px-6 py-5">
        {sentiment.readings.map((reading) => (
          <li key={reading.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-14 font-medium">{reading.label}</span>
              <span className="text-14 tabular-nums">{reading.score}</span>
            </div>
            <div className="bg-surface-sunken mt-2 h-1.5 overflow-hidden rounded-full" aria-hidden>
              <div className="bg-gradient-brand h-full rounded-full" style={{ width: `${reading.score}%` }} />
            </div>
            <p className="text-12 text-text-muted mt-1.5 tabular-nums">{reading.detail}</p>
          </li>
        ))}
      </ul>

      <p className="text-12 text-text-muted border-border border-t px-6 py-4">
        Fontes públicas e gratuitas (Yahoo Finance), atualizadas a cada poucos minutos. É uma leitura do
        humor do mercado, não uma recomendação.
      </p>
    </dialog>
  );
}

export function MarketSentiment({ className }: { className?: string }) {
  const query = useMarketSentiment();
  const [details, setDetails] = useState(false);

  return (
    // `overflow-hidden` não é decorativo: é o que corta a ponta inferior
    // esquerda do arco, exatamente como no mockup.
    /*
      No desktop o card e um container de tamanho: o arco mede a propria
      largura pela altura disponivel (`cqh`), e nao so pela largura. Num card
      largo e baixo, um arco de largura total subia por cima do titulo.
      `--gauge-w`: a largura do card, ou a que cabe na altura abaixo do titulo
      e do numero (64px acima do conteudo, 410 x 215 do viewBox) — a menor.
    */
    <Card
      className={cn(
        "relative flex flex-col overflow-hidden",
        "lg:[container-type:size] lg:[--gauge-w:min(calc(100cqw+2*var(--spacing-card)),calc((100cqh-64px)*1.907))]",
        className,
      )}
    >
      <div className="relative z-10 flex items-center justify-between gap-3">
        <h2 className="text-16 font-medium">Sentimento do mercado</h2>
        {query.data && (
          <button
            type="button"
            onClick={() => setDetails(true)}
            aria-label="Como o sentimento é calculado"
            className="text-text-muted hover:text-text shrink-0 transition-colors"
          >
            <Info size={18} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>

      {query.isPending ? (
        <SentimentSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data === null ? (
        <p className="text-13 text-text-muted mt-3">
          Sem leitura agora: as fontes de cotação não responderam. Tentamos de novo em alguns minutos.
        </p>
      ) : (
        <>
          {/*
            Sem `data-sensitive`: sentimento do mercado e dado publico, como
            os indices em Destaques do mercado — nao e patrimonio de ninguem.
            Marcar so o numero seria pior que nao marcar nada, porque o arco
            logo abaixo desenha o mesmo valor e nao borra junto.
          */}
          <p
            data-no-overlap
            className="text-48 relative z-10 mt-3 flex items-start font-light"
            role="img"
            aria-label={`Sentimento do mercado: ${formatPercent(query.data.score)}, ${query.data.label}. ${query.data.interpretation}`}
          >
            {query.data.score}
            {/* O "%" alinha ao topo do número, não ao baseline. */}
            <span className="text-22 mt-1 ml-0.5 font-light">%</span>
            <span className="text-12 text-text-muted bg-surface-sunken border-border mt-2 ml-3 rounded-full border px-2.5 py-1 font-medium tracking-normal">
              {query.data.label}
            </span>
          </p>

          {/*
            O arco sangra ate as bordas so a partir de `lg`, onde o card tem os
            328px do mockup. Abaixo disso ele volta a 220px de largura e para
            de engolir o titulo e o numero — a linha do bento fica em torno de
            190px de altura, e um arco de 213 nao cabe ali de jeito nenhum.
          */}
          {/*
            `data-min-width`: abaixo de 250px o arco nao comporta a frase no
            vao dele. O painel le o atributo e nao deixa o card encolher ate
            ali (ver `fit-check.ts`).
          */}
          <div data-min-width="250" className="absolute inset-x-0 bottom-0 mx-auto w-[220px] lg:w-[var(--gauge-w)]">
            <Gauge value={query.data.score} className="block w-full" />
          </div>

          {/*
            A frase e absoluta sobre o arco so a partir de `lg`. Abaixo disso
            ela volta ao fluxo, logo depois do numero: escondê-la resolveria o
            espaco, mas ela e a leitura do valor — e o unico texto que diz o que
            68% significa.
          */}
          <p data-no-overlap className="text-13 text-text-muted relative z-10 mt-2 max-w-[170px] lg:absolute lg:bottom-[calc(var(--gauge-w)*0.112)] lg:left-1/2 lg:mt-0 lg:w-[170px] lg:max-w-none lg:-translate-x-1/2">
            {query.data.interpretation}
          </p>

          {/*
            Reserva a altura do arco reduzido (220 x 215/410 = 115px). Ele e
            absoluto, entao sem este espacador o card encolheria ate o texto e o
            arco vazaria por baixo.
          */}
          <div aria-hidden className="mt-auto h-[115px] lg:hidden" />

          <ReadingsDialog open={details} onClose={() => setDetails(false)} sentiment={query.data} />
        </>
      )}
    </Card>
  );
}
