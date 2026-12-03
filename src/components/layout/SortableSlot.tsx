"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { EyeOff, GripVertical, Pencil } from "lucide-react";

import { cn } from "@/lib/cn";

type SortableSlotProps = {
  id: string;
  /** Titulo do widget, usado no rotulo da alca. */
  title: string;
  /** Geometria da posicao no bento — nunca do widget. */
  className?: string;
  children: React.ReactNode;
  /** Tira o widget do painel. */
  onHide?: () => void;
  /** Widget oculto: nao arrasta nem recebe drop. */
  disabled?: boolean;
  /** Este card esta em edicao: balanca, mostra a alca e trava o conteudo. */
  editing?: boolean;
  /** Poe este card em edicao — o lapis. */
  onToggleEdit?: () => void;
  /** Alca de redimensionar, posicionada por quem a cria. So no modo de edicao. */
  handle?: React.ReactNode;
  /** Defasagem do balanco, para os cards nao balancarem em unissono. */
  jiggleDelay?: string;
};

/**
 * Posicao arrastavel do bento.
 *
 * **O slot e a geometria, o widget e o conteudo.** Arrastar troca qual widget
 * ocupa qual posicao; as classes de coluna, linha e altura ficam aqui e nao
 * viajam com o card. E o que permite um widget da coluna esquerda assumir a
 * altura da coluna direita ao ser solto la.
 *
 * Dois acionadores para o mesmo arraste, de proposito:
 *
 * - **ponteiro** no card inteiro, com os 8px de folga do `PointerSensor` —
 *   sem eles, clicar num botao dentro do card viraria inicio de arraste;
 * - **teclado** numa alca dedicada, que so aparece no hover ou no foco.
 *
 * Nao dava para servir os dois pelo mesmo no. O card e um contêiner com
 * links e botoes dentro; torna-lo focavel com `role="button"` aninharia
 * controle dentro de controle. A alca resolve: e um `<button>` de verdade,
 * alcancavel por Tab, e o unico no que o `KeyboardSensor` observa.
 */
export function SortableSlot({
  id,
  title,
  className,
  children,
  onHide,
  disabled,
  editing = false,
  onToggleEdit,
  handle,
  jiggleDelay,
}: SortableSlotProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
    isOver,
  } = useSortable({
    id,
    disabled,
    /**
     * Sem FLIP nos vizinhos. As posicoes do bento tem tamanhos muito
     * diferentes entre si, e a animacao de deslocamento das estrategias
     * prontas do dnd-kit pressupoe itens de tamanho parecido — aplicada aqui,
     * ela arrasta os vizinhos para fora do grid durante o gesto.
     */
    animateLayoutChanges: () => false,
  });

  /**
   * O dnd-kit tipa `listeners` como `Record<string, Function>` — precisa, para
   * cobrir qualquer sensor. Separar o acionador de ponteiro do de teclado
   * custa esta reafirmacao de tipo; passar `{...listeners}` inteiro nos dois
   * nos custaria dois acionadores concorrentes no mesmo gesto.
   */
  const onPointerDown = listeners?.onPointerDown as
    | React.PointerEventHandler<HTMLDivElement>
    | undefined;
  const onKeyDown = listeners?.onKeyDown as
    | React.KeyboardEventHandler<HTMLButtonElement>
    | undefined;

  return (
    <div
      ref={setNodeRef}
      onPointerDown={onPointerDown}
      style={{
        // `Translate`, nao `Transform`: escala em card com grafico dentro
        // borra o texto e desalinha o eixo do Recharts.
        // Com a copia flutuante (`DragOverlay`) seguindo o ponteiro, o no
        // original fica parado no lugar previsto, servindo de contorno.
        transform: isDragging ? undefined : CSS.Translate.toString(transform),
        animationDelay: jiggleDelay,
      }}
      className={cn(
        /**
         * `min-w-0` nao e detalhe: item de grid nasce com `min-width: auto` e
         * se recusa a encolher abaixo do proprio conteudo. Sem isto o heatmap
         * de 477px empurra a coluna inteira para fora do card em vez de rolar
         * dentro dele.
         */
        "group/slot relative min-w-0 cursor-grab touch-none",
        // Sombra so aqui: o card arrastado e o unico que de fato flutua.
        isDragging && "cursor-grabbing [&_*]:pointer-events-none",
        editing && !isDragging && "jiggle",
        className,
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        aria-roledescription="widget arrastável"
        aria-label={`Mover ${title}`}
        onKeyDown={onKeyDown}
        className={cn(
          "border-border bg-surface-dock text-text-muted absolute -top-2 -left-2 z-10",
          "grid size-7 place-items-center rounded-full border opacity-0 transition-opacity",
          // `focus:` alem de `focus-visible:`: a alca precisa aparecer tambem
          // quando o foco chega por codigo, sem gesto de teclado antes.
          "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
          "hover:text-text",
          (isDragging || editing) && "opacity-100",
        )}
      >
        <GripVertical size={14} strokeWidth={2} aria-hidden />
      </button>

      {onHide && (
        <button
          type="button"
          aria-label={`Ocultar ${title}`}
          title="Ocultar do painel"
          // Sem isto o clique comecaria um arraste no card.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onHide}
          className={cn(
            "border-border bg-surface-dock text-text-muted absolute -top-2 left-6 z-10",
            "press grid size-7 place-items-center rounded-full border opacity-0",
            "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
            "hover:text-text",
            editing && "opacity-100",
            isDragging && "hidden",
          )}
        >
          <EyeOff size={13} strokeWidth={2} aria-hidden />
        </button>
      )}

      {/* Só entra no modo. Para sair, a barra "Concluir" ou Esc — um ✓ em cada card seria ruído. */}
      {onToggleEdit && !editing && (
        <button
          type="button"
          aria-label={`Redimensionar ${title}`}
          title="Redimensionar"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggleEdit}
          className={cn(
            "border-border bg-surface-dock text-text-muted hover:text-text absolute -top-2 -right-2 z-10",
            "press grid size-7 place-items-center rounded-full border opacity-0",
            "group-hover/slot:opacity-100 focus:opacity-100 focus-visible:opacity-100",
            isDragging && "hidden",
          )}
        >
          <Pencil size={13} strokeWidth={2} aria-hidden />
        </button>
      )}

      {editing && !isDragging && handle}

      {/*
        O alvo do drop precisa de indicacao propria: como nenhum vizinho se
        desloca durante o gesto, sem isto nada diz onde o card vai cair.
        `outline` e nao `border` para nao empurrar 1px de layout.
      */}
      <div
        aria-hidden
        className={cn(
          "rounded-card outline-focus pointer-events-none absolute inset-0 z-10 outline-2 outline-offset-2",
          isOver && !isDragging ? "opacity-100" : "opacity-0",
        )}
      />

      {/*
        No modo de edicao o conteudo trava: o clique no card e para arrastar,
        nao para trocar o periodo do grafico. Contorno tracejado diz que o
        card esta solto.
      */}
      <div
        inert={editing || isDragging}
        className={cn(
          "rounded-card h-full w-full transition-opacity duration-[var(--duration-hover)]",
          editing && "outline-up/60 pointer-events-none outline-1 outline-offset-2 outline-dashed",
          // O card some e fica o contorno: e onde ele cai se soltar agora.
          isDragging && "opacity-0",
        )}
      >
        {children}
      </div>

      {isDragging && (
        <div
          aria-hidden
          className="border-up/60 bg-up/5 rounded-card text-13 text-up pointer-events-none absolute inset-0 grid place-items-center border-2 border-dashed font-medium"
        >
          Solte aqui
        </div>
      )}
    </div>
  );
}
