import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = {
  title: "Criar conta · Hynor",
};

export default function SignupPage() {
  return <SignupForm />;
}
