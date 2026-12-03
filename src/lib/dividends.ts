import type { DividendPayment } from "@/types/domain";

/**
 * A data em que um provento conta: a do crédito, ou a data-com enquanto a
 * fonte não informa o pagamento (anúncio sem data, dividendo americano). É a
 * mesma regra da API ao montar os meses — barra e agenda somam igual.
 */
export function creditDate(payment: Pick<DividendPayment, "payDate" | "exDate">): string {
  return payment.payDate ?? payment.exDate;
}
