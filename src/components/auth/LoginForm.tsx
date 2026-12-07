"use client";

import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuthStatus, useLogin, useLoginWithCode } from "@/hooks/auth";
import type { LoginOutcome } from "@/types/domain";

import { ACCESS_BUTTON, CodeField, Field, FormError, GHOST_BUTTON, safeNext } from "./form";

/**
 * Entrar: e-mail e senha, e — com 2FA ativa — o codigo do autenticador.
 *
 * Duas etapas na mesma tela, sem trocar de rota: a API guarda a meia-sessao
 * num cookie de cinco minutos, e voltar ao passo um so exige um clique.
 */
export function LoginForm() {
  const router = useRouter();
  const status = useAuthStatus();
  const login = useLogin();
  const loginWithCode = useLoginWithCode();

  const [step, setStep] = useState<"credentials" | "code">("credentials");
  const cloud = status.data?.edition === "cloud";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");

  // Instalacao nova vai para a configuracao; quem ja esta logado, para o painel.
  useEffect(() => {
    if (status.data?.needsSetup) router.replace("/configurar");
    else if (status.data?.authenticated) router.replace("/");
  }, [status.data, router]);

  function proceed(outcome: LoginOutcome) {
    if (outcome.status === "mfa_required") {
      setStep("code");
      return;
    }
    // O cache ja foi zerado pelo hook (`useResetOnSuccess`): nada lido antes
    // do login aparece depois dele.
    router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
  }

  function submitCredentials(event: React.FormEvent) {
    event.preventDefault();
    login.mutate({ email, password }, { onSuccess: proceed });
  }

  function submitCode(event: React.FormEvent) {
    event.preventDefault();
    loginWithCode.mutate(code, {
      onSuccess: proceed,
      onError: () => setCode(""),
    });
  }

  function restart() {
    setStep("credentials");
    setCode("");
    setPassword("");
    loginWithCode.reset();
    login.reset();
  }

  if (step === "code") {
    return (
      <div>
        <h1 className="text-34 mt-12 font-semibold">Verificação em duas etapas</h1>
        <p className="text-14 text-text-muted mt-2">
          Abra o app autenticador e digite o código de 6 dígitos da Hynor.
        </p>

        <form onSubmit={submitCode} className="mt-6 flex flex-col gap-5">
          <CodeField autoFocus value={code} onChange={(event) => setCode(event.target.value)} />
          <FormError error={loginWithCode.error} />

          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={restart} className={GHOST_BUTTON}>
              Voltar
            </button>
            <button
              type="submit"
              disabled={code.trim().length < 6 || loginWithCode.isPending}
              className={`${ACCESS_BUTTON} w-auto flex-1`}
            >
              {loginWithCode.isPending ? "Verificando…" : "Entrar"}
              <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-34 mt-12 font-semibold">Entrar</h1>

      <form onSubmit={submitCredentials} className="mt-8 flex flex-col gap-6">
        <Field
          label="E-mail"
          icon={Mail}
          placeholder="voce@exemplo.com"
          type="email"
          autoComplete="username"
          required
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Senha"
          icon={LockKeyhole}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormError error={login.error} />

        <button type="submit" disabled={!email || !password || login.isPending} className={`${ACCESS_BUTTON} mt-2`}>
          {login.isPending ? "Entrando…" : "Entrar"}
          <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      </form>

      {cloud ? (
        <p className="text-14 text-text-muted mt-6">
          Ainda não tem conta?{" "}
          <Link href="/criar-conta" className="text-text font-medium underline-offset-4 hover:underline">
            Criar conta
          </Link>
        </p>
      ) : null}

      {/* Sem e-mail para mandar link: na instalação própria a troca é feita no servidor (docs/10). */}
      <details className="group mt-6">
        <summary className="text-14 text-text-muted hover:text-text w-fit cursor-pointer list-none transition-colors">
          Esqueceu a senha?
        </summary>
        {cloud ? (
          <p className="text-13 text-text-muted mt-3">Fale com o suporte do Hynor Cloud: confirmamos que a conta é sua e liberamos uma senha nova.</p>
        ) : (
          <div className="text-13 text-text-muted mt-3">
            <p>Troque pelo servidor onde o Hynor está instalado, na pasta da instalação:</p>
            <code className="border-border bg-surface-sunken text-text text-12 mt-2 block rounded-field border px-3 py-2.5 break-words">
              docker compose exec api node dist/cli/reset-password.js
            </code>
          </div>
        )}
      </details>
    </div>
  );
}
