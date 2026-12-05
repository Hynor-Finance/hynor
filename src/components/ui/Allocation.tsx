import { cn } from "@/lib/cn";
import type { AllocationSlice, AssetClass } from "@/types/domain";

/**
 * Classes escritas por extenso — o Tailwind não gera classe montada em tempo
 * de execução. A mesma cor serve à bolinha da legenda, ao segmento da barra e
 * à fatia do donut, que é o que permite ler um pelo outro.
 */
export const ASSET_COLOR: Record<AssetClass, string> = {
  stocks: "bg-asset-stocks",
  etf: "bg-asset-etf",
  reit: "bg-asset-reit",
  fixed: "bg-asset-fixed",
  crypto: "bg-asset-crypto",
  bdr: "bg-asset-bdr",
  "stocks-us": "bg-asset-stocks-us",
  "reits-us": "bg-asset-reits-us",
  funds: "bg-asset-funds",
  pension: "bg-asset-pension",
  cash: "bg-asset-cash",
  treasury: "bg-asset-treasury",
  other: "bg-asset-other",
};

/** Mesmas cores como traço, para os arcos SVG do donut. */
export const ASSET_STROKE: Record<AssetClass, string> = {
  stocks: "stroke-asset-stocks",
  etf: "stroke-asset-etf",
  reit: "stroke-asset-reit",
  fixed: "stroke-asset-fixed",
  crypto: "stroke-asset-crypto",
  bdr: "stroke-asset-bdr",
  "stocks-us": "stroke-asset-stocks-us",
  "reits-us": "stroke-asset-reits-us",
  funds: "stroke-asset-funds",
  pension: "stroke-asset-pension",
  cash: "stroke-asset-cash",
  treasury: "stroke-asset-treasury",
  other: "stroke-asset-other",
};

/**
 * Barra de alocação.
 *
 * Segmentos proporcionais, totalmente arredondados e **separados por gap** —
 * uma barra contínua lê muito pior. As larguras usam `flex-grow` com
 * `flex-basis: 0`, então o gap sai da largura total sem distorcer as
 * proporções entre segmentos.
 *
 * `aria-hidden` porque a barra é a mesma informação da legenda logo abaixo,
 * dita de outro jeito — anunciar as duas seria repetir cinco valores.
 */
export function AllocationBar({
  allocation,
  className,
}: {
  allocation: AllocationSlice[];
  className?: string;
}) {
  return (
    <div className={cn("flex h-2 gap-[3px]", className)} aria-hidden>
      {allocation.map((slice) => (
        <span
          key={slice.assetClass}
          style={{ flexGrow: slice.share }}
          className={cn("basis-0 rounded-full", ASSET_COLOR[slice.assetClass])}
        />
      ))}
    </div>
  );
}
