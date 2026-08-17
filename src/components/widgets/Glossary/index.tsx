"use client";

import { Search } from "lucide-react";
import { useId, useState } from "react";

import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget } from "@/components/ui/Widget";
import { useGlossary } from "@/hooks/queries";
import type { GlossaryTerm } from "@/types/domain";

function GlossarySkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Skeleton className="h-11 w-full rounded-full" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-24 rounded-full" />
          <Skeleton className="h-3 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Sem acento e em minúscula: buscar "data com" tem de achar "Data-com". */
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Glossario.
 *
 * A busca casa **termo e definicao**, sem acento e sem pontuacao: quem nao sabe
 * o nome do conceito procura pela ideia, e digitar "data com" tem de achar
 * "Data-com".
 *
 * Lista em `<dl>`: sao pares termo/definicao, e e o que faz o leitor de tela
 * anunciar os dois como um par em vez de duas frases soltas.
 */
export function Glossary({ className }: { className?: string }) {
  const query = useGlossary();
  const [search, setSearch] = useState("");
  const inputId = useId();

  return (
    <Widget<GlossaryTerm[]>
      title="Glossário"
      query={query}
      skeleton={<GlossarySkeleton />}
      className={className}
    >
      {(terms) => {
        const needle = normalize(search);
        const shown = needle
          ? terms.filter(
              (item) =>
                normalize(item.term).includes(needle) ||
                normalize(item.definition).includes(needle),
            )
          : terms;

        return (
          <div className="flex min-h-0 flex-1 flex-col">
            <label htmlFor={inputId} className="sr-only">
              Buscar no glossário
            </label>
            <div className="border-border bg-surface-sunken focus-within:border-focus flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 transition-colors">
              <Search size={16} strokeWidth={2} aria-hidden className="text-text-muted shrink-0" />
              <input
                id={inputId}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar termo ou ideia"
                className="text-14 h-full w-full bg-transparent outline-none"
              />
            </div>

            {shown.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Nenhum termo encontrado"
                description="Tente outra palavra — a busca também procura dentro das definições."
              />
            ) : (
              /*
                Rolagem própria: com dezesseis termos, deixar a lista crescer
                esticaria o card muito além do vizinho da linha.
              */
              <dl className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
                {shown.map((item) => (
                  <div key={item.id} className="border-border border-b py-3 first:pt-0 last:border-b-0">
                    <dt className="text-14 flex items-baseline gap-2 font-medium">
                      {item.term}
                      <span className="text-12 text-text-faint">{item.category}</span>
                    </dt>
                    <dd className="text-13 text-text-muted mt-1">{item.definition}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        );
      }}
    </Widget>
  );
}
