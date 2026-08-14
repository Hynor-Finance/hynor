"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import { describeDate } from "@/lib/format";
import type { TradingDay } from "@/types/domain";

/**
 * Detalhamento diario da atividade.
 *
 * A tabela **nao e um extra**: e o caminho de acesso ao dado para quem nao
 * enxerga o grid. O heatmap sozinho comunica por cor e posicao, e nenhuma das
 * duas coisas chega a um leitor de tela.
 *
 * Usa `<dialog>` nativo em vez de overlay manual — fica com foco preso, Esc
 * para fechar e `inert` no resto da pagina sem uma linha de codigo.
 */
export function HeatmapModal({
  open,
  onClose,
  days,
}: {
  open: boolean;
  onClose: () => void;
  days: TradingDay[];
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Só os dias com operação: 210 linhas em branco não ajudam ninguém.
  const active = days.filter((day) => day.trades > 0).reverse();
  const total = active.reduce((sum, day) => sum + day.trades, 0);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="heatmap-modal-title"
      /*
       * `m-auto` não é decorativo. O `<dialog>` nativo se centraliza sozinho
       * via `margin: auto` do user-agent, mas o reset do Tailwind zera a
       * margem de todo elemento — sem isto o modal encosta no canto superior
       * esquerdo da janela.
       */
      className="bg-surface border-border text-text rounded-card m-auto max-h-[80dvh] w-[min(560px,90vw)] border p-0 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="border-border bg-surface sticky top-0 flex items-center justify-between gap-4 border-b px-6 py-4">
        <div>
          <h2 id="heatmap-modal-title" className="text-16 font-medium">
            Atividade de negociação
          </h2>
          <p className="text-13 text-text-muted mt-0.5">
            {active.length} dias com operação · {total} operações
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="text-text-muted hover:text-text grid size-9 shrink-0 place-items-center rounded-full transition-colors"
        >
          <X size={18} strokeWidth={2} aria-hidden />
        </button>
      </div>

      <div className="max-h-[60dvh] overflow-y-auto px-6 py-4">
        <table className="w-full border-collapse">
          <caption className="sr-only">
            Operações por dia nos últimos sete meses, do mais recente ao mais antigo
          </caption>
          <thead>
            <tr className="text-13 text-text-muted text-left">
              <th scope="col" className="border-border border-b pb-2 font-medium">
                Data
              </th>
              <th scope="col" className="border-border border-b pb-2 text-right font-medium">
                Operações
              </th>
            </tr>
          </thead>
          <tbody>
            {active.map((day) => (
              <tr key={day.date} className="border-border border-b last:border-b-0">
                <td className="text-14 py-2">{describeDate(day.date)}</td>
                <td data-sensitive className="text-14 py-2 text-right">
                  {day.trades}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  );
}
