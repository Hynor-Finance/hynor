"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import Link from "next/link";

import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/StatusState";
import { cn } from "@/lib/cn";

type WidgetProps<T> = {
  title: string;
  /** Link ou botão do canto superior direito ("Ver todos", expandir…). */
  action?: React.ReactNode;
  query: UseQueryResult<T>;
  /** Esqueleto com a geometria deste widget — nunca um spinner genérico. */
  skeleton: React.ReactNode;
  children: (data: T) => React.ReactNode;
  className?: string;
};

/**
 * Casca comum dos widgets do bento: cabecalho, e os tres estados que todo
 * widget precisa ter.
 *
 * Centralizar isto evita a alternativa obvia e pior — cada widget repetindo
 * `isPending ? ... : isError ? ... : ...` e um deles esquecendo o erro.
 */
export function Widget<T>({
  title,
  action,
  query,
  skeleton,
  children,
  className,
}: WidgetProps<T>) {
  return (
    <Card className={cn("flex flex-col", className)}>
      {/* `flex-wrap`: em tela estreita a ação desce para baixo do título em vez de vazar do card. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className="text-16 font-medium">{title}</h2>
        {action}
      </div>

      {query.isPending ? (
        <div role="status" aria-busy aria-label={`Carregando ${title}`} className="flex flex-1 flex-col">
          {skeleton}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        children(query.data)
      )}
    </Card>
  );
}

/** Link discreto do cabeçalho, como "Ver todos" no mockup. */
export function WidgetLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-13 text-text-muted hover:text-text shrink-0 transition-colors">
      {children}
    </Link>
  );
}
