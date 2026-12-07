/** Assinatura do Hynor Cloud. Numa instalação própria, `/billing` só diz a edição. */

import { http } from "@/lib/api/http";
import type { Billing, CloudPlan } from "@/types/domain";

export function fetchBilling(): Promise<Billing> {
  return http<Billing>("/billing");
}

/** Endereço da página de pagamento do provedor. */
export function startCheckout(plan: CloudPlan): Promise<{ url: string }> {
  return http<{ url: string }>("/billing/checkout", { body: { plan } });
}

/** Endereço do portal do provedor: cartão, troca de plano, cancelamento. */
export function openBillingPortal(): Promise<{ url: string }> {
  return http<{ url: string }>("/billing/portal", { method: "POST" });
}
