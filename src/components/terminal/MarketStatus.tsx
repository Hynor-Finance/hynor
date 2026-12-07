"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";

/** Pregão regular da B3: dias úteis, 10h às 17h de Brasília. Feriado não entra na conta. */
const subscribeClock = (notify: () => void) => {
  const timer = setInterval(notify, 15_000);
  return () => clearInterval(timer);
};
/** Minuto atual; `null` no servidor, para o HTML não trazer a hora de quando foi gerado. */
const minuteNow = () => Math.floor(Date.now() / 60_000);

function useMarketClock() {
  const minute = useSyncExternalStore(subscribeClock, minuteNow, () => null);
  if (minute === null) return null;
  const now = new Date(minute * 60_000);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const weekday = parts.weekday !== "Sat" && parts.weekday !== "Sun";
  return {
    open: weekday && minutes >= 600 && minutes < 1020,
    time: `${parts.hour}:${parts.minute}`,
  };
}

export function MarketStatus({ crypto }: { crypto: boolean }) {
  const clock = useMarketClock();
  if (!clock) return <span className="text-13 text-text-muted"> </span>;
  const open = crypto || clock.open;
  return (
    <span className="text-13 text-text-muted inline-flex items-center gap-2 whitespace-nowrap tabular-nums">
      <span
        className={cn("size-2 rounded-full", open ? "bg-up" : "bg-text-faint")}
        aria-hidden
      />
      {crypto ? "Cripto 24 h" : open ? "Mercado aberto" : "Mercado fechado"} ·{" "}
      {clock.time}
    </span>
  );
}
