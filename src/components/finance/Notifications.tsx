"use client";

import { Bell, BellOff } from "lucide-react";
import Link from "next/link";

import { Popover } from "@/components/ui/Popover";
import { useOverview } from "@/hooks/finance-queries";
import { cn } from "@/lib/cn";
import { useNotificationsStore } from "@/stores/notifications-store";

const LEVEL_LABEL = { danger: "Urgente", warning: "Atenção", info: "Aviso" } as const;

/**
 * Sino do header: os alertas que a API calcula (saldo negativo previsto,
 * orçamento estourado ou em risco, vencimentos próximos e atrasados). Vêm da
 * mesma consulta do início, então abrir o sino não refaz a busca.
 *
 * O ponto vermelho só aparece com alerta ainda não visto neste dispositivo.
 */
export function FinanceNotifications({ className }: { className: string }) {
  const query = useOverview();
  const seen = useNotificationsStore((state) => state.seen);
  const markSeen = useNotificationsStore((state) => state.markSeen);
  const alerts = query.data?.alerts ?? [];
  const unread = alerts.filter((alert) => !seen.includes(alert.id)).length;

  return (
    <Popover
      label={unread > 0 ? `Notificações, ${unread} nova${unread === 1 ? "" : "s"}` : "Notificações"}
      triggerClassName={className}
      onOpen={() => markSeen(alerts.map((alert) => alert.id))}
      trigger={
        <>
          <Bell size={20} strokeWidth={1.75} aria-hidden />
          {unread > 0 && <span aria-hidden className="bg-down pointer-events-none absolute top-2.5 right-2.5 size-1.5 rounded-full" />}
        </>
      }
    >
      {() => (
      <div className="w-[min(360px,88vw)] p-2">
        <p className="text-13 text-text-muted px-3 pt-2 pb-3 font-medium">Alertas</p>
        {alerts.length === 0 ? (
          <div className="text-text-muted flex flex-col items-center gap-2 px-3 py-8 text-center">
            <BellOff size={20} aria-hidden />
            <p className="text-13">Nada pedindo atenção agora.</p>
          </div>
        ) : (
          <ul className="max-h-[60dvh] overflow-y-auto">
            {alerts.map((alert) => (
              <li key={alert.id}>
                <Link href={alert.href} className="hover:bg-surface-sunken flex flex-col gap-1 rounded-[14px] px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "text-11 font-semibold tracking-wide uppercase",
                        alert.level === "danger" ? "text-down" : alert.level === "warning" ? "text-warn" : "text-text-muted",
                      )}
                    >
                      {LEVEL_LABEL[alert.level]}
                    </span>
                    <span className="text-14 font-medium">{alert.title}</span>
                  </span>
                  <span className="text-13 text-text-muted tabular-nums" data-sensitive>
                    {alert.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      )}
    </Popover>
  );
}
