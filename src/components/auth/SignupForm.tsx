"use client";

import { ArrowRight, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuthStatus, useSignup } from "@/hooks/auth";
import { planFromQuery } from "@/lib/plan-query";

import { ACCESS_BUTTON, Field, FormError } from "./form";

/** Textos legais do Hynor, publicados no site institucional. */
const LEGAL = {
  terms: "https://usehynor.com/termos/",
  privacy: "https://usehynor.com/privacidade/",
} as const;

const MIN_PASSWORD = 12;

/** O plano escolhido no site segue para a tela de assinatura. */
function next(): string {
  const plan = planFromQuery(window.location.search);
  return plan ? `/assinatura?plano=${plan}` : "/assinatura";
}

/**
 * Cadastro aberto. A conta nasce com a assinatura pendente e o espaço
 * pessoal, e segue para `/assinatura`.
 */
export function SignupForm() {
  const router = useRouter();
  const status = useAuthStatus();
  const signup = useSignup();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    if (!status.data || !signup.isIdle) return;
    if (status.data.authenticated) router.replace(planFromQuery(window.location.search) ? next() : "/");
  }, [status.data, router, signup.isIdle]);

  const mismatch = confirmation.length > 0 && confirmation !== password;
  const valid = name.trim() && email && password.length >= MIN_PASSWORD && password === confirmation;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    signup.mutate({ name: name.trim(), email, password }, { onSuccess: () => router.replace(next()) });
  }

  return (
    <div>
      <h1 className="text-34 mt-12 font-semibold">Criar a sua conta</h1>
      <p className="text-14 text-text-muted mt-2">
        Finanças e Investimentos com um login só. Você escolhe o plano no próximo passo.
      </p>

      <form onSubmit={submit} className="mt-8 flex flex-col gap-6">
        <Field
          label="Seu nome"
          icon={UserRound}
          autoComplete="name"
          required
          autoFocus
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Field
          label="E-mail"
          icon={Mail}
          placeholder="voce@exemplo.com"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Senha"
          icon={LockKeyhole}
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          hint={`Pelo menos ${MIN_PASSWORD} caracteres. Uma frase é mais forte e mais fácil de lembrar que símbolos.`}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Field
          label="Confirme a senha"
          icon={LockKeyhole}
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={mismatch || undefined}
          hint={mismatch ? "As senhas não conferem." : undefined}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <FormError error={signup.error} />

        <button type="submit" disabled={!valid || signup.isPending} className={`${ACCESS_BUTTON} mt-2`}>
          {signup.isPending ? "Criando…" : "Criar conta"}
          <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
        <p className="text-12 text-text-muted">
          Ao criar a conta, você declara ter 18 anos ou mais e concorda com os{" "}
          <a href={LEGAL.terms} target="_blank" rel="noreferrer" className="text-text underline underline-offset-4">
            Termos de uso
          </a>{" "}
          e a{" "}
          <a href={LEGAL.privacy} target="_blank" rel="noreferrer" className="text-text underline underline-offset-4">
            Política de privacidade
          </a>
          .
        </p>
      </form>

      <p className="text-14 text-text-muted mt-6">
        Já tem conta?{" "}
        <Link href="/entrar" className="text-text font-medium underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
      <p className="text-13 text-text-muted mt-4 flex gap-2">
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden className="text-up mt-px shrink-0" />
        Cada conta fica isolada no banco de dados. Você pode baixar tudo ou apagar a conta quando quiser.
      </p>
    </div>
  );
}
