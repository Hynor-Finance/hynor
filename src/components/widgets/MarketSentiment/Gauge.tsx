"use client";

import { useEffect, useState } from "react";

/**
 * Arco do sentimento do mercado, em SVG puro.
 *
 * Toda a geometria veio de ajuste de circulo aos pixels do mockup: centro,
 * raio e espessura sao os valores medidos, nao estimados.
 *
 * O sistema de coordenadas e o do card (410 x 328). Este SVG cobre so a faixa
 * inferior, de y=113 ate a base — o arco encosta nas laterais e **e cortado
 * pela borda inferior do card**, que e o que faz a ponta esquerda parecer
 * chanfrada no mockup. Por isso o card precisa de `overflow-hidden`.
 */

const VIEW_WIDTH = 410;
const VIEW_HEIGHT = 215;
/** Centro do círculo, em coordenadas deste viewBox. */
const CENTER = { x: 207, y: 200 };
const RADIUS = 181;
const STROKE = 36;

/**
 * O arco **não** é um semicírculo, apesar de parecer um.
 *
 * Ele cobre 158°, simétricos em torno da vertical: de 191° a 349° (0° = leste,
 * ângulo cresce no sentido horário na tela). Derivado da ponta visível do traço
 * no mockup — com início em 191° a extremidade arredondada cai em (43, 421),
 * que são exatamente o x mínimo e o y máximo medidos nos pixels verdes.
 * Um arco de 180° iria parar em (39, 456), atravessando a base do card.
 */
const START_ANGLE = 191;
const SWEEP = 158;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function pointAt(degrees: number) {
  const angle = toRadians(degrees);
  return {
    x: CENTER.x + RADIUS * Math.cos(angle),
    y: CENTER.y + RADIUS * Math.sin(angle),
  };
}

const ARC_LENGTH = RADIUS * toRadians(SWEEP);

const START = pointAt(START_ANGLE);
const END = pointAt(START_ANGLE + SWEEP);
/**
 * `large-arc-flag = 0` porque a varredura é menor que 180°;
 * `sweep-flag = 1` faz o traço subir por cima em vez de descer por baixo.
 */
const ARC_PATH = `M ${START.x.toFixed(2)} ${START.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 0 1 ${END.x.toFixed(2)} ${END.y.toFixed(2)}`;

function markerPosition(fraction: number) {
  return pointAt(START_ANGLE + SWEEP * fraction);
}

export function Gauge({ value, className }: { value: number; className?: string }) {
  const fraction = Math.min(1, Math.max(0, value / 100));
  const target = ARC_LENGTH * (1 - fraction);

  /**
   * Começa vazio e anima até o valor no primeiro frame após a montagem. Sob
   * `prefers-reduced-motion` a regra global zera a duração da transição, então
   * o arco aparece direto no valor final sem código condicional aqui.
   */
  const [offset, setOffset] = useState(ARC_LENGTH);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOffset(target));
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const marker = markerPosition(fraction);

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        {/*
          Medido no mockup, o traço é praticamente monocromático: (79,206,94)
          do começo ao fim. O gradiente lima → verde da especificação original
          não existe ali. Ficou só um clareado sutil na largada, o suficiente
          para o arco não parecer chapado.
        */}
        <linearGradient id="gauge-arc" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--gauge-arc-from)" />
          <stop offset="0.45" stopColor="var(--gauge-arc-to)" />
          <stop offset="1" stopColor="var(--gauge-arc-to)" />
        </linearGradient>

        <filter id="gauge-halo" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {/*
        Trilha tracejada. Com traço de 36px e dashes de 2px, os segmentos leem
        como marcações radiais, não como linha pontilhada — é a textura que o
        mockup mostra à direita do marcador.
      */}
      <path
        d={ARC_PATH}
        fill="none"
        stroke="var(--color-border)"
        strokeWidth={STROKE}
        strokeDasharray="2 7"
      />

      {/* Halo: cópia borrada por trás do traço nítido. */}
      <path
        d={ARC_PATH}
        fill="none"
        stroke="url(#gauge-arc)"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={ARC_LENGTH}
        strokeDashoffset={offset}
        filter="url(#gauge-halo)"
        opacity={0.55}
        style={{ transition: "stroke-dashoffset var(--duration-arc) var(--ease-out-expressive)" }}
      />

      <path
        d={ARC_PATH}
        fill="none"
        stroke="url(#gauge-arc)"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={ARC_LENGTH}
        strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset var(--duration-arc) var(--ease-out-expressive)" }}
      />

      {/*
        Marcador na ponta. Raio maior que a metade da espessura do traço, então
        ele transborda de leve o arco — como no mockup.
      */}
      <circle
        cx={marker.x}
        cy={marker.y}
        r={21}
        fill="var(--gauge-marker-fill)"
        stroke="var(--gauge-arc-to)"
        strokeWidth={4}
        style={{
          transition: "cx var(--duration-arc) var(--ease-out-expressive), cy var(--duration-arc) var(--ease-out-expressive)",
        }}
      />
    </svg>
  );
}
