import type { Metadata } from "next";

import { SubscriptionGate } from "@/components/auth/SubscriptionGate";

export const metadata: Metadata = {
  title: "Assinatura · Hynor",
};

export default function SubscriptionPage() {
  return <SubscriptionGate />;
}
