"use client";

import { FileQuestion } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { DirectionBadge } from "@/components/widgets/AnalysisPosts";
import { PostCover } from "@/components/widgets/AnalysisPosts/PostCover";
import { useAnalysisPost } from "@/hooks/queries";
import { isApiError } from "@/lib/api/envelope";
import { formatRelativeDateTime } from "@/lib/format";

function ArticleSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="aspect-[21/9] w-full rounded-2xl" />
      <Skeleton className="h-7 w-4/5 rounded-2xl" />
      <Skeleton className="h-3 w-56 rounded-full" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <Skeleton key={row} className="h-3.5 w-full rounded-full" />
        ))}
      </div>
    </div>
  );
}

/**
 * A analise inteira.
 *
 * Coluna de leitura limitada a 68 caracteres: linha mais longa que isso faz o
 * olho perder a volta ao inicio da proxima. E a unica tela do produto onde o
 * texto e o conteudo, e nao o rotulo de um numero.
 *
 * Um 404 aqui nao e erro de rede: e link velho ou endereco digitado errado, e
 * merece uma saida — nao um "tente novamente" que vai falhar igual.
 */
export function AnalysisArticle({ slug }: { slug: string }) {
  const query = useAnalysisPost(slug);
  const notFound = isApiError(query.error) && query.error.status === 404;

  if (query.isPending) {
    return (
      <Card className="mx-auto max-w-[900px]">
        <ArticleSkeleton />
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card className="mx-auto flex min-h-[320px] max-w-[900px] flex-col">
        <EmptyState
          icon={FileQuestion}
          title={notFound ? "Análise não encontrada" : "Não foi possível carregar"}
          description={
            notFound
              ? "O endereço pode ter mudado. Veja a lista de análises publicadas."
              : "Houve uma falha ao buscar esta análise. Tente novamente."
          }
          action={
            notFound ? (
              <Link
                href="/analises"
                className="text-13 border-border bg-surface-sunken hover:border-focus h-9 rounded-full border px-4 font-medium transition-colors"
              >
                Ver todas as análises
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void query.refetch()}
                className="text-13 border-border bg-surface-sunken hover:border-focus h-9 rounded-full border px-4 font-medium transition-colors"
              >
                Tentar novamente
              </button>
            )
          }
        />
      </Card>
    );
  }

  const post = query.data;

  return (
    <article className="mx-auto max-w-[900px]">
      <Card bare className="overflow-hidden">
        <div className="relative aspect-[21/9] w-full">
          <PostCover post={post} />
        </div>

        <div className="p-card">
          <div className="flex flex-wrap items-center gap-2">
            <DirectionBadge direction={post.direction} />
            {post.tags.map((tag) => (
              <Pill key={tag} className="text-text-muted bg-surface-sunken">
                {tag}
              </Pill>
            ))}
          </div>

          {/* 26px: é o título de uma peça, não o de um card. */}
          <h2 className="text-26 mt-4 font-semibold">{post.title}</h2>
          <p className="text-14 text-text-muted mt-3 max-w-[68ch]">{post.excerpt}</p>

          <div className="border-border mt-6 flex flex-wrap items-center gap-3 border-t pt-5">
            <span
              aria-hidden
              className="bg-surface-sunken text-13 grid size-10 shrink-0 place-items-center rounded-full font-semibold"
            >
              {post.author.initials}
            </span>
            <span className="min-w-0">
              <span className="text-14 block font-medium">{post.author.name}</span>
              <span className="text-13 text-text-muted block">{post.author.role}</span>
            </span>
            <span className="text-12 text-text-faint ml-auto text-right">
              <time dateTime={post.publishedAt}>{formatRelativeDateTime(post.publishedAt)}</time>
              <span className="block">{post.minutes} min de leitura</span>
            </span>
          </div>

          <div className="text-14 mt-6 flex max-w-[68ch] flex-col gap-4 leading-relaxed">
            {post.body.map((paragraph) => (
              <p key={paragraph.slice(0, 40)}>{paragraph}</p>
            ))}
          </div>

          {/*
            Os pontos-chave repetem o que o corpo já diz, de propósito: é o que
            sobra para quem leu na diagonal, e o que a pessoa lembra uma semana
            depois.
          */}
          <section className="border-border bg-surface-sunken rounded-card mt-8 border p-5">
            <h3 className="text-14 font-medium">Pontos-chave</h3>
            <ul className="mt-3 flex flex-col gap-2">
              {post.takeaways.map((item) => (
                <li key={item} className="text-14 text-text-muted flex gap-3">
                  <span aria-hidden className="bg-text-muted mt-2 size-1 shrink-0 rounded-full" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <p className="text-12 text-text-faint mt-6">
            Conteúdo educacional produzido pela equipe da Madsen Capital. Não é recomendação de
            compra ou venda.
          </p>
        </div>
      </Card>
    </article>
  );
}
