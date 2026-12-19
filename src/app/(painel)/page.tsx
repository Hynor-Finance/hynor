"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Skeleton } from "@/components/ui/Skeleton";
import { useModules } from "@/hooks/modules";

/** A raiz leva ao produto do plano: Finanças quando ele está incluído, senão Investimentos. */
export default function RootPage() {
  const router = useRouter();
  const modules = useModules();

  useEffect(() => {
    if (!modules) return;
    router.replace(modules.includes("financas") || modules.length === 0 ? "/financas" : "/investimentos");
  }, [modules, router]);

  return (
    <div role="status" aria-busy aria-label="Carregando" className="space-y-4 p-6">
      <Skeleton className="h-11 w-1/3 rounded-full" />
      <Skeleton className="h-40 rounded-[20px]" />
    </div>
  );
}
