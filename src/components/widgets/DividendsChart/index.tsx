"use client";

import { Bar, BarChart, Cell, ResponsiveContainer, XAxis } from "recharts";

import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { Widget } from "@/components/ui/Widget";
import { useDividends } from "@/hooks/queries";
import { formatCurrency, formatMonthAbbr, formatPercent } from "@/lib/format";
import type { DividendsReport } from "@/types/domain";

/** `"2026-08"` -> `Date` local do dia 1. Sem isto o fuso negativo volta um mês. */
function monthStart(month: string): Date {
  const [year, index] = month.split("-").map(Number);
  return new Date(year, index - 1, 1);
}

function DividendsSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Skeleton className="h-9 w-40 rounded-2xl" />
      {/*
        `items-end` com altura por barra: o esqueleto imita a silhueta do
        gráfico, não um retângulo cinza. `Skeleton` não aceita `style`, então a
        altura vai no contêiner de cada barra.
      */}
      <div className="flex flex-1 items-end gap-2">
        {[40, 62, 35, 78, 48, 68, 92, 52, 60, 84, 56, 100].map((height, index) => (
          <div key={index} className="flex-1" style={{ height: `${height}%` }}>
            <Skeleton className="size-full rounded-t-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Proventos dos ultimos doze meses.
 *
 * Barras, nao linha: cada mes e um evento fechado, e a linha sugeriria uma
 * continuidade que dividendo nao tem. **O mes corrente e destacado** — os
 * outros ficam num verde recuado, para o olho achar "onde estamos" sem legenda.
 */
export function DividendsChart({
  className,
  showTotals = true,
}: {
  className?: string;
  /**
   * Cabeçalho com total, média e yield.
   *
   * Desligado na página de Proventos, onde o card de resumo ao lado já diz os
   * três números — repetir seria pedir para o olho comparar dois iguais.
   */
  showTotals?: boolean;
}) {
  const query = useDividends();

  return (
    <Widget<DividendsReport>
      title="Proventos recebidos"
      query={query}
      skeleton={<DividendsSkeleton />}
      className={className}
    >
      {(report) => {
        const data = report.months.map((month) => ({
          month: month.month,
          label: formatMonthAbbr(monthStart(month.month)),
          value: Number(month.value),
        }));
        const last = data.length - 1;

        return (
          <div className="flex flex-1 flex-col">
            {showTotals && (
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                <p data-sensitive className="text-34 font-semibold">
                  {formatCurrency(report.total)}
                </p>
                <p className="text-13 text-text-muted">
                  <span data-sensitive>{formatCurrency(report.average)}</span> por mês ·{" "}
                  <span data-sensitive>{formatPercent(report.yieldOnCost)}</span> sobre o custo
                </p>
              </div>
            )}

            <div data-sensitive className={cn("min-h-0 flex-1", showTotals && "mt-6")}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  {/* `title` e `desc` porque o Recharts deixa o `<svg>` focável
                      e emite um `<title>` vazio — ver Etapa 9. */}
                  <title>Proventos recebidos nos últimos doze meses</title>
                  <desc>
                    {`De ${formatCurrency(data[0]?.value ?? 0)} em ${data[0]?.label} a ${formatCurrency(
                      data[last]?.value ?? 0,
                    )} em ${data[last]?.label}.`}
                  </desc>

                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    tick={{ fill: "var(--color-text-faint)", fontSize: 11 }}
                  />

                  <Bar dataKey="value" radius={[6, 6, 2, 2]} isAnimationActive={false}>
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.month}
                        fill={index === last ? "var(--color-up)" : "var(--color-up)"}
                        fillOpacity={index === last ? 1 : 0.35}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      }}
    </Widget>
  );
}
