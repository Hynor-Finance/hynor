"use client";

import { ArrowRight, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuthStatus, useSetupOwner } from "@/hooks/auth";

import { ACCESS_BUTTON, Field, FormError } from "./form";

const MIN_PASSWORD = 12;

/**
 * Primeira execucao: cria a conta dona da instalacao.
 *
 * So existe enquanto nao ha conta nenhuma — a API recusa um segundo setup,
 * e esta tela manda para o login assim que descobre que ja houve um.
 */
export function SetupForm() {
  const router = useRouter();
  const status = useAuthStatus();
  const setup = useSetupOwner();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    // Depois do próprio setup o status também passa a "configurado": aí quem manda é o `onSuccess`.
    if (status.data && !status.data.needsSetup && setup.isIdle) router.replace("/entrar");
  }, [status.data, router, setup.isIdle]);

  const mismatch = confirmation.length > 0 && confirmation !== password;
  const valid = name.trim() && email && password.length >= MIN_PASSWORD && password === confirmation;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    setup.mutate({ name: name.trim(), email, password }, { onSuccess: () => router.replace("/comecar") });
  }

  return (
    <div>
      <h1 className="text-34 mt-12 font-semibold">Criar a conta</h1>
      <p className="text-14 text-text-muted mt-2">
        Crie a conta principal. Os dados ficam só neste servidor — ninguém mais tem acesso a eles.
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
        <FormError error={setup.error} />

        <button type="submit" disabled={!valid || setup.isPending} className={`${ACCESS_BUTTON} mt-2`}>
          {setup.isPending ? "Criando…" : "Criar conta e entrar"}
          <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      </form>

      <p className="text-13 text-text-muted mt-6 flex gap-2">
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden className="text-up mt-px shrink-0" />
        Depois de entrar, ative a verificação em duas etapas em Perfil.
      </p>
    </div>
  );
}
