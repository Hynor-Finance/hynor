"use client";

import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { useDividends } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatPercent, formatRelativeDateTime } from "@/lib/format";
import type { DividendPayment } from "@/types/domain";

function SummarySkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <Skeleton className="h-9 w-3/4 rounded-2xl" />
      <Skeleton className="h-3 w-32 rounded-full" />
      <div className="flex flex-1 flex-col justify-center gap-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Data sem hora: `AAAA-MM-DD` ao meio-dia local não escorrega para o dia anterior. */
function shortDate(date: string) {
  return formatRelativeDateTime(`${date}T12:00:00`).split(",")[0];
}

/**
 * Resumo de proventos.
 *
 * O numero grande e o **total de doze meses**, nao o do mes: provento e
 * irregular por natureza — um mes sem pagamento nao significa carteira pior, e
 * a janela de um ano e a menor que nao engana.
 *
 * A media mensal existe para responder "com quanto posso contar por mes", e o
 * rendimento sobre o custo para comparar com renda fixa sem se enganar com a
 * valorizacao do preco.
 */
export function DividendsSummary({ className }: { className?: string }) {
  const query = useDividends();

  const proximo: DividendPayment | undefined = query.data?.payments
    .filter((payment) => payment.status === "announced")
    .at(-1);

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-4 font-medium">Proventos em 12 meses</h2>

      {query.isPending ? (
        <SummarySkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <p data-sensitive className="text-34 font-semibold">
              {formatCurrency(query.data.total)}
            </p>
            {/* Yield sobre o custo, não sobre o valor de mercado: mede o que se
                pagou, não o que o mercado decidiu hoje. */}
            <Pill className="text-up bg-up/10 mt-1 font-medium">
              <span data-sensitive>{formatPercent(query.data.yieldOnCost)}</span>
            </Pill>
          </div>
          <p className="text-12 text-text-muted mt-1">Rendimento sobre o custo da carteira</p>

          <dl className="mt-4 flex min-h-0 flex-1 flex-col justify-center gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Média mensal</dt>
              <dd data-sensitive className="text-14">
                {formatCurrency(query.data.average)}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Pagamentos no período</dt>
              <dd className="text-14">
                {query.data.payments.filter((payment) => payment.status === "paid").length}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Próximo crédito</dt>
              <dd className="text-14 text-right">
                {proximo ? (
                  <>
                    <span data-sensitive>{formatCurrency(proximo.total)}</span>
                    <span className="text-12 text-text-muted block">
                      {proximo.symbol} · {proximo.payDate ? shortDate(proximo.payDate) : "data a definir"}
                    </span>
                  </>
                ) : (
                  <span className="text-text-muted">nada anunciado</span>
                )}
              </dd>
            </div>
          </dl>

          {/* Uma linha só: com a nota em duas o conteúdo passava da altura do
              slot e vazava por baixo do card. O texto completo fica no title. */}
          <p
            className="text-12 text-text-muted mt-3 truncate"
            title={
              query.data.available
                ? "Valores líquidos do IR retido (15% no JCP). Fonte: B3; ações dos EUA pelo Yahoo, sem data de pagamento."
                : undefined
            }
          >
            {query.data.available
              ? "Líquido de IR (15% no JCP). Fonte: B3 e Yahoo."
              : "Cotações desligadas nesta instalação (MARKET_DATA=off): sem fonte de proventos."}
          </p>
        </>
      )}
    </Card>
  );
}
