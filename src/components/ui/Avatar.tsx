import { cn } from "@/lib/cn";

type AvatarProps = {
  /** Emoji ou inicial. Substituído pelo logo real quando a API os fornecer. */
  children: React.ReactNode;
  /** `circle` nos destaques do mercado, `square` nas últimas atividades. */
  shape?: "circle" | "square";
  className?: string;
};

/**
 * Avatar de ativo.
 *
 * Placeholder da fase 1: o mockup traz logos de marca, que ainda nao existem
 * como asset. A forma e o tamanho ja estao corretos, entao trocar o conteudo
 * por `<Image>` depois nao mexe no layout.
 */
export function Avatar({ children, shape = "circle", className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        // Sem borda: no mockup o logo ocupa a forma inteira. O emoji é grande
        // o bastante para preencher, imitando essa densidade.
        "bg-surface-sunken grid shrink-0 select-none place-items-center overflow-hidden leading-none",
        shape === "circle"
          ? "size-8 rounded-full text-[19px]"
          : "rounded-avatar size-[38px] text-[21px]",
        className,
      )}
    >
      {children}
    </span>
  );
}
