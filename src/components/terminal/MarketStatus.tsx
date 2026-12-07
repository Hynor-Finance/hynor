"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";
import type { TerminalUniverse } from "@/types/domain";

/**
 * Pregão regular: B3 das 10h às 17h de Brasília, bolsas americanas (NYSE e
 * Nasdaq) das 9h30 às 16h de Nova York, dias úteis. Feriado não entra na conta.
 * A hora mostrada é sempre a de Brasília.
 */
export type Market = "b3" | "us" | "crypto";

export const marketOf = (universe: TerminalUniverse): Market =>
  universe === "cripto" ? "crypto" : universe === "stocks" || universe === "reits" ? "us" : "b3";

const SESSION: Record<Exclude<Market, "crypto">, { zone: string; open: number; close: number }> = {
  b3: { zone: "America/Sao_Paulo", open: 600, close: 1020 },
  us: { zone: "America/New_York", open: 570, close: 960 },
};

const subscribeClock = (notify: () => void) => {
  const timer = setInterval(notify, 15_000);
  return () => clearInterval(timer);
};
/** Minuto atual; `null` no servidor, para o HTML não trazer a hora de quando foi gerado. */
const minuteNow = () => Math.floor(Date.now() / 60_000);

function clockIn(zone: string, now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: parts.weekday !== "Sat" && parts.weekday !== "Sun",
    time: `${parts.hour}:${parts.minute}`,
  };
}

const LABEL: Record<Market, [open: string, closed: string]> = {
  b3: ["Mercado aberto", "Mercado fechado"],
  us: ["Bolsa americana aberta", "Bolsa americana fechada"],
  crypto: ["Cripto 24 h", "Cripto 24 h"],
};

export function MarketStatus({ market }: { market: Market }) {
  const minute = useSyncExternalStore(subscribeClock, minuteNow, () => null);
  if (minute === null) return <span className="text-13 text-text-muted"> </span>;
  const now = new Date(minute * 60_000);
  const brasilia = clockIn("America/Sao_Paulo", now);
  let open = true;
  if (market !== "crypto") {
    const session = SESSION[market];
    const local = clockIn(session.zone, now);
    open = local.weekday && local.minutes >= session.open && local.minutes < session.close;
  }
  return (
    <span className="text-13 text-text-muted inline-flex items-center gap-2 whitespace-nowrap tabular-nums">
      <span
        className={cn("size-2 rounded-full", open ? "bg-up" : "bg-text-faint")}
        aria-hidden
      />
      {LABEL[market][open ? 0 : 1]} · {brasilia.time}
    </span>
  );
}
