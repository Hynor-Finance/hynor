import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { AssetDetail } from "@/components/terminal/AssetDetail";
import type { TerminalClass } from "@/types/domain";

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

type Props = {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function selectionOf({ params, searchParams }: Props) {
  const symbol = decodeURIComponent((await params).symbol)
    .trim()
    .toUpperCase()
    .slice(0, 20);
  const raw = (await searchParams).classe;
  const assetClass = CLASSES.find((item) => item === raw) ?? "stocks";
  return { symbol, assetClass };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { symbol } = await selectionOf(props);
  return { title: `${symbol} · Terminal · Hynor` };
}

/** Página de um ativo: gráfico, resumo, rentabilidade, proventos e a posição na carteira. */
export default async function AssetPage(props: Props) {
  const selection = await selectionOf(props);
  return (
    <Shell title={selection.symbol}>
      <AssetDetail
        key={`${selection.assetClass}|${selection.symbol}`}
        selection={selection}
      />
    </Shell>
  );
}
