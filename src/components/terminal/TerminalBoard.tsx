"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";

import { useDebounced } from "@/components/widgets/PositionsTable/TickerCombobox";
import { Card } from "@/components/ui/Card";
import {
  useSaveWatchlist,
  useTerminalRates,
  useTickerSearch,
  useWatchlist,
} from "@/hooks/queries";
import { cn } from "@/lib/cn";
import type { TerminalClass, TerminalUniverse } from "@/types/domain";

import { AssetPanel, AssetSummaryCard, PositionCard } from "./AssetCards";
import {
  EventsCard,
  MoversCard,
  ScreenerCard,
  SectorsCard,
  WatchlistCard,
} from "./MarketCards";
import {
  DEFAULT_SELECTION,
  formatQuote,
  MARKET_LABEL,
  sameAsset,
  TERMINAL_INDEXES,
  terminalClassOf,
  TerminalLogo,
  UNIVERSES,
  type Selection,
} from "./shared";

const CLASSES: TerminalClass[] = [
  "stocks",
  "reit",
  "etf",
  "bdr",
  "stocks-us",
  "reits-us",
  "crypto",
  "index",
];

/** Aba que combina com o ativo aberto. */
const UNIVERSE_OF: Record<TerminalClass, TerminalUniverse> = {
  stocks: "acoes",
  "stocks-us": "acoes",
  reit: "fiis",
  "reits-us": "fiis",
  etf: "etfs",
  crypto: "cripto",
  bdr: "bdrs",
  index: "indices",
};

const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

// ------------------------------------------------------------------ busca

function AssetSearch({
  onSelect,
}: {
  onSelect: (selection: Selection) => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = useDebounced(text.trim(), 250);
  const search = useTickerSearch(query);

  const folded = fold(text.trim());
  const indexes = folded
    ? TERMINAL_INDEXES.filter(
        (item) =>
          fold(item.symbol).includes(folded) ||
          fold(item.name).includes(folded),
      ).map((item) => ({
        symbol: item.symbol,
        name: item.name,
        assetClass: "index" as const,
      }))
    : [];
  const found = (search.data ?? []).flatMap((item) => {
    const assetClass = terminalClassOf(item.assetClass);
    return assetClass
      ? [{ symbol: item.symbol, name: item.name, assetClass }]
      : [];
  });
  const options = [...indexes, ...found].slice(0, 8);

  function choose(option: Selection) {
    onSelect({ symbol: option.symbol, assetClass: option.assetClass });
    setText("");
    setOpen(false);
  }

  return (
    <div className="relative min-w-0 flex-1 sm:max-w-[420px]">
      <Search
        className="text-text-muted pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
        aria-hidden
      />
      <input
        type="search"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-label="Buscar ativo"
        placeholder="Buscar ativo, índice, FII, ETF ou cripto"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((value) => Math.min(options.length - 1, value + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((value) => Math.max(0, value - 1));
          } else if (event.key === "Enter" && options[active]) {
            event.preventDefault();
            choose(options[active]!);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        className="border-border bg-surface-sunken text-14 placeholder:text-text-muted focus:border-focus h-11 w-full rounded-full border pr-4 pl-10 outline-none"
      />
      {open && text.trim().length >= 2 ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="bg-surface-dock border-border shadow-nav rounded-panel absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-y-auto border p-1.5"
        >
          {options.length === 0 ? (
            <li className="text-13 text-text-muted px-3 py-2">
              {search.isFetching ? "Buscando…" : "Nenhum ativo encontrado."}
            </li>
          ) : (
            options.map((option, index) => (
              <li
                key={`${option.assetClass}|${option.symbol}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "rounded-field flex cursor-pointer items-center gap-3 px-2.5 py-2",
                  index === active && "bg-surface-sunken",
                )}
              >
                <TerminalLogo selection={option} />
                <span className="min-w-0 flex-1">
                  <span className="text-14 block font-medium">
                    {option.symbol}
                  </span>
                  <span className="text-12 text-text-muted block truncate">
                    {option.name}
                  </span>
                </span>
                <span className="text-11 text-text-muted">
                  {MARKET_LABEL[option.assetClass]}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------ status/taxas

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

function MarketStatus({ crypto }: { crypto: boolean }) {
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

function RatesStrip() {
  const rates = useTerminalRates();
  if (!rates.data?.length) return null;
  return (
    <ul
      className="text-12 text-text-muted flex flex-wrap gap-x-5 gap-y-1 tabular-nums"
      aria-label="Taxas do Banco Central"
    >
      {rates.data.map((rate) => (
        <li key={rate.id}>
          {rate.label}{" "}
          <span className="text-text font-medium">
            {rate.unit === "R$"
              ? formatQuote(rate.value, "BRL")
              : `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate.value)}${rate.unit === "%" ? "%" : ` ${rate.unit}`}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- terminal

function readSelection(params: URLSearchParams): Selection {
  const symbol = params.get("ativo")?.trim().toUpperCase();
  const assetClass = params.get("classe") as TerminalClass | null;
  if (
    !symbol ||
    !assetClass ||
    !CLASSES.includes(assetClass) ||
    symbol.length > 20
  )
    return DEFAULT_SELECTION;
  return { symbol, assetClass };
}

export function TerminalBoard() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const selection = readSelection(params);
  const [universe, setUniverse] = useState<TerminalUniverse>(
    () => UNIVERSE_OF[selection.assetClass],
  );

  const watchlist = useWatchlist();
  const save = useSaveWatchlist();
  const items = watchlist.data?.items ?? [];
  const watched = items.some((item) => sameAsset(item, selection));

  function select(next: Selection) {
    // Ativo na URL: recarregar ou compartilhar o link abre o mesmo ativo.
    router.replace(
      `${pathname}?${new URLSearchParams({ ativo: next.symbol, classe: next.assetClass })}`,
      { scroll: false },
    );
  }

  function toggleWatch() {
    const next = watched
      ? items.filter((item) => !sameAsset(item, selection))
      : [...items, selection].slice(-20);
    save.mutate(next);
  }

  return (
    <div className="gap-gutter grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12">
      <Card className="flex flex-col gap-4 md:col-span-2 xl:col-span-12">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <AssetSearch onSelect={select} />
          <div
            role="tablist"
            aria-label="Classe de ativo"
            className="flex flex-wrap gap-1"
          >
            {UNIVERSES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={universe === option.value}
                onClick={() => setUniverse(option.value)}
                className={cn(
                  "text-13 h-9 rounded-full border px-3.5 font-medium transition-colors",
                  universe === option.value
                    ? "bg-text text-bg border-transparent"
                    : "border-border text-text-muted hover:text-text hover:border-focus",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="ml-auto">
            <MarketStatus crypto={universe === "cripto"} />
          </span>
        </div>
        <RatesStrip />
      </Card>

      <AssetPanel
        selection={selection}
        className="md:col-span-2 xl:col-span-8"
      />
      <AssetSummaryCard
        selection={selection}
        watched={watched}
        saving={save.isPending || watchlist.isPending}
        onToggleWatch={toggleWatch}
        className="md:col-span-2 xl:col-span-4"
      />

      <WatchlistCard
        watchlist={watchlist}
        current={selection}
        onSelect={select}
        onRemove={(item) =>
          save.mutate(items.filter((entry) => !sameAsset(entry, item)))
        }
        className="xl:col-span-3"
      />
      <MoversCard
        key={universe}
        universe={universe}
        current={selection}
        onSelect={select}
        className="xl:col-span-3"
      />
      <ScreenerCard
        universe={universe}
        current={selection}
        onSelect={select}
        className="md:col-span-2 xl:col-span-6"
      />

      <PositionCard selection={selection} className="xl:col-span-3" />
      <SectorsCard className="xl:col-span-5" />
      <EventsCard
        selection={selection}
        className="md:col-span-2 xl:col-span-4"
      />

      <p className="text-12 text-text-muted md:col-span-2 xl:col-span-12">
        Cotações da B3 e dos EUA via Yahoo Finance, com atraso de até 15 minutos
        · composição dos índices e proventos: B3 · cripto: Binance · taxas:
        Banco Central (SGS) · calendário: IBGE. Informação, não recomendação de
        investimento.
      </p>
    </div>
  );
}
