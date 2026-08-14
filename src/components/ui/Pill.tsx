import { cn } from "@/lib/cn";

type PillProps = {
  children: React.ReactNode;
  className?: string;
  /** `sm` = 28px, a altura das pills de variação no mockup. `md` = 36px. */
  size?: "sm" | "md";
};

/**
 * Forma base arredondada. Nao define cor: quem usa escolhe fundo e texto, o que
 * mantem a mesma geometria entre a pill de variacao, o badge de protecao e os
 * botoes pill do header.
 */
export function Pill({ children, className, size = "sm" }: PillProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1 rounded-full whitespace-nowrap",
        size === "sm" ? "text-13 h-7 px-2.5" : "text-14 h-9 px-4",
        className,
      )}
    >
      {children}
    </span>
  );
}
