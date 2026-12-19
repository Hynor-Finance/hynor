"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bitcoin,
  Building2,
  CircleDollarSign,
  ChevronLeft,
  ChevronRight,
  Globe,
  LayoutGrid,
  Search,
  Star,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { useTerminalAssets, useTerminalSectors } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatShare } from "@/lib/format";
import type { TerminalAssetRow, TerminalUniverse } from "@/types/domain";

import { MoversCard } from "./MarketCards";
import { MarketStatus } from "./MarketStatus";
import {
  assetHref,
  Change,
  formatCompactMoney,
  formatQuote,
  Sparkline,
  TerminalLogo,
  UNIVERSES,
  useWatchToggle,
  type Selection,
} from "./shared";

const TAB_ICON: Record<TerminalUniverse, typeof BarChart3> = {
  acoes: BarChart3,
  fiis: Building2,
  etfs: LayoutGrid,
  bdrs: Globe,
  stocks: CircleDollarSign,
  reits: Warehouse,
  cripto: Bitcoin,
  indices: TrendingUp,
};

const NOUN: Record<TerminalUniverse, string> = {
  acoes: "ações",
  fiis: "FIIs",
  etfs: "ETFs",
  bdrs: "BDRs",
  stocks: "ações americanas",
  reits: "REITs",
  cripto: "criptoativos",
  indices: "índices e moedas",
};

const DESCRIPTION: Record<TerminalUniverse, string> = {
  acoes: "As ações dos índices IBOV, IBrA e SMLL da B3",
  fiis: "Os fundos imobiliários do IFIX",
  etfs: "Os ETFs mais negociados da B3",
  bdrs: "Os BDRs do índice BDRX",
  stocks: "As maiores ações negociadas nos EUA, em dólar",
  reits: "Os maiores fundos imobiliários dos EUA, em dólar",
  cripto: "Criptoativos negociados em reais",
  indices: "Índices da B3, dos EUA e câmbio",
};

type SortKey =
  | "symbol"
  | "price"
  | "changePercent"
  | "change1m"
  | "changeYtd"
  | "change12m"
  | "weight"
  | "turnover";

const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

function sortValue(
  row: TerminalAssetRow,
  key: SortKey,
): number | string | null {
  if (key === "symbol") return row.symbol;
  if (key === "price") return Number(row.price);
  if (key === "weight") return row.indexes[0]?.weight ?? null;
  if (key === "turnover")
    return row.turnover === null ? null : Number(row.turnover);
  return row[key];
}

/** Páginas com reticências: 1 2 3 4 5 … 15, ou 1 … 7 8 9 … 15. */
function pageList(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 4) [2, 3, 4, 5].forEach((page) => pages.add(page));
  if (current >= total - 3)
    [total - 4, total - 3, total - 2, total - 1].forEach((page) =>
      pages.add(page),
    );
  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);
  return sorted.flatMap((page, index) =>
    index > 0 && page - sorted[index - 1]! > 1
      ? (["gap", page] as const)
      : [page],
  );
}

function SortHeader({
  label,
  column,
  sort,
  onSort,
  align = "right",
}: {
  label: string;
  column: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" } | null;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = sort?.key === column;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className={align === "left" ? "text-left" : "text-right"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "hover:text-text inline-flex items-center gap-1 whitespace-nowrap",
          active && "text-text",
        )}
      >
        {label}
        <Icon className="size-3" aria-hidden />
      </button>
    </th>
  );
}

const SELECT =
  "border-border bg-surface text-13 hover:border-focus focus:border-focus h-10 rounded-full border px-3.5 pr-8 font-medium outline-none";

// ------------------------------------------------------------------ tabela

function AssetsTable({ universe }: { universe: TerminalUniverse }) {
  const router = useRouter();
  const query = useTerminalAssets(universe);
  const watch = useWatchToggle();
  const [text, setText] = useState("");
  const [sector, setSector] = useState("");
  const [index, setIndex] = useState("");
  const [sort, setSort] = useState<{
    key: SortKey;
    dir: "asc" | "desc";
  } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const rows = query.data ?? [];
  const sectors = [
    ...new Set(rows.flatMap((row) => (row.sector ? [row.sector] : []))),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const indexes = [
    ...new Set(rows.flatMap((row) => row.indexes.map((item) => item.index))),
  ];
  const hasWeight = rows.some((row) => row.indexes.length > 0);
  const hasTurnover = rows.some((row) => row.turnover !== null);

  const needle = fold(text.trim());
  const filtered = rows.filter(
    (row) =>
      (!needle ||
        fold(row.symbol).includes(needle) ||
        fold(row.name).includes(needle)) &&
      (!sector || row.sector === sector) &&
      (!index || row.indexes.some((item) => item.index === index)),
  );
  const sorted = sort
    ? [...filtered].sort((a, b) => {
        const left = sortValue(a, sort.key);
        const right = sortValue(b, sort.key);
        // Sem valor vai para o fim, nos dois sentidos.
        if (left === null) return 1;
        if (right === null) return -1;
        const order =
          typeof left === "string"
            ? left.localeCompare(String(right))
            : left - (right as number);
        return sort.dir === "asc" ? order : -order;
      })
    : filtered;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * pageSize, current * pageSize);

  function onSort(key: SortKey) {
    setSort((previous) =>
      previous?.key === key
        ? { key, dir: previous.dir === "desc" ? "asc" : "desc" }
        : { key, dir: key === "symbol" ? "asc" : "desc" },
    );
    setPage(1);
  }

  const open = (selection: Selection) => router.push(assetHref(selection));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-[340px]">
          <Search
            className="text-text-muted pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden
          />
          <input
            type="search"
            aria-label="Buscar por ticker ou nome"
            placeholder="Buscar por ticker ou nome…"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setPage(1);
            }}
            className="border-border bg-surface text-14 placeholder:text-text-muted focus:border-focus h-10 w-full rounded-full border pr-4 pl-10 outline-none"
          />
        </div>
        {sectors.length > 1 ? (
          <select
            aria-label="Setor"
            value={sector}
            onChange={(event) => {
              setSector(event.target.value);
              setPage(1);
            }}
            className={SELECT}
          >
            <option value="">Todos os setores</option>
            {sectors.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        ) : null}
        {indexes.length > 1 ? (
          <select
            aria-label="Índice"
            value={index}
            onChange={(event) => {
              setIndex(event.target.value);
              setPage(1);
            }}
            className={SELECT}
          >
            <option value="">Todos os índices</option>
            {indexes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando ativos"
          className="space-y-3"
        >
          {Array.from({ length: 10 }, (_, item) => (
            <Skeleton key={item} className="h-10 rounded-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div
            className={cn(
              "-mx-2 overflow-x-auto transition-opacity",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            <table className="text-13 w-full min-w-[860px] tabular-nums">
              <thead>
                <tr className="text-12 text-text-muted [&>th]:px-2 [&>th]:pb-3 [&>th]:font-medium">
                  <SortHeader
                    label="Ativo"
                    column="symbol"
                    sort={sort}
                    onSort={onSort}
                    align="left"
                  />
                  <SortHeader
                    label="Preço"
                    column="price"
                    sort={sort}
                    onSort={onSort}
                  />
                  <SortHeader
                    label="Var. dia"
                    column="changePercent"
                    sort={sort}
                    onSort={onSort}
                  />
                  <SortHeader
                    label="Var. 1M"
                    column="change1m"
                    sort={sort}
                    onSort={onSort}
                  />
                  <SortHeader
                    label="No ano"
                    column="changeYtd"
                    sort={sort}
                    onSort={onSort}
                  />
                  <SortHeader
                    label="12 meses"
                    column="change12m"
                    sort={sort}
                    onSort={onSort}
                  />
                  {hasWeight ? (
                    <SortHeader
                      label="Peso"
                      column="weight"
                      sort={sort}
                      onSort={onSort}
                    />
                  ) : null}
                  {hasTurnover ? (
                    <SortHeader
                      label="Volume"
                      column="turnover"
                      sort={sort}
                      onSort={onSort}
                    />
                  ) : null}
                  <th className="text-left">1 mês</th>
                  <th>
                    <span className="sr-only">Acompanhar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="text-text-muted py-10 text-center"
                    >
                      Nenhum ativo com estes filtros.
                    </td>
                  </tr>
                ) : (
                  visible.map((row) => {
                    const selection = {
                      symbol: row.symbol,
                      assetClass: row.assetClass,
                    };
                    const watched = watch.isWatched(selection);
                    return (
                      <tr
                        key={row.symbol}
                        onClick={() => open(selection)}
                        className="border-border hover:bg-surface-sunken cursor-pointer border-t text-right transition-colors [&>td]:px-2 [&>td]:py-2.5"
                      >
                        <td className="text-left">
                          <Link
                            href={assetHref(selection)}
                            onClick={(event) => event.stopPropagation()}
                            className="flex min-w-0 items-center gap-3"
                          >
                            <TerminalLogo selection={selection} />
                            <span className="min-w-0">
                              <span className="text-14 block font-medium">
                                {row.symbol}
                              </span>
                              <span className="text-12 text-text-muted block max-w-[220px] truncate">
                                {row.segment
                                  ? `${row.name} · ${row.segment}`
                                  : row.name}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td className="font-medium whitespace-nowrap">
                          {formatQuote(row.price, row.currency)}
                        </td>
                        <td>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5",
                              row.changePercent > 0
                                ? "bg-up/10"
                                : row.changePercent < 0
                                  ? "bg-down/10"
                                  : "bg-text/5",
                            )}
                          >
                            <Change value={row.changePercent} />
                          </span>
                        </td>
                        <td>
                          {row.change1m === null ? (
                            "—"
                          ) : (
                            <Change value={row.change1m} />
                          )}
                        </td>
                        <td>
                          {row.changeYtd === null ? (
                            "—"
                          ) : (
                            <Change value={row.changeYtd} />
                          )}
                        </td>
                        <td>
                          {row.change12m === null ? (
                            "—"
                          ) : (
                            <Change value={row.change12m} />
                          )}
                        </td>
                        {hasWeight ? (
                          <td>
                            {row.indexes[0]
                              ? formatShare(row.indexes[0].weight, 2)
                              : "—"}
                          </td>
                        ) : null}
                        {hasTurnover ? (
                          <td className="whitespace-nowrap">
                            {row.turnover === null
                              ? "—"
                              : formatCompactMoney(row.turnover, row.currency)}
                          </td>
                        ) : null}
                        <td className="text-left">
                          <Sparkline values={row.spark} />
                        </td>
                        <td>
                          <button
                            type="button"
                            disabled={!watch.ready || watch.saving}
                            aria-pressed={watched}
                            aria-label={
                              watched
                                ? `Remover ${row.symbol} da lista de acompanhamento`
                                : `Acompanhar ${row.symbol}`
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              watch.toggle(selection);
                            }}
                            className="text-text-muted hover:text-text grid size-8 place-items-center rounded-full disabled:opacity-50"
                          >
                            <Star
                              className={cn(
                                "size-4",
                                watched && "fill-current text-text",
                              )}
                              aria-hidden
                            />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="text-13 text-text-muted mt-4 flex flex-wrap items-center justify-between gap-3 tabular-nums">
            <span>
              {sorted.length === 0
                ? `Nenhum de ${rows.length} ${NOUN[universe]}`
                : `Mostrando ${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, sorted.length)} de ${sorted.length} ${NOUN[universe]}`}
            </span>
            {pages > 1 ? (
              <nav aria-label="Páginas" className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(current - 1)}
                  disabled={current === 1}
                  aria-label="Página anterior"
                  className="border-border hover:border-focus grid size-8 place-items-center rounded-full border disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                {pageList(current, pages).map((item, position) =>
                  item === "gap" ? (
                    <span key={`gap-${position}`} className="px-1">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-current={item === current ? "page" : undefined}
                      className={cn(
                        "size-8 rounded-full font-medium",
                        item === current
                          ? "bg-text text-bg"
                          : "hover:text-text hover:bg-surface-sunken",
                      )}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => setPage(current + 1)}
                  disabled={current === pages}
                  aria-label="Próxima página"
                  className="border-border hover:border-focus grid size-8 place-items-center rounded-full border disabled:opacity-40"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </nav>
            ) : null}
            <label className="flex items-center gap-2">
              Itens por página
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                className={cn(SELECT, "text-text h-8")}
              >
                {[10, 25, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------ lateral

const MARKET_NOW = ["IBOV", "DÓLAR", "IFIX", "S&P 500"];

function MarketNowCard() {
  const query = useTerminalAssets("indices");
  const rows = MARKET_NOW.flatMap(
    (symbol) => query.data?.find((row) => row.symbol === symbol) ?? [],
  );
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-16 font-medium">Mercado agora</h2>
        <MarketStatus market="b3" />
      </div>
      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando mercado"
          className="space-y-3"
        >
          {MARKET_NOW.map((item) => (
            <Skeleton key={item} className="h-6 rounded-full" />
          ))}
        </div>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.symbol}>
              <Link
                href={assetHref({ symbol: row.symbol, assetClass: "index" })}
                className="hover:bg-surface-sunken rounded-field -mx-2 flex items-center justify-between gap-3 px-2 py-1.5 tabular-nums"
              >
                <span className="text-14 font-medium">
                  {row.name === "Dólar comercial"
                    ? "Dólar"
                    : row.symbol === "IBOV"
                      ? "Ibovespa"
                      : row.symbol}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-14">
                    {formatQuote(row.price, row.currency)}
                  </span>
                  <Change
                    value={row.changePercent}
                    className="text-13 w-16 justify-end"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Barras de variação por setor do Ibovespa, da maior alta à maior baixa. */
function SectorBarsCard() {
  const query = useTerminalSectors("IBOV");
  const sectors = [...(query.data ?? [])].sort(
    (a, b) => b.changePercent - a.changePercent,
  );
  const max = Math.max(
    0.5,
    ...sectors.map((sector) => Math.abs(sector.changePercent)),
  );
  return (
    <Card>
      <h2 className="text-16 mb-3 font-medium">Variação por setor</h2>
      {query.isPending ? (
        <div
          role="status"
          aria-busy
          aria-label="Carregando setores"
          className="space-y-3"
        >
          {Array.from({ length: 6 }, (_, item) => (
            <Skeleton key={item} className="h-4 rounded-full" />
          ))}
        </div>
      ) : (
        <ul className="space-y-2">
          {sectors.map((sector) => (
            <li
              key={sector.sector}
              className="grid grid-cols-[1fr_72px_64px] items-center gap-3"
            >
              <span className="text-13 truncate">{sector.sector}</span>
              <span className="bg-surface-sunken h-1.5 overflow-hidden rounded-full">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    sector.changePercent >= 0 ? "bg-up" : "bg-down",
                  )}
                  style={{
                    width: `${Math.max(6, (Math.abs(sector.changePercent) / max) * 100)}%`,
                  }}
                />
              </span>
              <Change
                value={sector.changePercent}
                className="text-13 justify-end"
              />
            </li>
          ))}
        </ul>
      )}
      <p className="text-12 text-text-muted mt-3">
        Ibovespa, ponderado pelo peso de cada ação.
      </p>
    </Card>
  );
}

// ------------------------------------------------------------------ página

const isUniverse = (value: string | null): value is TerminalUniverse =>
  UNIVERSES.some((item) => item.value === value);

export function AssetsBrowser() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get("aba");
  const universe: TerminalUniverse = isUniverse(raw) ? raw : "acoes";
  const current = UNIVERSES.find((item) => item.value === universe)!;

  return (
    <div className="gap-gutter grid grid-cols-1 xl:grid-cols-12">
      <Card className="min-w-0 xl:col-span-9">
        <Link
          href="/investimentos/terminal"
          className="text-13 text-text-muted hover:text-text mb-2 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Terminal
        </Link>
        <h2 className="text-26 font-medium">{current.label}</h2>
        <p className="text-14 text-text-muted mt-1">
          {DESCRIPTION[universe]}, com cotação e variações.
        </p>

        <div
          role="tablist"
          aria-label="Classe de ativo"
          className="my-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
        >
          {UNIVERSES.map((option) => {
            const Icon = TAB_ICON[option.value];
            const active = option.value === universe;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  router.replace(`${pathname}?aba=${option.value}`, {
                    scroll: false,
                  })
                }
                className={cn(
                  "rounded-tile text-14 flex h-11 items-center justify-center gap-2 border font-medium transition-colors",
                  active
                    ? "bg-text text-bg border-transparent"
                    : "border-border text-text-muted hover:text-text hover:border-focus",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {option.label}
              </button>
            );
          })}
        </div>

        <AssetsTable key={universe} universe={universe} />
      </Card>

      <div className="gap-gutter grid content-start md:grid-cols-2 xl:col-span-3 xl:grid-cols-1">
        <MarketNowCard />
        <MoversCard
          key={universe}
          universe={universe}
          current={{ symbol: "", assetClass: "stocks" }}
          onSelect={(selection) => router.push(assetHref(selection))}
        />
        <SectorBarsCard />
      </div>
    </div>
  );
}
