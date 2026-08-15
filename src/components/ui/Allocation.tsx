import { cn } from "@/lib/cn";
import type { AllocationSlice, AssetClass } from "@/types/domain";

/**
 * Classes escritas por extenso — o Tailwind não gera classe montada em tempo
 * de execução. A mesma cor serve à bolinha da legenda e ao segmento da barra,
 * que é o que permite ler um pelo outro.
 */
export const ASSET_COLOR: Record<AssetClass, string> = {
  stocks: "bg-asset-stocks",
  etf: "bg-asset-etf",
  reit: "bg-asset-reit",
  fixed: "bg-asset-fixed",
  crypto: "bg-asset-crypto",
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
