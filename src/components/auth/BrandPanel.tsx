"use client";

import { Database, KeyRound, LockKeyhole, Server, ShieldCheck } from "lucide-react";

import { Logo } from "@/components/layout/Logo";
import { useAuthStatus } from "@/hooks/auth";
import { cn } from "@/lib/cn";
import type { Edition } from "@/types/domain";

/** Raio das curvas do recorte no cartão de baixo. */
const NOTCH_CURVE = "28px";

/**
 * O que o painel promete, por edição. No Cloud os dados ficam no nosso
 * servidor: "no seu servidor" seria mentira lá (`docs/12-cloud.md`).
 * Enquanto a edição não chega, só o que vale para as duas.
 */
const COPY: Record<Edition | "unknown", { tagline: string; title: string; text: string; first: { icon: typeof Server; label: string } }> = {
  "self-hosted": {
    tagline: "Seu patrimônio, no seu servidor.",
    title: "Seus dados ficam com você",
    text: "Nada de nuvem de terceiros nem anúncios. Só os tickers saem da instalação, para buscar cotações.",
    first: { icon: Server, label: "No seu servidor" },
  },
  cloud: {
    tagline: "Seu patrimônio, num painel só.",
    title: "Seus dados, só seus",
    text: "Cada conta isolada no banco de dados, sem anúncios e sem venda de dados. Baixe tudo ou apague a conta quando quiser.",
    first: { icon: Database, label: "Conta isolada no banco" },
  },
  unknown: {
    tagline: "Seu patrimônio, num painel só.",
    title: "Seus dados, sob seu controle",
    text: "Sem anúncios e sem venda de dados. Código aberto, para qualquer um conferir.",
    first: { icon: Database, label: "Dados protegidos" },
  },
};

const BASE_PROMISES = [
  { icon: LockKeyhole, label: "Senha com scrypt" },
  { icon: KeyRound, label: "Verificação em duas etapas" },
  { icon: ShieldCheck, label: "Código aberto" },
];

/**
 * Painel da marca nas telas de acesso.
 *
 * O símbolo grande em degradê sobre o petróleo das peças oficiais, dois feixes
 * de luz na diagonal e um cartão com recorte no canto. Só diz o que é verdade
 * sobre esta instalação: nada de contador de usuários nem depoimentos.
 */
export function BrandPanel({ className }: { className?: string }) {
  const copy = COPY[useAuthStatus().data?.edition ?? "unknown"];
  const promises = [copy.first, ...BASE_PROMISES];
  return (
    // Peça da marca: escura nos dois temas, com o degradê original do símbolo.
    <aside
      style={
        {
          "--logo-from": "var(--color-brand-lime)",
          "--logo-mid": "var(--color-brand-green)",
          "--logo-to": "var(--color-brand-teal)",
        } as React.CSSProperties
      }
      className={cn(
        "bg-brand-petrol text-brand-paper rounded-panel relative flex-col justify-end overflow-hidden px-[8%] pt-[42vh] pb-[7%]",
        className,
      )}
    >
      {/* Feixes: decoração pura, parados — nada a respeitar em movimento reduzido. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="via-brand-lime/25 absolute top-[18%] -right-[20%] h-[56px] w-[90%] -rotate-45 bg-gradient-to-r from-transparent to-transparent blur-sm" />
        <div className="via-brand-teal/40 absolute top-[30%] -right-[18%] h-px w-[95%] -rotate-45 bg-gradient-to-r from-transparent to-transparent" />
        <div className="via-brand-green/30 absolute bottom-[22%] -left-[30%] h-px w-[70%] -rotate-45 bg-gradient-to-r from-transparent to-transparent" />
      </div>

      {/* O símbolo, com um halo do próprio degradê atrás. */}
      <div aria-hidden className="pointer-events-none absolute top-[7%] left-1/2 h-[34%] -translate-x-1/2">
        <Logo variant="symbol" title={null} className="absolute inset-0 h-full w-auto opacity-50 blur-3xl" />
        <Logo variant="symbol" title={null} className="relative h-full w-auto" />
      </div>

      <div className="relative">
        <p className="text-16 font-medium">Hynor</p>
        <h2 className="text-34 mt-5 font-semibold">Bem-vindo ao Hynor</h2>
        <p className="text-14 text-brand-paper/75 mt-3 max-w-[52ch]">
          Ações, FIIs, Tesouro, renda fixa, cripto e exterior num painel só, com rentabilidade, proventos e imposto de
          renda calculados a partir dos seus lançamentos.
        </p>
        <p className="text-14 mt-4">{copy.tagline}</p>
      </div>

      <div className="bg-brand-graphite relative mt-10 overflow-hidden rounded-[36px] p-10 pr-[38%]">
        {/* Recorte do canto superior direito, com as duas curvas que o ligam ao cartão. */}
        <div aria-hidden className="bg-brand-petrol absolute top-0 right-0 h-[30%] w-[30%] rounded-bl-[28px]" />
        <div
          aria-hidden
          className="absolute top-0 right-[30%] size-[28px]"
          style={{ background: `radial-gradient(circle at bottom left, transparent ${NOTCH_CURVE}, var(--color-brand-petrol) ${NOTCH_CURVE})` }}
        />
        <div
          aria-hidden
          className="absolute top-[30%] right-0 size-[28px]"
          style={{ background: `radial-gradient(circle at bottom left, transparent ${NOTCH_CURVE}, var(--color-brand-petrol) ${NOTCH_CURVE})` }}
        />

        <h3 className="text-26 relative font-semibold">{copy.title}</h3>
        <p className="text-16 text-brand-paper/80 relative mt-5">
          {copy.text}
        </p>

        <ul className="absolute right-8 bottom-8 flex" aria-label="Como o Hynor protege seus dados">
          {promises.map(({ icon: Icon, label }, index) => (
            <li
              key={label}
              title={label}
              className={cn(
                "border-brand-graphite bg-brand-petrol text-brand-green grid size-11 place-items-center rounded-full border-2",
                index > 0 && "-ml-3",
              )}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden />
              <span className="sr-only">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
