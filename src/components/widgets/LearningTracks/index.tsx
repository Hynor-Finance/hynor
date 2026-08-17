"use client";

import { Check, Play } from "lucide-react";

import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useLearningTracks } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatShare } from "@/lib/format";
import type { LearningTrack, TrackLevel } from "@/types/domain";

const LEVEL_LABEL: Record<TrackLevel, string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  avancado: "Avançado",
};

function TracksSkeleton() {
  return (
    <ul className="grid flex-1 gap-3 sm:grid-cols-2">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="border-border rounded-card flex flex-col gap-3 border p-4">
          <Skeleton className="h-3.5 w-40 rounded-full" />
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="mt-auto h-1.5 w-full rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Trilhas de estudo.
 *
 * Cada card mostra o progresso em barra **e** em texto: a barra responde "estou
 * perto?" de relance, o texto responde "quanto falta?" com precisao. Barra
 * sozinha nao diz que faltam quatro aulas.
 */
export function LearningTracks({ className }: { className?: string }) {
  const query = useLearningTracks();

  return (
    <Widget<LearningTrack[]>
      title="Trilhas"
      query={query}
      skeleton={<TracksSkeleton />}
      className={className}
    >
      {(tracks) => (
        /*
          `overflow-y-auto` com `min-h-0`: dentro de um card de altura fechada, o
          grid rola em vez de esticar as quatro trilhas para caber.
        */
        <ul className="-mr-1 grid min-h-0 flex-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {tracks.map((track) => {
            const done = track.completed >= track.lessons;
            const percent = Math.round((track.completed / track.lessons) * 100);

            return (
              <li
                key={track.id}
                className="border-border rounded-card hover:border-focus flex flex-col border p-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-14 font-medium">{track.title}</h3>
                  <Pill
                    className={cn(
                      "shrink-0",
                      done ? "text-up bg-up/10" : "text-text-muted bg-surface-sunken",
                    )}
                  >
                    {done ? (
                      <>
                        <Check size={13} strokeWidth={2.5} aria-hidden />
                        Concluída
                      </>
                    ) : (
                      LEVEL_LABEL[track.level]
                    )}
                  </Pill>
                </div>

                <p className="text-13 text-text-muted mt-2">{track.description}</p>

                {/* `mt-auto` empurra progresso e ação para o pé: os cards têm
                    a mesma altura, e sem isto a descrição curta deixaria um
                    vazio no meio do card. */}
                <div className="mt-auto flex items-center gap-3 pt-4">
                  <span
                    aria-hidden
                    className="bg-surface-sunken h-1.5 flex-1 overflow-hidden rounded-full"
                  >
                    <span
                      className={cn("block h-full rounded-full", done ? "bg-up" : "bg-text")}
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="text-12 text-text-muted shrink-0">
                    {track.completed} de {track.lessons} · {formatShare(percent)}
                  </span>
                </div>

                <button
                  type="button"
                  className="text-13 border-border bg-surface-sunken hover:border-focus mt-4 flex h-9 items-center justify-center gap-1.5 rounded-full border font-medium transition-colors"
                >
                  <Play size={14} strokeWidth={2} aria-hidden />
                  {done ? "Revisar" : track.completed > 0 ? "Continuar" : "Começar"}
                  <span className="sr-only"> {track.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}
