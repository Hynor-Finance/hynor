"use client";

import { CalendarDays } from "lucide-react";
import { Fragment, useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useTerminalCalendar } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import type { EconomicEvent } from "@/types/domain";

import { MiniTabs } from "./shared";

type Region = "all" | "BR" | "US";
type Level = "all" | "high";

const IMPORTANCE_WORD = { 1: "baixa", 2: "média", 3: "alta" } as const;

const percent = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function figure(value: number | null) {
  return value === null ? "—" : `${percent.format(value).replace("-", "−")}%`;
}

const todayIso = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );

/** `"2026-12-09"` → `"Hoje · qua, 9 dez"` / `"Amanhã · …"` / `"sex, 11 dez"`. */
function dayLabel(date: string, today: string) {
  const at = new Date(`${date}T12:00:00Z`);
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
    .format(at)
    .replace(/\./g, "")
    .replace(" de ", " ");
  const days = Math.round(
    (at.getTime() - Date.parse(`${today}T12:00:00Z`)) / 86_400_000,
  );
  return days === 0 ? `Hoje · ${text}` : days === 1 ? `Amanhã · ${text}` : text;
}

/** Três barras: quantas acesas é a importância — forma, não só cor. */
function Importance({ level }: { level: EconomicEvent["importance"] }) {
  return (
    <span
      className="inline-flex items-end gap-0.5"
      title={`Importância ${IMPORTANCE_WORD[level]}`}
    >
      <span className="sr-only">Importância {IMPORTANCE_WORD[level]}</span>
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          aria-hidden
          className={cn(
            "w-1 rounded-full",
            bar <= level ? (level === 3 ? "bg-down" : "bg-text") : "bg-text/15",
          )}
          style={{ height: `${4 + bar * 3}px` }}
        />
      ))}
    </span>
  );
}

export function EconomicCalendar({ className }: { className?: string }) {
  const query = useTerminalCalendar();
  const [region, setRegion] = useState<Region>("all");
  const [level, setLevel] = useState<Level>("all");
  const today = todayIso();

  const events = (query.data ?? []).filter(
    (event) =>
      (region === "all" || event.country === region) &&
      (level === "all" || event.importance === 3),
  );
  const days = [...new Set(events.map((event) => event.date))];

  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-16 font-medium">Calendário econômico</h2>
        <div className="flex flex-wrap gap-2">
          <MiniTabs
            label="País"
            options={[
              { value: "all", label: "Todos" },
              { value: "BR", label: "Brasil" },
              { value: "US", label: "EUA" },
            ]}
            value={region}
            onChange={setRegion}
          />
          <MiniTabs
            label="Importância"
            options={[
              { value: "all", label: "Todas" },
              { value: "high", label: "Alta" },
            ]}
            value={level}
            onChange={setLevel}
          />
        </div>
      </div>

      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando calendário"
          className="space-y-3"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-8 rounded-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nada no período"
          description="Sem divulgações nos próximos 45 dias com este filtro."
        />
      ) : (
        // No desktop a tabela ocupa a altura que a linha do grid der (a coluna
        // vizinha decide) e rola por dentro: sem branco embaixo, sem esticar a página.
        <div className="relative -mx-2 max-h-[440px] min-h-[320px] overflow-auto xl:max-h-none xl:flex-1 xl:overflow-hidden">
          <div className="xl:absolute xl:inset-0 xl:overflow-auto">
            <table className="text-13 w-full min-w-[560px] tabular-nums">
              <thead className="bg-surface sticky top-0 z-10">
                <tr className="text-12 text-text-muted [&>th]:px-2 [&>th]:pb-2 [&>th]:font-medium">
                  <th className="w-14 text-left">Hora</th>
                  <th className="w-12 text-left">País</th>
                  <th className="text-left">Evento</th>
                  <th className="w-12 text-center">Imp.</th>
                  <th className="w-20 text-right">Anterior</th>
                  <th
                    className="w-20 text-right"
                    title="Mediana do boletim Focus do Banco Central"
                  >
                    Projeção
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => (
                  <Fragment key={day}>
                    <tr>
                      <th
                        colSpan={6}
                        scope="colgroup"
                        className="text-12 text-text-muted bg-surface-sunken rounded-field px-2 py-1.5 text-left font-medium capitalize"
                      >
                        {dayLabel(day, today)}
                      </th>
                    </tr>
                    {events
                      .filter((event) => event.date === day)
                      .map((event) => (
                        <tr
                          key={`${event.date}|${event.title}|${event.time}`}
                          className="border-border border-b last:border-b-0 [&>td]:px-2 [&>td]:py-2.5"
                        >
                          <td className="text-text-muted">
                            {event.time ?? "Noite"}
                          </td>
                          <td>
                            <span className="border-border text-11 rounded-full border px-1.5 py-0.5 font-medium">
                              {event.country === "BR" ? "BR" : "EUA"}
                            </span>
                          </td>
                          <td className="min-w-0">
                            <span className="text-14 block font-medium">
                              {event.title}
                            </span>
                            <span className="text-12 text-text-muted block truncate">
                              {event.detail}
                            </span>
                          </td>
                          <td className="text-center">
                            <Importance level={event.importance} />
                          </td>
                          <td className="text-right">
                            {figure(event.previous)}
                          </td>
                          <td className="text-right font-medium">
                            {figure(event.forecast)}
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
