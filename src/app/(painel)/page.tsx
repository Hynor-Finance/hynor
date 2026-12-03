import { BentoGrid } from "@/components/layout/BentoGrid";
import { Shell } from "@/components/layout/Shell";
import { WidgetPicker } from "@/components/layout/WidgetPicker";

export default function DashboardPage() {
  return (
    /* Só aqui: é a única rota com bento para montar. */
    <Shell action={<WidgetPicker />}>
      <BentoGrid />
    </Shell>
  );
}
