"use client";

import { Check, Copy, KeyRound, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { CodeField, Field, FormError, GHOST_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/auth/form";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import {
  useAccount,
  useChangePassword,
  useDisableMfa,
  useEnableMfa,
  useLogout,
  useStartMfaEnrollment,
} from "@/hooks/auth";
import { cn } from "@/lib/cn";
import type { Account, MfaEnrollment } from "@/types/domain";

type Mode = "idle" | "enroll" | "codes" | "disable" | "password";

function Row({ title, description, children }: { title: string; description: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-14 font-medium">{title}</p>
        <p className="text-13 text-text-muted mt-0.5">{description}</p>
      </div>
      {children}
    </div>
  );
}

function StatusPill({ enabled }: { enabled: boolean }) {
  // A palavra carrega o estado; ícone e cor repetem.
  return (
    <Pill className={enabled ? "text-up bg-up/10" : "text-down bg-down/10"}>
      {enabled ? <ShieldCheck size={13} strokeWidth={2} aria-hidden /> : <ShieldAlert size={13} strokeWidth={2} aria-hidden />}
      {enabled ? "Ativa" : "Inativa"}
    </Pill>
  );
}

function Actions({ onCancel, submitLabel, pending, disabled }: { onCancel: () => void; submitLabel: string; pending: boolean; disabled: boolean }) {
  return (
    <div className="flex items-center justify-end gap-3">
      <button type="button" onClick={onCancel} className={GHOST_BUTTON}>
        Cancelar
      </button>
      <button type="submit" disabled={disabled || pending} className={PRIMARY_BUTTON}>
        {pending ? "Salvando…" : submitLabel}
      </button>
    </div>
  );
}

/** Passo 1 do 2FA: QR, chave manual e o primeiro código, que prova que o app leu. */
function Enroll({ enrollment, onDone, onCancel }: { enrollment: MfaEnrollment; onDone: (codes: string[]) => void; onCancel: () => void }) {
  const enable = useEnableMfa();
  const [code, setCode] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    enable.mutate(code, { onSuccess: (data) => onDone(data.recoveryCodes), onError: () => setCode("") });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <ol className="text-13 text-text-muted flex list-decimal flex-col gap-1 ps-5">
        <li>Abra um app autenticador (Google Authenticator, 1Password, Authy, Bitwarden…).</li>
        <li>Leia o QR code abaixo, ou digite a chave à mão.</li>
        <li>Confirme com o código de 6 dígitos que o app mostrar.</li>
      </ol>

      <div className="flex flex-wrap items-center gap-5">
        {/*
          `<img>` com data URI, e não o SVG injetado no DOM: uma imagem não
          executa script, então o markup que vem da API nunca vira código.
          O fundo branco é do próprio QR — leitores de câmera precisam dele.
        */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/svg+xml;utf8,${encodeURIComponent(enrollment.qrSvg)}`}
          alt="QR code para o app autenticador"
          width={168}
          height={168}
          className="rounded-tile size-[168px] shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-13 text-text-muted">Chave manual</p>
          <p className="text-14 mt-1 break-all tabular-nums tracking-wider select-all">
            {enrollment.secret.match(/.{1,4}/g)?.join(" ")}
          </p>
        </div>
      </div>

      <CodeField label="Código do app" allowRecovery={false} autoFocus value={code} onChange={(event) => setCode(event.target.value)} />
      <FormError error={enable.error} />
      <Actions onCancel={onCancel} submitLabel="Ativar" pending={enable.isPending} disabled={code.trim().length !== 6} />
    </form>
  );
}

/** Mostrados uma vez só: a API guarda apenas o hash. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(codes.join("\n"));
    setCopied(true);
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-14 font-medium">Guarde seus códigos de recuperação</p>
        <p className="text-13 text-text-muted mt-1">
          Cada um entra uma única vez, se você perder o celular. Esta é a única vez que eles aparecem — guarde num
          gerenciador de senhas ou no papel.
        </p>
      </div>

      <ul className="border-border bg-surface-sunken rounded-tile grid grid-cols-2 gap-x-6 gap-y-2 border px-5 py-4">
        {codes.map((code) => (
          <li key={code} className="text-14 tabular-nums tracking-wider">
            {code}
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={copy} className={SECONDARY_BUTTON}>
          {copied ? <Check size={14} strokeWidth={2} aria-hidden /> : <Copy size={14} strokeWidth={2} aria-hidden />}
          {copied ? "Copiados" : "Copiar"}
        </button>
        <button type="button" onClick={onDone} className={PRIMARY_BUTTON}>
          Já guardei
        </button>
      </div>
    </div>
  );
}

function DisableMfa({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const disable = useDisableMfa();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    disable.mutate({ password, code }, { onSuccess: onDone, onError: () => setCode("") });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-13 text-text-muted">
        Para desativar, confirme a senha e um código. Assim, quem pegar este aparelho desbloqueado não consegue
        remover a proteção.
      </p>
      <Field label="Senha" type="password" autoComplete="current-password" required autoFocus value={password} onChange={(event) => setPassword(event.target.value)} />
      <CodeField value={code} onChange={(event) => setCode(event.target.value)} />
      <FormError error={disable.error} />
      <Actions onCancel={onCancel} submitLabel="Desativar" pending={disable.isPending} disabled={!password || code.trim().length < 6} />
    </form>
  );
}

function ChangePassword({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    change.mutate({ currentPassword: current, newPassword: next }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Field label="Senha atual" type="password" autoComplete="current-password" required autoFocus value={current} onChange={(event) => setCurrent(event.target.value)} />
      <Field
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        hint="Pelo menos 12 caracteres. Os outros aparelhos conectados saem da conta."
        value={next}
        onChange={(event) => setNext(event.target.value)}
      />
      <FormError error={change.error} />
      <Actions onCancel={onCancel} submitLabel="Alterar senha" pending={change.isPending} disabled={!current || next.length < 12} />
    </form>
  );
}

function Overview({ account, onMode, notice }: { account: Account; onMode: (mode: Mode, enrollment?: MfaEnrollment) => void; notice: string | null }) {
  const start = useStartMfaEnrollment();
  const logout = useLogout();

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <p role="status" className="text-13 text-up flex items-center gap-2">
          <Check size={14} strokeWidth={2.25} aria-hidden />
          {notice}
        </p>
      )}

      <Row
        title="Verificação em duas etapas"
        description={
          account.twoFactorEnabled ? (
            <>
              Código do app autenticador a cada login.{" "}
              <span className="tabular-nums">{account.recoveryCodesLeft}</span> códigos de recuperação restantes.
            </>
          ) : (
            "Sem ela, quem descobrir sua senha entra na conta."
          )
        }
      >
        <div className="flex shrink-0 items-center gap-3">
          <StatusPill enabled={account.twoFactorEnabled} />
          {account.twoFactorEnabled ? (
            <button type="button" onClick={() => onMode("disable")} className={SECONDARY_BUTTON}>
              Desativar
            </button>
          ) : (
            <button
              type="button"
              disabled={start.isPending}
              onClick={() => start.mutate(undefined, { onSuccess: (enrollment) => onMode("enroll", enrollment) })}
              className={SECONDARY_BUTTON}
            >
              {start.isPending ? "Gerando…" : "Ativar"}
            </button>
          )}
        </div>
      </Row>
      <FormError error={start.error} />

      <Row title="Senha" description="Trocar a senha desconecta os outros aparelhos.">
        <button type="button" onClick={() => onMode("password")} className={SECONDARY_BUTTON}>
          <KeyRound size={14} strokeWidth={2} aria-hidden />
          Alterar
        </button>
      </Row>

      <Row title="Sair" description="Encerra a sessão neste navegador.">
        <button
          type="button"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              // Full reload: query cache, zustand stores and open forms all held
              // what this session saw. A client-side navigation would keep them.
              onSuccess: () => window.location.replace("/entrar"),
            })
          }
          className={SECONDARY_BUTTON}
        >
          <LogOut size={14} strokeWidth={2} aria-hidden />
          Sair
        </button>
      </Row>
    </div>
  );
}

/**
 * Segurança da conta.
 *
 * Diferente das preferências ao lado, isto vale para a **conta**, em qualquer
 * aparelho: fica no servidor, não no `localStorage`.
 */
export function SecurityCard({ className }: { className?: string }) {
  const account = useAccount();
  const [mode, setMode] = useState<Mode>("idle");
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  function go(next: Mode, data?: MfaEnrollment) {
    if (data) setEnrollment(data);
    setNotice(null);
    setMode(next);
  }

  function finish(message: string) {
    setNotice(message);
    setMode("idle");
  }

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">Segurança</h2>
      <p className="text-13 text-text-muted mt-1">Vale para a sua conta, em qualquer aparelho.</p>

      <div className="mt-6">
        {account.isPending ? (
          <div role="status" aria-busy aria-label="Carregando segurança" className="flex flex-col gap-6">
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="h-11 w-full rounded-full" />
          </div>
        ) : account.isError ? (
          <ErrorState onRetry={() => void account.refetch()} />
        ) : mode === "enroll" && enrollment ? (
          <Enroll
            enrollment={enrollment}
            onCancel={() => go("idle")}
            onDone={(recovery) => {
              setEnrollment(null);
              setCodes(recovery);
              setMode("codes");
            }}
          />
        ) : mode === "codes" ? (
          <RecoveryCodes
            codes={codes}
            onDone={() => {
              setCodes([]);
              finish("Verificação em duas etapas ativada.");
            }}
          />
        ) : mode === "disable" ? (
          <DisableMfa onCancel={() => go("idle")} onDone={() => finish("Verificação em duas etapas desativada.")} />
        ) : mode === "password" ? (
          <ChangePassword onCancel={() => go("idle")} onDone={() => finish("Senha alterada. Os outros aparelhos saíram da conta.")} />
        ) : (
          <Overview account={account.data} onMode={go} notice={notice} />
        )}
      </div>
    </Card>
  );
}
