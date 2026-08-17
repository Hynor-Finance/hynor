"use client";

import { ArrowRight, Clock } from "lucide-react";
import Link from "next/link";

import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useAnalysisTools } from "@/hooks/queries";
import type { AnalysisTool } from "@/types/domain";

function ToolsSkeleton() {
  return (
    <ul className="flex flex-1 flex-col gap-4">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <li key={row} className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-40 rounded-full" />
          <Skeleton className="h-3 w-full rounded-full" />
        </li>
      ))}
    </ul>
  );
}

function Row({ tool }: { tool: AnalysisTool }) {
  return (
    <>
      <span className="text-14 flex items-center gap-2 font-medium">
        {tool.title}
        {tool.status === "breve" && (
          <Pill className="text-text-muted bg-surface-sunken shrink-0">
            <Clock size={12} strokeWidth={2} aria-hidden />
            Em breve
          </Pill>
        )}
      </span>
      <span className="text-13 text-text-muted mt-1 block">{tool.description}</span>
    </>
  );
}

/**
 * Recursos de analise.
 *
 * **Mapa honesto do produto.** O que ja tem tela e link e leva para ela; o que
 * nao tem ganha o selo "em breve" e nao finge ser clicavel. Oito cartoes que
 * levam a lugar nenhum ensinariam a nao clicar em nada.
 */
export function AnalysisTools({ className }: { className?: string }) {
  const query = useAnalysisTools();

  return (
    <Widget<AnalysisTool[]>
      title="Análise"
      query={query}
      skeleton={<ToolsSkeleton />}
      className={className}
    >
      {(tools) => (
        /*
          Duas colunas a partir de `lg`: são oito recursos, e numa faixa de dez
          colunas a lista de uma coluna deixaria o texto perdido à esquerda com
          a seta a meia tela de distância.
        */
        <ul className="grid flex-1 gap-x-8 lg:grid-cols-2">
          {tools.map((tool) => (
            <li key={tool.id}>
              {tool.href ? (
                <Link
                  href={tool.href}
                  className="group/tool border-border -mx-2 flex items-start gap-3 border-b px-2 py-3 transition-colors last:border-b-0"
                >
                  <span className="min-w-0 flex-1">
                    <Row tool={tool} />
                  </span>
                  <ArrowRight
                    size={16}
                    strokeWidth={2}
                    aria-hidden
                    className="text-text-muted group-hover/tool:text-text mt-0.5 shrink-0 transition-colors"
                  />
                </Link>
              ) : (
                <div className="border-border -mx-2 border-b px-2 py-3 last:border-b-0">
                  <Row tool={tool} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
