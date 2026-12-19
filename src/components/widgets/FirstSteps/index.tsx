"use client";

import { Check, FileUp, HardDriveUpload, PenLine, ShieldCheck, Target, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAccount } from "@/hooks/auth";
import { usePlan, useWallet } from "@/hooks/queries";
import { cn } from "@/lib/cn";

const ACTION =
  "text-13 border-border bg-surface hover:border-focus press flex h-9 items-center gap-1.5 rounded-full border px-4 font-medium";

type Action = { label: string; href: string; icon: LucideIcon };

function Step({
  number,
  title,
  description,
  done,
  loading,
  actions,
}: {
  number: number;
  title: string;
  description: string;
  done: boolean;
  loading: boolean;
  actions: Action[];
}) {
  return (
    <li className="border-border bg-surface-sunken rounded-card flex flex-col gap-4 border p-5 sm:flex-row sm:items-start">
      <span
        aria-hidden
        className={cn(
          "text-14 grid size-9 shrink-0 place-items-center rounded-full border font-medium tabular-nums",
          done ? "border-up/40 bg-up/10 text-up" : "border-border text-text-muted",
        )}
      >
        {done ? <Check size={16} strokeWidth={2.25} /> : number}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-16 font-medium">
          {title}
          {loading ? (
            <Skeleton className="ml-2 inline-block h-4 w-16 rounded-full align-middle" />
          ) : (
            <span className={cn("text-12 ml-2 font-normal", done ? "text-up" : "text-text-muted")}>
              {done ? "feito" : "pendente"}
            </span>
          )}
        </h2>
        <p className="text-13 text-text-muted mt-1 max-w-[68ch]">{description}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((action) => (
            <Link key={action.href + action.label} href={action.href} className={ACTION}>
              <action.icon size={14} strokeWidth={2} aria-hidden />
              {action.label}
            </Link>
          ))}
        </div>
      </div>
    </li>
  );
}

/**
 * Os primeiros passos da conta, com o estado lido dela: 2FA ligado,
 * carteira com posição, meta gravada.
 */
export function FirstSteps() {
  const account = useAccount();
  const wallet = useWallet();
  const plan = usePlan();

  const hasWallet = (wallet.data?.positions.length ?? 0) > 0;
  const goals = plan.data?.goals;
  const hasPlan = Boolean(
    plan.data?.targets?.length || goals?.passiveIncome || goals?.wealth || goals?.monthlyContribution,
  );

  return (
    <Card className="flex flex-col">
      <ol className="flex flex-col gap-4">
        <Step
          number={1}
          title="Proteja a conta"
          description="Ligue a verificação em duas etapas e guarde os códigos de recuperação. Quem tiver sua senha ainda vai precisar do celular."
          done={Boolean(account.data?.twoFactorEnabled)}
          loading={account.isPending}
          actions={[{ label: "Ativar no Perfil", href: "/perfil", icon: ShieldCheck }]}
        />
        <Step
          number={2}
          title="Traga sua carteira"
          description="Importe o extrato de negociações da B3 (CSV), lance as operações uma a uma, ou restaure um backup da edição local do Hynor."
          done={hasWallet}
          loading={wallet.isPending}
          actions={[
            { label: "Importar CSV", href: "/investimentos/historico", icon: FileUp },
            { label: "Lançar operação", href: "/investimentos/historico", icon: PenLine },
            { label: "Restaurar backup", href: "/perfil#backup", icon: HardDriveUpload },
          ]}
        />
        <Step
          number={3}
          title="Defina para onde vai"
          description="A distribuição-alvo por classe e as metas de renda, patrimônio e aporte. O painel passa a medir a distância até elas."
          done={hasPlan}
          loading={plan.isPending}
          actions={[{ label: "Distribuição e metas", href: "/investimentos/carteira/distribuicao", icon: Target }]}
        />
      </ol>
      <div className="mt-6 flex justify-end">
        <Link
          href="/"
          className="text-14 bg-text text-bg press flex h-11 items-center rounded-full px-5 font-medium hover:opacity-90"
        >
          Ir para o painel
        </Link>
      </div>
    </Card>
  );
}
