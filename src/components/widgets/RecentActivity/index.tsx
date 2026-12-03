"use client";

import { AssetLogo } from "@/components/ui/AssetLogo";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { SignedCurrency } from "@/components/ui/Variation";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useRecentActivity } from "@/hooks/queries";
import { formatRelativeDateTime } from "@/lib/format";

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
 * Últimas atividades.
 *
 * Sem divisores entre linhas, diferente dos destaques do mercado — o
 * espacamento sozinho separa, e a lista fica mais leve.
 *
 * O timestamp e convertido de UTC para o fuso do usuario **aqui**, na
 * apresentacao. O armazenamento continua em UTC.
 */
export function RecentActivity({ className }: { className?: string }) {
  const query = useRecentActivity(4);

  return (
    <Widget
      title="Últimas atividades"
      action={<WidgetLink href="/historico">Ver todas</WidgetLink>}
      query={query}
      skeleton={<ActivitySkeleton />}
      className={className}
    >
      {(entries) => (
        /*
          `justify-between` so a partir de `lg`. Abaixo disso a altura do card
          e ditada pelo vizinho da linha, nao pelos 302px do mockup, e as
          quatro linhas se espalham ate parecer erro de renderizacao — 60px de
          respiro entre uma transacao e outra nao lem como lista.
        */
        <ul className="flex flex-1 flex-col gap-4 max-lg:justify-start lg:justify-between lg:gap-0">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3">
              {entry.assetClass ? (
                <AssetLogo assetClass={entry.assetClass} symbol={entry.symbol} size="lg" />
              ) : (
                <Avatar shape="square">{entry.avatar}</Avatar>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-14 truncate font-medium">{entry.symbol}</p>
                <p className="text-13 text-text-muted truncate">{entry.description}</p>
              </div>

              <div className="flex shrink-0 flex-col items-end">
                <SignedCurrency value={entry.amount} />
                <time
                  dateTime={entry.occurredAt}
                  className="text-13 text-text-faint whitespace-nowrap"
                >
                  {formatRelativeDateTime(entry.occurredAt)}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
