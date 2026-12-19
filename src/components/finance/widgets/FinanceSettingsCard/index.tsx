"use client";

import { useState } from "react";

import { FormError, MoneyInput, PRIMARY, Select, fromField, toField } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useFinanceMutation, useSettings } from "@/hooks/finance-queries";
import { saveSettings } from "@/lib/api/finance";
import type { FinanceSettings } from "@/types/finance";

function Form({ initial }: { initial: FinanceSettings }) {
  const [minimum, setMinimum] = useState(toField(initial.protectedMinimum));
  const [window, setWindow] = useState(String(initial.costWindow));
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation(saveSettings);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const value = fromField(minimum || "0");
        if (value === null) return setError("Valor inválido.");
        setError(null);
        save.mutate({ protectedMinimum: value, costWindow: Number(window) });
      }}
    >
      <MoneyInput
        label="Saldo mínimo protegido"
        value={minimum}
        onChange={setMinimum}
        hint="O que precisa ficar nas contas em qualquer dia. O “livre para investir” e o “livre para gastar” descontam este valor."
      />
      <Select label="Meses para o custo de vida médio" value={window} onChange={setWindow} hint="Usado na reserva de emergência e nos indicadores.">
        {[1, 2, 3, 6, 12].map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? "mês" : "meses"}
          </option>
        ))}
      </Select>
      <FormError error={error ?? save.error} />
      <div className="flex items-center gap-3">
        <button type="submit" className={PRIMARY} disabled={save.isPending}>
          Salvar
        </button>
        {save.isSuccess && <span className="text-13 text-up">Salvo.</span>}
      </div>
    </form>
  );
}

export function FinanceSettingsCard() {
  const query = useSettings();
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-16 font-medium">Premissas dos cálculos</h2>
      {query.data ? <Form initial={query.data} /> : <Skeleton className="h-40 rounded-[20px]" />}
    </Card>
  );
}
