"use client";

import { ArrowUpRight } from "lucide-react";

import { Skeleton } from "@/components/ui/Skeleton";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useArticles } from "@/hooks/queries";
import { formatRelativeDateTime } from "@/lib/format";
import type { Article } from "@/types/domain";

function ArticlesSkeleton() {
  return (
    <ul className="flex flex-1 flex-col justify-between">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-full rounded-full" />
          <Skeleton className="h-3 w-32 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Artigos recomendados.
 *
 * O tempo de leitura fica ao lado da categoria porque e o que decide se le
 * agora ou salva para depois — mais util aqui do que a data, que vai em
 * `--color-text-faint` justamente por ser o dado dispensavel da linha.
 */
export function ArticlesList({ className }: { className?: string }) {
  const query = useArticles();

  return (
    <Widget<Article[]>
      title="Para ler"
      action={<WidgetLink href="/educacao">Ver todos</WidgetLink>}
      query={query}
      skeleton={<ArticlesSkeleton />}
      className={className}
    >
      {(articles) => (
        <ul className="flex flex-1 flex-col justify-between gap-4">
          {articles.map((article) => (
            <li key={article.id}>
              <a
                href="/educacao"
                className="group/article flex items-start gap-3 transition-colors"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-14 group-hover/article:text-text block font-medium">
                    {article.title}
                  </span>
                  <span className="text-13 text-text-muted mt-1 block">
                    {article.category} · {article.minutes} min de leitura
                    <time
                      dateTime={article.publishedAt}
                      className="text-text-faint whitespace-nowrap"
                    >
                      {" "}
                      · {formatRelativeDateTime(article.publishedAt).split(",")[0]}
                    </time>
                  </span>
                </span>

                <ArrowUpRight
                  size={16}
                  strokeWidth={2}
                  aria-hidden
                  className="text-text-muted group-hover/article:text-text mt-0.5 shrink-0 transition-colors"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
