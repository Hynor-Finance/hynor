"use client";

import { useEffect, useState } from "react";

import { ASSET_STROKE } from "@/components/ui/Allocation";
import type { AssetClass } from "@/types/domain";

/**
 * Donut de alocação, em SVG puro.
 *
 * Recharts entrega um `<PieChart>` pronto, mas traria junto uma árvore de
 * contexto, um `<svg>` focável e o `<title>` vazio que já custou uma parada de
 * foco muda na Etapa 9 — para cinco arcos estáticos, é peso sem contrapartida.
 * Aqui cada fatia é um `<circle>` com `stroke-dasharray`: o traço desenha o
 * arco, o vão desenha o resto.
 *
 * `aria-hidden` porque a legenda ao lado diz as mesmas cinco proporções em
 * texto. Anunciar as duas seria repetir cinco valores seguidos.
 */

/**
 * O vao interno e o que manda no tamanho: `2·raio − traco` = 93px, o
 * suficiente para "R$ 62.299,00" em 11px caber sem encostar no anel quando o
 * miolo mostra a fatia apontada.
 */
const SIZE = 132;
const CENTER = SIZE / 2;
const RADIUS = 54;
const STROKE = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Vão entre fatias, em unidades do viewBox — o mesmo respiro de 3px da barra
 * de alocação, que é o que impede duas cores vizinhas de se fundirem numa só.
 */
const GAP = 3;

/** Fatia mínima que o donut precisa saber desenhar. */
export type DonutSlice = {
  assetClass: AssetClass;
  /** Pontos percentuais. */
  share: number;
};

export function AllocationDonut({
  allocation,
  className,
  active = null,
  onHover,
}: {
  allocation: readonly DonutSlice[];
  className?: string;
  /** Classe destacada. As demais recuam para 30% de opacidade. */
  active?: AssetClass | null;
  onHover?: (assetClass: AssetClass | null) => void;
}) {
  /**
   * Cresce do nada até a proporção final no primeiro quadro depois da
   * montagem, como o arco do gauge. Sob `prefers-reduced-motion` a regra
   * global zera a duração e o donut aparece pronto — sem condicional aqui.
   */
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const total = allocation.reduce((sum, slice) => sum + slice.share, 0) || 100;

  /**
   * Comprimento e deslocamento de cada arco, calculados sem acumulador
   * mutável — o compilador do React rejeita reatribuição dentro do render, e
   * com cinco fatias somar o prefixo a cada volta não custa nada.
   */
  const segments = allocation.map((slice, index) => {
    const before = allocation.slice(0, index).reduce((sum, item) => sum + item.share, 0);

    return {
      slice,
      length: (slice.share / total) * CIRCUMFERENCE,
      offset: -(before / total) * CIRCUMFERENCE,
    };
  });

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className={className}
      aria-hidden
      focusable="false"
      /* Começa às 12 horas, não às 3, que é onde o ângulo zero do SVG cai. */
      style={{ transform: "rotate(-90deg)" }}
    >
      {/* Trilha: o círculo cheio por trás, na cor da borda dos cards. */}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RADIUS}
        fill="none"
        stroke="var(--color-border)"
        strokeWidth={STROKE}
      />

      {segments.map(({ slice, length, offset }) => {
        /**
         * O vão sai da própria fatia, não do espaço entre elas: encurtar o
         * traço mantém cada arco começando no ângulo exato da sua proporção.
         * A fatia nunca fica negativa — abaixo do vão, some por completo, que
         * é melhor do que virar um risco de comprimento errado.
         */
        const visible = Math.max(0, length - GAP);

        return (
          <circle
            key={slice.assetClass}
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="butt"
            onMouseEnter={() => onHover?.(slice.assetClass)}
            className={ASSET_STROKE[slice.assetClass]}
            strokeDasharray={`${drawn ? visible : 0} ${CIRCUMFERENCE}`}
            strokeDashoffset={offset}
            /*
              `pointer-events: stroke` limita o alvo ao traço: com o padrão,
              o círculo inteiro — miolo incluído — capturaria o ponteiro, e a
              última fatia desenhada roubaria o hover de todas as outras.
            */
            style={{
              pointerEvents: onHover ? "stroke" : "none",
              opacity: active === null || active === slice.assetClass ? 1 : 0.3,
              transition:
                "stroke-dasharray var(--duration-arc) var(--ease-out-expressive), opacity var(--duration-hover) ease-out",
            }}
          />
        );
      })}
    </svg>
  );
}
