"use client";

import type { LucideIcon } from "lucide-react";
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

/** Campo das telas de acesso: mais alto, cantos de 14px, ícone à esquerda. */
export const ACCESS_FIELD =
  "text-14 border-border bg-surface placeholder:text-text-faint focus-visible:border-focus h-13 w-full rounded-field border pl-12 pr-4 outline-none transition-colors";

export const ACCESS_BUTTON =
  "text-14 bg-text text-bg flex h-13 w-full items-center justify-center gap-2 rounded-field px-5 font-semibold press hover:opacity-90 disabled:opacity-40";

export const GHOST_BUTTON =
  "text-14 text-text-muted hover:text-text h-11 rounded-full px-5 font-medium press";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  /** Com ícone, o campo ganha o estilo das telas de acesso. */
  icon?: LucideIcon;
};

export function Field({ label, hint, icon: Icon, className, ...input }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <div className={className}>
      <label htmlFor={id} className={Icon ? "text-13 mb-2 block font-medium" : "text-13 text-text-muted mb-2 block"}>
        {label}
      </label>
      {Icon ? (
        <div className="relative">
          <Icon
            size={18}
            strokeWidth={1.75}
            aria-hidden
            className="text-text-muted pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
          />
          <input id={id} aria-describedby={hint ? hintId : undefined} className={ACCESS_FIELD} {...input} />
        </div>
      ) : (
        <input id={id} aria-describedby={hint ? hintId : undefined} className={FIELD} {...input} />
      )}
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
