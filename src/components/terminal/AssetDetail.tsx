"use client";

import { ArrowLeft, HandCoins, Plus, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { AddEntryModal } from "@/components/widgets/PositionsTable/AddEntryModal";
import {
  useTerminalAsset,
  useTerminalChart,
  useTerminalPerformance,
} from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatPerShare, formatShare, sumDecimals } from "@/lib/format";
import type { AssetClass, TerminalAsset } from "@/types/domain";

import { AssetPanel, AssetSummaryCard, PositionCard } from "./AssetCards";
import {
  Change,
  formatDayMonth,
  MARKET_LABEL,
  TerminalLogo,
  useWatchToggle,
  type Selection,
} from "./shared";

const KIND_LABEL = {
  dividendo: "Dividendo",
  jcp: "JCP",
  rendimento: "Rendimento",
  juros: "Juros",
} as const;

const PAYS_DIVIDENDS = new Set(["stocks", "reit", "etf", "stocks-us", "reits-us"]);

// ---------------------------------------------------------------- cabeçalho

function Header({
  selection,
  asset,
}: {
  selection: Selection;
  asset: TerminalAsset | null | undefined;
}) {
  const watch = useWatchToggle();
  const [adding, setAdding] = useState(false);
  const watched = watch.isWatched(selection);
  const sector = asset?.sector?.split("/").at(-1)?.trim();
  const tradable = selection.assetClass !== "index";

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 md:col-span-2 xl:col-span-12">
      <div className="flex min-w-0 items-center gap-4">
        <TerminalLogo selection={selection} size="lg" className="size-14" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-26 font-medium">{selection.symbol}</h2>
            <span className="border-border text-text-muted text-12 rounded-full border px-2.5 py-0.5 font-medium">
              {MARKET_LABEL[selection.assetClass]}
            </span>
            {sector ? (
              <span className="bg-surface-sunken text-12 rounded-full px-2.5 py-0.5 font-medium">
                {sector}
              </span>
            ) : null}
          </div>
          <p className="text-14 text-text-muted truncate">
            {asset?.name ?? " "}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/investimentos/terminal?${new URLSearchParams({ ativo: selection.symbol, classe: selection.assetClass })}`}
          className="border-border bg-surface hover:border-focus text-14 press flex h-11 items-center gap-2 rounded-full border px-4 font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Terminal
        </Link>
        <button
          type="button"
          onClick={() => watch.toggle(selection)}
          disabled={!watch.ready || watch.saving}
          aria-pressed={watched}
          className="border-border bg-surface hover:border-focus text-14 press flex h-11 items-center gap-2 rounded-full border px-4 font-medium disabled:opacity-60"
        >
          <Star
            className={cn("size-4", watched && "fill-current")}
            aria-hidden
          />
          {watched ? "Acompanhando" : "Acompanhar"}
        </button>
        {tradable ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="bg-text text-bg text-14 press flex h-11 items-center gap-2 rounded-full px-5 font-medium"
          >
            <Plus className="size-4" aria-hidden />
            Lançar na carteira
          </button>
        ) : null}
      </div>

      {tradable ? (
        <AddEntryModal
          open={adding}
          onClose={() => setAdding(false)}
          preset={{
            assetClass: selection.assetClass as AssetClass,
            symbol: selection.symbol,
          }}
        />
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------ cards menores

/** Retorno de 12 meses com a curva do ano. */
function YearReturnCard({ selection }: { selection: Selection }) {
  const chart = useTerminalChart(selection.symbol, selection.assetClass, "1y");
  const performance = useTerminalPerformance(
    selection.symbol,
    selection.assetClass,
  );
  const value =
    performance.data?.periods.find((period) => period.id === "12m")?.value ??
    null;
  const points = chart.data?.points ?? [];
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const path = values
    .map(
      (item, index) =>
        `${((index / Math.max(1, values.length - 1)) * 200).toFixed(1)},${(58 - ((item - min) / span) * 54).toFixed(1)}`,
    )
    .join(" ");
  const up = (value ?? 0) >= 0;

  return (
    <Card className="flex flex-col">
      <h2 className="text-14 text-text-muted font-medium">
        Retorno em 12 meses
      </h2>
      {performance.isPending ? (
        <Skeleton className="mt-2 h-9 w-32 rounded-full" />
      ) : value === null ? (
        <p className="text-26 mt-1 font-medium">—</p>
      ) : (
        <Change value={value} className="text-26 mt-1" />
      )}
      {values.length > 1 ? (
        <svg
          viewBox="0 0 200 60"
          preserveAspectRatio="none"
          aria-hidden
          className="mt-3 h-16 w-full"
        >
          <polyline
            points={path}
            fill="none"
            stroke={up ? "var(--color-up)" : "var(--color-down)"}
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <Skeleton className="rounded-tile mt-3 h-16" />
      )}
    </Card>
  );
}

/** Rentabilidade por período, lado a lado com o índice de referência. */
function PerformanceCard({
  selection,
  className,
}: {
  selection: Selection;
  className?: string;
}) {
  const query = useTerminalPerformance(selection.symbol, selection.assetClass);
  const data = query.data;
  const benchmark = data?.benchmark;

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-3 font-medium">Rentabilidade</h2>
      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando rentabilidade"
          className="space-y-3"
        >
          {Array.from({ length: 6 }, (_, item) => (
            <Skeleton key={item} className="h-5 rounded-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !data ? (
        <p className="text-13 text-text-muted">Sem histórico de preços.</p>
      ) : (
        <div className="flex-1">
          <table className="text-13 h-full w-full tabular-nums">
            <thead>
              <tr className="text-12 text-text-muted [&>th]:pb-2 [&>th]:font-medium">
                <th className="text-left">Período</th>
                <th className="text-right">{selection.symbol}</th>
                {benchmark ? (
                  <th className="text-right">{benchmark.name}</th>
                ) : null}
                {benchmark ? <th className="text-right">Diferença</th> : null}
              </tr>
            </thead>
            <tbody>
              {data.periods.map((period) => {
                const base =
                  benchmark?.periods.find((item) => item.id === period.id)
                    ?.value ?? null;
                const diff =
                  period.value !== null && base !== null
                    ? Number((period.value - base).toFixed(2))
                    : null;
                return (
                  <tr
                    key={period.id}
                    className="border-border border-t [&>td]:py-2.5"
                  >
                    <td>{period.label}</td>
                    <td className="text-right">
                      {period.value === null ? (
                        "—"
                      ) : (
                        <Change value={period.value} />
                      )}
                    </td>
                    {benchmark ? (
                      <td className="text-right">
                        {base === null ? "—" : <Change value={base} />}
                      </td>
                    ) : null}
                    {benchmark ? (
                      <td className="text-right">
                        {diff === null ? (
                          "—"
                        ) : (
                          <span
                            className={cn(
                              "font-medium",
                              diff > 0
                                ? "text-up"
                                : diff < 0
                                  ? "text-down"
                                  : "text-text-muted",
                            )}
                          >
                            {diff > 0 ? "+" : diff < 0 ? "−" : ""}
                            {Math.abs(diff).toLocaleString("pt-BR", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{" "}
                            p.p.
                          </span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Proventos: rendimento de 12 meses, barras mês a mês e a lista dos últimos e próximos. */
function DividendsCard({
  selection,
  className,
}: {
  selection: Selection;
  className?: string;
}) {
  const query = useTerminalAsset(selection.symbol, selection.assetClass);
  const dividends = query.data?.dividends;
  const currency = query.data?.currency ?? "BRL";
  const us = selection.assetClass === "stocks-us" || selection.assetClass === "reits-us";
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  // Doze meses até o atual, pelo mês do pagamento (sem data marcada, o da data-com).
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - (11 - index));
    return date.toISOString().slice(0, 7);
  });
  const perMonth = months.map((month) => {
    const items = (dividends?.history ?? []).filter((item) =>
      (item.payDate ?? item.exDate).startsWith(month),
    );
    return {
      month,
      items,
      total: sumDecimals(items.map((item) => item.value)),
      pending: items.some((item) => (item.payDate ?? item.exDate) > today),
    };
  });
  // Só a altura da barra usa número; o valor exibido é a soma exata.
  const top = Math.max(...perMonth.map((entry) => Number(entry.total)), 0);
  const [hovered, setHovered] = useState<number | null>(null);
  const rows = [
    ...(dividends?.upcoming ?? []).map((item) => ({ ...item, upcoming: true })),
    ...(dividends?.history ?? []).map((item) => ({ ...item, upcoming: false })),
  ]
    .filter(
      (item, index, all) =>
        all.findIndex(
          (other) =>
            other.exDate === item.exDate &&
            other.kind === item.kind &&
            other.value === item.value,
        ) === index,
    )
    .slice(0, 5);

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-16 font-medium">Proventos</h2>
        {dividends?.yield12m != null ? (
          <span className="text-13 text-text-muted tabular-nums">
            DY 12 meses{" "}
            <span className="text-text text-16 font-medium">
              {formatShare(dividends.yield12m, 2)}
            </span>
          </span>
        ) : null}
      </div>
      {query.isPending ? (
        <Skeleton className="rounded-tile h-40" />
      ) : !dividends ||
        (dividends.history.length === 0 && dividends.upcoming.length === 0) ? (
        <EmptyState
          icon={HandCoins}
          title="Sem proventos recentes"
          description={us ? "Sem dividendos deste ativo nos últimos 24 meses." : "A B3 não tem distribuições deste ativo nos últimos 24 meses."}
        />
      ) : (
        <>
          <div
            className="flex h-20 items-end gap-1.5"
            aria-label="Proventos por mês de pagamento, últimos 12 meses"
            role="group"
          >
            {perMonth.map((entry, index) => {
              const value = Number(entry.total);
              const paid = entry.items.length > 0;
              const label = monthLabel(entry.month);
              const kinds = [
                ...new Set(entry.items.map((item) => KIND_LABEL[item.kind])),
              ].join(" + ");
              const active = hovered === index;
              return (
                <span
                  key={entry.month}
                  tabIndex={paid ? 0 : -1}
                  aria-label={
                    paid
                      ? `${label}: ${formatPerShare(entry.total, currency)} por cota, ${kinds}`
                      : `${label}: sem proventos`
                  }
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                  className="relative flex h-full flex-1 cursor-default flex-col justify-end outline-none"
                >
                  <span
                    className={cn(
                      "rounded-t-[3px] transition-colors",
                      paid
                        ? active
                          ? "bg-text"
                          : "bg-text/70"
                        : active
                          ? "bg-text/25"
                          : "bg-text/10",
                    )}
                    style={{
                      height: `${top > 0 && value > 0 ? Math.max(8, (value / top) * 100) : 4}%`,
                    }}
                  />
                  {active ? (
                    <span
                      role="tooltip"
                      className={cn(
                        "bg-surface-dock border-border shadow-nav rounded-field pointer-events-none absolute bottom-full z-20 mb-2 border px-3 py-2 whitespace-nowrap tabular-nums",
                        index < 2
                          ? "left-0"
                          : index > 9
                            ? "right-0"
                            : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      <span className="text-12 text-text-muted block capitalize">
                        {label}
                      </span>
                      {paid ? (
                        <>
                          <span className="text-14 block font-medium">
                            {formatPerShare(entry.total, currency)} por cota
                          </span>
                          <span className="text-12 text-text-muted block">
                            {kinds}
                            {entry.items.length > 1
                              ? ` · ${entry.items.length} pagamentos`
                              : ""}
                            {entry.pending ? " · a receber" : ""}
                          </span>
                        </>
                      ) : (
                        <span className="text-13 block">Sem proventos</span>
                      )}
                    </span>
                  ) : null}
                </span>
              );
            })}
          </div>
          <div className="text-11 text-text-muted mt-1 flex justify-between">
            <span>{formatDayMonth(`${months[0]}-01`).split(" ")[1]}</span>
            <span>{formatDayMonth(`${months[11]}-01`).split(" ")[1]}</span>
          </div>
          <ul className="mt-3">
            {rows.map((item) => (
              <li
                key={`${item.exDate}|${item.kind}|${item.value}`}
                className="border-border flex items-center justify-between gap-3 border-t py-2"
              >
                <span className="min-w-0">
                  <span className="text-13 flex items-center gap-2 font-medium">
                    {KIND_LABEL[item.kind]}
                    {item.upcoming ? (
                      <span className="bg-up/10 text-up text-11 rounded-full px-2 py-0.5">
                        A receber
                      </span>
                    ) : null}
                  </span>
                  <span className="text-12 text-text-muted tabular-nums">
                    com {formatDayMonth(item.exDate)}
                    {item.payDate
                      ? ` · paga ${formatDayMonth(item.payDate)}`
                      : ""}
                  </span>
                </span>
                <span className="text-14 font-medium tabular-nums">
                  {formatPerShare(item.value, currency)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** `"2026-11"` → `"nov 2026"`. */
function monthLabel(month: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${month}-15T12:00:00Z`))
    .replace(".", "")
    .replace(" de ", " ");
}

// ------------------------------------------------------------------ página

export function AssetDetail({ selection }: { selection: Selection }) {
  const asset = useTerminalAsset(selection.symbol, selection.assetClass);
  const watch = useWatchToggle();
  const dividends = PAYS_DIVIDENDS.has(selection.assetClass);

  if (asset.isError) return <ErrorState onRetry={() => void asset.refetch()} />;

  return (
    <div className="gap-gutter grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12">
      <Header selection={selection} asset={asset.data} />

      <div className="gap-gutter grid md:col-span-2 md:grid-cols-2 xl:col-span-3 xl:grid-cols-1 xl:grid-rows-[auto_1fr]">
        <YearReturnCard selection={selection} />
        <PositionCard selection={selection} className="h-full" />
      </div>
      <AssetPanel
        selection={selection}

        className="md:col-span-2 xl:col-span-6"
      />
      <AssetSummaryCard
        showPageLink={false}
        selection={selection}
        watched={watch.isWatched(selection)}
        saving={!watch.ready || watch.saving}
        onToggleWatch={() => watch.toggle(selection)}
        className="md:col-span-2 xl:col-span-3"
      />

      <PerformanceCard
        selection={selection}
        className={cn(
          "md:col-span-2",
          dividends ? "xl:col-span-7" : "xl:col-span-12",
        )}
      />
      {dividends ? (
        <DividendsCard
          selection={selection}
          className="md:col-span-2 xl:col-span-5"
        />
      ) : null}
    </div>
  );
}
