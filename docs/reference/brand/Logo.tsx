"use client";

import { useId } from "react";

/**
 * Marca Madsen Capital.
 *
 * Geometria vetorizada a partir dos originais em `docs/reference/brand/` e
 * conferida contra eles por diff de pixel. O simbolo e um "M" cujo vao
 * inferior direito e ocupado por um grafico de barras ascendentes — as tres
 * barras tem topo inclinado e repousam sobre uma unica reta diagonal.
 *
 * Client Component por causa do `useId`. A tentativa de manter isto no
 * servidor com um id fixo de gradiente falhou de forma silenciosa: quando o
 * header renderiza duas instancias (lockup no desktop, simbolo no mobile) e
 * esconde uma com `display:none`, toda referencia `url(#id)` resolve para a
 * primeira definicao do documento — que esta dentro do SVG escondido — e o
 * preenchimento simplesmente nao pinta. Ver `docs/07-marca.md`.
 */

type LogoProps = {
  /** `lockup` (padrao) = simbolo + "Madsen Capital" em duas linhas. */
  variant?: "lockup" | "symbol";
  /** `silver` aplica o gradiente metalico, calibrado para fundo #0A0A0A. */
  tone?: "silver" | "current";
  className?: string;
  /** Titulo acessivel. `null` marca o SVG como decorativo. */
  title?: string | null;
};

const SYMBOL_PATH =
  "M0 0 L177 148 L354 0 L354 325 L291 325 L291 127 L177 221 L63 127 L63 325 L0 325 Z M274 199 L274 325 L227 325 L227 231 Z M214 240 L214 325 L168 325 L168 272 Z M156 280 L156 325 L109 325 L109 312 Z";

const WORDMARK_PATH =
  "M27 96 L48 97 L60 104 L67 114 L67 117 L57 117 L54 111 L48 106 L35 103 L21 107 L15 112 L11 119 L9 127 L10 141 L14 150 L22 157 L32 160 L43 159 L51 155 L56 147 L67 147 L63 156 L48 166 L34 168 L20 165 L8 156 L1 143 L0 125 L4 113 L15 101 L27 96 Z M3 5 L14 6 L30 41 L30 44 L34 50 L34 53 L38 59 L38 62 L40 62 L43 56 L43 53 L52 36 L64 6 L75 5 L75 75 L66 75 L66 24 L64 25 L64 28 L59 36 L43 75 L35 74 L22 42 L17 34 L17 31 L12 24 L12 75 L3 75 L3 5 Z M98 111 L115 112 L120 115 L124 121 L125 112 L134 112 L134 167 L125 167 L124 157 L124 159 L119 164 L113 167 L100 168 L87 162 L81 154 L78 144 L78 134 L81 124 L89 115 L98 111 Z M106 118 L100 119 L93 123 L89 129 L87 140 L89 149 L94 156 L99 159 L110 160 L116 158 L122 152 L125 145 L125 133 L122 126 L117 121 L106 118 Z M107 19 L124 20 L129 23 L133 29 L134 20 L143 20 L143 75 L134 75 L133 65 L133 67 L128 72 L122 75 L109 76 L96 70 L90 62 L87 52 L87 42 L90 32 L98 23 L107 19 Z M115 26 L109 27 L102 31 L98 37 L96 48 L98 57 L103 64 L108 67 L119 68 L125 66 L131 60 L134 53 L134 41 L131 34 L126 29 L115 26 Z M173 111 L187 111 L194 114 L201 120 L206 131 L206 147 L203 155 L196 163 L184 168 L169 166 L159 157 L159 193 L150 193 L150 112 L159 112 L160 121 L166 114 L173 111 Z M178 118 L172 119 L165 123 L159 135 L161 150 L167 157 L174 160 L182 160 L189 157 L194 152 L197 145 L197 134 L194 126 L189 121 L178 118 Z M203 0 L212 0 L212 75 L203 75 L203 65 L198 71 L190 75 L178 76 L171 74 L161 66 L156 55 L156 39 L158 33 L165 24 L175 19 L192 20 L203 29 L203 0 Z M183 26 L173 29 L168 34 L165 42 L165 53 L168 60 L173 65 L180 68 L188 68 L195 65 L199 61 L203 51 L203 44 L202 39 L197 31 L190 27 L183 26 Z M221 90 L226 90 L229 93 L228 101 L220 102 L218 100 L217 94 L221 90 Z M219 112 L228 112 L228 167 L219 167 L219 112 Z M239 19 L256 20 L264 26 L267 33 L267 36 L258 36 L256 30 L249 26 L239 27 L235 31 L235 37 L239 41 L257 46 L261 48 L267 55 L267 65 L265 69 L256 75 L243 76 L235 74 L229 70 L225 63 L225 59 L234 59 L235 63 L242 68 L252 68 L258 64 L259 59 L257 55 L231 46 L226 39 L227 27 L232 22 L239 19 Z M246 98 L255 98 L255 112 L269 112 L269 119 L255 119 L255 156 L258 159 L269 159 L269 167 L256 167 L247 161 L246 119 L238 119 L238 112 L246 111 L246 98 Z M297 19 L315 20 L321 23 L327 29 L330 35 L331 51 L287 51 L289 61 L299 68 L310 68 L316 65 L320 58 L330 58 L326 67 L317 74 L309 76 L293 74 L285 69 L279 60 L277 42 L280 32 L288 23 L297 19 Z M301 26 L291 31 L287 38 L287 43 L322 43 L321 36 L315 29 L307 26 L301 26 Z M296 111 L313 112 L320 116 L323 121 L324 112 L333 112 L333 167 L324 167 L323 157 L323 159 L314 166 L299 168 L290 165 L281 156 L277 145 L278 129 L284 118 L296 111 Z M304 118 L296 120 L290 125 L286 135 L286 143 L288 150 L294 157 L301 160 L309 160 L316 157 L321 152 L324 144 L324 134 L322 128 L317 122 L304 118 Z M364 19 L381 20 L390 28 L393 36 L393 75 L384 75 L384 38 L380 30 L371 26 L362 27 L354 34 L352 43 L352 75 L343 75 L343 20 L352 20 L353 27 L357 22 L364 19 Z M349 92 L358 92 L358 167 L349 167 L349 92 Z";

/** Escala do simbolo dentro do lockup: altura 325 -> 272. */
const LOCKUP_SYMBOL_SCALE = 272 / 325;
/** Deslocamento do wordmark dentro do lockup, medido no original. */
const WORDMARK_OFFSET = { x: 332, y: 79 };

export function Logo({
  variant = "lockup",
  tone = "silver",
  className,
  title = "Madsen Capital",
}: LogoProps) {
  // `useId` devolve delimitadores que nao sao seguros em todo contexto de
  // seletor; sobra so o alfanumerico.
  const gradientId = `madsen-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const isLockup = variant === "lockup";
  const symbolFill = tone === "silver" ? `url(#${gradientId})` : "currentColor";
  const wordmarkFill = tone === "silver" ? "#e8e8e8" : "currentColor";

  return (
    <svg
      viewBox={isLockup ? "0 0 725 272" : "0 0 354 325"}
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title ?? undefined}
      aria-hidden={title === null || undefined}
    >
      {tone === "silver" && (
        <defs>
          {/*
            O original nao tem um gradiente unico atravessando a marca: cada
            haste vertical escurece na aresta externa e o miolo e branco puro.
            As paradas em 0.155 e 0.845 caem exatamente nas arestas internas
            das hastes (x = 63 e x = 291 de 354).
          */}
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a9a9a9" />
            <stop offset="0.155" stopColor="#f3f3f3" />
            <stop offset="0.19" stopColor="#ffffff" />
            <stop offset="0.81" stopColor="#ffffff" />
            <stop offset="0.845" stopColor="#f3f3f3" />
            <stop offset="1" stopColor="#a9a9a9" />
          </linearGradient>
        </defs>
      )}

      {isLockup ? (
        <>
          <g transform={`scale(${LOCKUP_SYMBOL_SCALE})`}>
            <path d={SYMBOL_PATH} fill={symbolFill} fillRule="evenodd" />
          </g>
          <g transform={`translate(${WORDMARK_OFFSET.x} ${WORDMARK_OFFSET.y})`}>
            <path d={WORDMARK_PATH} fill={wordmarkFill} fillRule="evenodd" />
          </g>
        </>
      ) : (
        <path d={SYMBOL_PATH} fill={symbolFill} fillRule="evenodd" />
      )}
    </svg>
  );
}
