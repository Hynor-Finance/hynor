"use client";

import { useState } from "react";

import { Avatar } from "@/components/ui/Avatar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { Variation } from "@/components/ui/Variation";
import { Widget } from "@/components/ui/Widget";
import { useMarketMovers } from "@/hooks/queries";
import { formatCurrency } from "@/lib/format";
import type { MarketMovers as MarketMoversData } from "@/types/domain";

const SIDES = [
  { value: "gainers", label: "Altas" },
  { value: "losers", label: "Baixas" },
] as const;

type Side = (typeof SIDES)[number]["value"];

function MoversSkeleton() {
  return (
    <ul className="flex flex-1 flex-col justify-between">
      {[0, 1, 2, 3, 4].map((row) => (
        <li key={row} className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-20 rounded-full" />
            <Skeleton className="h-3 w-28 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-20 shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Maiores altas e baixas do dia.
 *
 * Um controle segmentado em vez de duas colunas lado a lado: em 3 decimos de
 * tela, duas listas de cinco linhas ficariam com o nome do ativo truncado em
 * quatro letras, e o nome e o que diz de quem se esta falando.
 *
 * Nada aqui leva `data-sensitive` — preco e variacao de mercado sao publicos,
 * como os indices em Destaques do mercado.
 */
export function MarketMovers({ className }: { className?: string }) {
  const query = useMarketMovers();
  const [side, setSide] = useState<Side>("gainers");

  return (
    <Widget<MarketMoversData>
      title="Altas e baixas"
      action={
        <SegmentedControl options={SIDES} value={side} onChange={setSide} label="Direção do dia" />
      }
      query={query}
      skeleton={<MoversSkeleton />}
      className={className}
    >
      {(movers) => (
        <ul className="flex flex-1 flex-col justify-between">
          {movers[side].map((mover) => (
            <li key={mover.symbol} className="flex items-center gap-3">
              <Avatar>{mover.avatar}</Avatar>

              <div className="min-w-0 flex-1">
                <p className="text-14 truncate font-medium">{mover.symbol}</p>
                <p className="text-13 text-text-muted truncate">{mover.name}</p>
              </div>

              <div className="flex shrink-0 flex-col items-end">
                <span className="text-14">{formatCurrency(mover.price)}</span>
                <Variation value={mover.changePercent} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
