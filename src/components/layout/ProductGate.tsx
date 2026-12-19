"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Shell } from "@/components/layout/Shell";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { useModules } from "@/hooks/modules";
import type { Module } from "@/types/domain";

const LABEL: Record<Module, string> = { financas: "Finanças", investimentos: "Investimentos" };

/**
 * Abre a área de um produto só se o plano o inclui. Sem ele, nada da área
 * monta — nenhuma consulta sai para receber 402 — e aparece o convite para
 * trocar de plano. Sem assinatura válida (nenhum produto liberado), vai para `/assinatura`.
 */
export function ProductGate({ module, children }: { module: Module; children: React.ReactNode }) {
  const modules = useModules();
  const router = useRouter();
  const unpaid = modules?.length === 0;

  useEffect(() => {
    if (unpaid) router.replace("/assinatura");
  }, [unpaid, router]);

  if (modules === undefined || unpaid) {
    return (
      <div role="status" aria-busy aria-label="Carregando" className="space-y-4 p-6">
        <Skeleton className="h-11 w-1/3 rounded-full" />
        <Skeleton className="h-40 rounded-[20px]" />
      </div>
    );
  }
  if (modules.includes(module)) return children;
  return (
    <Shell title={LABEL[module]}>
      <EmptyState
        className="py-24"
        icon={Lock}
        title={`O Hynor ${LABEL[module]} não está no seu plano`}
        description={`Troque para o Conjunto e use Finanças e Investimentos com o mesmo login, ou assine só o ${LABEL[module]}.`}
        action={
          <Link href="/assinatura" className="text-14 border-border bg-surface hover:border-focus press rounded-full border px-5 py-2.5 font-medium">
            Ver planos
          </Link>
        }
      />
    </Shell>
  );
}

/** Mostra o conteúdo só para quem tem o produto. Para cartões de um produto em telas comuns, como o Perfil. */
export function ModuleOnly({ module, children }: { module: Module; children: React.ReactNode }) {
  const modules = useModules();
  return modules?.includes(module) ? children : null;
}
