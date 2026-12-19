import type { Metadata } from "next";

import { FlowActions, FlowView } from "@/components/finance/flows";
import { Shell } from "@/components/layout/Shell";

export const metadata: Metadata = {
  title: "Receitas · Hynor Finanças",
  description:
    "Receitas do mês, receitas fixas como salário, e de onde veio o dinheiro.",
};

export default function IncomePage() {
  return (
    <Shell title="Receitas" action={<FlowActions />}>
      <FlowView kind="income" />
    </Shell>
  );
}
