"use client";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { useHistory } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, toCents } from "@/lib/format";

function SummarySkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <Skeleton className="h-9 w-3/4 rounded-2xl" />
      <Skeleton className="h-3 w-32 rounded-full" />
      <div className="flex flex-1 flex-col justify-center gap-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Resumo do historico.
 *
 * O numero grande e o **aporte liquido** — compras menos vendas —, porque e a
 * resposta para "quanto do meu dinheiro entrou aqui". Nao e o mesmo que o
 * custo da carteira: vender e recomprar mexe no custo e nao no que se aportou.
 */
export function HistorySummaryCard({ className }: { className?: string }) {
  const query = useHistory();

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-4 font-medium">Aporte líquido</h2>

      {query.isPending ? (
        <SummarySkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <p data-sensitive className="text-34 font-semibold">
            {/* Centavos inteiros: subtrair reais em ponto flutuante é o defeito
                que a regra 9 existe para impedir. */}
            {formatCurrency((toCents(query.data.invested) - toCents(query.data.divested)) / 100)}
          </p>
          <p className="text-12 text-text-muted mt-1">
            {query.data.transactions.length} lançamentos registrados
          </p>

          <dl className="mt-6 flex flex-1 flex-col justify-center gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Comprado</dt>
              <dd data-sensitive className="text-14">
                {formatCurrency(query.data.invested)}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Vendido</dt>
              <dd data-sensitive className="text-14">
                {formatCurrency(query.data.divested)}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Taxas e custos</dt>
              <dd data-sensitive className="text-14">
                {formatCurrency(query.data.fees)}
              </dd>
            </div>
          </dl>
        </>
      )}
    </Card>
  );
}
