"use client";

import { useId } from "react";

import { isApiError } from "@/lib/api/envelope";
import { cn } from "@/lib/cn";

/**
 * Pecas de formulario das telas de acesso e do card de seguranca.
 * Mesmas classes do modal de lancamento, para o produto ter um so campo.
 */

export const FIELD =
  "text-14 border-border bg-surface-sunken focus-visible:border-focus h-11 w-full rounded-full border px-4 outline-none transition-colors";

export const PRIMARY_BUTTON =
  "text-14 bg-text text-bg flex h-11 items-center justify-center gap-2 rounded-full px-5 font-medium press hover:opacity-90 disabled:opacity-40";

export const SECONDARY_BUTTON =
  "text-13 border-border bg-surface-sunken hover:border-focus flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium press";

export const GHOST_BUTTON =
  "text-14 text-text-muted hover:text-text h-11 rounded-full px-5 font-medium press";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
};

export function Field({ label, hint, className, ...input }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <div className={className}>
      <label htmlFor={id} className="text-13 text-text-muted mb-2 block">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? hintId : undefined} className={FIELD} {...input} />
      {hint && (
        <p id={hintId} className="text-12 text-text-muted mt-2">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Campo de codigo de 6 digitos — ou de recuperacao, que tem letras.
 * `one-time-code` deixa o iOS e o Android sugerirem o codigo recebido.
 */
export function CodeField({ label = "Código", allowRecovery = true, ...input }: Partial<FieldProps> & { allowRecovery?: boolean }) {
  return (
    <Field
      label={label}
      inputMode={allowRecovery ? "text" : "numeric"}
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={20}
      required
      className="[&_input]:tabular-nums [&_input]:tracking-[0.2em]"
      hint={allowRecovery ? "Os 6 dígitos do app autenticador, ou um código de recuperação." : undefined}
      {...input}
    />
  );
}

/** Mensagem da API (já em pt-BR) ou, sem ela, uma genérica. */
export function errorMessage(error: unknown): string {
  return isApiError(error) ? error.problem.detail || error.problem.title : "Algo deu errado. Tente de novo.";
}

export function FormError({ error, className }: { error: unknown; className?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className={cn("text-13 text-down", className)}>
      {errorMessage(error)}
    </p>
  );
}

/** Só caminhos internos: `?next=https://outro.site` não pode virar redirecionamento. */
export function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}
