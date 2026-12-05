"use client";

import { useState } from "react";

import { MoneyInput } from "@/components/widgets/PositionsTable/FixedIncomeFields";
import { useDepositCash, useOpenCashAccount } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { parseAmount } from "@/lib/format";
import type { AssetOption, CashKind } from "@/types/domain";

/*
  Caixa e reserva dentro do formulário de lançamento.

  Uma conta é um ativo com depósitos e saques. Rende pela mesma curva da renda
  fixa — % do CDI, poupança do Banco Central, ou nada — e é a API quem calcula
  o valor de cada dia. O saque usa os campos de resgate da renda fixa: a prévia
  de IR, por depósito, vem da mesma função que grava.
*/

const KINDS: { value: CashKind; label: string; note: string }[] = [
  {
    value: "account",
    label: "Conta remunerada",
    note: "Caixinha, conta ou CDB de liquidez diária. IR regressivo no saque, por depósito.",
  },
  { value: "savings", label: "Poupança", note: "Rendimento do Banco Central, isento de IR." },
  { value: "idle", label: "Parado", note: "Saldo em conta corrente, sem rendimento." },
];

const CHIP = "text-13 h-9 rounded-full border px-3.5 font-medium transition-colors";
const CHIP_ON = "border-text bg-text text-bg";
const CHIP_OFF = "border-border bg-surface-sunken text-text-muted hover:text-text hover:border-focus";

const positive = (value: string | null): value is string => value !== null && /[1-9]/.test(value);

export const NEW_ACCOUNT = "new";

// ------------------------------------------------------------ which account

export function AccountPicker({
  accounts,
  value,
  onChange,
  allowNew,
  labelClass,
}: {
  accounts: AssetOption[];
  value: string;
  onChange: (value: string) => void;
  allowNew: boolean;
  labelClass: string;
}) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className={labelClass}>Conta</legend>
      {accounts.length === 0 && !allowNew ? (
        <p className="text-13 text-text-muted">Nenhuma conta de caixa na carteira. Abra uma em “Compra”.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {accounts.map((account) => (
            <button
              key={account.id}
              type="button"
              aria-pressed={value === account.id}
              title={account.name}
              onClick={() => onChange(account.id)}
              className={cn(CHIP, value === account.id ? CHIP_ON : CHIP_OFF)}
            >
              {account.name.split(" · ")[0]}
            </button>
          ))}
          {allowNew && (
            <button
              type="button"
              aria-pressed={value === NEW_ACCOUNT}
              onClick={() => onChange(NEW_ACCOUNT)}
              className={cn(CHIP, value === NEW_ACCOUNT ? CHIP_ON : CHIP_OFF)}
            >
              Nova conta
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- opening

export function useOpenAccountForm(date: string) {
  const mutation = useOpenCashAccount();
  const [kind, setKind] = useState<CashKind>("account");
  const [institution, setInstitution] = useState("");
  const [rate, setRate] = useState("100");
  const [amount, setAmount] = useState("");

  const rateValue = parseAmount(rate);
  const amountValue = parseAmount(amount);
  const valid = institution.trim() !== "" && positive(amountValue) && (kind !== "account" || rateValue !== null);

  function submit(onDone: () => void) {
    if (!valid) return;
    mutation.mutate(
      {
        kind,
        institution: institution.trim(),
        rate: kind === "account" ? rateValue! : undefined,
        date,
        amount: amountValue!,
      },
      {
        onSuccess: () => {
          setInstitution("");
          setAmount("");
          onDone();
        },
      },
    );
  }

  return { kind, setKind, institution, setInstitution, rate, setRate, amount, setAmount, valid, submit, mutation };
}

type OpenAccountForm = ReturnType<typeof useOpenAccountForm>;

export function OpenAccountFields({
  form,
  idPrefix,
  labelClass,
  fieldClass,
}: {
  form: OpenAccountForm;
  idPrefix: string;
  labelClass: string;
  fieldClass: string;
}) {
  const reset = () => form.mutation.reset();
  const kind = KINDS.find((option) => option.value === form.kind)!;

  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>Tipo de conta</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={form.kind === option.value}
              onClick={() => {
                form.setKind(option.value);
                reset();
              }}
              className={cn(CHIP, form.kind === option.value ? CHIP_ON : CHIP_OFF)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-12 text-text-muted mt-2">{kind.note}</p>
      </fieldset>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-institution`}>
          Instituição
        </label>
        <input
          id={`${idPrefix}-institution`}
          value={form.institution}
          maxLength={80}
          placeholder="Nubank, Inter, Caixa…"
          onChange={(event) => {
            form.setInstitution(event.target.value);
            reset();
          }}
          className={fieldClass}
        />
      </div>

      {form.kind === "account" && (
        <div>
          <label className={labelClass} htmlFor={`${idPrefix}-cdi`}>
            Percentual do CDI
          </label>
          <input
            id={`${idPrefix}-cdi`}
            inputMode="decimal"
            value={form.rate}
            placeholder="100"
            onChange={(event) => {
              form.setRate(event.target.value);
              reset();
            }}
            className={cn(fieldClass, "tabular-nums")}
          />
        </div>
      )}

      <MoneyInput
        id={`${idPrefix}-opening`}
        label="Saldo inicial"
        labelClass={labelClass}
        value={form.amount}
        onChange={(text) => {
          form.setAmount(text);
          reset();
        }}
        note="O saldo na data de abertura. Depósitos e saques depois entram um a um."
      />
    </>
  );
}

// ---------------------------------------------------------------- deposit

export function useDepositForm(assetId: string | null, date: string) {
  const mutation = useDepositCash();
  const [amount, setAmount] = useState("");
  const amountValue = parseAmount(amount);
  const valid = assetId !== null && positive(amountValue);

  function submit(onDone: () => void) {
    if (!valid) return;
    mutation.mutate(
      { assetId: assetId!, date, amount: amountValue! },
      {
        onSuccess: () => {
          setAmount("");
          onDone();
        },
      },
    );
  }

  return { amount, setAmount, valid, submit, mutation };
}

type DepositForm = ReturnType<typeof useDepositForm>;

export function DepositFields({
  form,
  account,
  idPrefix,
  labelClass,
}: {
  form: DepositForm;
  account: AssetOption | undefined;
  idPrefix: string;
  labelClass: string;
}) {
  return (
    <MoneyInput
      id={`${idPrefix}-deposit`}
      label="Valor depositado"
      labelClass={labelClass}
      value={form.amount}
      onChange={(text) => {
        form.setAmount(text);
        form.mutation.reset();
      }}
      note={account ? `${account.name}. Rende a partir da data do depósito.` : undefined}
    />
  );
}
