"use client";

import { Briefcase, ChevronRight, LineChart, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { Variation } from "@/components/ui/Variation";
import { useTerminalAsset, useTerminalChart, useWallet } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import {
  formatCurrency,
  formatPerShare,
  formatQuantity,
  formatShare,
  formatSignedCurrency,
} from "@/lib/format";
import type { TerminalAsset, TerminalRange } from "@/types/domain";

import {
  assetHref,
  Change,
  formatCompactMoney,
  formatDayMonth,
  formatQuote,
  MARKET_LABEL,
  TerminalLogo,
  type Selection,
} from "./shared";

const RANGES: { value: TerminalRange; label: string }[] = [
  { value: "1d", label: "1D" },
  { value: "7d", label: "7D" },
  { value: "1m", label: "1M" },
  { value: "1y", label: "1A" },
  { value: "max", label: "Máx" },
];

const KIND_LABEL = {
  dividendo: "Dividendo",
  jcp: "JCP",
  rendimento: "Rendimento",
  juros: "Juros",
} as const;

// ------------------------------------------------------------------- gráfico

function formatPointTime(at: number, range: TerminalRange): string {
  const options: Intl.DateTimeFormatOptions =
    range === "1d"
      ? { hour: "2-digit", minute: "2-digit" }
      : range === "7d" || range === "1m"
        ? { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
        : { day: "2-digit", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("pt-BR", {
    ...options,
    timeZone: "America/Sao_Paulo",
  })
    .format(new Date(at))
    .replace(".", "");
}

function formatTick(at: number, range: TerminalRange): string {
  const options: Intl.DateTimeFormatOptions =
    range === "1d"
      ? { hour: "2-digit", minute: "2-digit" }
      : range === "max"
        ? { year: "numeric" }
        : range === "1y"
          ? { month: "short" }
          : { day: "2-digit", month: "short" };
  return new Intl.DateTimeFormat("pt-BR", {
    ...options,
    timeZone: "America/Sao_Paulo",
  })
    .format(new Date(at))
    .replace(".", "");
}

function PriceChart({ selection }: { selection: Selection }) {
  const [range, setRange] = useState<TerminalRange>("1d");
  const query = useTerminalChart(selection.symbol, selection.assetClass, range);
  const data = query.data;
  const points = data?.points ?? [];
  const last = points.at(-1)?.value ?? 0;
  const base = data?.baseline ?? points[0]?.value ?? 0;
  const up = last >= base;
  const stroke = up ? "var(--color-up)" : "var(--color-down)";
  const change = base ? ((last - base) / base) * 100 : 0;
  const values = points
    .map((point) => point.value)
    .concat(range === "1d" && data?.baseline ? [data.baseline] : []);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.08 || max * 0.01;
  const ticks =
    points.length > 1
      ? [0.08, 0.35, 0.62, 0.9].map(
          (t) => points[Math.round(t * (points.length - 1))]!.at,
        )
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-13 text-text-muted">
          {points.length > 1 ? (
            <>
              No período{" "}
              <Change value={Number(change.toFixed(2))} className="ml-1" />
            </>
          ) : (
            " "
          )}
        </p>
        <div
          role="tablist"
          aria-label="Período do gráfico"
          className="bg-surface-sunken inline-flex w-fit items-center gap-1 rounded-full p-0.5"
        >
          {RANGES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={option.value === range}
              onClick={() => setRange(option.value)}
              className={cn(
                "text-13 h-[25px] rounded-full px-2.5 font-medium transition-colors",
                option.value === range
                  ? "bg-text text-bg"
                  : "text-text-muted hover:text-text",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "relative -mx-2 h-[240px] min-h-[200px] flex-1 transition-opacity",
          query.isPlaceholderData && "opacity-60",
        )}
      >
        {query.isPending ? (
          <Skeleton className="rounded-tile mx-2 h-full" />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : points.length < 2 ? (
          <EmptyState
            icon={LineChart}
            title="Sem cotações neste período"
            description="A fonte não devolveu pontos para este ativo agora."
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
              title={`Cotação de ${selection.symbol}`}
            >
              <defs>
                <linearGradient id="terminal-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={stroke} stopOpacity={0.18} />
                  <stop offset="0.85" stopColor={stroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="at"
                type="number"
                domain={["dataMin", "dataMax"]}
                ticks={ticks}
                tickFormatter={(at: number) => formatTick(at, range)}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-text-faint)", fontSize: 12 }}
              />
              <YAxis hide domain={[min - pad, max + pad]} />
              {range === "1d" && data?.baseline ? (
                <ReferenceLine
                  y={data.baseline}
                  stroke="var(--color-text-faint)"
                  strokeDasharray="3 4"
                  strokeWidth={1}
                />
              ) : null}
              <Tooltip
                cursor={{
                  stroke: "var(--color-focus)",
                  strokeDasharray: "4 4",
                  strokeWidth: 1,
                }}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as
                    { at: number; value: number } | undefined;
                  if (!active || !point) return null;
                  return (
                    <div className="bg-surface-dock border-border shadow-nav text-13 rounded-field border px-3 py-2 tabular-nums">
                      <p className="font-medium">
                        {formatQuote(point.value, data?.currency ?? "BRL")}
                      </p>
                      <p className="text-text-muted text-12">
                        {formatPointTime(point.at, range)}
                      </p>
                    </div>
                  );
                }}
              />
              <Area
                type="linear"
                dataKey="value"
                stroke={stroke}
                strokeWidth={1.6}
                fill="url(#terminal-fill)"
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

// --------------------------------------------------------------- cabeçalho

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-12 text-text-muted">{label}</dt>
      <dd className="text-14 mt-0.5 truncate font-medium tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function AssetSkeleton() {
  return (
    <div
      role="status"
      aria-busy
      aria-label="Carregando ativo"
      className="flex flex-1 flex-col gap-5"
    >
      <div className="flex items-center gap-3">
        <Skeleton className="rounded-avatar size-[38px]" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-3 w-40 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-9 w-48 rounded-full" />
      <Skeleton className="rounded-tile min-h-[220px] flex-1" />
    </div>
  );
}

export function AssetPanel({
  selection,
  className,
}: {
  selection: Selection;
  className?: string;
}) {
  const query = useTerminalAsset(selection.symbol, selection.assetClass);
  const asset = query.data;
  const money = (value: string | null) =>
    value === null ? "—" : formatQuote(value, asset?.currency ?? "BRL");

  return (
    <Card className={cn("flex flex-col", className)}>
      {query.isPending ? (
        <AssetSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !asset ? (
        <EmptyState
          icon={LineChart}
          title={`Sem cotação para ${selection.symbol}`}
          description="A fonte não reconheceu o ativo, ou as cotações estão desligadas nesta instalação."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 items-center gap-3">
              <TerminalLogo selection={selection} size="lg" />
              <div className="min-w-0">
                <h2 className="text-18 flex items-center gap-2 font-medium">
                  {asset.symbol}
                  <span className="border-border text-text-muted text-11 rounded-full border px-2 py-0.5 font-medium">
                    {MARKET_LABEL[asset.assetClass]}
                  </span>
                </h2>
                <p className="text-13 text-text-muted truncate">{asset.name}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-34 font-medium tabular-nums">
                {money(asset.price)}
              </p>
              <div className="mt-1 flex items-center justify-end gap-2">
                <Variation value={asset.changePercent} tone="tinted" />
                <span className="text-12 text-text-muted">
                  {asset.assetClass === "crypto" ? "24 h" : "no dia"}
                </span>
              </div>
            </div>
          </div>

          <dl className="border-border my-5 grid grid-cols-2 gap-4 border-y py-4 sm:grid-cols-4">
            <Stat label="Abertura" value={money(asset.open)} />
            <Stat label="Máxima" value={money(asset.high)} />
            <Stat label="Mínima" value={money(asset.low)} />
            <Stat label="Fechamento ant." value={money(asset.previousClose)} />
          </dl>

          <PriceChart
            key={`${selection.assetClass}|${selection.symbol}`}
            selection={selection}
          />
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------- resumo

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border flex items-center justify-between gap-4 border-b py-2.5 last:border-b-0">
      <dt className="text-13 text-text-muted shrink-0">{label}</dt>
      <dd className="text-14 min-w-0 truncate text-right font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

/** Faixa de 52 semanas com o preço marcado. */
function Week52({ asset }: { asset: TerminalAsset }) {
  if (!asset.week52) return null;
  const low = Number(asset.week52.low);
  const high = Number(asset.week52.high);
  const at =
    high > low
      ? Math.min(1, Math.max(0, (Number(asset.price) - low) / (high - low)))
      : 0.5;
  return (
    <div className="py-3">
      <p className="text-13 text-text-muted mb-2">Variação 52 semanas</p>
      <div
        className="bg-surface-sunken relative h-1.5 rounded-full"
        role="img"
        aria-label={`Preço a ${Math.round(at * 100)}% entre a mínima e a máxima de 52 semanas`}
      >
        <div
          className="bg-text/25 absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${at * 100}%` }}
        />
        <span
          className="bg-text border-surface absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ left: `${at * 100}%` }}
        />
      </div>
      <div className="text-12 text-text-muted mt-2 flex justify-between tabular-nums">
        <span>{formatQuote(asset.week52.low, asset.currency)}</span>
        <span>{formatQuote(asset.week52.high, asset.currency)}</span>
      </div>
    </div>
  );
}

export function AssetSummaryCard({
  selection,
  watched,
  onToggleWatch,
  saving,
  showPageLink = true,
  className,
}: {
  selection: Selection;
  watched: boolean;
  onToggleWatch: () => void;
  saving: boolean;
  /** No terminal, "Ver mais" leva à página do ativo; na própria página, não. */
  showPageLink?: boolean;
  className?: string;
}) {
  const query = useTerminalAsset(selection.symbol, selection.assetClass);
  const asset = query.data;
  const sector =
    selection.assetClass === "crypto"
      ? "Criptoativo"
      : selection.assetClass === "index"
        ? "Índice / moeda"
        : asset?.sector?.split("/").at(-1)?.trim();
  const showDividends =
    selection.assetClass === "stocks" ||
    selection.assetClass === "reit" ||
    selection.assetClass === "etf" ||
    selection.assetClass === "stocks-us" ||
    selection.assetClass === "reits-us";

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Resumo do ativo</h2>
        {showPageLink ? (
          <Link
            href={assetHref(selection)}
            className="text-13 text-text-muted hover:text-text inline-flex shrink-0 items-center gap-1 transition-colors"
          >
            Ver mais
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>
      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando resumo"
          className="space-y-4 pt-2"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-4 w-full rounded-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !asset ? (
        <p className="text-13 text-text-muted">
          Sem dados para {selection.symbol}.
        </p>
      ) : (
        <>
          <dl className="flex-1">
            <Row label="Setor">{sector || "—"}</Row>
            {asset.indexes.length ? (
              <Row label="Peso nos índices">
                {asset.indexes
                  .map((item) => `${item.index} ${formatShare(item.weight, 2)}`)
                  .join(" · ")}
              </Row>
            ) : null}
            <Row label="Volume financeiro">
              {asset.turnover
                ? formatCompactMoney(asset.turnover, asset.currency)
                : "—"}
            </Row>
            {showDividends ? (
              <>
                <Row label="DY 12 meses">
                  {asset.dividends?.yield12m != null
                    ? formatShare(asset.dividends.yield12m, 2)
                    : "—"}
                </Row>
                <Row label="Último provento">
                  {asset.dividends?.last
                    ? `${formatPerShare(asset.dividends.last.value, asset.currency)} · ${KIND_LABEL[asset.dividends.last.kind]} · com ${formatDayMonth(asset.dividends.last.exDate)}`
                    : "—"}
                </Row>
              </>
            ) : null}
            {asset.date ? (
              <Row label="Última sessão">{formatDayMonth(asset.date)}</Row>
            ) : null}
          </dl>
          <Week52 asset={asset} />
          <button
            type="button"
            onClick={onToggleWatch}
            disabled={saving}
            aria-pressed={watched}
            className={cn(
              "press text-14 mt-2 flex h-11 items-center justify-center gap-2 rounded-full border font-medium transition-colors disabled:opacity-60",
              watched
                ? "border-border bg-surface text-text hover:border-focus"
                : "bg-text text-bg border-transparent",
            )}
          >
            {watched ? (
              <Minus className="size-4" aria-hidden />
            ) : (
              <Plus className="size-4" aria-hidden />
            )}
            {watched ? "Remover da lista" : "Adicionar à lista"}
          </button>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ posição

export function PositionCard({
  selection,
  className,
}: {
  selection: Selection;
  className?: string;
}) {
  const wallet = useWallet();
  const position = wallet.data?.positions.find(
    (item) =>
      item.symbol === selection.symbol &&
      item.assetClass === selection.assetClass,
  );

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-4 truncate font-medium">
        Minha posição em {selection.symbol}
      </h2>
      {wallet.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando posição"
          className="grid grid-cols-2 gap-4"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-10 rounded-tile" />
          ))}
        </div>
      ) : wallet.isError ? (
        <ErrorState onRetry={() => void wallet.refetch()} />
      ) : !position ? (
        <EmptyState
          icon={Briefcase}
          title="Fora da carteira"
          description={`Você não tem ${selection.symbol}. Lançamentos ficam em Carteira.`}
        />
      ) : (
        <dl data-sensitive className="grid flex-1 grid-cols-2 content-center gap-x-4 gap-y-5">
          <Stat label="Quantidade" value={formatQuantity(position.quantity)} />
          <Stat
            label="Preço médio"
            value={formatPerShare(position.averagePrice)}
          />
          <div className="min-w-0">
            <dt className="text-12 text-text-muted">Resultado</dt>
            <dd
              className={cn(
                "text-14 mt-0.5 font-medium tabular-nums",
                Number(position.profit) >= 0 ? "text-up" : "text-down",
              )}
            >
              {formatSignedCurrency(position.profit)}
            </dd>
            <dd className="mt-0.5">
              <Change value={position.profitPercent} className="text-12" />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-12 text-text-muted">Na carteira</dt>
            <dd className="text-14 mt-0.5 font-medium tabular-nums">
              {formatShare(position.share, 1)}
            </dd>
            <dd className="text-12 text-text-muted mt-0.5 tabular-nums">
              {formatCurrency(position.value)}
            </dd>
          </div>
        </dl>
      )}
    </Card>
  );
}
