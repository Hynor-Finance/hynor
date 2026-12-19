import type { Metadata } from "next";

import { FinanceSettingsCard } from "@/components/finance/widgets/FinanceSettingsCard";
import { ModuleOnly } from "@/components/layout/ProductGate";
import { Shell } from "@/components/layout/Shell";
import { AuthorizationsCard } from "@/components/widgets/AuthorizationsCard";
import { BackupCard } from "@/components/widgets/BackupCard";
import { CloudAccountCard } from "@/components/widgets/CloudAccountCard";
import { PreferencesCard } from "@/components/widgets/PreferencesCard";
import { ProfileCard } from "@/components/widgets/ProfileCard";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { SecurityCard } from "@/components/widgets/SecurityCard";

export const metadata: Metadata = {
  title: "Perfil · Hynor",
  description: "Sua conta, segurança, premissas das finanças, backup e preferências do dispositivo.",
};

/**
 * Perfil.
 *
 * As preferencias daqui **mexem de verdade** nos tres stores persistidos do
 * produto. Uma tela de preferencias que so desenha interruptores e pior que
 * nao ter tela nenhuma: ensina que o produto mente.
 */
export default function ProfilePage() {
  return (
    <Shell title="Perfil">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <div className="gap-gutter flex flex-col sm:col-span-2 lg:col-span-5">
          <ProfileCard />
          <SecurityCard />
          <div id="autorizacoes" className="scroll-mt-24">
            <AuthorizationsCard />
          </div>
          <CloudAccountCard />
          <ModuleOnly module="investimentos">
            <div id="backup" className="scroll-mt-24">
              <BackupCard />
            </div>
          </ModuleOnly>
        </div>
        <div className="gap-gutter flex flex-col sm:col-span-2 lg:col-span-5">
          <ModuleOnly module="financas">
            <FinanceSettingsCard />
          </ModuleOnly>
          <PreferencesCard />
          <ModuleOnly module="investimentos">
            <RecentActivity className="min-h-[240px] flex-1" />
          </ModuleOnly>
        </div>
      </div>
    </Shell>
  );
}
