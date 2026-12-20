"use client";

import { ArrowRight, Check, Download, LogOut } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { save, stamp } from "@/components/widgets/BackupCard";
import { useLogout } from "@/hooks/auth";
import { useBilling, useBillingPortal, useCheckout } from "@/hooks/billing";
import { useDownloadBackup } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { planFromQuery } from "@/lib/plan-query";
import { centsToDecimal, formatCurrency, toCents } from "@/lib/format";
import type { Billing, CloudPlan, Offer } from "@/types/domain";

import { ACCESS_BUTTON, FormError, GHOST_BUTTON } from "./form";

const INCLUDED = [
  "Um login para os produtos do seu plano; troque de plano quando quiser",
  "Hospedagem, atualizações, backup e HTTPS por nossa conta",
  "Conta isolada no banco de dados; baixe ou apague tudo quando quiser",
  "Sem anúncios e sem venda de dados",
];

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });

type CloudBilling = Billing;

/** Preço por mês do plano anual, em centavos inteiros: 129,90 / 12 → R$ 10,83. */
function perMonth(amount: string, months: number): string {
  const cents = BigInt(toCents(amount));
  const divisor = BigInt(months);
  return formatCurrency(centsToDecimal((cents * 2n + divisor) / (2n * divisor)));
}

/** Quanto tempo esperar o webhook depois de voltar do pagamento, antes de mostrar os planos de novo. */
const CONFIRM_TIMEOUT_MS = 60_000;

function headline(billing: CloudBilling, confirming: boolean): { title: string; text: string } {
  if (confirming && !billing.allowed) {
    return {
      title: "Confirmando o pagamento…",
      text: "Assim que a Stripe confirmar, o painel abre. Costuma levar poucos segundos.",
    };
  }
  const end = billing.currentPeriodEnd ? dateFormat.format(new Date(billing.currentPeriodEnd)) : null;
  if (billing.allowed) {
    return {
      title: "Assinatura ativa",
      text:
        billing.access === "grace" && end
          ? `A cobrança foi interrompida, mas o acesso segue até ${end}.`
          : end
            ? `Plano ${billing.plans[billing.plan].label.toLowerCase()}, pago até ${end}.`
            : `Plano ${billing.plans[billing.plan].label.toLowerCase()}.`,
    };
  }
  if (billing.access === "expired") {
    return {
      title: "Sua assinatura terminou",
      text: `${end ? `O acesso terminou em ${end}. ` : ""}Seus dados continuam guardados: assine de novo para voltar ao painel, ou baixe o backup.`,
    };
  }
  return { title: "Escolha o seu plano", text: "Falta pouco. O painel abre assim que a assinatura estiver ativa." };
}

/**
 * `/assinatura`, serviço hospedado. Para onde o painel manda quando a API responde
 * 402. A conta e os dados seguem intactos: daqui dá para assinar, baixar o
 * backup ou sair.
 */
export function SubscriptionGate() {
  // Volta do pagamento (`?pagamento=confirmando`): espera o webhook ativar a assinatura.
  // No servidor é sempre false; o primeiro render dos dois lados é o esqueleto.
  const [returning] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pagamento") === "confirmando",
  );
  const [timedOut, setTimedOut] = useState(false);
  const billing = useBilling({ untilAllowed: returning && !timedOut });
  const confirming = returning && !timedOut;
  const checkout = useCheckout();
  const portal = useBillingPortal();
  const logout = useLogout();
  const download = useDownloadBackup();
  // `?plano=` do site: abre com o plano escolhido lá.
  const [chosen] = useState(() => (typeof window !== "undefined" ? planFromQuery(window.location.search) : null));
  const [offer, setOffer] = useState<Offer>(() => (chosen ? (chosen.split("-")[0] as Offer) : "personal"));
  const [interval, setInterval] = useState<"monthly" | "yearly">(() => (chosen?.endsWith("-monthly") ? "monthly" : "yearly"));
  const plan: CloudPlan = `${offer}-${interval}`;

  useEffect(() => {
    if (!returning) return;
    const timer = window.setTimeout(() => setTimedOut(true), CONFIRM_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [returning]);

  if (billing.isPending) {
    return (
      <div role="status" aria-busy aria-label="Carregando assinatura" className="mt-12 space-y-4">
        <Skeleton className="h-10 w-2/3 rounded-full" />
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-28 rounded-[20px]" />
      </div>
    );
  }
  if (billing.isError) return <ErrorState className="mt-12" onRetry={() => void billing.refetch()} />;

  const data = billing.data;
  const { title, text } = headline(data, confirming);

  return (
    <div>
      <h1 className="text-34 mt-12 font-semibold">{title}</h1>
      <p className="text-14 text-text-muted mt-2">{text}</p>

      {data.allowed ? (
        <div className="mt-8 flex flex-col gap-3">
          <Link href="/" className={ACCESS_BUTTON}>
            Ir para o painel
            <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
          </Link>
          {data.provider === "stripe" ? (
            <button
              type="button"
              className={GHOST_BUTTON}
              disabled={portal.isPending}
              onClick={() => portal.mutate()}
            >
              {portal.isPending ? "Abrindo…" : "Trocar de plano ou forma de pagamento"}
            </button>
          ) : null}
          <FormError error={portal.error} />
        </div>
      ) : confirming ? (
        <div role="status" aria-live="polite" className="mt-8">
          <Skeleton className="h-12 rounded-full" />
        </div>
      ) : (
        <form
          className="mt-8 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            checkout.mutate(plan);
          }}
        >
          <SegmentedControl
            label="Cobrança"
            value={interval}
            onChange={setInterval}
            options={[
              { value: "yearly", label: "Anual · 2 meses grátis" },
              { value: "monthly", label: "Mensal" },
            ]}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Produto</legend>
            {(["personal", "financas", "investimentos"] as const).map((id) => {
              const info = data.offers[id];
              const option = data.plans[`${id}-${interval}`];
              const selected = offer === id;
              return (
                <label
                  key={id}
                  className={cn(
                    "rounded-field flex cursor-pointer items-center gap-4 border p-4 transition-colors",
                    selected ? "border-text bg-surface-sunken" : "border-border hover:border-focus",
                  )}
                >
                  <input
                    type="radio"
                    name="offer"
                    value={id}
                    checked={selected}
                    onChange={() => setOffer(id)}
                    className="accent-[var(--color-text)] size-4"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="text-14 flex items-center gap-2 font-medium">
                      {info.label}
                      {id === "personal" ? (
                        <span className="text-11 text-up bg-up/10 rounded-full px-2 py-0.5">os dois produtos</span>
                      ) : null}
                    </span>
                    <span className="text-12 text-text-muted block">{info.description}</span>
                    <span className="text-12 text-text-muted block">
                      {option.interval === "year"
                        ? `${perMonth(option.amount, option.months)} por mês, cobrado uma vez por ano`
                        : "Cobrado todo mês, cancele quando quiser"}
                    </span>
                  </span>
                  <span className="text-16 font-semibold whitespace-nowrap tabular-nums">
                    {formatCurrency(option.amount)}
                    <span className="text-12 text-text-muted font-normal">/{option.interval === "year" ? "ano" : "mês"}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <FormError error={checkout.error} />
          <button type="submit" disabled={checkout.isPending} className={`${ACCESS_BUTTON} mt-2`}>
            {checkout.isPending ? "Abrindo pagamento…" : "Assinar"}
            <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
          </button>
        </form>
      )}

      <ul className="mt-8 space-y-2" aria-label="O que a assinatura inclui">
        {INCLUDED.map((item) => (
          <li key={item} className="text-13 text-text-muted flex gap-2">
            <Check size={16} strokeWidth={2} aria-hidden className="text-up mt-px shrink-0" />
            {item}
          </li>
        ))}
      </ul>

      <div className="border-border mt-8 flex flex-wrap items-center gap-2 border-t pt-6">
        <button
          type="button"
          className={`${GHOST_BUTTON} inline-flex items-center gap-1.5`}
          disabled={download.isPending}
          onClick={() =>
            download.mutate(undefined, {
              onSuccess: (backup) => save(`hynor-backup-${stamp()}.json`, JSON.stringify(backup)),
            })
          }
        >
          <Download size={15} strokeWidth={2} aria-hidden />
          {download.isPending ? "Gerando…" : "Baixar backup"}
        </button>
        <button
          type="button"
          className={`${GHOST_BUTTON} inline-flex items-center gap-1.5`}
          onClick={() =>
            logout.mutate(undefined, {
              // Recarrega: nada do que a sessão leu fica para trás (ver `useLogout`).
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              onSettled: () => window.location.assign("/entrar"),
            })
          }
        >
          <LogOut size={15} strokeWidth={2} aria-hidden />
          Sair
        </button>
      </div>
      <FormError error={download.error} className="mt-3" />
    </div>
  );
}
