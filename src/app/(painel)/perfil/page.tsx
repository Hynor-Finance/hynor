import type { Metadata } from "next";

import { Shell } from "@/components/layout/Shell";
import { PreferencesCard } from "@/components/widgets/PreferencesCard";
import { ProfileCard } from "@/components/widgets/ProfileCard";
import { RecentActivity } from "@/components/widgets/RecentActivity";
import { SecurityCard } from "@/components/widgets/SecurityCard";

export const metadata: Metadata = {
  title: "Perfil · Hynor",
  description: "Sua conta, corretoras conectadas e preferências do dispositivo.",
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
    <Shell title="Perfil" subtitle="Sua conta e as preferências deste dispositivo.">
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10">
        <div className="gap-gutter flex flex-col sm:col-span-2 lg:col-span-5">
          <ProfileCard />
          <SecurityCard />
        </div>
        <div className="gap-gutter flex flex-col sm:col-span-2 lg:col-span-5">
          <PreferencesCard />
          <RecentActivity className="min-h-[240px] flex-1" />
        </div>
      </div>
    </Shell>
  );
}
