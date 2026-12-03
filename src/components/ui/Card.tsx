import { cn } from "@/lib/cn";

type CardProps = {
  children: React.ReactNode;
  className?: string;
  /** Remove o padding interno para widgets que sangram ate a borda. */
  bare?: boolean;
};

/**
 * Superficie base do bento.
 *
 * Sem sombra, de proposito: sobre o fundo escuro ela desaparece e so adiciona peso.
 * A hierarquia vem da variacao tonal contra o fundo e da borda de 1px.
 */
export function Card({ children, className, bare }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-border bg-surface",
        !bare && "p-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

type CardHeaderProps = {
  title: string;
  action?: React.ReactNode;
  className?: string;
};

export function CardHeader({ title, action, className }: CardHeaderProps) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <h2 className="text-16 font-medium">{title}</h2>
      {action}
    </div>
  );
}
