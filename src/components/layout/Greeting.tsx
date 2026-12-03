"use client";

import { useAccount } from "@/hooks/auth";

/**
 * "Olá, Ana" — com o primeiro nome da conta logada.
 *
 * Enquanto a conta carrega, so "Olá": a linha nao pula de largura com um
 * esqueleto, e o nome entra no lugar sem empurrar nada.
 */
export function Greeting() {
  const account = useAccount();
  const firstName = account.data?.name.trim().split(/\s+/)[0];

  return (
    <>
      {firstName ? `Olá, ${firstName}` : "Olá"} <span aria-hidden>👋</span>
    </>
  );
}
