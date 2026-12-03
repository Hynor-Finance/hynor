"use client";

import { Check, Plus, RotateCcw } from "lucide-react";

import { CATALOG } from "@/components/layout/BentoGrid";
import { HEADER_ACTION } from "@/components/layout/Header";
import { Popover } from "@/components/ui/Popover";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/layout-store";

/**
 * "Adicionar widget": escolhe o que aparece no painel.
 *
 * Cada linha liga e desliga um widget. O oculto recolhe e os vizinhos ocupam
 * o espaco; religar devolve o card ao lugar dele na ordem.
 */
export function WidgetPicker() {
  const hidden = useLayoutStore((state) => state.hidden);
  const setHidden = useLayoutStore((state) => state.setHidden);
  const reset = useLayoutStore((state) => state.reset);

  const hiddenCount = CATALOG.filter((widget) => hidden.includes(widget.id)).length;

  return (
    <Popover
      label="Adicionar widget"
      triggerClassName={HEADER_ACTION}
      panelClassName="w-[300px]"
      trigger={
        <>
          <span className="max-lg:sr-only">Adicionar widget</span>
          <Plus size={18} strokeWidth={2} aria-hidden />
          {hiddenCount > 0 && (
            <span className="text-12 bg-up/15 text-up grid h-5 min-w-5 place-items-center rounded-full px-1.5 max-lg:hidden">
              {hiddenCount}
            </span>
          )}
        </>
      }
    >
      {() => (
        <>
          <p className="text-13 text-text-muted px-3 pt-2 pb-1.5">
            Escolha o que aparece no painel
          </p>

          <ul>
            {CATALOG.map((widget) => {
              const visible = !hidden.includes(widget.id);

              return (
                <li key={widget.id}>
                  <button
                    type="button"
                    aria-pressed={visible}
                    onClick={() => setHidden(widget.id, visible)}
                    className="text-14 hover:bg-surface flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-left transition-colors"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border transition-colors",
                        visible ? "border-up bg-up/20 text-up" : "border-border text-transparent",
                      )}
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span className={visible ? "text-text" : "text-text-muted"}>{widget.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <span aria-hidden className="bg-border my-1.5 block h-px" />

          <button
            type="button"
            onClick={reset}
            className="text-13 text-text-muted hover:text-text hover:bg-surface flex w-full items-center gap-3 rounded-full px-3 py-2.5 transition-colors"
          >
            <RotateCcw size={14} strokeWidth={2} aria-hidden />
            Restaurar painel original
          </button>
        </>
      )}
    </Popover>
  );
}
