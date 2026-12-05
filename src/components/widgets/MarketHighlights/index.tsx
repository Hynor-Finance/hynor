"use client";

import { Skeleton } from "@/components/ui/Skeleton";
import { MarketIcon } from "@/components/widgets/MarketHighlights/MarketIcon";
import { Variation } from "@/components/ui/Variation";
import { Widget } from "@/components/ui/Widget";
import { useMarketHighlights } from "@/hooks/queries";
import { formatCurrency, formatPoints } from "@/lib/format";
import type { MarketHighlight } from "@/types/domain";

function formatValue(highlight: MarketHighlight): string {
  return highlight.unit === "points"
    ? formatPoints(highlight.value)
    : formatCurrency(highlight.value);
}

/**
 * Grade compartilhada pela lista e pelo esqueleto.
 *
 * Colunas de largura fixa para valor e variação, ambas **alinhadas à
 * esquerda**: é assim que no mockup os quatro valores começam no mesmo x e as
 * quatro setas se empilham, apesar de "126.102 pts" e "R$ 5,12" terem larguras
 * muito diferentes.
 */
const ROW =
  "border-border grid min-h-11 flex-1 grid-cols-[36px_minmax(0,1fr)_minmax(0,9.5rem)_5.5rem] items-center gap-x-3 border-t first:border-t-0";

function HighlightsSkeleton() {
  return (
    <ul className="flex flex-1 flex-col">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className={ROW}>
          <Skeleton className="rounded-avatar size-9" />
          <Skeleton className="h-3.5 w-20 rounded-full" />
          <Skeleton className="h-3.5 w-[92px] rounded-full" />
          <Skeleton className="h-3.5 w-[64px] rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Destaques do mercado.
 *
 * Colunas de largura fixa à direita — 110px para o valor, 84px para a variação —
 * para que as quatro linhas alinhem verticalmente mesmo com números de larguras
 * diferentes. Combinado com `tabular-nums`, é o que impede a coluna de dançar.
 */
export function MarketHighlights({ className }: { className?: string }) {
  const query = useMarketHighlights();

  return (
    <Widget
      title="Destaques do mercado"
      query={query}
      skeleton={<HighlightsSkeleton />}
      className={className}
    >
      {(highlights) =>
        highlights.length === 0 ? (
          <p className="text-13 text-text-muted flex flex-1 items-center">
            Cotações indisponíveis agora. As fontes gratuitas não responderam; tentamos de novo em um minuto.
          </p>
        ) : (
        <ul className="flex flex-1 flex-col">
          {highlights.map((highlight) => (
            // Divisor entre linhas, sem borda na primeira.
            <li key={highlight.id} className={ROW}>
              <MarketIcon id={highlight.id} />

              <span className="text-14 truncate font-medium">
                {highlight.symbol}
                <span className="sr-only"> — {highlight.name}</span>
              </span>

              {/* Índice de mercado é dado público: não leva `data-sensitive`. */}
              <span className="text-14 truncate tabular-nums">{formatValue(highlight)}</span>

              <Variation value={highlight.changePercent} size="md" />
            </li>
          ))}
        </ul>
        )
      }
    </Widget>
  );
}
