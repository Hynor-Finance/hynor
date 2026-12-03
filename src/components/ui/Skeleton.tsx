import { cn } from "@/lib/cn";

/**
 * Bloco de carregamento.
 *
 * Nunca use spinner generico: cada widget declara um skeleton com a geometria
 * do proprio conteudo. O shimmer percorre --skeleton-from -> --skeleton-to; tons claros sobre
 * preto produzem um flash agressivo.
 *
 * `aria-hidden` de proposito — quem anuncia o carregamento e a regiao
 * `aria-busy` do widget, nao cada retangulo.
 *
 * Sem raio padrao: um `rounded-full` na base venceria o `rounded-avatar` de
 * quem chama, porque a disputa se resolve pela ordem no CSS gerado e nao pela
 * ordem no atributo `class`. Cada uso declara a forma que precisa.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", className)} />;
}

/**
 * Envelope de widget em carregamento. Marca a regiao como ocupada para
 * tecnologia assistiva e da um rotulo textual ao estado.
 */
export function SkeletonRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-busy aria-label={label} className={className}>
      {children}
    </div>
  );
}
