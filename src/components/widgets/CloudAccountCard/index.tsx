"use client";

import { CreditCard, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  Field,
  FormError,
  GHOST_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from "@/components/auth/form";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useDeleteAccount } from "@/hooks/auth";
import { useBilling, useBillingPortal } from "@/hooks/billing";
import { formatCurrency } from "@/lib/format";
import type { Billing } from "@/types/domain";

const STATUS_LABEL: Record<Billing["access"], string> = {
  active: "Ativa",
  grace: "Cancelada, ainda no período pago",
  pending: "Pendente",
  expired: "Encerrada",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** No Perfil: assinatura e exclusão da conta (LGPD). */
export function CloudAccountCard() {
  const billing = useBilling();
  const portal = useBillingPortal();
  const remove = useDeleteAccount();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");

  const data = billing.data;
  if (!data) return null;

  // Edição local: não há assinatura, só a exclusão da conta.
  const local = data.provider === "none";
  const plan = data.plans[data.plan];
  const end = data.currentPeriodEnd
    ? dateFormat.format(new Date(data.currentPeriodEnd))
    : null;

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-16 font-medium">
          {local ? "Conta" : "Assinatura"}
        </h2>
        {/* A palavra carrega o estado; a cor só repete. */}
        {local ? (
          <Pill className="text-up bg-up/10">Edição local</Pill>
        ) : (
          <Pill
            className={
              data.allowed ? "text-up bg-up/10" : "text-down bg-down/10"
            }
          >
            {STATUS_LABEL[data.access]}
          </Pill>
        )}
      </div>

      {local ? (
        <p className="text-14 text-text-muted mt-4">
          Instalação no seu servidor: Finanças e Investimentos liberados, sem
          assinatura.
        </p>
      ) : (
        <dl className="text-14 mt-4 grid grid-cols-2 gap-y-2">
          <dt className="text-text-muted">Plano</dt>
          <dd className="text-right tabular-nums">
            {plan.label} · {formatCurrency(plan.amount)}/
            {plan.interval === "year" ? "ano" : "mês"}
          </dd>
          <dt className="text-text-muted">
            {data.access === "grace" ? "Acesso até" : "Pago até"}
          </dt>
          <dd className="text-right tabular-nums">{end ?? "—"}</dd>
        </dl>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {local ? null : data.allowed ? (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            disabled={portal.isPending}
            onClick={() => portal.mutate()}
          >
            <CreditCard size={14} strokeWidth={2} aria-hidden />
            {portal.isPending ? "Abrindo…" : "Gerenciar assinatura"}
          </button>
        ) : (
          <Link href="/assinatura" className={SECONDARY_BUTTON}>
            <CreditCard size={14} strokeWidth={2} aria-hidden />
            Assinar
          </Link>
        )}
        {!confirming ? (
          <button
            type="button"
            className={`${GHOST_BUTTON} inline-flex items-center gap-1.5`}
            onClick={() => setConfirming(true)}
          >
            <Trash2 size={14} strokeWidth={2} aria-hidden />
            Excluir conta
          </button>
        ) : null}
      </div>
      <FormError error={portal.error} className="mt-3" />

      {confirming ? (
        <form
          className="border-border mt-5 flex flex-col gap-4 border-t pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            remove.mutate(password, {
              // Recarrega no login: nada do que a conta leu fica na tela.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              onSuccess: () => window.location.assign("/entrar"),
            });
          }}
        >
          <p className="text-13 text-text-muted">
            Apaga a conta, a carteira, os lançamentos e as metas, e encerra a
            cobrança. <b className="text-text">Não dá para desfazer.</b> Se
            quiser guardar os dados, baixe o backup antes.
          </p>
          <Field
            label="Sua senha"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FormError error={remove.error} />
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              className={GHOST_BUTTON}
              onClick={() => {
                setConfirming(false);
                setPassword("");
                remove.reset();
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!password || remove.isPending}
              className={PRIMARY_BUTTON}
            >
              {remove.isPending ? "Excluindo…" : "Excluir para sempre"}
            </button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}
