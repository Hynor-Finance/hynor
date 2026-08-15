"use client";

import { Minus, Plus, RotateCcw, Trash2 } from "lucide-react";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { Card } from "@/components/ui/Card";
import { AllocationDonut } from "@/components/widgets/AllocationBreakdown/Donut";
import { ASSET_CLASS_LABEL, labelOf } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatShare } from "@/lib/format";
import { totalTarget } from "@/lib/target-allocation";
import { TARGET_STEP, useTargetAllocationStore } from "@/stores/target-allocation-store";
import { ASSET_CLASSES, type AssetClass } from "@/types/domain";

const STEPPER =
  "border-border bg-surface hover:border-focus text-text-muted hover:text-text grid size-8 shrink-0 place-items-center rounded-full border transition-colors disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text-muted";

/**
 * Distribuicao-alvo da carteira.
 *
 * Grava direto no store persistido, sem botao de salvar: cada toque no mais ou
 * no menos ja e a decisao, e um "salvar" so criaria um estado intermediario em
 * que a tabela da carteira mostra uma meta que o usuario acha que mudou.
 *
 * O total nao e forcado a 100%. Somar 97% ou 105% e um estado legitimo no meio
 * da edicao — a tela diz o que falta, mas nao sequestra o foco nem reescreve o
 * numero de ninguem.
 */
export function TargetAllocation({ className }: { className?: string }) {
  const targets = useTargetAllocationStore((state) => state.targets);
  const setPercent = useTargetAllocationStore((state) => state.setPercent);
  const step = useTargetAllocationStore((state) => state.step);
  const add = useTargetAllocationStore((state) => state.add);
  const remove = useTargetAllocationStore((state) => state.remove);
  const reset = useTargetAllocationStore((state) => state.reset);

  const total = totalTarget(targets);
  const chosen = new Set(targets.map((target) => target.assetClass));
  const available = ASSET_CLASSES.filter((assetClass) => !chosen.has(assetClass));

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-16 font-medium">Metas por classe</h2>
          <p className="text-13 text-text-muted mt-1 max-w-[62ch]">
            Defina a porcentagem ideal para cada tipo de ativo que você quer ter. É com base nela
            que a carteira mostra se cada classe está acima ou abaixo da meta.
          </p>
        </div>

        <button
          type="button"
          onClick={reset}
          className="text-13 text-text-muted hover:text-text flex shrink-0 items-center gap-1.5 transition-colors"
        >
          <RotateCcw size={14} strokeWidth={2} aria-hidden />
          Restaurar padrão
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr] lg:items-center">
        <div className="relative mx-auto size-[240px] shrink-0 lg:mx-0">
          <AllocationDonut
            allocation={targets.map((target) => ({
              assetClass: target.assetClass,
              share: target.percent,
            }))}
            className="size-full"
          />
          <p className="absolute inset-0 grid place-items-center text-center">
            <span>
              <span className="text-24 block font-semibold">{formatShare(total)}</span>
              <span className="text-12 text-text-muted block">definidos</span>
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {targets.map((target) => (
              <li key={target.assetClass} className="flex items-center gap-2">
                <div className="border-border bg-surface-sunken flex h-14 flex-1 items-center gap-3 rounded-full border px-4">
                  <span
                    aria-hidden
                    className={cn(
                      "size-3 shrink-0 rounded-[4px]",
                      ASSET_COLOR[target.assetClass],
                    )}
                  />
                  <span className="text-14 min-w-0 flex-1 truncate">
                    {labelOf(target.assetClass)}
                  </span>

                  <button
                    type="button"
                    onClick={() => step(target.assetClass, -TARGET_STEP)}
                    disabled={target.percent === 0}
                    aria-label={`Diminuir a meta de ${labelOf(target.assetClass)}`}
                    className={STEPPER}
                  >
                    <Minus size={16} strokeWidth={2} aria-hidden />
                  </button>

                  {/*
                    `inputMode="numeric"` e não `type="number"`: o campo de
                    número traz setas próprias, que brigam com os dois botões
                    ao lado, e aceita expoente e sinal, que aqui não existem.
                  */}
                  <span className="flex items-baseline gap-1">
                    <input
                      value={target.percent}
                      inputMode="numeric"
                      aria-label={`Meta de ${labelOf(target.assetClass)}, em por cento`}
                      onChange={(event) =>
                        setPercent(target.assetClass, Number(event.target.value.replace(/\D/g, "")))
                      }
                      className="text-16 w-9 bg-transparent text-right font-medium outline-none"
                    />
                    <span className="text-13 text-text-muted">%</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => step(target.assetClass, TARGET_STEP)}
                    disabled={target.percent === 100}
                    aria-label={`Aumentar a meta de ${labelOf(target.assetClass)}`}
                    className={STEPPER}
                  >
                    <Plus size={16} strokeWidth={2} aria-hidden />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => remove(target.assetClass)}
                  aria-label={`Remover ${labelOf(target.assetClass)} da distribuição`}
                  className="text-text-muted hover:text-down grid size-10 shrink-0 place-items-center rounded-full transition-colors"
                >
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          <div className="border-border bg-surface-sunken mt-2 flex flex-wrap items-center justify-between gap-4 rounded-card border p-4">
            {/*
              `<select>` nativo em vez de menu próprio: um menu exigiria
              gerenciar foco, Esc e clique fora para chegar ao que o select já
              faz — inclusive no leitor de tela do celular.
            */}
            <label className="flex items-center gap-2">
              <span className="text-14 flex items-center gap-2 font-medium">
                <Plus size={16} strokeWidth={2} aria-hidden />
                Adicionar tipo de ativo
              </span>
              <select
                value=""
                disabled={available.length === 0}
                onChange={(event) => add(event.target.value as AssetClass)}
                className="text-14 border-border bg-surface hover:border-focus h-9 rounded-full border px-3 transition-colors disabled:opacity-40"
              >
                <option value="" disabled>
                  {available.length === 0 ? "Todos já estão na lista" : "Escolher…"}
                </option>
                {available.map((assetClass) => (
                  <option key={assetClass} value={assetClass}>
                    {ASSET_CLASS_LABEL[assetClass]}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-14 flex items-center gap-2">
              <span className="text-text-muted">Total</span>
              {/*
                Verde só em 100%. A cor não carrega a informação sozinha: o
                número está do lado, e a frase abaixo diz o que falta.
              */}
              <span className={cn("font-semibold", total === 100 ? "text-up" : "text-text")}>
                {formatShare(total)}
              </span>
            </p>
          </div>

          {total !== 100 && (
            <p role="status" className="text-13 text-text-muted">
              {total < 100
                ? `Faltam ${formatShare(100 - total)} para fechar a distribuição.`
                : `A distribuição passou ${formatShare(total - 100)} de 100%.`}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
