/**
 * Coverage: up to which day a subject (an account, a card, a portfolio) is
 * backed by sources, and what is missing. Pure, for the tests.
 *
 * "Conferido até o dia 15" means a chain of source periods with no hole from
 * `from` to the 15th. Missing data is never treated as zero: the days after
 * `coveredUntil` are a gap, not a quiet period.
 */

export type Day = string; // YYYY-MM-DD
export type Period = { start: Day; end: Day };

const DAY_MS = 86_400_000;

function toTime(day: Day): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function toDay(time: number): Day {
  return new Date(time).toISOString().slice(0, 10);
}

export function addDays(day: Day, days: number): Day {
  return toDay(toTime(day) + days * DAY_MS);
}

/** Overlapping or touching periods (one ends the day before the next starts) merged. */
export function mergePeriods(periods: readonly Period[]): Period[] {
  const sorted = periods.filter((p) => p.start <= p.end).toSorted((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const merged: Period[] = [];
  for (const period of sorted) {
    const last = merged.at(-1);
    if (last && period.start <= addDays(last.end, 1)) {
      if (period.end > last.end) last.end = period.end;
    } else {
      merged.push({ ...period });
    }
  }
  return merged;
}

export type Coverage = {
  /** Last day of the unbroken chain that starts at `from`; null when `from` itself is not covered. */
  coveredUntil: Day | null;
  /** Holes between `from` and `to`, including the tail after the last source. */
  gaps: Period[];
  /** Every day from `from` to `to` is covered. */
  complete: boolean;
};

export function coverageOf(periods: readonly Period[], from: Day, to: Day): Coverage {
  const merged = mergePeriods(periods)
    .filter((p) => p.end >= from && p.start <= to)
    .map((p) => ({ start: p.start < from ? from : p.start, end: p.end > to ? to : p.end }));

  const first = merged[0];
  const coveredUntil = first && first.start === from ? first.end : null;

  const gaps: Period[] = [];
  let cursor = from;
  for (const period of merged) {
    if (period.start > cursor) gaps.push({ start: cursor, end: addDays(period.start, -1) });
    cursor = addDays(period.end, 1);
  }
  if (cursor <= to) gaps.push({ start: cursor, end: to });

  return { coveredUntil, gaps, complete: gaps.length === 0 };
}

/** "2026-12" → first and last day of that month. */
export function monthBounds(period: string): Period {
  const [year, month] = period.split("-").map(Number) as [number, number];
  const start = `${period}-01`;
  const end = toDay(Date.UTC(year, month, 0));
  return { start, end };
}
