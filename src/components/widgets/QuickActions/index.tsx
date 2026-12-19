"use client";

import { CirclePlus, FileText, FileUp, HandCoins, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { ImportModal } from "@/components/widgets/ImportTrades";
import { AddEntryModal } from "@/components/widgets/PositionsTable/AddEntryModal";
import { cn } from "@/lib/cn";

type Modal = "entry" | "import";

type QuickAction = {
  label: string;
  /** Leva a uma rota, ou abre um modal aqui mesmo — nunca os dois. */
  target: { href: string } | { modal: Modal };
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
    target: { modal: "entry" },
    icon: CirclePlus,
    tile: "bg-asset-stocks/10 border-asset-stocks/20",
    disc: "bg-asset-stocks/15",
    glyph: "text-asset-stocks drop-shadow-[0_0_10px_var(--color-asset-stocks)]",
  },
  {
    label: "Importar",
    target: { modal: "import" },
    icon: FileUp,
    tile: "bg-asset-etf/10 border-asset-etf/20",
    disc: "bg-asset-etf/25",
    glyph: "text-asset-etf drop-shadow-[0_0_10px_var(--color-asset-etf)]",
  },
  {
    label: "Relatórios",
    target: { href: "/investimentos/relatorios" },
    icon: FileText,
    tile: "bg-asset-fixed/10 border-asset-fixed/20",
    disc: "bg-asset-fixed/20",
    glyph: "text-asset-fixed drop-shadow-[0_0_10px_var(--color-asset-fixed)]",
  },
  {
    label: "Proventos",
    target: { href: "/investimentos/proventos" },
    icon: HandCoins,
    tile: "bg-asset-reit/10 border-asset-reit/20",
    disc: "bg-asset-reit/15",
    glyph: "text-asset-reit drop-shadow-[0_0_10px_var(--color-asset-reit)]",
  },
];

/**
 * Ações rápidas.
 *
 * Investir e Importar abrem o lançamento e a importação de CSV ali mesmo —
 * sem trocar de tela para registrar uma compra. Os outros dois navegam.
 *
 * O rótulo fica **fora** do tile — é o detalhe que implementações erram com
 * mais frequência ao ler o mockup rápido demais.
 */
const TILE_LINK =
  "group flex flex-col items-center gap-2.5 rounded-tile transition-transform duration-[var(--duration-hover)] hover:scale-[1.04] active:scale-[0.98] motion-reduce:hover:scale-100 motion-reduce:active:scale-100";

function TileContent({ action }: { action: QuickAction }) {
  const Icon = action.icon;

  return (
    <>
      <span className={cn("rounded-tile grid aspect-square w-full place-items-center border", action.tile)}>
        <span className={cn("grid size-11 place-items-center rounded-full", action.disc)}>
          <Icon size={26} strokeWidth={1.75} className={action.glyph} aria-hidden />
        </span>
      </span>
      <span className="text-13 text-center">{action.label}</span>
    </>
  );
}

export function QuickActions({ className }: { className?: string }) {
  const [modal, setModal] = useState<Modal | null>(null);

  return (
    <Card className={className}>
      <h2 className="text-16 mb-5 font-medium">Ações rápidas</h2>

      <ul className="grid grid-cols-4 gap-4">
        {ACTIONS.map((action) => (
          <li key={action.label}>
            {"href" in action.target ? (
              <Link href={action.target.href} className={TILE_LINK}>
                <TileContent action={action} />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setModal((action.target as { modal: Modal }).modal)}
                className={cn(TILE_LINK, "w-full")}
              >
                <TileContent action={action} />
              </button>
            )}
          </li>
        ))}
      </ul>

      <AddEntryModal open={modal === "entry"} onClose={() => setModal(null)} />
      <ImportModal open={modal === "import"} onClose={() => setModal(null)} />
    </Card>
  );
}
