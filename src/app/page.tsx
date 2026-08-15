import { Plus } from "lucide-react";

import { BentoGrid } from "@/components/layout/BentoGrid";
import { HEADER_ACTION } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";

export default function DashboardPage() {
  return (
    <Shell
      action={
        /* Só aqui: é a única rota com bento para montar. */
        <button type="button" className={HEADER_ACTION}>
          <span className="max-lg:sr-only">Adicionar widget</span>
          <Plus size={18} strokeWidth={2} aria-hidden />
        </button>
      }
    >
      <BentoGrid />
    </Shell>
  );
}
