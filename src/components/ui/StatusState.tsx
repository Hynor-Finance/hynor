import { TriangleAlert, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

type StatusStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
  /** Tinge o ícone de vermelho e anuncia como alerta. */
  tone?: "neutral" | "error";
};

/**
 * Estrutura compartilhada por vazio e erro: icone circular sobre fundo
 * afundado, titulo em 14px, descricao em 13px cinza, acao sugerida.
 */
function StatusState({
  icon: Icon,
  title,
  description,
  action,
  className,
  tone = "neutral",
}: StatusStateProps) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center",
        className,
      )}
    >
      <span
        className={cn(
          "bg-surface-sunken grid size-12 place-items-center rounded-full",
          tone === "error" ? "text-down" : "text-text-muted",
        )}
      >
        <Icon size={20} strokeWidth={1.75} aria-hidden />
      </span>

      <div className="flex flex-col gap-1">
        <p className="text-14 font-medium">{title}</p>
        <p className="text-13 text-text-muted max-w-[36ch]">{description}</p>
      </div>

      {action}
    </div>
  );
}

export function EmptyState(props: Omit<StatusStateProps, "tone">) {
  return <StatusState {...props} tone="neutral" />;
}

type ErrorStateProps = {
  title?: string;
  description?: string;
  /** Ligue direto ao `refetch` do TanStack Query. */
  onRetry?: () => void;
  className?: string;
};

export function ErrorState({
  title = "Não foi possível carregar",
  description = "Houve uma falha ao buscar estes dados. Tente novamente.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <StatusState
      icon={TriangleAlert}
      title={title}
      description={description}
      tone="error"
      className={className}
      action={
        onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="text-13 border-border bg-surface-sunken hover:border-focus h-9 rounded-full border px-4 font-medium transition-colors"
          >
            Tentar novamente
          </button>
        )
      }
    />
  );
}
