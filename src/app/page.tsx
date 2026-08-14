import { BentoGrid } from "@/components/layout/BentoGrid";
import { Dock } from "@/components/layout/Dock";
import { Header } from "@/components/layout/Header";

export default function DashboardPage() {
  return (
    <div className="max-w-shell mx-auto px-6">
      <Header className="py-9" />
      {/* pb generoso: a dock flutua sobre o conteudo. */}
      <main className="pb-36">
        <BentoGrid />
      </main>
      <Dock />
    </div>
  );
}
