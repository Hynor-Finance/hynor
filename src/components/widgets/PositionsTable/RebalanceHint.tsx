"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/cn";
import { formatCurrency, formatShare, toCents } from "@/lib/format";
import { rebalanceToTarget } from "@/lib/target-allocation";
import type { Decimal } from "@/types/domain";

/**
 * Meta do ativo, com a conta do rebalanceamento no hover.
 *
 * A pergunta que o numero sozinho nao responde e "quanto falta". A conta esta
 * em `rebalanceToTarget`: aportar nesta posicao muda o total junto, entao nao
 * basta a diferenca entre o valor atual e a fatia-alvo de hoje.
 *
 * `createPortal` para o `body` porque a tabela vive dentro de um contêiner com
 * `overflow-x: auto` — e um `overflow` em um eixo impede `visible` no outro,
 * entao qualquer balao posicionado dentro dela seria cortado. Posicao fixa,
 * calculada no momento em que o ponteiro ou o foco chega.
 */
export function RebalanceHint({
  value,
  total,
  target,
  digits = 2,
}: {
  value: Decimal;
  total: Decimal;
  target: number | null;
  digits?: number;
}) {
  const id = useId();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);

  if (target === null) return <span className="text-text-muted">—</span>;

  const rebalance = rebalanceToTarget(toCents(value), toCents(total), target);

  const show = (element: HTMLElement) => setAnchor(element.getBoundingClientRect());
  const hide = () => setAnchor(null);

  return (
    <>
      <button
        type="button"
        aria-describedby={anchor ? id : undefined}
        onMouseEnter={(event) => show(event.currentTarget)}
        onMouseLeave={hide}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={hide}
        className="decoration-text-faint hover:decoration-text-muted underline decoration-dotted underline-offset-4 transition-colors"
      >
        {formatShare(target, digits)}
      </button>

      {anchor && (
        <>
          {createPortal(
            <div
              id={id}
              role="tooltip"
              className="shadow-tooltip bg-surface-dock border-border rounded-card pointer-events-none fixed z-50 w-[248px] -translate-x-1/2 border p-4 text-left"
              style={{ top: anchor.bottom + 10, left: anchor.left + anchor.width / 2 }}
            >
              {/* Bico apontando para o número, como na tooltip do gráfico. */}
              <span
                aria-hidden
                className="bg-surface-dock border-border absolute -top-[6px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-t border-l"
              />

              <p className="text-13 relative">
                {rebalance === null
                  ? "Esta posição já está no balanceamento ideal."
                  : rebalance.action === "buy"
                    ? "Quanto preciso aportar para atingir o balanceamento ideal?"
                    : "Quanto preciso vender para atingir o balanceamento ideal?"}
              </p>

              {rebalance !== null && (
                <p
                  data-sensitive
                  className={cn(
                    "text-14 mt-3 inline-block rounded-full border px-3 py-1.5 font-semibold",
                    rebalance.action === "buy"
                      ? "border-up/40 text-up bg-up/10"
                      : "border-down/40 text-down bg-down/10",
                  )}
                >
                  {formatCurrency(rebalance.cents / 100)}
                </p>
              )}
            </div>,
            document.body,
          )}
        </>
      )}
    </>
  );
}
