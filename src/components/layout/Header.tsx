import { Bell, Gift, Plus, Search } from "lucide-react";

import { Logo } from "@/components/layout/Logo";
import { PrivacyToggle } from "@/components/layout/PrivacyToggle";
import { cn } from "@/lib/cn";

const ICON_BUTTON =
  "grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-text-muted transition-colors hover:text-text";

type IconButtonProps = {
  label: string;
  children: React.ReactNode;
  /** Atalho revelado no tooltip, ex. "⌘K". */
  shortcut?: string;
  /** Ponto vermelho de 6px no canto superior direito. */
  badge?: boolean;
};

function IconButton({ label, children, shortcut, badge }: IconButtonProps) {
  return (
    <div className="group relative">
      <button type="button" aria-label={label} className={ICON_BUTTON}>
        {children}
      </button>

      {badge && (
        <span
          aria-hidden
          className="bg-down pointer-events-none absolute top-2.5 right-2.5 size-1.5 rounded-full"
        />
      )}

      {shortcut && (
        <span
          aria-hidden
          className="text-11 text-text-muted bg-surface-dock border-border pointer-events-none absolute top-full left-1/2 z-10 mt-2 -translate-x-1/2 rounded-full border px-2.5 py-1 whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100"
        >
          {shortcut}
        </span>
      )}
    </div>
  );
}

type HeaderProps = {
  className?: string;
  /** Padrão: a saudação do painel. Outras rotas passam o nome da seção. */
  title?: React.ReactNode;
  subtitle?: string;
};

const DEFAULT_TITLE = (
  <>
    Olá, Pedro <span aria-hidden>👋</span>
  </>
);

export function Header({
  className,
  title = DEFAULT_TITLE,
  subtitle = "Aqui está o resumo do seu mercado hoje.",
}: HeaderProps) {
  return (
    // Abaixo de 640px a saudacao quebra para uma segunda linha de largura
    // total (`order-last`), deixando logo e acoes dividirem a primeira.
    <header className={cn("flex flex-wrap items-center gap-x-6 gap-y-4", className)}>
      <Logo className="hidden h-11 w-auto shrink-0 sm:block" />
      {/* So um dos dois fica no fluxo: `display:none` tambem o remove da
          arvore de acessibilidade, entao nao ha rotulo duplicado. */}
      <Logo variant="symbol" className="h-11 w-auto shrink-0 sm:hidden" />

      <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto">
        <h1 className="text-24 font-semibold">{title}</h1>
        <p className="text-13 text-text-muted mt-1 truncate">{subtitle}</p>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0 sm:gap-3">
        <button
          type="button"
          className="text-14 border-border bg-surface hover:border-focus flex h-11 items-center gap-2 rounded-full border px-5 font-medium transition-colors max-lg:px-0 max-lg:size-11 max-lg:justify-center"
        >
          {/* O rotulo colapsa para so o icone abaixo de 1024px. */}
          <span className="max-lg:sr-only">Adicionar widget</span>
          <Plus size={18} strokeWidth={2} aria-hidden />
        </button>

        <IconButton label="Recompensas">
          <Gift size={20} strokeWidth={1.75} aria-hidden />
        </IconButton>

        <IconButton label="Notificações" badge>
          <Bell size={20} strokeWidth={1.75} aria-hidden />
        </IconButton>

        <IconButton label="Buscar" shortcut="⌘K">
          <Search size={20} strokeWidth={1.75} aria-hidden />
        </IconButton>

        <PrivacyToggle className={ICON_BUTTON} />
      </div>
    </header>
  );
}
