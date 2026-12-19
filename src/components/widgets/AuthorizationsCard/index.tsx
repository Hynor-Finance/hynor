"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge, GHOST, SECONDARY } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useModules } from "@/hooks/modules";
import { useAuthorizationMutation, useAuthorizations } from "@/hooks/queries";
import { grantAuthorization, revokeAuthorization } from "@/lib/api/resources";
import type { Authorization } from "@/types/domain";

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function Row({ item }: { item: Authorization }) {
  const grant = useAuthorizationMutation(() => grantAuthorization(item.kind as "assistant" | "email-summary"));
  const revoke = useAuthorizationMutation(() => revokeAuthorization(item.kind as "assistant" | "email-summary"));
  const [canceled, setCanceled] = useState<number | null>(null);
  const busy = grant.isPending || revoke.isPending;

  return (
    <li className="border-border flex flex-col gap-2 rounded-[16px] border px-4 py-3">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-14 font-medium">{item.label}</span>
        <Badge tone={item.granted ? "up" : "muted"}>{item.granted ? "Autorizado" : "Desligado"}</Badge>
      </span>
      <span className="text-13 text-text-muted">{item.purpose}</span>
      <span className="text-13 text-text-muted">{item.data}</span>
      <span className="text-12 text-text-muted tabular-nums">
        {item.granted && item.grantedAt ? `Desde ${dm(item.grantedAt)}.` : item.revokedAt ? `Revogado em ${dm(item.revokedAt)}.` : "Nunca autorizado."}
        {canceled !== null && canceled > 0 && ` ${canceled === 1 ? "Um envio na fila foi cancelado." : `${canceled} envios na fila foram cancelados.`}`}
      </span>
      <span>
        {item.kind === "vinculo" ? (
          <Link href="/financas" className={GHOST}>
            Ligar ou desligar no Início do Finanças
          </Link>
        ) : item.granted ? (
          <button
            type="button"
            className={GHOST}
            disabled={busy}
            onClick={() => revoke.mutate(undefined, { onSuccess: (result) => setCanceled(result.canceled) })}
          >
            Revogar
          </button>
        ) : (
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => grant.mutate(undefined)}>
            Autorizar
          </button>
        )}
      </span>
    </li>
  );
}

/**
 * Autorizações (REV05 p. 29): cada permissão é separada e verificada de novo
 * a cada uso. Revogar o resumo por e-mail cancela o que estiver na fila.
 */
export function AuthorizationsCard() {
  const query = useAuthorizations();
  const modules = useModules();
  // O vínculo só existe para quem tem os dois produtos.
  const both = Boolean(modules?.includes("financas") && modules.includes("investimentos"));
  const items = query.data?.filter((item) => item.kind !== "vinculo" || both);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-16 font-medium">Autorizações</h2>
        <p className="text-13 text-text-muted">O que a Hynor pode fazer com os seus dados além de conferir. Cada uma é independente e pode ser revogada a qualquer momento.</p>
      </div>
      {!items ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <Row key={item.kind} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}
