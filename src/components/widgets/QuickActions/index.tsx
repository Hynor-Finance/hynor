import { ArrowLeftRight, BarChart3, CirclePlus, FileText, type LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/Card";

type QuickAction = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Fundo e borda do tile. */
  tile: string;
  /** Disco atrás do ícone. */
  disc: string;
  /** Cor do glifo, mais o halo que o mockup mostra ao redor dele. */
  glyph: string;
};

/**
 * Classes escritas por extenso, uma por ação.
 *
 * O Tailwind não gera classe montada em tempo de execução (`bg-asset-${x}/10`
 * simplesmente não existe no CSS), então a repetição aqui é o preço de não
 * precisar de safelist.
 */
const ACTIONS: QuickAction[] = [
  {
    label: "Investir",
    href: "/investir",
    icon: CirclePlus,
    tile: "bg-asset-stocks/10 border-asset-stocks/20",
    disc: "bg-asset-stocks/15",
    glyph: "text-asset-stocks drop-shadow-[0_0_10px_var(--color-asset-stocks)]",
  },
  {
    label: "Transferir",
    href: "/transferir",
    icon: ArrowLeftRight,
    tile: "bg-asset-etf/10 border-asset-etf/20",
    disc: "bg-asset-etf/25",
    glyph: "text-asset-etf drop-shadow-[0_0_10px_var(--color-asset-etf)]",
  },
  {
    label: "Relatórios",
    href: "/relatorios",
    icon: FileText,
    tile: "bg-asset-fixed/10 border-asset-fixed/20",
    disc: "bg-asset-fixed/20",
    glyph: "text-asset-fixed drop-shadow-[0_0_10px_var(--color-asset-fixed)]",
  },
  {
    label: "Análises",
    href: "/analises",
    icon: BarChart3,
    tile: "bg-asset-reit/10 border-asset-reit/20",
    disc: "bg-asset-reit/15",
    glyph: "text-asset-reit drop-shadow-[0_0_10px_var(--color-asset-reit)]",
  },
];

/**
 * Ações rápidas.
 *
 * Único widget sem hook: é configuração estática, não tem dado a buscar.
 *
 * O rótulo fica **fora** do tile — é o detalhe que implementações erram com
 * mais frequência ao ler o mockup rápido demais.
 */
export function QuickActions({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <h2 className="text-16 mb-5 font-medium">Ações rápidas</h2>

      <ul className="grid grid-cols-4 gap-4">
        {ACTIONS.map((action) => {
          const Icon = action.icon;

          return (
            <li key={action.label}>
              <a
                href={action.href}
                // O conjunto inteiro — tile e rótulo — escala junto no hover.
                className="group flex flex-col items-center gap-2.5 transition-transform duration-[var(--duration-hover)] hover:scale-[1.04]"
              >
                <span
                  className={`rounded-tile grid aspect-square w-full place-items-center border ${action.tile}`}
                >
                  <span className={`grid size-11 place-items-center rounded-full ${action.disc}`}>
                    <Icon size={26} strokeWidth={1.75} className={action.glyph} aria-hidden />
                  </span>
                </span>
                <span className="text-13 text-center">{action.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
