import { ChartPie } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatShare } from "@/lib/format";

/**
 * "% na carteira": participacao real e meta no mesmo lugar.
 *
 * Duas colunas separadas obrigavam o olho a atravessar a linha para comparar
 * dois numeros que so existem um em funcao do outro. Juntos, a comparacao e
 * imediata: 30% / 20% le como "passou".
 *
 * A meta vai em `--color-text-muted` — hierarquia, nao decoracao: o numero da
 * esquerda e o fato, o da direita e a referencia.
 */
export function ShareVsTarget({
  share,
  target,
  className,
  digits = 0,
}: {
  share: number;
  target: number | null;
  className?: string;
  digits?: number;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <ChartPie size={14} strokeWidth={2} aria-hidden className="text-text-muted shrink-0" />
      <span data-sensitive className="font-medium">
        {formatShare(share, digits)}
      </span>
      {target !== null && (
        <>
          <span aria-hidden className="text-text-muted">
            /
          </span>
          <span className="text-text-muted">
            <span className="sr-only">meta de </span>
            {formatShare(target, digits)}
          </span>
        </>
      )}
    </span>
  );
}
