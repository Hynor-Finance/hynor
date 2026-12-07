"use client";

import { CalendarDays, Eye, X } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import {
  useDividends,
  useTerminalAsset,
  useTerminalCalendar,
  useTerminalMovers,
  useTerminalScreener,
  useTerminalSectors,
} from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatPerShare, formatShare } from "@/lib/format";
import type {
  MoverList,
  TerminalQuote,
  TerminalUniverse,
  Watchlist,
} from "@/types/domain";

import {
  Change,
  formatCompactMoney,
  formatDayMonth,
  formatQuote,
  LIST_LABEL,
  MiniTabs,
  sameAsset,
  TerminalLogo,
  UNIVERSE_LISTS,
  type Selection,
} from "./shared";

type Select = (selection: Selection) => void;

function RowsSkeleton({ rows, label }: { rows: number; label: string }) {
  return (
    <div role="status" aria-busy aria-label={label} className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-4 flex-1 rounded-full" />
          <Skeleton className="h-4 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Linha clicável de ativo: logo, ticker, nome, preço e variação. */
function QuoteRow({
  quote,
  selection,
  active,
  onSelect,
  trailing,
}: {
  quote: TerminalQuote;
  selection: Selection;
  active: boolean;
  onSelect: Select;
  trailing?: React.ReactNode;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={() => onSelect(selection)}
        aria-current={active || undefined}
        className={cn(
          "rounded-field -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 px-2 py-2 text-left transition-colors",
          active ? "bg-surface-sunken" : "hover:bg-surface-sunken",
        )}
      >
        <TerminalLogo selection={selection} />
        <span className="min-w-0 flex-1">
          <span className="text-14 block truncate font-medium">
            {quote.symbol}
          </span>
          <span className="text-12 text-text-muted block truncate">
            {quote.name}
          </span>
        </span>
        <span className="text-right">
          <span className="text-14 block font-medium tabular-nums">
            {formatQuote(quote.price, quote.currency)}
          </span>
          <Change value={quote.changePercent} className="text-12" />
        </span>
      </button>
      {trailing}
    </li>
  );
}

// -------------------------------------------------------------- watchlist

export function WatchlistCard({
  watchlist,
  current,
  onSelect,
  onRemove,
  className,
}: {
  watchlist: {
    data?: Watchlist;
    isPending: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  current: Selection;
  onSelect: Select;
  onRemove: (selection: Selection) => void;
  className?: string;
}) {
  const data = watchlist.data;
  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-3 font-medium">Lista de acompanhamento</h2>
      {watchlist.isPending ? (
        <RowsSkeleton rows={5} label="Carregando lista" />
      ) : watchlist.isError || !data ? (
        <ErrorState onRetry={() => void watchlist.refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Eye}
          title="Lista vazia"
          description="Abra um ativo e use “Adicionar à lista” no resumo."
        />
      ) : (
        <>
          <ul className="flex-1">
            {data.items.map((item) => {
              const quote = data.quotes.find(
                (entry) =>
                  entry.symbol === item.symbol &&
                  entry.assetClass === item.assetClass,
              );
              const shown: TerminalQuote = quote ?? {
                symbol: item.symbol,
                name: "Sem cotação agora",
                price: "0",
                changePercent: 0,
                currency: "BRL",
                volume: null,
              };
              return (
                <QuoteRow
                  key={`${item.assetClass}|${item.symbol}`}
                  quote={shown}
                  selection={item}
                  active={sameAsset(item, current)}
                  onSelect={onSelect}
                  trailing={
                    data.suggested ? null : (
                      <button
                        type="button"
                        onClick={() => onRemove(item)}
                        aria-label={`Remover ${item.symbol} da lista`}
                        className="bg-surface-dock border-border text-text-muted hover:text-text absolute top-1/2 -left-3 grid size-6 -translate-y-1/2 place-items-center rounded-full border opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    )
                  }
                />
              );
            })}
          </ul>
          {data.suggested ? (
            <p className="text-12 text-text-muted mt-3">
              Sugestão inicial: os cinco maiores pesos do Ibovespa. Adicione ou
              remova pelo resumo.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

// ----------------------------------------------------------------- movers

export function MoversCard({
  universe,
  current,
  onSelect,
  className,
}: {
  universe: TerminalUniverse;
  current: Selection;
  onSelect: Select;
  className?: string;
}) {
  const lists = UNIVERSE_LISTS[universe];
  const [picked, setPicked] = useState<MoverList | null>(null);
  const list = picked && lists.includes(picked) ? picked : lists[0]!;
  const query = useTerminalMovers(list);
  const [side, setSide] = useState<"gainers" | "losers">("gainers");

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-16 font-medium">Maiores altas e baixas</h2>
        <MiniTabs
          label="Lista"
          options={lists.map((value) => ({ value, label: LIST_LABEL[value] }))}
          value={list}
          onChange={setPicked}
        />
      </div>
      <MiniTabs
        label="Direção"
        options={[
          { value: "gainers", label: "Altas" },
          { value: "losers", label: "Baixas" },
        ]}
        value={side}
        onChange={setSide}
      />
      <div className="mt-3 flex-1">
        {query.isPending ? (
          <RowsSkeleton rows={5} label="Carregando altas e baixas" />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : query.data[side].length === 0 ? (
          <p className="text-13 text-text-muted">
            Sem cotações desta lista agora.
          </p>
        ) : (
          <ul>
            {query.data[side].map((quote) => {
              const selection = {
                symbol: quote.symbol,
                assetClass: query.data.assetClass,
              };
              return (
                <QuoteRow
                  key={quote.symbol}
                  quote={quote}
                  selection={selection}
                  active={sameAsset(selection, current)}
                  onSelect={onSelect}
                />
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

// --------------------------------------------------------------- screener

const SCREENER_TITLE: Record<TerminalUniverse, string> = {
  acoes: "Principais ações do IBOV",
  fiis: "Principais FIIs do IFIX",
  etfs: "ETFs mais negociados",
  cripto: "Principais criptos",
  bdrs: "Principais BDRs do BDRX",
  indices: "Índices e moedas",
};

export function ScreenerCard({
  universe,
  current,
  onSelect,
  className,
}: {
  universe: TerminalUniverse;
  current: Selection;
  onSelect: Select;
  className?: string;
}) {
  const query = useTerminalScreener(universe);
  const rows = query.data ?? [];
  const hasYield = rows.some((row) => row.yield12m !== null);
  const hasWeight = rows.some((row) => row.weight !== null);
  const hasTurnover = rows.some((row) => row.turnover !== null);

  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <h2 className="text-16 mb-3 font-medium">
        Screener — {SCREENER_TITLE[universe]}
      </h2>
      {query.isPending ? (
        <RowsSkeleton rows={8} label="Carregando screener" />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <p className="text-13 text-text-muted">Sem cotações agora.</p>
      ) : (
        <div className="-mx-2 overflow-x-auto">
          <table className="text-13 w-full min-w-[520px] tabular-nums">
            <thead>
              <tr className="text-text-muted text-12 text-right [&>th]:px-2 [&>th]:pb-2 [&>th]:font-medium">
                <th className="text-left">Ativo</th>
                <th>Preço</th>
                <th>Var.</th>
                {hasYield ? <th>DY 12m</th> : null}
                {hasWeight ? <th>Peso</th> : null}
                {hasTurnover ? <th>Volume</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const selection = {
                  symbol: row.symbol,
                  assetClass: row.assetClass,
                };
                const active = sameAsset(selection, current);
                return (
                  <tr
                    key={row.symbol}
                    onClick={() => onSelect(selection)}
                    className={cn(
                      "border-border cursor-pointer border-t text-right transition-colors [&>td]:px-2 [&>td]:py-2",
                      active ? "bg-surface-sunken" : "hover:bg-surface-sunken",
                    )}
                  >
                    <td className="text-left">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelect(selection);
                        }}
                        className="flex min-w-0 items-center gap-2 text-left"
                        aria-current={active || undefined}
                      >
                        <span className="text-14 font-medium">
                          {row.symbol}
                        </span>
                        <span className="text-text-muted max-w-[140px] truncate">
                          {row.name}
                        </span>
                      </button>
                    </td>
                    <td className="font-medium whitespace-nowrap">
                      {formatQuote(row.price, row.currency)}
                    </td>
                    <td>
                      <Change value={row.changePercent} />
                    </td>
                    {hasYield ? (
                      <td>
                        {row.yield12m !== null
                          ? formatShare(row.yield12m, 2)
                          : "—"}
                      </td>
                    ) : null}
                    {hasWeight ? (
                      <td>
                        {row.weight !== null ? formatShare(row.weight, 2) : "—"}
                      </td>
                    ) : null}
                    {hasTurnover ? (
                      <td className="whitespace-nowrap">
                        {row.turnover !== null
                          ? formatCompactMoney(row.turnover)
                          : "—"}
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

// ---------------------------------------------------------------- setores

/** Fundo do bloco na cor da direção, mais forte quanto maior a variação (até 3%). */
function tileTone(change: number) {
  const strength = Math.min(1, Math.abs(change) / 3);
  const color = change >= 0 ? "var(--color-up)" : "var(--color-down)";
  return {
    background: `color-mix(in srgb, ${color} ${Math.round(8 + strength * 22)}%, transparent)`,
  };
}

export function SectorsCard({ className }: { className?: string }) {
  const [index, setIndex] = useState<MoverList>("IBOV");
  const query = useTerminalSectors(index);
  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-16 font-medium">Desempenho por setor</h2>
        <MiniTabs
          label="Índice"
          options={(["IBOV", "IBRA", "SMLL"] as const).map((value) => ({
            value,
            label: value,
          }))}
          value={index as "IBOV" | "IBRA" | "SMLL"}
          onChange={setIndex}
        />
      </div>
      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando setores"
          className="grid flex-1 grid-cols-3 gap-2"
        >
          {Array.from({ length: 6 }, (_, item) => (
            <Skeleton key={item} className="rounded-tile h-16" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <p className="text-13 text-text-muted">Sem cotações do índice agora.</p>
      ) : (
        <>
          <ul className="flex flex-1 flex-wrap content-start gap-1.5">
            {query.data.map((sector) => (
              <li
                key={sector.sector}
                className="rounded-field flex min-w-[104px] flex-col justify-between gap-1 px-3 py-2.5"
                style={{
                  ...tileTone(sector.changePercent),
                  flexGrow: Math.max(1, sector.weight),
                  flexBasis: `${Math.max(104, sector.weight * 9)}px`,
                }}
                title={`${sector.count} ativos · ${formatShare(sector.weight, 1)} do índice`}
              >
                <span className="text-12 truncate font-medium">
                  {sector.sector}
                </span>
                <Change value={sector.changePercent} className="text-13" />
              </li>
            ))}
          </ul>
          <p className="text-12 text-text-muted mt-3">
            Variação do dia ponderada pelo peso de cada ação no índice. Tamanho
            = peso do setor.
          </p>
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- eventos

type CalendarItem = {
  date: string;
  title: string;
  detail: string;
  tag: string;
};

export function EventsCard({
  selection,
  className,
}: {
  selection: Selection;
  className?: string;
}) {
  const calendar = useTerminalCalendar();
  const dividends = useDividends();
  const asset = useTerminalAsset(selection.symbol, selection.assetClass);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  const items: CalendarItem[] = [];
  const seen = new Set<string>();
  for (const item of asset.data?.dividends?.upcoming ?? []) {
    const date = item.payDate ?? item.exDate;
    const key = `${selection.symbol}|${date}|${item.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      date,
      title: `${selection.symbol} · ${item.kind === "jcp" ? "JCP" : item.kind === "rendimento" ? "Rendimento" : "Dividendo"}`,
      detail: `${formatPerShare(item.value)} por cota · ${item.payDate ? "pagamento" : `data-com ${formatDayMonth(item.exDate)}`}`,
      tag: "Provento",
    });
  }
  for (const payment of dividends.data?.payments ?? []) {
    if (payment.status !== "announced") continue;
    const date = payment.payDate ?? payment.exDate;
    if (date < today) continue;
    const key = `${payment.symbol}|${date}|${payment.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      date,
      title: `${payment.symbol} · na sua carteira`,
      detail: `${formatPerShare(payment.perShare)} por cota`,
      tag: "Provento",
    });
  }
  for (const event of calendar.data ?? [])
    items.push({
      date: event.date,
      title: event.label,
      detail: event.detail,
      tag: "IBGE",
    });
  items.sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-3 font-medium">Próximos eventos</h2>
      {calendar.isPending && dividends.isPending ? (
        <RowsSkeleton rows={4} label="Carregando eventos" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nada nos próximos dias"
          description="Proventos anunciados e divulgações do IBGE aparecem aqui."
        />
      ) : (
        <ul className="flex-1 space-y-1">
          {items.slice(0, 6).map((item) => {
            const [day, month] = formatDayMonth(item.date).split(" ");
            return (
              <li
                key={`${item.date}|${item.title}`}
                className="flex items-center gap-3 py-1.5"
              >
                <span className="bg-surface-sunken rounded-field grid w-11 shrink-0 place-items-center py-1 leading-tight">
                  <span className="text-14 font-medium tabular-nums">
                    {day}
                  </span>
                  <span className="text-11 text-text-muted uppercase">
                    {month}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-14 block truncate font-medium">
                    {item.title}
                  </span>
                  <span className="text-12 text-text-muted block truncate tabular-nums">
                    {item.detail}
                  </span>
                </span>
                <span className="border-border text-text-muted text-11 shrink-0 rounded-full border px-2 py-0.5">
                  {item.tag}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
