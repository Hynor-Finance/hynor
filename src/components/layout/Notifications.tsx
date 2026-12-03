"use client";

import { Bell, BellOff, HandCoins } from "lucide-react";
import Link from "next/link";

import { Popover } from "@/components/ui/Popover";
import { useDividends } from "@/hooks/queries";
import { creditDate } from "@/lib/dividends";
import { formatCurrency } from "@/lib/format";
import { useNotificationsStore } from "@/stores/notifications-store";

/** `"2026-12-15"` -> `"15/12"`, sem passar por `Date`. */
function shortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

const KIND_LABEL = {
  dividendo: "Dividendo",
  jcp: "JCP",
  rendimento: "Rendimento",
  juros: "Juros",
} as const;

/**
 * Sino do header.
 *
 * O que merece aviso hoje sao os proventos **anunciados** — dinheiro que vai
 * cair e cuja data-com decide quem recebe. Vem da mesma consulta da pagina de
 * proventos, entao abrir uma depois da outra nao refaz a busca.
 *
 * O ponto vermelho so aparece com aviso ainda nao visto; abrir o painel marca
 * todos como vistos neste dispositivo.
 */
export function Notifications({ className }: { className: string }) {
  const query = useDividends();
  const seen = useNotificationsStore((state) => state.seen);
  const markSeen = useNotificationsStore((state) => state.markSeen);

  const announced = (query.data?.payments ?? [])
    .filter((payment) => payment.status === "announced")
    .sort((a, b) => creditDate(a).localeCompare(creditDate(b)));

  const unread = announced.filter((payment) => !seen.includes(payment.id)).length;

  return (
    <Popover
      label={unread > 0 ? `Notificações, ${unread} nova${unread === 1 ? "" : "s"}` : "Notificações"}
      triggerClassName={className}
      onOpen={() => markSeen(announced.map((payment) => payment.id))}
      trigger={
        <>
          <Bell size={20} strokeWidth={1.75} aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="bg-down pointer-events-none absolute top-2.5 right-2.5 size-1.5 rounded-full"
            />
          )}
        </>
      }
    >
      {(close) => (
        <>
          <p className="text-13 text-text-muted px-3 pt-2 pb-1.5">Proventos anunciados</p>

          {announced.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
              <BellOff size={20} strokeWidth={1.75} aria-hidden className="text-text-muted" />
              <p className="text-14 font-medium">Nada novo por aqui</p>
              <p className="text-13 text-text-muted">
                {query.isError
                  ? "Não foi possível consultar os proventos agora."
                  : "Quando um ativo seu anunciar provento, ele aparece aqui."}
              </p>
            </div>
          ) : (
            <ul className="max-h-[50dvh] overflow-y-auto">
              {announced.slice(0, 8).map((payment) => (
                <li key={payment.id}>
                  <Link
                    href="/proventos"
                    onClick={close}
                    className="hover:bg-surface flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors"
                  >
                    <span className="bg-up/10 text-up grid size-8 shrink-0 place-items-center rounded-full">
                      <HandCoins size={16} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-14 block truncate font-medium">
                        {payment.symbol} · {KIND_LABEL[payment.kind]}
                      </span>
                      <span className="text-13 text-text-muted block">
                        {payment.payDate ? `Paga em ${shortDate(payment.payDate)}` : `Data-com ${shortDate(payment.exDate)}`}
                      </span>
                    </span>
                    <span data-sensitive className="text-14 shrink-0">
                      {formatCurrency(payment.total)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link
            href="/proventos"
            onClick={close}
            className="text-13 text-text-muted hover:text-text hover:bg-surface mt-1 flex h-10 items-center justify-center rounded-full transition-colors"
          >
            Ver agenda de proventos
          </Link>
        </>
      )}
    </Popover>
  );
}
