"use client";

import { ArrowUpRight, Sparkles } from "lucide-react";
import { useState } from "react";

import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useGuides } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import type { ContentLevel, Guide } from "@/types/domain";

const LEVEL_LABEL: Record<ContentLevel, string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  avancado: "Avançado",
};

function GuidesSkeleton() {
  return (
    <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
        <div key={row} className="border-border rounded-card flex flex-col gap-3 border p-4">
          <Skeleton className="h-3 w-20 rounded-full" />
          <Skeleton className="h-3.5 w-full rounded-full" />
          <Skeleton className="h-3 w-4/5 rounded-full" />
          <Skeleton className="mt-auto h-3 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Biblioteca de guias.
 *
 * O filtro e por assunto, montado a partir do proprio conteudo: nao existe
 * lista fixa de categorias em lugar nenhum, entao acrescentar um guia de um
 * assunto novo faz a aba aparecer sozinha.
 *
 * Nenhum valor monetario nesta tela — nenhum `data-sensitive`, portanto.
 */
export function LearningGuides({ className }: { className?: string }) {
  const query = useGuides();
  const [category, setCategory] = useState<string | null>(null);

  return (
    <Widget<Guide[]>
      title="Guias e conteúdos"
      query={query}
      skeleton={<GuidesSkeleton />}
      className={className}
    >
      {(guides) => {
        const categories = [...new Set(guides.map((guide) => guide.category))];
        const shown = category ? guides.filter((guide) => guide.category === category) : guides;

        return (
          <div className="flex flex-1 flex-col">
            {/*
              Fileira de filtros em `<button>` com `aria-pressed`, não um
              `<select>`: são oito opções curtas, e escondê-las num menu obriga
              a abrir para saber o que existe.
            */}
            <div className="-mx-1 flex flex-wrap gap-2 px-1">
              <button
                type="button"
                aria-pressed={category === null}
                onClick={() => setCategory(null)}
                className={cn(
                  "text-13 h-8 rounded-full border px-3 font-medium transition-colors",
                  category === null
                    ? "border-focus text-text bg-surface-sunken"
                    : "border-border text-text-muted hover:text-text",
                )}
              >
                Tudo
              </button>

              {categories.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={category === option}
                  onClick={() => setCategory(category === option ? null : option)}
                  className={cn(
                    "text-13 h-8 rounded-full border px-3 font-medium transition-colors",
                    category === option
                      ? "border-focus text-text bg-surface-sunken"
                      : "border-border text-text-muted hover:text-text",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>

            <ul className="mt-4 grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {shown.map((guide) => (
                <li key={guide.id} className="flex">
                  <a
                    href="/educacao"
                    className="group/guide border-border rounded-card hover:border-focus flex flex-1 flex-col border p-4 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-12 text-text-muted">{guide.category}</span>
                      {guide.exclusive && (
                        /* O selo é o que separa a biblioteca de uma busca na
                           internet: marca o que só existe aqui. */
                        <Pill className="text-up bg-up/10 ml-auto shrink-0 font-medium">
                          <Sparkles size={12} strokeWidth={2} aria-hidden />
                          Exclusivo
                        </Pill>
                      )}
                    </span>

                    <span className="text-14 group-hover/guide:text-text mt-2 block font-medium">
                      {guide.title}
                    </span>
                    <span className="text-13 text-text-muted mt-1.5 block">
                      {guide.description}
                    </span>

                    <span className="text-12 text-text-faint mt-auto flex items-center gap-2 pt-4">
                      {LEVEL_LABEL[guide.level]} · {guide.minutes} min
                      <ArrowUpRight
                        size={14}
                        strokeWidth={2}
                        aria-hidden
                        className="text-text-muted group-hover/guide:text-text ml-auto transition-colors"
                      />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Widget>
  );
}
