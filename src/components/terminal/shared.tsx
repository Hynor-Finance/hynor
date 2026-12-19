"use client";

import { LineChart } from "lucide-react";

import { AssetLogo } from "@/components/ui/AssetLogo";
import { useSaveWatchlist, useWatchlist } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import type {
  AssetClass,
  MoverList,
  TerminalClass,
  TerminalUniverse,
} from "@/types/domain";

const LOCALE = "pt-BR";
const MINUS = "−";
const minus = (text: string) => text.replace(/-/g, MINUS);

/** Ativo aberto no terminal. */
export type Selection = { symbol: string; assetClass: TerminalClass };

export const DEFAULT_SELECTION: Selection = {
  symbol: "PETR4",
  assetClass: "stocks",
};

export const UNIVERSES: { value: TerminalUniverse; label: string }[] = [
  { value: "acoes", label: "Ações" },
  { value: "fiis", label: "FIIs" },
  { value: "etfs", label: "ETFs" },
  { value: "cripto", label: "Cripto" },
  { value: "bdrs", label: "BDRs" },
  { value: "stocks", label: "Stocks" },
  { value: "reits", label: "REITs" },
  { value: "indices", label: "Índices" },
];

/** Listas de altas e baixas de cada aba. A primeira é a padrão. */
export const UNIVERSE_LISTS: Record<TerminalUniverse, MoverList[]> = {
  acoes: ["IBOV", "IBRA", "SMLL"],
  fiis: ["IFIX"],
  etfs: ["ETFS"],
  cripto: ["CRIPTO"],
  bdrs: ["BDRX"],
  stocks: ["STOCKS"],
  reits: ["REITS"],
  indices: ["IBOV", "IBRA", "SMLL"],
};

export const LIST_LABEL: Record<MoverList, string> = {
  IBOV: "IBOV",
  IBRA: "IBRA",
  SMLL: "SMLL",
  IFIX: "IFIX",
  BDRX: "BDRX",
  ETFS: "ETFs",
  CRIPTO: "Cripto",
  STOCKS: "Stocks",
  REITS: "REITs",
};

/** Índices e moedas que o terminal abre — os mesmos da aba "Índices" da API. */
export const TERMINAL_INDEXES = [
  { symbol: "IBOV", name: "Ibovespa" },
  { symbol: "IBRX100", name: "IBrX 100" },
  { symbol: "SMLL", name: "Small Caps" },
  { symbol: "IFIX", name: "Fundos imobiliários" },
  { symbol: "DÓLAR", name: "Dólar comercial" },
  { symbol: "EURO", name: "Euro" },
  { symbol: "S&P 500", name: "Standard & Poor's 500" },
  { symbol: "NASDAQ", name: "Nasdaq Composite" },
  { symbol: "DOW JONES", name: "Dow Jones Industrial" },
  { symbol: "VIX", name: "Volatilidade do S&P 500" },
] as const;

export const MARKET_LABEL: Record<TerminalClass, string> = {
  stocks: "B3",
  reit: "B3",
  etf: "B3",
  bdr: "B3",
  "stocks-us": "EUA",
  "reits-us": "EUA",
  crypto: "Cripto",
  index: "Índice",
};

/** Classes da carteira que o terminal sabe abrir. */
const OPENABLE = new Set<string>([
  "stocks",
  "reit",
  "etf",
  "bdr",
  "stocks-us",
  "reits-us",
  "crypto",
]);
export function terminalClassOf(assetClass: AssetClass): TerminalClass | null {
  return OPENABLE.has(assetClass) ? (assetClass as TerminalClass) : null;
}

export const sameAsset = (a: Selection, b: Selection) =>
  a.symbol === b.symbol && a.assetClass === b.assetClass;

// ------------------------------------------------------------------ números

/**
 * Cotação na moeda dela. `PTS` é índice em pontos. Cripto barata (SHIB, PEPE)
 * pede casas além do centavo, senão vira "R$ 0,00".
 */
export function formatQuote(value: string | number, currency: string): string {
  const amount = Number(value);
  if (currency === "PTS") {
    return `${minus(new Intl.NumberFormat(LOCALE, { maximumFractionDigits: amount >= 1000 ? 0 : 2, minimumFractionDigits: amount >= 1000 ? 0 : 2 }).format(amount))} pts`;
  }
  const digits =
    Math.abs(amount) >= 1 || amount === 0
      ? 2
      : Math.min(8, 2 - Math.floor(Math.log10(Math.abs(amount))) + 2);
  return minus(
    new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: currency === "PTS" ? "BRL" : currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: digits,
    }).format(amount),
  );
}

/** Volume financeiro: `2375953396` → `"R$ 2,38 bi"`. */
export function formatCompactMoney(
  value: string | number,
  currency = "BRL",
): string {
  const amount = Number(value);
  const units: [number, string][] = [
    [1e12, "tri"],
    [1e9, "bi"],
    [1e6, "mi"],
    [1e3, "mil"],
  ];
  const symbol = currency === "USD" ? "US$" : "R$";
  for (const [size, label] of units) {
    if (Math.abs(amount) >= size) {
      return `${symbol} ${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(amount / size)} ${label}`;
    }
  }
  return formatQuote(amount, currency);
}

/** `"2026-12-21"` → `"21 dez"`. */
export function formatDayMonth(date: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(".", "")
    .replace(" de ", " ");
}

// -------------------------------------------------------------------- marca

/** Logo do ativo; índice e moeda, que não têm marca, ganham o ícone de gráfico. */
export function TerminalLogo({
  selection,
  size = "md",
  className,
}: {
  selection: Selection;
  size?: "md" | "lg";
  className?: string;
}) {
  if (selection.assetClass === "index") {
    return (
      <span
        aria-hidden
        className={cn(
          "bg-surface-sunken text-text-muted grid shrink-0 place-items-center",
          size === "lg" ? "rounded-avatar size-[38px]" : "size-8 rounded-full",
          className,
        )}
      >
        <LineChart className="size-4" />
      </span>
    );
  }
  return (
    <AssetLogo
      assetClass={selection.assetClass}
      symbol={selection.symbol}
      size={size}
      className={className}
    />
  );
}

/** Variação compacta das tabelas: seta, sinal e cor (regra 5). */
export function Change({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const trend = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const arrow = trend === "up" ? "↑" : trend === "down" ? "↓" : "→";
  const text = `${value > 0 ? "+" : value < 0 ? MINUS : ""}${new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(value))}%`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-medium whitespace-nowrap tabular-nums",
        trend === "up"
          ? "text-up"
          : trend === "down"
            ? "text-down"
            : "text-text-muted",
        className,
      )}
    >
      <span aria-hidden>{arrow}</span>
      <span className="sr-only">
        {trend === "up"
          ? "alta de"
          : trend === "down"
            ? "baixa de"
            : "estável em"}
      </span>
      {text}
    </span>
  );
}

/** Abas pequenas dos cards (IBOV / IBRA / SMLL). */
export function MiniTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  if (options.length < 2) return null;
  return (
    <div
      role="tablist"
      aria-label={label}
      className="bg-surface-sunken inline-flex w-fit items-center gap-1 rounded-full p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "text-12 h-6 rounded-full px-2.5 font-medium transition-colors",
            option.value === value
              ? "bg-text text-bg"
              : "text-text-muted hover:text-text",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------- páginas do ativo

/** Página própria do ativo. O símbolo vai codificado: "S&P 500" e "DÓLAR" também abrem. */
export function assetHref(selection: Selection): string {
  return `/investimentos/terminal/ativo/${encodeURIComponent(selection.symbol)}?classe=${selection.assetClass}`;
}

/** Minilinha das tabelas: verde se o período subiu, vermelha se caiu. */
export function Sparkline({
  values,
  className,
}: {
  values: number[];
  className?: string;
}) {
  if (values.length < 2)
    return <span aria-hidden className={cn("block h-7 w-20", className)} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map(
      (value, index) =>
        `${((index / (values.length - 1)) * 80).toFixed(1)},${(26 - ((value - min) / span) * 24).toFixed(1)}`,
    )
    .join(" ");
  const up = values.at(-1)! >= values[0]!;
  return (
    <svg
      viewBox="0 0 80 28"
      aria-hidden
      className={cn("h-7 w-20 overflow-visible", className)}
    >
      <polyline
        points={points}
        fill="none"
        stroke={up ? "var(--color-up)" : "var(--color-down)"}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Lista de acompanhamento vista de um ativo: se está nela, e o botão que põe e tira. */
export function useWatchToggle() {
  const watchlist = useWatchlist();
  const save = useSaveWatchlist();
  const items = watchlist.data?.items ?? [];
  return {
    ready: !watchlist.isPending,
    saving: save.isPending,
    isWatched: (selection: Selection) =>
      items.some((item) => sameAsset(item, selection)),
    toggle: (selection: Selection) => {
      const watched = items.some((item) => sameAsset(item, selection));
      save.mutate(
        watched
          ? items.filter((item) => !sameAsset(item, selection))
          : [...items, selection].slice(-20),
      );
    },
  };
}
