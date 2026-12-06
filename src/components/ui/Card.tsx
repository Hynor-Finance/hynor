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
 * No escuro, sem sombra: sobre o fundo escuro ela desaparece e so adiciona
 * peso, e a hierarquia vem da variacao tonal e da borda de 1px. No claro o
 * card vira vidro (`glass-card`), a pedido do usuario.
 */
export function Card({ children, className, bare }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-card glass-card",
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
