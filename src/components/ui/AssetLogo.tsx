"use client";

import { useEffect, useRef, useState } from "react";

import { AssetIcon } from "@/components/ui/AssetIcon";
import { cn } from "@/lib/cn";
import { logoFit, logoStamp, logoUrl } from "@/lib/logos";
import type { AssetClass } from "@/types/domain";

const SIZE = {
  /** Linhas de tabela e listas. */
  md: "size-8 rounded-full",
  /** Últimas atividades: o quadrado arredondado do mockup. */
  lg: "size-[38px] rounded-avatar",
} as const;

/**
 * Logo original do ativo, com o ícone da classe enquanto carrega ou quando
 * não há logo.
 *
 * O ícone fica embaixo e a imagem entra por cima com um fade: a linha nunca
 * muda de tamanho nem pisca vazia. Título público, renda fixa e fundo não têm
 * marca — ficam só com o ícone, sem nem pedir.
 *
 * FII e ETF ganham o ticker num selo: o logo é o da gestora, igual em vários
 * fundos.
 */
export function AssetLogo({
  assetClass,
  symbol,
  size = "md",
  className,
}: {
  assetClass: AssetClass;
  symbol: string;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const url = logoUrl(assetClass, symbol);
  const stamp = logoStamp(assetClass, symbol);
  const fit = logoFit(symbol);

  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const ref = useRef<HTMLImageElement>(null);

  /**
   * A imagem pode terminar de carregar — ou falhar — antes de o React
   * hidratar, e aí o `onLoad`/`onError` nunca dispara. Confere na montagem.
   */
  useEffect(() => {
    const image = ref.current;
    if (!image?.complete) return;
    setState(image.naturalWidth > 0 ? "ready" : "missing");
  }, []);

  return (
    <span
      aria-hidden
      className={cn(
        "relative grid shrink-0 place-items-center",
        SIZE[size],
        // O selo e mais largo que o circulo: a folga o mantem dentro de
        // tabelas com rolagem horizontal, que cortariam o que vaza.
        stamp && "mx-1",
        className,
      )}
    >
      <span
        className={cn(
          "bg-surface-sunken text-text-muted absolute inset-0 grid place-items-center overflow-hidden",
          SIZE[size],
        )}
      >
        <AssetIcon assetClass={assetClass} className={size === "lg" ? "size-5" : "size-[18px]"} />

        {url && state !== "missing" && (
          // eslint-disable-next-line @next/next/no-img-element -- imagem da propria API, com sessao: o otimizador do Next nao a alcanca
          <img
            ref={ref}
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setState("ready")}
            onError={() => setState("missing")}
            className={cn(
              "absolute inset-0 size-full transition-opacity duration-[var(--duration-hover)]",
              fit === "cover" ? "object-cover" : "bg-brand-paper object-contain p-1",
              state === "ready" ? "opacity-100" : "opacity-0",
            )}
          />
        )}
      </span>

      {stamp && (
        <span className="text-11 bg-surface-dock border-border text-text absolute -bottom-1.5 left-1/2 z-10 -translate-x-1/2 rounded-full border px-1 leading-none font-semibold tracking-tight whitespace-nowrap">
          {stamp}
        </span>
      )}
    </span>
  );
}
