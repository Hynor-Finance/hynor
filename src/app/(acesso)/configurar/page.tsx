import type { Metadata } from "next";

import { SetupForm } from "@/components/auth/SetupForm";

export const metadata: Metadata = {
  title: "Configurar · Hynor",
};

export default function SetupPage() {
  return <SetupForm />;
}
