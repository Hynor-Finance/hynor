import { ProductGate } from "@/components/layout/ProductGate";

export default function FinancasLayout({ children }: LayoutProps<"/financas">) {
  return <ProductGate module="financas">{children}</ProductGate>;
}
