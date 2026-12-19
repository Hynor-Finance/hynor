import type { Metadata } from "next";
import { Suspense } from "react";

import { InterestForm } from "@/components/auth/InterestForm";

export const metadata: Metadata = {
  title: "Lista de interesse · Hynor",
};

export default function InterestPage() {
  return (
    <Suspense>
      <InterestForm />
    </Suspense>
  );
}
