"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";

import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { PostCover, PostCoverBadge } from "@/components/widgets/AnalysisPosts/PostCover";
import { useAnalysisPosts } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatRelativeDateTime } from "@/lib/format";
import type { AnalysisDirection, AnalysisPost } from "@/types/domain";

const DIRECTION = {
  alta: { label: "Alta", icon: ArrowUpRight, tone: "text-up bg-up/10" },
  baixa: { label: "Baixa", icon: ArrowDownRight, tone: "text-down bg-down/10" },
  neutro: { label: "Neutro", icon: Minus, tone: "text-text-muted bg-surface-sunken" },
} as const satisfies Record<AnalysisDirection, unknown>;

/**
 * Selo da leitura da analise.
 *
 * A palavra carrega a direcao; cor e seta repetem. Mesma regra da variacao
 * percentual — cor nunca informa sozinha.
 */
export function DirectionBadge({ direction }: { direction: AnalysisDirection }) {
  const { label, icon: Icon, tone } = DIRECTION[direction];

  return (
    <Pill className={cn("font-medium", tone)}>
      <Icon size={13} strokeWidth={2.5} aria-hidden />
      {label}
    </Pill>
  );
}

function PostsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid flex-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, row) => (
        <div key={row} className="border-border rounded-card flex flex-col gap-3 border p-3">
          <Skeleton className="aspect-[16/9] w-full rounded-2xl" />
          <Skeleton className="h-3.5 w-full rounded-full" />
          <Skeleton className="h-3 w-4/5 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Data sem hora: meio-dia local não escorrega para o dia anterior. */
function shortDate(instant: string) {
  return formatRelativeDateTime(instant).split(",")[0];
}

export function PostCard({ post }: { post: AnalysisPost }) {
  return (
    <Link
      href={`/analises/${post.slug}`}
      className="group/post border-border rounded-card hover:border-focus flex flex-1 flex-col overflow-hidden border transition-colors"
    >
      <span className="relative block aspect-[16/9] shrink-0">
        <PostCover post={post} compact />
        <PostCoverBadge post={post} />
        <span className="absolute top-3 right-3">
          <DirectionBadge direction={post.direction} />
        </span>
      </span>

      <span className="flex flex-1 flex-col p-4">
        <span className="text-14 group-hover/post:text-text block font-medium">{post.title}</span>
        <span className="text-13 text-text-muted mt-1.5 block">{post.excerpt}</span>

        <span className="text-12 text-text-faint mt-auto flex flex-wrap items-center gap-x-2 pt-4">
          {post.author.name}
          <span aria-hidden>·</span>
          <time dateTime={post.publishedAt}>{shortDate(post.publishedAt)}</time>
          <span aria-hidden>·</span>
          {post.minutes} min
        </span>
      </span>
    </Link>
  );
}

/**
 * Analises da equipe.
 *
 * E conteudo editorial, nao indicador calculado: texto assinado, com data e
 * leitura estimada. Por isso cada cartao mostra autor e quando saiu — sem
 * assinatura, analise vira boato.
 *
 * `limit` corta a lista para a vitrine da Educacao; a pagina `/analises` mostra
 * tudo.
 */
export function AnalysisPosts({ className, limit }: { className?: string; limit?: number }) {
  const query = useAnalysisPosts();

  return (
    <Widget<AnalysisPost[]>
      title="Análises da equipe"
      action={limit ? <WidgetLink href="/analises">Ver todas</WidgetLink> : undefined}
      query={query}
      skeleton={<PostsSkeleton count={limit ?? 6} />}
      className={className}
    >
      {(posts) => (
        <ul className="grid flex-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(limit ? posts.slice(0, limit) : posts).map((post) => (
            <li key={post.id} className="flex">
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
