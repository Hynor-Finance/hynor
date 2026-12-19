"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  Check,
  DANGER,
  PastStartWarning,
  startsInPast,
  FormError,
  METHOD_LABEL,
  Modal,
  MoneyInput,
  PRIMARY,
  Select,
  TextInput,
  fromField,
  toField,
  today,
} from "@/components/finance/kit";
import { useAccounts, useCards, useCategories, useFinanceMutation } from "@/hooks/finance-queries";
import { createRecurrence, createTransaction, deleteTransaction, realizeRecurrence, updateTransaction } from "@/lib/api/finance";
import { formatCurrency } from "@/lib/format";
import { HEADER_ACTION } from "@/components/layout/Header";
import type { Category, Frequency, NewRecurrence, NewTransaction, PaymentMethod, Transaction, TransactionKind } from "@/types/finance";

type Mode = "expense" | "income" | "transfer" | "investment" | "redemption";

const MODES: { value: Mode; label: string }[] = [
  { value: "expense", label: "Despesa" },
  { value: "income", label: "Receita" },
  { value: "transfer", label: "Transferência" },
  { value: "investment", label: "Aporte" },
  { value: "redemption", label: "Resgate" },
];

/** Categorias numa lista só, as subcategorias recuadas sob a mãe. */
export function CategoryOptions({ categories, kind }: { categories: Category[]; kind: "income" | "expense" }) {
  const live = categories.filter((c) => c.kind === kind && !c.archivedAt);
  const roots = live.filter((c) => !c.parentId);
  return (
    <>
      <option value="">Sem categoria</option>
      {roots.map((root) => (
        <optgroup key={root.id} label={root.name}>
          <option value={root.id}>{root.name}</option>
          {live
            .filter((c) => c.parentId === root.id)
            .map((child) => (
              <option key={child.id} value={child.id}>
                {root.name} › {child.name}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

export function TransactionModal({ onClose, initial, defaults }: { onClose: () => void; initial?: Transaction; defaults?: Partial<NewTransaction> }) {
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const liveAccounts = (accounts.data ?? []).filter((a) => !a.archivedAt);
  const liveCards = (cards.data ?? []).filter((c) => !c.archivedAt);

  const editing = Boolean(initial);
  const initialMode: Mode =
    initial && ["expense", "income", "transfer", "investment", "redemption"].includes(initial.kind)
      ? (initial.kind as Mode)
      : ((defaults?.kind as Mode | undefined) ?? "expense");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [description, setDescription] = useState(initial?.description ?? defaults?.description ?? "");
  const [amount, setAmount] = useState(toField(initial?.amount ?? defaults?.amount));
  const [date, setDate] = useState(initial?.date ?? defaults?.date ?? today());
  const [pending, setPending] = useState((initial?.status ?? defaults?.status) === "pending");
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? "");
  const [payWith, setPayWith] = useState<"account" | "card">(initial?.cardId || defaults?.cardId ? "card" : "account");
  const [accountId, setAccountId] = useState(initial?.accountId ?? defaults?.accountId ?? "");
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? "");
  const [cardId, setCardId] = useState(initial?.cardId ?? defaults?.cardId ?? "");
  const [installments, setInstallments] = useState("1");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? defaults?.categoryId ?? "");
  const [method, setMethod] = useState<PaymentMethod | "">(initial?.method ?? "");
  const [payee, setPayee] = useState(initial?.payee ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [refund, setRefund] = useState(initial?.negative ?? false);
  const [applyAll, setApplyAll] = useState(true);
  const [repeat, setRepeat] = useState<Frequency | "">("");
  const [estimated, setEstimated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Data de início no passado confirmada de propósito (vale para aquela data).
  const [pastOk, setPastOk] = useState("");
  // Extras fechados por padrão; abertos se o lançamento já usa algum deles.
  const [more, setMore] = useState(Boolean(initial?.payee || initial?.notes || initial?.tags.length || initial?.method || initial?.negative));
  // Aberto na tela de Despesas ou Receitas: o tipo já está decidido.
  const lockedKind = !initial && (defaults?.kind === "expense" || defaults?.kind === "income");

  const save = useFinanceMutation((body: NewTransaction) =>
    initial ? updateTransaction(initial.id, body, applyAll).then(() => undefined) : createTransaction(body).then(() => undefined),
  );
  const remove = useFinanceMutation(() => deleteTransaction(initial!.id, applyAll));
  // Fixa: vira uma recorrência; se já aconteceu, a primeira ocorrência entra como lançamento efetivado.
  const saveRecurring = useFinanceMutation(async ({ recurrence, settled }: { recurrence: NewRecurrence; settled: boolean }) => {
    const created = await createRecurrence(recurrence);
    if (settled) await realizeRecurrence(created.id, { occurrence: recurrence.startDate, amount: recurrence.amount, date: recurrence.startDate });
  });

  const accountValue = accountId || liveAccounts[0]?.id || "";
  const cardValue = cardId || liveCards[0]?.id || "";
  const usesCard = mode === "expense" && payWith === "card";
  const isInstallment = Boolean(initial?.purchaseId);
  const count = Math.max(1, Number(installments) || 1);
  const parsed = fromField(amount);

  const installmentHint = useMemo(() => {
    if (!usesCard || count <= 1 || !parsed) return undefined;
    const cents = BigInt(parsed.replace(".", ""));
    const each = cents / BigInt(count);
    return `${count}× de ${formatCurrency(`${each / 100n}.${String(each % 100n).padStart(2, "0")}`)}, uma por fatura.`;
  }, [usesCard, count, parsed]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!parsed || !/[1-9]/.test(parsed)) return setError("Informe um valor maior que zero, com até duas casas.");
    if (!description.trim()) return setError("Informe a descrição.");
    if (!usesCard && !accountValue) return setError("Cadastre uma conta em Contas antes de lançar.");
    if (usesCard && !cardValue) return setError("Cadastre um cartão em Contas antes de lançar no crédito.");
    if (mode === "transfer" && (!toAccountId || toAccountId === accountValue)) return setError("Escolha uma conta de destino diferente da origem.");

    // Editing keeps the original kind: a fatura or debt payment never turns into an expense here.
    const kind: TransactionKind = initial ? initial.kind : mode;
    if (repeat && canRepeat) {
      if (pastStart && pastOk !== start) {
        setPastOk(start);
        return setError("Confira a data acima. Se estiver certa mesmo, clique em salvar de novo.");
      }
      saveRecurring.mutate(
        {
          recurrence: {
            kind: mode as "income" | "expense",
            description: description.trim(),
            amount: parsed,
            estimated,
            frequency: repeat,
            startDate: pending ? dueDate || date : date,
            accountId: usesCard ? null : accountValue,
            cardId: usesCard ? cardValue : null,
            categoryId: categoryId || null,
            method: usesCard ? "credit" : method || null,
          },
          settled: !pending && date <= today(),
        },
        { onSuccess: onClose },
      );
      return;
    }
    const body: NewTransaction = {
      kind,
      description: description.trim(),
      amount: parsed,
      negative: mode === "expense" ? refund : false,
      accountId: usesCard ? null : accountValue,
      toAccountId: mode === "transfer" ? toAccountId : null,
      cardId: usesCard ? cardValue : null,
      categoryId: mode === "expense" || mode === "income" ? categoryId || null : null,
      payee: payee.trim() || null,
      method: usesCard ? "credit" : method || null,
      date,
      dueDate: !usesCard && pending ? dueDate || date : null,
      status: usesCard ? "paid" : pending ? "pending" : "paid",
      notes: notes.trim() || null,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      installments: usesCard && !editing ? count : undefined,
    };
    if (initial?.cardId && isInstallment && applyAll) {
      delete (body as Partial<NewTransaction>).amount;
    }
    save.mutate(body, { onSuccess: onClose });
  }

  const categoryKind = mode === "income" ? "income" : "expense";
  const canRepeat = !editing && (mode === "expense" || mode === "income") && !(usesCard && count > 1) && !refund;
  const start = !usesCard && pending ? dueDate || date : date;
  const pastStart = Boolean(repeat) && canRepeat && startsInPast(start);

  return (
    <Modal
      title={
        editing
          ? "Editar lançamento"
          : lockedKind
            ? defaults?.status === "pending"
              ? mode === "income"
                ? "Novo valor a receber"
                : "Nova conta a pagar"
              : mode === "income"
                ? "Nova receita"
                : "Nova despesa"
            : "Novo lançamento"
      }
      onClose={onClose}
      width={620}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!editing && !lockedKind && <SegmentedControl label="Tipo de lançamento" options={MODES} value={mode} onChange={setMode} className="self-start" />}

        {mode === "expense" && !editing && (
          <SegmentedControl
            label="Pagar com"
            options={[
              { value: "account", label: "Conta" },
              { value: "card", label: "Cartão de crédito" },
            ]}
            value={payWith}
            onChange={setPayWith}
            className="self-start"
          />
        )}

        {!usesCard && (mode === "expense" || mode === "income") && (
          <SegmentedControl
            label="Situação"
            options={[
              { value: "paid", label: mode === "income" ? "Já recebi" : "Já paguei" },
              { value: "pending", label: mode === "income" ? "Ainda vou receber" : "Ainda vou pagar" },
            ]}
            value={pending ? "pending" : "paid"}
            onChange={(v) => setPending(v === "pending")}
            className="self-start"
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label="Descrição" placeholder={mode === "income" ? "Ex.: Salário" : "Ex.: Mercado, Luz, Gasolina"} value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={140} autoFocus className="sm:col-span-2" />
          <MoneyInput
            label={usesCard && count > 1 ? "Valor total da compra" : isInstallment ? "Valor desta parcela" : "Valor"}
            value={amount}
            onChange={setAmount}
            hint={installmentHint}
            required
          />
          {!usesCard && pending ? (
            <TextInput label="Vencimento" type="date" value={dueDate || date} onChange={(e) => setDueDate(e.target.value)} required />
          ) : (
            <TextInput label={usesCard ? "Data da compra" : "Data"} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          )}

          {usesCard ? (
            <>
              <Select label="Cartão" value={cardValue} onChange={setCardId} disabled={editing}>
                {liveCards.length === 0 && <option value="">Nenhum cartão cadastrado</option>}
                {liveCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              {!editing && (
                <Select label="Parcelas" value={installments} onChange={setInstallments}>
                  {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "À vista" : `${n}×`}
                    </option>
                  ))}
                </Select>
              )}
            </>
          ) : (
            <>
              <Select label={mode === "transfer" ? "Conta de origem" : mode === "income" || mode === "redemption" ? "Conta que recebe" : "Conta"} value={accountValue} onChange={setAccountId}>
                {liveAccounts.length === 0 && <option value="">Nenhuma conta cadastrada</option>}
                {liveAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
              {mode === "transfer" ? (
                <Select label="Conta de destino" value={toAccountId} onChange={setToAccountId}>
                  <option value="">Escolha</option>
                  {liveAccounts
                    .filter((a) => a.id !== accountValue)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </Select>
              ) : !more ? null : (
                <Select label="Forma de pagamento" value={method} onChange={(v) => setMethod(v as PaymentMethod | "")}>
                  <option value="">Não informada</option>
                  {(Object.keys(METHOD_LABEL) as PaymentMethod[])
                    .filter((m) => m !== "credit")
                    .map((m) => (
                      <option key={m} value={m}>
                        {METHOD_LABEL[m]}
                      </option>
                    ))}
                </Select>
              )}
            </>
          )}

          {(mode === "expense" || mode === "income") && (
            <Select label="Categoria" value={categoryId} onChange={setCategoryId} className="sm:col-span-2">
              <CategoryOptions categories={categories.data ?? []} kind={categoryKind} />
            </Select>
          )}

          {canRepeat && (
            <div className="bg-surface-sunken flex flex-col gap-3 rounded-[18px] p-4 sm:col-span-2">
              <Select
                label="Repete?"
                value={repeat}
                onChange={(v) => setRepeat(v as Frequency | "")}
                hint={
                  repeat
                    ? `${mode === "income" ? "Receita fixa" : "Despesa fixa"}: aparece ${repeat === "monthly" ? "todo mês" : repeat === "weekly" ? "toda semana" : "todo ano"} na Agenda e na previsão. Quando ${mode === "income" ? "receber" : "pagar"}, é só confirmar.`
                    : "Aluguel, energia, salário, assinaturas: cadastre uma vez."
                }
              >
                <option value="">Não, só esta vez</option>
                <option value="monthly">Todo mês</option>
                <option value="weekly">Toda semana</option>
                <option value="yearly">Todo ano</option>
              </Select>
              {repeat && (
                <Check
                  label="O valor muda a cada vez"
                  description="Energia, água: o valor fica como estimativa até você confirmar o de cada mês."
                  checked={estimated}
                  onChange={setEstimated}
                />
              )}
              {pastStart && (
                <PastStartWarning
                  start={start}
                  onFix={(day) => (!usesCard && pending ? setDueDate(day) : setDate(day))}
                />
              )}
            </div>
          )}

          <button
            type="button"
            className="text-13 text-text-muted hover:text-text press flex items-center gap-1.5 self-start font-medium sm:col-span-2"
            onClick={() => setMore(!more)}
            aria-expanded={more}
          >
            <ChevronDown size={14} aria-hidden className={more ? "rotate-180" : undefined} />
            {more ? "Menos detalhes" : "Mais detalhes (forma de pagamento, observação…)"}
          </button>

          {more && mode === "expense" && (
            <div className="sm:col-span-2">
              <Check label="É um estorno ou reembolso" description="Devolve o valor e reduz a despesa da categoria." checked={refund} onChange={setRefund} />
            </div>
          )}

          {more && (
            <>
              <TextInput label={mode === "income" ? "Pagador" : "Favorecido"} value={payee} onChange={(e) => setPayee(e.target.value)} maxLength={100} />
              <TextInput label="Etiquetas" placeholder="viagem, casa" value={tags} onChange={(e) => setTags(e.target.value)} hint="Separadas por vírgula." />
              <TextInput label="Observação" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className="sm:col-span-2" />
            </>
          )}

          {isInstallment && (
            <div className="sm:col-span-2">
              <Check
                label={`Aplicar a todas as ${initial?.installments} parcelas`}
                description="Descrição, categoria e etiquetas mudam em todas. Valor e fatura ficam como estão."
                checked={applyAll}
                onChange={setApplyAll}
              />
            </div>
          )}
        </div>

        <FormError error={error ?? save.error ?? remove.error ?? saveRecurring.error} />

        <div className="flex items-center justify-between gap-3 pt-2">
          {editing && confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={DANGER}
                disabled={remove.isPending}
                onClick={() => remove.mutate(undefined, { onSuccess: onClose })}
              >
                <Trash2 size={14} aria-hidden />
                {isInstallment && applyAll ? "Sim, excluir a compra toda" : "Sim, excluir"}
              </button>
              <button type="button" className="text-13 text-text-muted hover:text-text press px-2 font-medium" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </button>
            </div>
          ) : editing ? (
            <button type="button" className={DANGER} onClick={() => setConfirmDelete(true)}>
              <Trash2 size={14} aria-hidden />
              {isInstallment && applyAll ? "Excluir compra" : "Excluir"}
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className={PRIMARY} disabled={save.isPending || saveRecurring.isPending}>
            {save.isPending || saveRecurring.isPending ? "Salvando…" : editing ? "Salvar" : repeat && canRepeat ? "Salvar conta fixa" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Ação do header: "Lançar" abre o modal em branco. */
export function NewTransactionAction({ label = "Lançar" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={HEADER_ACTION} onClick={() => setOpen(true)} aria-label={label}>
        <span className="max-lg:sr-only">{label}</span>
        <Plus size={18} strokeWidth={2} aria-hidden />
      </button>
      {open && <TransactionModal onClose={() => setOpen(false)} />}
    </>
  );
}
