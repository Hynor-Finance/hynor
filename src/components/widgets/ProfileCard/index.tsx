"use client";

import { Building2, ShieldCheck, ShieldAlert } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { useProfile } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { describeDate } from "@/lib/format";

function ProfileSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-40 rounded-full" />
          <Skeleton className="h-3 w-56 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-11 w-full rounded-full" />
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

/**
 * Identidade da conta.
 *
 * Nome, e-mail e plano nao levam `data-sensitive`: o modo privacidade existe
 * para esconder patrimonio de quem olha a tela por cima do ombro, e esconder
 * o proprio nome nao protege ninguem — so faz o usuario duvidar de qual conta
 * esta aberta.
 */
export function ProfileCard({ className }: { className?: string }) {
  const query = useProfile();

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-4 font-medium">Sua conta</h2>

      {query.isPending ? (
        <ProfileSkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="flex items-center gap-4">
            <span
              aria-hidden
              className="bg-surface-sunken text-16 grid size-14 shrink-0 place-items-center rounded-full font-semibold"
            >
              {query.data.initials}
            </span>

            <div className="min-w-0">
              <p className="text-16 truncate font-medium">{query.data.name}</p>
              <p className="text-13 text-text-muted truncate">{query.data.email}</p>
            </div>
          </div>

          <dl className="mt-6 flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Acesso</dt>
              <dd className="text-14">{query.data.planLabel}</dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Cliente desde</dt>
              <dd className="text-14">{describeDate(query.data.memberSince)}</dd>
            </div>

            <div className="flex items-center justify-between gap-3">
              <dt className="text-13 text-text-muted">Verificação em duas etapas</dt>
              <dd>
                {/*
                  A palavra carrega o estado; o ícone e a cor repetem. Cor
                  sozinha nunca informa — vale aqui como vale na variação.
                */}
                <Pill
                  className={query.data.twoFactorEnabled ? "text-up bg-up/10" : "text-down bg-down/10"}
                >
                  {query.data.twoFactorEnabled ? (
                    <>
                      <ShieldCheck size={13} strokeWidth={2} aria-hidden />
                      Ativa
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={13} strokeWidth={2} aria-hidden />
                      Inativa
                    </>
                  )}
                </Pill>
              </dd>
            </div>
          </dl>

          <div className="border-border mt-6 border-t pt-5">
            <p className="text-13 text-text-muted mb-3">Corretoras conectadas</p>
            {query.data.brokers.length === 0 && (
              <p className="text-14 text-text-muted">Nenhuma corretora conectada ainda.</p>
            )}
            <ul className="flex flex-col gap-3">
              {query.data.brokers.map((broker) => (
                <li key={broker.id} className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="bg-surface-sunken text-text-muted grid size-8 shrink-0 place-items-center rounded-full"
                  >
                    <Building2 size={15} strokeWidth={1.75} />
                  </span>
                  <span className="text-14 min-w-0 flex-1 truncate">{broker.name}</span>
                  <span className="text-12 text-text-faint shrink-0">
                    desde {describeDate(broker.connectedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </Card>
  );
}
