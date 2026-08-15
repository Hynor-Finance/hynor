import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { HEADER_ACTION } from "@/components/layout/Header";
import { Shell } from "@/components/layout/Shell";
import { TargetAllocation } from "@/components/widgets/TargetAllocation";

export const metadata: Metadata = {
  title: "Distribuição da carteira · Madsen Capital",
  description: "Defina a participação ideal de cada classe de ativo.",
};

/**
 * Configuracao da distribuicao-alvo.
 *
 * Uma coisa so na tela, de proposito: e uma pagina de decisao, nao de leitura.
 * O resultado dela aparece na carteira, na coluna "Ideal" e no risco de meta
 * sobre a barra de participacao.
 */
export default function TargetAllocationPage() {
  return (
    <Shell
      title="Distribuição da carteira"
      subtitle="Defina a meta de cada classe de ativo."
      action={
        <Link href="/carteira" className={HEADER_ACTION}>
          <span className="max-lg:sr-only">Voltar à carteira</span>
          <ArrowLeft size={18} strokeWidth={2} aria-hidden />
        </Link>
      }
    >
      {/*
        Largura menor que a do bento: é uma página de decisão, com uma coisa
        só na tela. Esticada até 1440px, cada linha da lista viraria um campo
        de 1.100px para um número de dois dígitos.
      */}
      <TargetAllocation className="mx-auto max-w-[960px]" />
    </Shell>
  );
}
