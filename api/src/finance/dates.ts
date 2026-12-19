/**
 * Calendar dates as `YYYY-MM-DD` strings. They compare correctly as strings,
 * and never shift a day crossing time zones the way `Date` objects do.
 */

export type Day = string;

const pad = (value: number) => String(value).padStart(2, "0");

export function makeDay(year: number, month: number, day: number): Day {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function parts(day: Day): { year: number; month: number; day: number } {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)), day: Number(day.slice(8, 10)) };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(day: Day, count: number): Day {
  const { year, month, day: d } = parts(day);
  const date = new Date(Date.UTC(year, month - 1, d + count));
  return makeDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Same day `count` months later, clamped to the month's last day (31/01 + 1 → 28/02). */
export function addMonths(day: Day, count: number, anchorDay?: number): Day {
  const { year, month, day: d } = parts(day);
  const index = year * 12 + (month - 1) + count;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return makeDay(y, m, Math.min(anchorDay ?? d, daysInMonth(y, m)));
}

export function monthStart(day: Day): Day {
  return `${day.slice(0, 7)}-01`;
}

export function monthEnd(day: Day): Day {
  const { year, month } = parts(day);
  return makeDay(year, month, daysInMonth(year, month));
}

/** Day `n` of the month of `day`, clamped (day 31 in February is the 28th or 29th). */
export function dayOfMonth(day: Day, n: number): Day {
  const { year, month } = parts(day);
  return makeDay(year, month, Math.min(n, daysInMonth(year, month)));
}

export function diffDays(from: Day, to: Day): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
}

export function monthsBetween(from: Day, to: Day): number {
  const a = parts(from);
  const b = parts(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}

/** Today in the install's time zone, never the UTC date. */
export function todayIn(timeZone: string, now = new Date()): Day {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { year, month, day } = parts(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}
