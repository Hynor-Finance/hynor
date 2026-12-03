"use client";

import { Bar, BarChart, Cell, ResponsiveContainer } from "recharts";

import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useDividends } from "@/hooks/queries";
import { creditDate } from "@/lib/dividends";
import { cn } from "@/lib/cn";
import { formatCurrency, formatMonthAbbr, formatPercent } from "@/lib/format";
import type { DividendsReport } from "@/types/domain";

/** `"2026-08"` -> `Date` local do dia 1. Sem isto o fuso negativo volta um mês. */
function monthStart(month: string): Date {
  const [year, index] = month.split("-").map(Number);
  return new Date(year, index - 1, 1);
}

/** `"2026-08"` -> `"agosto de 2026"`, para o rótulo lido em voz alta. */
function monthLong(month: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    monthStart(month),
  );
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
 * continuidade que dividendo nao tem.
 *
 * **Cada mes e clicavel** quando `onSelectMonth` chega. O eixo X do Recharts
 * virou uma fileira de `<button>` de verdade: dentro do SVG o rotulo nao recebe
 * foco nem estado, e sem isso escolher um mes seria privilegio de quem usa
 * mouse. A barra tambem responde ao clique, para quem mira nela.
 */
export function DividendsChart({
  className,
  showTotals = true,
  selectedMonth = null,
  onSelectMonth,
}: {
  className?: string;
  /**
   * Cabeçalho com total, média e yield.
   *
   * Desligado na página de Proventos, onde o card de resumo ao lado já diz os
   * três números — repetir seria pedir para o olho comparar dois iguais.
   */
  showTotals?: boolean;
  /** `AAAA-MM` em foco, ou `null` para nenhum. */
  selectedMonth?: string | null;
  /** Ausente = gráfico só de leitura, como em Relatórios. */
  onSelectMonth?: (month: string | null) => void;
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

        /** Sem selecao, o mes corrente fica aceso: e o "onde estamos". */
        const highlighted = selectedMonth
          ? data.findIndex((entry) => entry.month === selectedMonth)
          : last;

        const focused = data[highlighted] ?? data[last];
        /** Quantos creditos formam a barra em foco — a barra sozinha nao diz. */
        const credits = report.payments.filter(
          (payment) => payment.status === "paid" && creditDate(payment).startsWith(focused.month),
        ).length;

        const select = (month: string) => onSelectMonth?.(month === selectedMonth ? null : month);

        return (
          <div className="flex flex-1 flex-col">
            {/*
              O cabeçalho descreve **a barra em foco**, que é sempre uma só: a
              do mês escolhido ou, sem escolha, a do mês corrente. Assim o
              número aparece na hora do clique sem mudar a altura do card —
              renderizar só quando há seleção empurraria o gráfico para baixo.
            */}
            {onSelectMonth && (
              <div>
                <p data-sensitive className="text-22 font-semibold">
                  {formatCurrency(focused.value)}
                </p>
                <p className="text-12 text-text-muted mt-0.5">
                  {monthLong(focused.month)} · {credits}{" "}
                  {credits === 1 ? "crédito" : "créditos"}
                </p>
              </div>
            )}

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

            <div
              data-sensitive
              className={cn("min-h-0 flex-1", (showTotals || onSelectMonth) && "mt-5")}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data}
                  margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
                  /*
                    A camada de acessibilidade do Recharts poe `tabindex` no
                    `<svg>` — e o navegador desenha o contorno de foco dele em
                    azul ao clicar, por cima do card. Aqui ela e redundante: a
                    fileira de botoes de mes ja da o caminho de teclado, com
                    estado e rotulo proprios. `title` e `desc` continuam,
                    porque o nome acessivel do grafico segue sendo util.
                  */
                  accessibilityLayer={false}
                >
                  {/* `title` e `desc` porque o Recharts deixa o `<svg>` focável
                      e emite um `<title>` vazio — ver Etapa 9. */}
                  <title>Proventos recebidos nos últimos doze meses</title>
                  <desc>
                    {`De ${formatCurrency(data[0]?.value ?? 0)} em ${data[0]?.label} a ${formatCurrency(
                      data[last]?.value ?? 0,
                    )} em ${data[last]?.label}.`}
                  </desc>

                  <Bar
                    dataKey="value"
                    radius={[6, 6, 2, 2]}
                    isAnimationActive={false}
                    onClick={(_entry, index) => {
                      if (onSelectMonth) select(data[index].month);
                    }}
                    className={onSelectMonth ? "cursor-pointer" : undefined}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.month}
                        fill="var(--color-up)"
                        fillOpacity={index === highlighted ? 1 : 0.35}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/*
              Doze colunas iguais, a mesma divisão que o Recharts faz do plot:
              é o que mantém cada rótulo debaixo da própria barra.
            */}
            <div className="mt-3 grid grid-cols-12 gap-1">
              {data.map((entry, index) =>
                onSelectMonth ? (
                  <button
                    key={entry.month}
                    type="button"
                    aria-pressed={entry.month === selectedMonth}
                    aria-label={`${monthLong(entry.month)}, ${formatCurrency(entry.value)}`}
                    onClick={() => select(entry.month)}
                    className={cn(
                      "text-11 rounded-full py-1 transition-colors",
                      index === highlighted
                        ? "text-text bg-surface-sunken"
                        : "text-text-faint hover:text-text-muted",
                    )}
                  >
                    {entry.label}
                  </button>
                ) : (
                  <span
                    key={entry.month}
                    className={cn(
                      "text-11 py-1 text-center",
                      index === highlighted ? "text-text-muted" : "text-text-faint",
                    )}
                  >
                    {entry.label}
                  </span>
                ),
              )}
            </div>
          </div>
        );
      }}
    </Widget>
  );
}
