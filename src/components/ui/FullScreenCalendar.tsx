"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Month grid, read-only: the caller decides what goes in each day. Dates are
 * `YYYY-MM-DD` strings throughout, never `Date`, so the user's time zone can't
 * shift a day. On large screens each cell shows `renderDay`; below that the
 * cells shrink to the day number plus `renderMarks` (dots), and the caller
 * shows the selected day's details elsewhere.
 */

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function iso(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Every day shown for `month`: whole weeks, Sunday first. */
export function calendarDays(month: string): string[] {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const lead = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const total = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: total }, (_, i) => iso(year, m, i - lead + 1));
}

type FullScreenCalendarProps = {
  /** First day of the month shown, `YYYY-MM-01`. */
  month: string;
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  renderDay: (day: string) => React.ReactNode;
  renderMarks: (day: string) => React.ReactNode;
  /** Extra content on the header's right side (totals, legend). */
  aside?: React.ReactNode;
};

export function FullScreenCalendar({ month, today, selected, onSelect, onPrevious, onNext, onToday, renderDay, renderMarks, aside }: FullScreenCalendarProps) {
  const days = calendarDays(month);
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), monthIndex + 1, 0)).getUTCDate();
  const isCurrent = month.slice(0, 7) === today.slice(0, 7);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="border-border bg-surface-sunken hidden w-16 flex-col items-center rounded-[14px] border p-0.5 md:flex" aria-hidden>
            <span className="text-11 text-text-muted py-0.5 uppercase">{MONTHS_SHORT[Number(today.slice(5, 7)) - 1]}</span>
            <span className="border-border bg-surface text-18 flex w-full justify-center rounded-[12px] border py-0.5 font-semibold tabular-nums">{Number(today.slice(8, 10))}</span>
          </div>
          <div>
            <h2 className="text-18 font-medium first-letter:uppercase">
              {MONTHS[monthIndex]} de <span className="tabular-nums">{month.slice(0, 4)}</span>
            </h2>
            <p className="text-13 text-text-muted tabular-nums">
              1 a {lastDay} de {MONTHS[monthIndex]}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
          {aside}
          <div className="border-border bg-surface-sunken inline-flex items-center rounded-full border p-1">
            <button type="button" onClick={onPrevious} aria-label="Mês anterior" className="text-text-muted hover:text-text hover:bg-surface-dock press flex size-8 items-center justify-center rounded-full">
              <ChevronLeft size={16} aria-hidden />
            </button>
            <button
              type="button"
              onClick={onToday}
              disabled={isCurrent}
              className="text-13 hover:bg-surface-dock press h-8 rounded-full px-4 font-medium disabled:text-text-muted disabled:hover:bg-transparent"
            >
              Hoje
            </button>
            <button type="button" onClick={onNext} aria-label="Próximo mês" className="text-text-muted hover:text-text hover:bg-surface-dock press flex size-8 items-center justify-center rounded-full">
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <div className="border-border overflow-hidden rounded-[20px] border">
        <div className="border-border bg-surface-sunken text-12 text-text-muted grid grid-cols-7 border-b text-center font-medium">
          {WEEKDAYS.map((name) => (
            <div key={name} className="py-2">
              {name}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day, index) => {
            const inMonth = day.slice(0, 7) === month.slice(0, 7);
            const isToday = day === today;
            const isSelected = day === selected;
            return (
              <button
                key={day}
                type="button"
                onClick={() => onSelect(day)}
                aria-pressed={isSelected}
                aria-label={`${Number(day.slice(8, 10))} de ${MONTHS[Number(day.slice(5, 7)) - 1]}`}
                className={cn(
                  "border-border flex min-h-14 flex-col items-stretch gap-1 p-1.5 text-left transition-colors motion-reduce:transition-none lg:min-h-28 lg:p-2",
                  index % 7 !== 6 && "border-r",
                  index < days.length - 7 && "border-b",
                  inMonth ? "hover:bg-surface-sunken" : "bg-surface-sunken/60",
                  isSelected && "bg-surface-dock hover:bg-surface-dock",
                )}
              >
                <time
                  dateTime={day}
                  className={cn(
                    "text-12 flex size-6 shrink-0 items-center justify-center self-end rounded-full tabular-nums lg:self-start",
                    !inMonth && "text-text-faint",
                    isToday && "bg-up text-bg font-semibold",
                    isSelected && !isToday && "border-text border font-semibold",
                  )}
                >
                  {Number(day.slice(8, 10))}
                </time>
                {inMonth && (
                  <>
                    <div className="hidden min-w-0 flex-1 flex-col gap-1 lg:flex">{renderDay(day)}</div>
                    <div className="flex flex-wrap justify-end gap-0.5 lg:hidden">{renderMarks(day)}</div>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
