"use client";

/**
 * Peças compartilhadas das telas de finanças: modal, campos, valor em reais,
 * rótulos de tipo e situação. Mesmo campo e mesmo botão das telas de acesso
 * (`components/auth/form.tsx`), para o produto ter um só formulário.
 */

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { errorMessage } from "@/components/auth/form";
import { cn } from "@/lib/cn";
import { formatCurrency, parseAmount } from "@/lib/format";
import type { AccountKind, DebtKind, Frequency, PaymentMethod, TransactionKind, TransactionStatus } from "@/types/finance";

export const FIELD =
  "text-14 border-border bg-surface-sunken focus-visible:border-focus h-11 w-full rounded-full border px-4 outline-none transition-colors disabled:opacity-50";
export const SELECT = `${FIELD} appearance-none pr-9 bg-[image:none]`;
export const LABEL = "text-13 text-text-muted mb-2 block";
export const PRIMARY =
  "text-14 bg-text text-bg flex h-11 items-center justify-center gap-2 rounded-full px-5 font-medium press hover:opacity-90 disabled:opacity-40";
export const SECONDARY =
  "text-13 border-border bg-surface-sunken hover:border-focus flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium press disabled:opacity-40";
export const GHOST = "text-13 text-text-muted hover:text-text flex h-9 items-center gap-1.5 rounded-full px-3 font-medium press";
export const DANGER =
  "text-13 border-border text-down hover:border-down flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium press disabled:opacity-40";

// ------------------------------------------------------------------- datas

/** Hoje em `AAAA-MM-DD`, no fuso do usuário — nunca a data UTC. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** `"2026-12-17"` → `"17/12/2026"`, sem passar por `Date`. */
export function brDate(day: string | null | undefined): string {
  if (!day) return "—";
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}

/** `"2026-12-17"` → `"17/12"`. */
export function shortDate(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** `"2026-12-01"` → `"dezembro de 2026"`. */
export function monthLabel(day: string): string {
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} de ${day.slice(0, 4)}`;
}

export function monthShort(day: string): string {
  return MONTHS_SHORT[Number(day.slice(5, 7)) - 1]!;
}

export function shiftMonth(day: string, delta: number): string {
  const index = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

export function monthStartOf(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function monthEndOf(day: string): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  return `${day.slice(0, 7)}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
}

// ----------------------------------------------------------------- dinheiro

/** `"1234.5"` (da API) → `"1.234,50"` (do campo). */
export function toField(decimal: string | null | undefined): string {
  if (!decimal) return "";
  const [whole = "0", fraction = ""] = decimal.replace("-", "").split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction.padEnd(2, "0").slice(0, 2)}`;
}

/** Texto do campo → decimal com duas casas, ou `null`. Mais de duas casas é recusado, não arredondado. */
export function fromField(text: string): string | null {
  const parsed = parseAmount(text);
  if (!parsed) return null;
  const [whole, fraction = ""] = parsed.split(".");
  if (fraction.length > 2) return null;
  return `${BigInt(whole!)}.${fraction.padEnd(2, "0")}`;
}

/** Decimal da API (`"-12.30"`) em centavos inteiros: conta exata, sem float. */
export function centsOf(decimal: string): bigint {
  const negative = decimal.startsWith("-");
  const [whole = "0", fraction = ""] = decimal.replace("-", "").split(".");
  const value = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2));
  return negative ? -value : value;
}

export function decimalOf(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

export function isNegative(decimal: string): boolean {
  return decimal.startsWith("-") && /[1-9]/.test(decimal);
}

/**
 * Valor em reais. `tabular-nums` (regra 2) e `data-sensitive` sempre: tudo
 * aqui é patrimônio de alguém. Com `signed`, o sinal aritmético vem junto da
 * cor (regra 5).
 */
export function Money({
  value,
  signed,
  tone,
  className,
}: {
  value: string;
  signed?: "in" | "out" | "auto";
  tone?: boolean;
  className?: string;
}) {
  const negative = isNegative(value);
  const abs = value.replace("-", "");
  let prefix = "";
  let color = "";
  if (signed === "in") {
    prefix = "+";
    color = "text-up";
  } else if (signed === "out") {
    prefix = "−";
    color = "";
  } else if (signed === "auto") {
    prefix = negative ? "−" : /[1-9]/.test(value) ? "+" : "";
    color = negative ? "text-down" : /[1-9]/.test(value) ? "text-up" : "";
  } else if (negative) {
    prefix = "−";
    color = tone ? "text-down" : "";
  }
  return (
    <span data-sensitive className={cn("tabular-nums whitespace-nowrap", tone !== false && color, className)}>
      {prefix}
      {formatCurrency(abs)}
    </span>
  );
}

// ------------------------------------------------------------------- campos

export function Labeled({ label, children, className, hint }: { label: string; children: (id: string) => React.ReactNode; className?: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-12 text-text-muted mt-1.5">{hint}</p>}
    </div>
  );
}

export function TextInput({ label, className, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <Labeled label={label} className={className} hint={hint}>
      {(id) => <input id={id} className={FIELD} {...input} />}
    </Labeled>
  );
}

export function MoneyInput({
  label,
  value,
  onChange,
  className,
  hint,
  required,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  className?: string;
  hint?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <Labeled label={label} className={className} hint={hint}>
      {(id) => (
        <div className="relative">
          <span className="text-14 text-text-muted pointer-events-none absolute top-1/2 left-4 -translate-y-1/2">R$</span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            required={required}
            autoFocus={autoFocus}
            className={cn(FIELD, "pl-11 tabular-nums")}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </Labeled>
  );
}

export function Select({
  label,
  value,
  onChange,
  children,
  className,
  hint,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <Labeled label={label} className={className} hint={hint}>
      {(id) => (
        <select id={id} className={FIELD} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
      )}
    </Labeled>
  );
}

export function Check({ label, checked, onChange, description }: { label: string; checked: boolean; onChange: (value: boolean) => void; description?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="accent-[var(--color-up)] mt-0.5 size-4 shrink-0" />
      <span>
        <span className="text-14 block">{label}</span>
        {description && <span className="text-12 text-text-muted block">{description}</span>}
      </span>
    </label>
  );
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-13 text-down">
      {typeof error === "string" ? error : errorMessage(error)}
    </p>
  );
}

// -------------------------------------------------------------------- modal

/**
 * `<dialog>` nativo: foco preso, Esc fecha e o resto da página fica inerte
 * sem biblioteca. Montado só quando aberto.
 */
export function Modal({
  title,
  onClose,
  children,
  width = 560,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      style={{ width: `min(${width}px, 94vw)` }}
      className="bg-surface border-border text-text rounded-card backdrop:bg-overlay m-auto max-h-[90dvh] border p-0 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-6">
        <h2 id={titleId} className="text-18 font-medium">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="text-text-muted hover:text-text press grid size-9 place-items-center rounded-full">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="px-6 pt-5 pb-6">{children}</div>
    </dialog>
  );
}

// ------------------------------------------------------------------ rótulos

export const KIND_LABEL: Record<TransactionKind, string> = {
  income: "Receita",
  expense: "Despesa",
  transfer: "Transferência",
  investment: "Aporte",
  redemption: "Resgate",
  invoice_payment: "Pagamento de fatura",
  debt_payment: "Pagamento de dívida",
  adjustment: "Ajuste",
};

export const STATUS_LABEL: Record<TransactionStatus, string> = { paid: "Efetivado", pending: "Pendente" };

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: "Pix",
  boleto: "Boleto",
  debit: "Débito",
  credit: "Crédito",
  cash: "Dinheiro",
  auto_debit: "Débito automático",
  transfer: "Transferência",
};

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  checking: "Conta corrente",
  payment: "Conta de pagamento",
  savings: "Poupança",
  wallet: "Carteira digital",
  cash: "Dinheiro em espécie",
};

export const FREQUENCY_LABEL: Record<Frequency, string> = { weekly: "Semanal", monthly: "Mensal", yearly: "Anual" };

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  personal: "Empréstimo pessoal",
  payroll: "Consignado",
  vehicle: "Financiamento de veículo",
  mortgage: "Financiamento imobiliário",
  student: "Financiamento estudantil",
  card: "Parcelamento de fatura",
  other: "Outro",
};

/** Direção do dinheiro em relação às contas, para seta e sinal. */
export function directionOf(kind: TransactionKind, negative: boolean): "in" | "out" | "neutral" {
  if (kind === "income" || kind === "redemption") return "in";
  if (kind === "transfer") return "neutral";
  if (kind === "adjustment") return negative ? "out" : "in";
  if (kind === "expense" && negative) return "in";
  return "out";
}

/** Seta do tipo, ao lado da descrição: a direção nunca fica só na cor. */
export function KindIcon({ kind, negative }: { kind: TransactionKind; negative: boolean }) {
  const direction = directionOf(kind, negative);
  const Icon = direction === "in" ? ArrowDownLeft : direction === "out" ? ArrowUpRight : ArrowLeftRight;
  return (
    <span
      aria-hidden
      className={cn(
        "bg-surface-sunken grid size-9 shrink-0 place-items-center rounded-full",
        direction === "in" ? "text-up" : "text-text-muted",
      )}
    >
      <Icon size={16} strokeWidth={2} />
    </span>
  );
}

/** Ponto colorido da categoria. A cor nunca anda sozinha: o nome vem ao lado. */
export function Swatch({ color, className }: { color: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: `var(--color-series-${color % 8})` }} />;
}

export function Badge({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "up" | "down" | "warn" }) {
  return (
    <span
      className={cn(
        "text-11 inline-flex h-5 shrink-0 items-center rounded-full border px-2 font-medium whitespace-nowrap",
        tone === "muted" && "border-border text-text-muted",
        tone === "up" && "border-up/40 text-up",
        tone === "down" && "border-down/40 text-down",
        tone === "warn" && "border-warn/40 text-warn",
      )}
    >
      {children}
    </span>
  );
}

/** Barra de progresso. O percentual vai em texto ao lado, quem usa decide onde. */
export function Bar({ percent, tone = "up", className, color }: { percent: number; tone?: "up" | "down" | "warn" | "series"; className?: string; color?: number }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div aria-hidden className={cn("bg-surface-sunken h-1.5 overflow-hidden rounded-full", className)}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", tone === "up" && "bg-up", tone === "down" && "bg-down", tone === "warn" && "bg-warn")}
        style={{ width: `${width}%`, background: tone === "series" ? `var(--color-series-${(color ?? 7) % 8})` : undefined }}
      />
    </div>
  );
}

export function percentOf(part: string, whole: string): number {
  const a = Number(part);
  const b = Number(whole);
  return b > 0 ? (a / b) * 100 : 0;
}

// ------------------------------------------------- início no passado

/** Conta fixa começando antes deste mês: cada mês desde lá vira pendência. */
export function startsInPast(start: string): boolean {
  return Boolean(start) && start < monthStartOf(today());
}

/** Mesmo dia e mês, no primeiro ano que cai deste mês em diante. */
export function nextSameDay(start: string): string {
  const floor = monthStartOf(today());
  let year = Number(today().slice(0, 4));
  let candidate = `${year}${start.slice(4)}`;
  while (candidate < floor) candidate = `${++year}${start.slice(4)}`;
  return candidate;
}

/**
 * Aviso quando a primeira ocorrência de uma conta fixa está no passado —
 * quase sempre o ano que ficou errado no campo de data.
 */
export function PastStartWarning({ start, onFix }: { start: string; onFix: (day: string) => void }) {
  const months = (Number(today().slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(today().slice(5, 7)) - Number(start.slice(5, 7));
  const suggestion = nextSameDay(start);
  return (
    <div role="alert" className="border-warn/40 bg-surface-sunken flex flex-col gap-3 rounded-[18px] border p-4">
      <p className="text-13 flex items-start gap-2">
        <TriangleAlert size={16} className="text-warn mt-0.5 shrink-0" aria-hidden />
        <span>
          A primeira vez está em <strong className="font-medium tabular-nums">{brDate(start)}</strong>, {months} {months === 1 ? "mês" : "meses"} atrás. Cada mês desde lá vai aparecer como conta pendente. O ano está certo?
        </span>
      </p>
      <button type="button" className={cn(SECONDARY, "self-start")} onClick={() => onFix(suggestion)}>
        Começar em {brDate(suggestion)}
      </button>
    </div>
  );
}
