"use client";

import { useState } from "react";

import { errorMessage } from "@/components/auth/form";
import { useDebounced } from "@/components/widgets/PositionsTable/TickerCombobox";
import { useAddApplication, useRedeemApplication, useRedemptionPreview } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, parseAmount } from "@/lib/format";
import type { FixedIncomeIndexer, FixedIncomeProduct } from "@/types/domain";

/*
  Campos de renda fixa bancária dentro do formulário de lançamento.

  Uma aplicação é um valor com taxa contratada; o preço do dia sai da curva
  (CDI, IPCA ou prefixado) e é a API quem calcula — aqui não se refaz conta
  nenhuma. Pela mesma razão o resgate mostra a prévia que a API devolve: PU,
  IR retido e líquido são exatamente o que será gravado.
*/

const PRODUCTS: { value: FixedIncomeProduct; label: string }[] = [
  { value: "cdb", label: "CDB" },
  { value: "lci", label: "LCI" },
  { value: "lca", label: "LCA" },
  { value: "lc", label: "LC" },
];

const INDEXERS: { value: FixedIncomeIndexer; label: string; rateLabel: string; placeholder: string }[] = [
  { value: "cdi", label: "% do CDI", rateLabel: "Percentual do CDI", placeholder: "110" },
  { value: "pre", label: "Prefixado", rateLabel: "Taxa ao ano (%)", placeholder: "12,5" },
  { value: "ipca", label: "IPCA +", rateLabel: "Taxa acima do IPCA (% a.a.)", placeholder: "6" },
];

const CHIP = "text-13 h-9 rounded-full border px-3.5 font-medium transition-colors";
const CHIP_ON = "border-text bg-text text-bg";
const CHIP_OFF = "border-border bg-surface-sunken text-text-muted hover:text-text hover:border-focus";

const positive = (value: string | null): value is string => value !== null && /[1-9]/.test(value);

// ------------------------------------------------------------- application

export function useApplicationForm(date: string) {
  const mutation = useAddApplication();
  const [product, setProduct] = useState<FixedIncomeProduct>("cdb");
  const [issuer, setIssuer] = useState("");
  const [indexer, setIndexer] = useState<FixedIncomeIndexer>("cdi");
  const [rate, setRate] = useState("");
  const [maturity, setMaturity] = useState("");
  const [amount, setAmount] = useState("");

  const rateValue = parseAmount(rate);
  const amountValue = parseAmount(amount);
  const maturityProblem = maturity !== "" && maturity <= date;
  const valid =
    issuer.trim() !== "" && rateValue !== null && positive(amountValue) && !maturityProblem;

  function submit(onDone: () => void) {
    if (!valid) return;
    mutation.mutate(
      { product, issuer: issuer.trim(), indexer, rate: rateValue!, date, maturity: maturity || null, amount: amountValue! },
      {
        onSuccess: () => {
          setIssuer("");
          setRate("");
          setMaturity("");
          setAmount("");
          onDone();
        },
      },
    );
  }

  return {
    product, setProduct, issuer, setIssuer, indexer, setIndexer, rate, setRate,
    maturity, setMaturity, amount, setAmount, maturityProblem, valid, submit, mutation, date,
  };
}

type ApplicationForm = ReturnType<typeof useApplicationForm>;

export function ApplicationFields({
  form,
  idPrefix,
  labelClass,
  fieldClass,
}: {
  form: ApplicationForm;
  idPrefix: string;
  labelClass: string;
  fieldClass: string;
}) {
  const indexer = INDEXERS.find((option) => option.value === form.indexer)!;
  const reset = () => form.mutation.reset();

  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>Produto</legend>
        <div className="flex flex-wrap gap-2">
          {PRODUCTS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={form.product === option.value}
              onClick={() => {
                form.setProduct(option.value);
                reset();
              }}
              className={cn(CHIP, form.product === option.value ? CHIP_ON : CHIP_OFF)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-12 text-text-muted mt-2">
          {form.product === "lci" || form.product === "lca" ? "Isenta de IR para pessoa física." : "IR regressivo de 22,5% a 15% no resgate."}
        </p>
      </fieldset>

      <div className="sm:order-1">
        <label className={labelClass} htmlFor={`${idPrefix}-issuer`}>
          Emissor
        </label>
        <input
          id={`${idPrefix}-issuer`}
          value={form.issuer}
          maxLength={80}
          placeholder="Banco Inter, Itaú, BTG…"
          onChange={(event) => {
            form.setIssuer(event.target.value);
            reset();
          }}
          className={fieldClass}
        />
      </div>

      <fieldset className="sm:order-2 sm:col-span-2">
        <legend className={labelClass}>Rentabilidade</legend>
        <div className="flex flex-wrap gap-2">
          {INDEXERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={form.indexer === option.value}
              onClick={() => {
                form.setIndexer(option.value);
                reset();
              }}
              className={cn(CHIP, form.indexer === option.value ? CHIP_ON : CHIP_OFF)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="sm:order-2">
        <label className={labelClass} htmlFor={`${idPrefix}-rate`}>
          {indexer.rateLabel}
        </label>
        <input
          id={`${idPrefix}-rate`}
          inputMode="decimal"
          value={form.rate}
          placeholder={indexer.placeholder}
          onChange={(event) => {
            form.setRate(event.target.value);
            reset();
          }}
          className={cn(fieldClass, "tabular-nums")}
        />
      </div>

      <div className="sm:order-2">
        <label className={cn(labelClass, "flex items-baseline justify-between gap-2")} htmlFor={`${idPrefix}-maturity`}>
          Vencimento
          <span className="text-12 text-text-faint">(opcional)</span>
        </label>
        <input
          id={`${idPrefix}-maturity`}
          type="date"
          value={form.maturity}
          min={form.date}
          onChange={(event) => {
            form.setMaturity(event.target.value);
            reset();
          }}
          aria-invalid={form.maturityProblem || undefined}
          aria-describedby={form.maturityProblem ? `${idPrefix}-maturity-hint` : undefined}
          className={cn(fieldClass, "tabular-nums", form.maturityProblem && "border-down")}
        />
        {form.maturityProblem && (
          <p id={`${idPrefix}-maturity-hint`} className="text-12 text-down mt-2">
            O vencimento precisa ser depois da aplicação.
          </p>
        )}
      </div>

      <MoneyInput
        className="sm:order-2"
        id={`${idPrefix}-amount`}
        label="Valor aplicado"
        labelClass={labelClass}
        value={form.amount}
        onChange={(text) => {
          form.setAmount(text);
          reset();
        }}
        note="O valor do dia é calculado pela taxa contratada, sem cotação."
      />
    </>
  );
}

// -------------------------------------------------------------- redemption

export function useRedemptionForm(assetId: string | null, date: string) {
  const mutation = useRedeemApplication();
  const [all, setAll] = useState(true);
  const [amount, setAmount] = useState("");

  const parsed = parseAmount(amount);
  const settled = useDebounced(parsed, 400);
  const request = { date, amount: all ? undefined : (settled ?? undefined) };
  const ready = all || (positive(parsed) && settled === parsed);
  const preview = useRedemptionPreview(assetId, request, ready);

  const valid = assetId !== null && ready && preview.isSuccess && !preview.isFetching;

  function submit(onDone: () => void) {
    if (!valid) return;
    mutation.mutate(
      { assetId: assetId!, ...request },
      {
        onSuccess: () => {
          setAll(true);
          setAmount("");
          onDone();
        },
      },
    );
  }

  return { all, setAll, amount, setAmount, preview, valid, submit, mutation };
}

type RedemptionForm = ReturnType<typeof useRedemptionForm>;

export function RedemptionFields({
  form,
  idPrefix,
  labelClass,
}: {
  form: RedemptionForm;
  idPrefix: string;
  labelClass: string;
}) {
  const reset = () => form.mutation.reset();
  const data = form.preview.data;

  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>Quanto resgatar</legend>
        <div className="flex flex-wrap gap-2">
          {[
            { value: true, label: "Tudo" },
            { value: false, label: "Parte" },
          ].map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={form.all === option.value}
              onClick={() => {
                form.setAll(option.value);
                reset();
              }}
              className={cn(CHIP, form.all === option.value ? CHIP_ON : CHIP_OFF)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      {!form.all && (
        <MoneyInput
          id={`${idPrefix}-redeem`}
          label="Valor bruto"
          labelClass={labelClass}
          value={form.amount}
          onChange={(text) => {
            form.setAmount(text);
            reset();
          }}
          note={data ? `Saldo bruto na data: ${formatCurrency(data.available)}.` : undefined}
        />
      )}

      <div className="border-border bg-surface-sunken rounded-card sm:col-span-2 border px-4 py-3" aria-live="polite">
        {form.preview.isError ? (
          <p className="text-13 text-down">{errorMessage(form.preview.error)}</p>
        ) : data ? (
          <dl className="text-14 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 tabular-nums">
            <dt className="text-text-muted">Valor bruto</dt>
            <dd data-sensitive>{formatCurrency(data.gross)}</dd>
            <dt className="text-text-muted">IR retido</dt>
            <dd data-sensitive>{formatCurrency(data.incomeTax)}</dd>
            <dt className="font-medium">Valor líquido</dt>
            <dd data-sensitive className="text-16 font-semibold">
              {formatCurrency(data.net)}
            </dd>
          </dl>
        ) : (
          <p className="text-13 text-text-muted">{form.preview.isFetching ? "Calculando pela curva…" : "Informe o valor."}</p>
        )}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ shared

export function MoneyInput({
  className,
  id,
  label,
  labelClass,
  value,
  onChange,
  note,
}: {
  className?: string;
  id: string;
  label: string;
  labelClass: string;
  value: string;
  onChange: (value: string) => void;
  note?: string;
}) {
  return (
    <div className={className}>
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <div className="border-border bg-surface-sunken focus-within:border-focus flex h-11 items-center overflow-hidden rounded-full border transition-colors">
        <span className="text-13 text-text-muted border-border bg-surface grid h-full place-items-center border-r px-3.5">
          R$
        </span>
        <input
          id={id}
          inputMode="decimal"
          value={value}
          placeholder="0,00"
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={note ? `${id}-note` : undefined}
          className="text-14 h-full w-full bg-transparent px-4 tabular-nums outline-none"
        />
      </div>
      {note && (
        <p id={`${id}-note`} className="text-12 text-text-muted mt-2 tabular-nums">
          {note}
        </p>
      )}
    </div>
  );
}
