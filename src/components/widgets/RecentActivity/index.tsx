"use client";

import { ArrowDownLeft, ArrowUpRight, Receipt } from "lucide-react";

import { AssetLogo } from "@/components/ui/AssetLogo";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useRecentActivity } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatPerShare } from "@/lib/format";

const OPERATION = {
  buy: { label: "Compra", icon: ArrowDownLeft, tone: "text-up bg-up/10" },
  sell: { label: "Venda", icon: ArrowUpRight, tone: "text-down bg-down/10" },
} as const;

/** `"2026-09-02"` -> `"02/09/2026"`. */
const brDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

function ActivitySkeleton() {
  return (
    <ul className="flex flex-1 flex-col gap-4 max-lg:justify-start lg:justify-between lg:gap-0">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="flex items-center gap-3">
          <Skeleton className="rounded-avatar size-[38px] shrink-0" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3 w-32 rounded-full" />
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3 w-20 rounded-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Últimas atividades: as operações mais recentes — compras e vendas, pela
 * data em que aconteceram. Comprou VGIR11, aparece aqui; desdobramentos e
 * oscilação de preço não são operação e ficam fora.
 *
 * O valor vai sem sinal e sem cor de lucro/prejuízo: é o tamanho da operação,
 * não um resultado. A direção é dita pelo selo de compra ou venda, com seta
 * e palavra — cor nunca sozinha.
 */
export function RecentActivity({ className }: { className?: string }) {
  const query = useRecentActivity(4);

  return (
    <Widget
      title="Últimas atividades"
      action={<WidgetLink href="/investimentos/historico">Ver todas</WidgetLink>}
      query={query}
      skeleton={<ActivitySkeleton />}
      className={className}
    >
      {(entries) =>
        entries.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nenhuma operação ainda"
            description="Suas compras e vendas aparecem aqui assim que forem lançadas."
          />
        ) : (
          /*
            Folga mínima de 10px entre linhas: o logo leva a etiqueta do ticker
            pendurada embaixo, e com as linhas encostadas ela cobria o logo
            seguinte. Quando o card não comporta as quatro (painel baixo, em
            tela pequena), a quarta sai em vez de espremer as outras: a lista
            é container de altura, e a consulta esconde a linha.
          */
          <ul className="flex flex-1 flex-col gap-4 max-lg:justify-start lg:justify-between lg:gap-2.5 lg:[container-type:size]">
            {entries.map((entry, index) => {
              const operation = OPERATION[entry.type];
              return (
                <li
                  key={entry.id}
                  className={cn(
                    "flex items-center gap-3",
                    index === 3 && "lg:[@container(max-height:186px)]:hidden",
                  )}
                >
                  <AssetLogo assetClass={entry.assetClass} symbol={entry.symbol} size="lg" />

                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="text-14 truncate font-medium">{entry.symbol}</span>
                      <span
                        className={cn(
                          "text-11 inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
                          operation.tone,
                        )}
                      >
                        <operation.icon size={11} strokeWidth={2.5} aria-hidden />
                        {operation.label}
                      </span>
                    </p>
                    <p data-sensitive className="text-13 text-text-muted truncate tabular-nums">
                      {formatQuantity(entry.quantity)} × {formatPerShare(entry.price)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end">
                    <span data-sensitive className="text-14 font-medium tabular-nums">
                      {formatCurrency(entry.amount)}
                    </span>
                    <time dateTime={entry.date} className="text-13 text-text-muted whitespace-nowrap tabular-nums">
                      {brDate(entry.date)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      }
    </Widget>
  );
}
