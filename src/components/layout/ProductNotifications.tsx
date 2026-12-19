"use client";

import { usePathname } from "next/navigation";

import { FinanceNotifications } from "@/components/finance/Notifications";
import { productOf } from "@/components/layout/Dock";
import { Notifications } from "@/components/layout/Notifications";
import { useModules } from "@/hooks/modules";

/**
 * O sino mostra os avisos do produto aberto: contas e saldo no Finanças,
 * proventos no Investimentos. Em telas comuns (Perfil), os do produto que o
 * plano inclui — nunca consulta um produto fora do plano, que voltaria 402.
 */
export function ProductNotifications({ className }: { className: string }) {
  const pathname = usePathname();
  const modules = useModules();
  if (!modules) return null;
  const wanted = productOf(pathname);
  const product = modules.includes(wanted) ? wanted : modules[0];
  if (product === "investimentos") return <Notifications className={className} />;
  if (product === "financas") return <FinanceNotifications className={className} />;
  return null;
}
