import type { CloudPlan, Offer } from "@/types/domain";

const OFFERS: readonly Offer[] = ["financas", "investimentos", "personal"];

/**
 * `?plano=financas-yearly`, vindo dos botões de preço do site: o plano que a
 * tela de assinatura já abre marcado. Qualquer outro valor é ignorado.
 */
export function planFromQuery(search: string): CloudPlan | null {
  const value = new URLSearchParams(search).get("plano") ?? "";
  const [offer, interval] = value.split("-");
  if (!OFFERS.includes(offer as Offer) || (interval !== "monthly" && interval !== "yearly")) return null;
  return `${offer as Offer}-${interval}`;
}
