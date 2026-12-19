import { LayoutSync } from "@/components/layout/LayoutSync";
import { PlanSync } from "@/components/layout/PlanSync";
import { ProductGate } from "@/components/layout/ProductGate";

/** Metas e layout do painel de investimentos sincronizam só dentro do produto. */
export default function InvestimentosLayout({ children }: LayoutProps<"/investimentos">) {
  return (
    <ProductGate module="investimentos">
      <PlanSync />
      <LayoutSync />
      {children}
    </ProductGate>
  );
}
