"use client";

import { Archive, ArchiveRestore, CreditCard as CardIcon, Landmark, Link2, Pencil, Plus, Scale, Tags, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  ACCOUNT_KIND_LABEL,
  Badge,
  Bar,
  Check,
  DANGER,
  centsOf,
  decimalOf,
  FormError,
  GHOST,
  Modal,
  Money,
  MoneyInput,
  PRIMARY,
  SECONDARY,
  Select,
  Swatch,
  TextInput,
  brDate,
  fromField,
  monthLabel,
  monthShort,
  percentOf,
  toField,
  today,
} from "@/components/finance/kit";
import { TransactionsTable } from "@/components/finance/transactions";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StatusState";
import { useAccounts, useCards, useCategories, useFinanceMutation, useRules } from "@/hooks/finance-queries";
import {
  createAccount,
  createCard,
  createCategory,
  createRule,
  deleteAccount,
  deleteRule,
  payInvoice,
  reconcileAccount,
  updateAccount,
  updateCard,
  updateCategory,
} from "@/lib/api/finance";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { AccountKind, BankAccount, Category, CreditCard, Invoice, InvoiceStatus } from "@/types/finance";

// ------------------------------------------------------------------- contas

function AccountModal({ onClose, initial }: { onClose: () => void; initial?: BankAccount }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<AccountKind>(initial?.kind ?? "checking");
  const [institution, setInstitution] = useState(initial?.institution ?? "");
  const [holder, setHolder] = useState(initial?.holder ?? "");
  const [opening, setOpening] = useState(toField(initial?.openingBalance ?? "0"));
  const [negativeOpening, setNegativeOpening] = useState(initial?.openingBalance.startsWith("-") ?? false);
  const [openingDate, setOpeningDate] = useState(initial?.openingDate ?? today());
  const [blocked, setBlocked] = useState(toField(initial?.blocked ?? "0"));
  const [overdraft, setOverdraft] = useState(toField(initial?.overdraftLimit ?? "0"));
  const [inBudget, setInBudget] = useState(initial?.inBudget ?? true);
  const [inProjection, setInProjection] = useState(initial?.inProjection ?? true);
  const [inNetWorth, setInNetWorth] = useState(initial?.inNetWorth ?? true);
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: Parameters<typeof createAccount>[0]) => (initial ? updateAccount(initial.id, body) : createAccount(body)));
  const remove = useFinanceMutation(() => deleteAccount(initial!.id));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const o = fromField(opening || "0");
    const b = fromField(blocked || "0");
    const d = fromField(overdraft || "0");
    if (o === null || b === null || d === null) return setError("Confira os valores: use até duas casas decimais.");
    setError(null);
    save.mutate(
      {
        name: name.trim(),
        kind,
        institution: institution.trim() || null,
        holder: holder.trim() || null,
        openingBalance: negativeOpening && /[1-9]/.test(o) ? `-${o}` : o,
        openingDate,
        blocked: b,
        overdraftLimit: d,
        inBudget,
        inProjection,
        inNetWorth,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal title={initial ? "Editar conta" : "Nova conta"} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus placeholder="Conta corrente Itaú" />
        <Select label="Tipo" value={kind} onChange={(v) => setKind(v as AccountKind)}>
          {(Object.keys(ACCOUNT_KIND_LABEL) as AccountKind[]).map((k) => (
            <option key={k} value={k}>
              {ACCOUNT_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
        <TextInput label="Instituição" value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={80} />
        <TextInput label="Titular" value={holder} onChange={(e) => setHolder(e.target.value)} maxLength={80} />
        <MoneyInput label="Saldo inicial" value={opening} onChange={setOpening} hint="O saldo na data de referência, como o banco mostra." />
        <TextInput label="Data de referência" type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} required hint="Lançamentos antes dela já estão no saldo inicial." />
        <div className="sm:col-span-2">
          <Check label="Saldo inicial negativo" checked={negativeOpening} onChange={setNegativeOpening} />
        </div>
        <MoneyInput label="Valor bloqueado" value={blocked} onChange={setBlocked} hint="Retido pelo banco: nunca conta como disponível." />
        <MoneyInput label="Limite do cheque especial" value={overdraft} onChange={setOverdraft} hint="Mostrado, nunca somado ao disponível." />
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Check label="Participa do orçamento" checked={inBudget} onChange={setInBudget} />
          <Check label="Participa da previsão de saldo e do livre para investir" checked={inProjection} onChange={setInProjection} />
          <Check label="Participa do patrimônio" checked={inNetWorth} onChange={setInNetWorth} />
        </div>
        <div className="sm:col-span-2">
          <FormError error={error ?? save.error ?? remove.error} />
        </div>
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          {initial ? (
            <button type="button" className={DANGER} onClick={() => remove.mutate(undefined, { onSuccess: onClose })} disabled={remove.isPending}>
              <Trash2 size={14} aria-hidden />
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className={PRIMARY} disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReconcileModal({ account, onClose }: { account: BankAccount; onClose: () => void }) {
  const [reported, setReported] = useState("");
  const [negative, setNegative] = useState(false);
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reconcile = useFinanceMutation((body: { reported: string; date: string; reason: string }) => reconcileAccount(account.id, body));
  const result = reconcile.data;

  return (
    <Modal title={`Conciliar ${account.name}`} onClose={onClose}>
      {result ? (
        <div className="flex flex-col gap-4">
          <dl className="text-14 flex flex-col gap-2">
            <div className="flex justify-between">
              <dt className="text-text-muted">Saldo calculado</dt>
              <dd>
                <Money value={result.calculated} tone />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-muted">Saldo informado pelo banco</dt>
              <dd>
                <Money value={result.reported} tone />
              </dd>
            </div>
            <div className="flex justify-between font-medium">
              <dt>Ajuste registrado</dt>
              <dd>
                <Money value={result.adjustment} signed="auto" />
              </dd>
            </div>
          </dl>
          <p className="text-13 text-text-muted">
            {/[1-9]/.test(result.adjustment) ? "O ajuste aparece em Lançamentos, com o motivo, e pode ser excluído se foi engano." : "Os saldos batem: nada a ajustar."}
          </p>
          <button type="button" className={cn(PRIMARY, "self-end")} onClick={onClose}>
            Fechar
          </button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const value = fromField(reported);
            if (value === null) return setError("Informe o saldo com até duas casas.");
            if (!reason.trim()) return setError("Informe o motivo do ajuste.");
            reconcile.mutate({ reported: negative && /[1-9]/.test(value) ? `-${value}` : value, date, reason: reason.trim() });
          }}
        >
          <p className="text-13 text-text-muted">
            Saldo calculado hoje: <Money value={account.balance} tone />. Se o banco mostra outro valor, a diferença vira um lançamento de ajuste com
            justificativa.
          </p>
          <MoneyInput label="Saldo no banco" value={reported} onChange={setReported} required autoFocus />
          <Check label="Saldo negativo" checked={negative} onChange={setNegative} />
          <TextInput label="Data do saldo" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <TextInput label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Tarifa não lançada, rendimento da conta…" />
          <FormError error={error ?? reconcile.error} />
          <button type="submit" className={cn(PRIMARY, "self-end")} disabled={reconcile.isPending}>
            Conciliar
          </button>
        </form>
      )}
    </Modal>
  );
}

export function AccountsCard() {
  const query = useAccounts();
  const [modal, setModal] = useState<{ kind: "edit" | "new" | "reconcile" | "history"; account?: BankAccount } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const archive = useFinanceMutation(({ id, archived }: { id: string; archived: boolean }) => updateAccount(id, { archived }));
  const list = (query.data ?? []).filter((a) => showArchived || !a.archivedAt);
  const live = (query.data ?? []).filter((a) => !a.archivedAt);
  const totalText = decimalOf(live.reduce((acc, a) => acc + centsOf(a.available), 0n));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-16 font-medium">Contas</h2>
          <p className="text-13 text-text-muted mt-0.5">
            Disponível consolidado: <Money value={totalText} tone className="text-text font-medium" />
          </p>
        </div>
        <div className="flex gap-2">
          {(query.data ?? []).some((a) => a.archivedAt) && (
            <button type="button" className={GHOST} onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? "Esconder arquivadas" : "Mostrar arquivadas"}
            </button>
          )}
          <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "new" })}>
            <Plus size={14} aria-hidden />
            Nova conta
          </button>
        </div>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-[20px]" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={Landmark} title="Nenhuma conta" description="Cadastre contas correntes, poupanças, carteiras digitais e dinheiro em espécie, com o saldo de hoje." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((account) => (
            <li key={account.id} className={cn("bg-surface-sunken flex flex-col gap-3 rounded-[20px] p-4", account.archivedAt && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-14 truncate font-medium">{account.name}</h3>
                  <p className="text-12 text-text-muted truncate">
                    {ACCOUNT_KIND_LABEL[account.kind]}
                    {account.institution ? ` · ${account.institution}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {account.archivedAt && <Badge>arquivada</Badge>}
                  {!account.inProjection && <Badge>fora da previsão</Badge>}
                </div>
              </div>
              <p className="text-22 font-semibold">
                <Money value={account.balance} tone />
              </p>
              <div className="text-12 text-text-muted flex flex-col gap-0.5">
                {/[1-9]/.test(account.blocked) && (
                  <span>
                    Bloqueado <Money value={account.blocked} /> · disponível <Money value={account.available} tone />
                  </span>
                )}
                {/[1-9]/.test(account.overdraftLimit) && (
                  <span>
                    Cheque especial <Money value={account.overdraftLimit} /> (não somado)
                  </span>
                )}
                <span>
                  Atualizado em {new Date(account.lastUpdate).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · origem {account.source === "manual" ? "manual" : account.source.toUpperCase()}
                </span>
              </div>
              <div className="mt-auto flex flex-wrap gap-1">
                <button type="button" className={GHOST} onClick={() => setModal({ kind: "history", account })}>
                  Extrato
                </button>
                <button type="button" className={GHOST} onClick={() => setModal({ kind: "reconcile", account })}>
                  <Scale size={14} aria-hidden />
                  Conciliar
                </button>
                <button type="button" className={GHOST} onClick={() => setModal({ kind: "edit", account })} aria-label={`Editar ${account.name}`}>
                  <Pencil size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  className={GHOST}
                  onClick={() => archive.mutate({ id: account.id, archived: !account.archivedAt })}
                  aria-label={account.archivedAt ? `Reativar ${account.name}` : `Arquivar ${account.name}`}
                  title={account.archivedAt ? "Reativar" : "Arquivar (mantém o histórico)"}
                >
                  {account.archivedAt ? <ArchiveRestore size={14} aria-hidden /> : <Archive size={14} aria-hidden />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modal?.kind === "new" && <AccountModal onClose={() => setModal(null)} />}
      {modal?.kind === "edit" && <AccountModal initial={modal.account} onClose={() => setModal(null)} />}
      {modal?.kind === "reconcile" && modal.account && <ReconcileModal account={modal.account} onClose={() => setModal(null)} />}
      {modal?.kind === "history" && modal.account && (
        <Modal title={`Extrato · ${modal.account.name}`} onClose={() => setModal(null)} width={1100}>
          <TransactionsTable initialFilter={{ accountId: modal.account.id }} />
        </Modal>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------- cartões

const INVOICE_LABEL: Record<InvoiceStatus, { text: string; tone: "muted" | "up" | "down" | "warn" }> = {
  open: { text: "aberta", tone: "muted" },
  closed: { text: "fechada", tone: "warn" },
  paid: { text: "paga", tone: "up" },
  partial: { text: "paga em parte", tone: "warn" },
  overdue: { text: "vencida", tone: "down" },
};

function CardModal({ onClose, initial, cards, accounts }: { onClose: () => void; initial?: CreditCard; cards: CreditCard[]; accounts: BankAccount[] }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [institution, setInstitution] = useState(initial?.institution ?? "");
  const [limit, setLimit] = useState(toField(initial?.limitAmount ?? ""));
  const [closingDay, setClosingDay] = useState(String(initial?.closingDay ?? 25));
  const [dueDay, setDueDay] = useState(String(initial?.dueDay ?? 5));
  const [payAccountId, setPayAccountId] = useState(initial?.payAccountId ?? accounts[0]?.id ?? "");
  const [parentId, setParentId] = useState(initial?.parentId ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useFinanceMutation((body: Parameters<typeof createCard>[0]) => (initial ? updateCard(initial.id, body) : createCard(body)));

  return (
    <Modal title={initial ? "Editar cartão" : "Novo cartão"} onClose={onClose}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const l = fromField(limit || "0");
          if (l === null) return setError("Limite inválido.");
          save.mutate(
            {
              name: name.trim(),
              institution: institution.trim() || null,
              limitAmount: l,
              closingDay: Number(closingDay),
              dueDay: Number(dueDay),
              payAccountId: payAccountId || null,
              parentId: parentId || null,
            },
            { onSuccess: onClose },
          );
        }}
      >
        <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus placeholder="Nubank" />
        <TextInput label="Instituição" value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={80} />
        <Select label="Cartão principal" value={parentId} onChange={setParentId} hint="Adicional compartilha o limite do principal.">
          <option value="">Este é o principal</option>
          {cards
            .filter((c) => !c.parentId && c.id !== initial?.id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                Adicional de {c.name}
              </option>
            ))}
        </Select>
        <MoneyInput label="Limite total" value={limit} onChange={setLimit} />
        <Select label="Dia do fechamento" value={closingDay} onChange={setClosingDay} hint="Compras a partir deste dia vão para a fatura seguinte.">
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select label="Dia do vencimento" value={dueDay} onChange={setDueDay}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select label="Conta que paga a fatura" value={payAccountId} onChange={setPayAccountId} className="sm:col-span-2" hint="A previsão de saldo desconta a fatura desta conta no vencimento.">
          <option value="">Nenhuma</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <div className="sm:col-span-2">
          <FormError error={error ?? save.error} />
        </div>
        <button type="submit" className={cn(PRIMARY, "justify-self-end sm:col-span-2")} disabled={save.isPending}>
          Salvar
        </button>
      </form>
    </Modal>
  );
}

function PayInvoiceModal({ card, invoice, accounts, onClose }: { card: CreditCard; invoice: Invoice; accounts: BankAccount[]; onClose: () => void }) {
  const [amount, setAmount] = useState(toField(invoice.remaining));
  const [accountId, setAccountId] = useState(card.payAccountId ?? accounts[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [error, setError] = useState<string | null>(null);
  const pay = useFinanceMutation((body: { month: string; amount: string; accountId: string; date: string }) => payInvoice(card.id, body));
  return (
    <Modal title={`Pagar fatura de ${monthLabel(invoice.month)}`} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const value = fromField(amount);
          if (!value || !/[1-9]/.test(value)) return setError("Informe o valor pago.");
          if (!accountId) return setError("Escolha a conta.");
          pay.mutate({ month: invoice.month, amount: value, accountId, date }, { onSuccess: onClose });
        }}
      >
        <p className="text-13 text-text-muted">
          Total <Money value={invoice.total} /> · já pago <Money value={invoice.paid} /> · vence {brDate(invoice.dueDate)}. O pagamento sai da conta e baixa a
          fatura; não entra de novo nas despesas, porque as compras já entraram.
        </p>
        <MoneyInput label="Valor pago" value={amount} onChange={setAmount} hint="Menos que o restante é pagamento parcial." />
        <Select label="Conta" value={accountId} onChange={setAccountId}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <TextInput label="Data do pagamento" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <FormError error={error ?? pay.error} />
        <button type="submit" className={cn(PRIMARY, "self-end")} disabled={pay.isPending}>
          Registrar pagamento
        </button>
      </form>
    </Modal>
  );
}

export function CardsCard() {
  const query = useCards();
  const accounts = useAccounts();
  const live = (accounts.data ?? []).filter((a) => !a.archivedAt);
  const [modal, setModal] = useState<
    { kind: "new" } | { kind: "edit"; card: CreditCard } | { kind: "pay"; card: CreditCard; invoice: Invoice } | { kind: "items"; card: CreditCard; invoice: Invoice } | null
  >(null);
  const [open, setOpen] = useState<Record<string, string>>({});
  const archive = useFinanceMutation(({ id, archived }: { id: string; archived: boolean }) => updateCard(id, { archived }));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-16 font-medium">Cartões de crédito</h2>
        <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "new" })}>
          <Plus size={14} aria-hidden />
          Novo cartão
        </button>
      </div>
      {query.isPending ? (
        <Skeleton className="h-48 rounded-[20px]" />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={CardIcon} title="Nenhum cartão" description="Com o fechamento e o vencimento, cada compra e parcela cai na fatura certa." />
      ) : (
        <ul className="flex flex-col gap-4">
          {query.data.map((card) => {
            const selected = open[card.id] ?? card.currentMonth;
            const invoice = card.invoices.find((i) => i.month === selected);
            const usedPct = percentOf(card.used, card.limit);
            return (
              <li key={card.id} className={cn("bg-surface-sunken flex flex-col gap-4 rounded-[20px] p-4", card.archivedAt && "opacity-60")}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-14 font-medium">
                      {card.name} {card.parentName && <span className="text-text-muted font-normal">· adicional de {card.parentName}</span>}
                    </h3>
                    <p className="text-12 text-text-muted">
                      Fecha dia {card.closingDay} · vence dia {card.dueDay}
                      {card.payAccountName ? ` · paga por ${card.payAccountName}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" className={GHOST} onClick={() => setModal({ kind: "edit", card })} aria-label={`Editar ${card.name}`}>
                      <Pencil size={14} aria-hidden />
                    </button>
                    <button type="button" className={GHOST} onClick={() => archive.mutate({ id: card.id, archived: !card.archivedAt })} aria-label={card.archivedAt ? "Reativar" : "Arquivar"}>
                      {card.archivedAt ? <ArchiveRestore size={14} aria-hidden /> : <Archive size={14} aria-hidden />}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-13 mb-1.5 flex flex-wrap justify-between gap-2">
                    <span className="text-text-muted">
                      Utilizado <Money value={card.used} className="text-text" /> de <Money value={card.limit} />
                    </span>
                    <span className="text-text-muted">
                      Disponível <Money value={card.available} tone className="text-text font-medium" />
                    </span>
                  </div>
                  <Bar percent={usedPct} tone={usedPct > 90 ? "down" : usedPct > 70 ? "warn" : "up"} />
                  <p className="text-12 text-text-muted mt-1">{Math.round(usedPct)}% do limite, com as parcelas futuras.</p>
                </div>
                {card.invoices.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                      {card.invoices.map((inv) => (
                        <button
                          key={inv.month}
                          type="button"
                          onClick={() => setOpen((s) => ({ ...s, [card.id]: inv.month }))}
                          aria-pressed={inv.month === selected}
                          className={cn(
                            "text-12 border-border flex shrink-0 flex-col items-start rounded-[14px] border px-3 py-1.5 text-left",
                            inv.month === selected ? "bg-surface border-focus" : "hover:border-focus",
                          )}
                        >
                          <span className="font-medium first-letter:uppercase">{monthShort(inv.month)}/{inv.month.slice(2, 4)}</span>
                          <span className="tabular-nums" data-sensitive>
                            {formatCurrency(inv.total)}
                          </span>
                        </button>
                      ))}
                    </div>
                    {invoice && (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-13">
                          <p>
                            Fatura de {monthLabel(invoice.month)} <Badge tone={INVOICE_LABEL[invoice.status].tone}>{INVOICE_LABEL[invoice.status].text}</Badge>
                          </p>
                          <p className="text-text-muted">
                            Fecha {brDate(invoice.closingDate)} · vence {brDate(invoice.dueDate)} · {invoice.items} lançamento{invoice.items === 1 ? "" : "s"}
                            {/[1-9]/.test(invoice.paid) && (
                              <>
                                {" "}
                                · pago <Money value={invoice.paid} />
                              </>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-18 font-semibold">
                            <Money value={invoice.remaining} />
                          </span>
                          <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "items", card, invoice })}>
                            Ver compras
                          </button>
                          {invoice.status !== "paid" && invoice.status !== "open" && (
                            <button type="button" className={SECONDARY} onClick={() => setModal({ kind: "pay", card, invoice })}>
                              Pagar
                            </button>
                          )}
                          {invoice.status === "open" && /[1-9]/.test(invoice.remaining) && (
                            <button type="button" className={GHOST} onClick={() => setModal({ kind: "pay", card, invoice })}>
                              Antecipar
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {modal?.kind === "new" && <CardModal onClose={() => setModal(null)} cards={query.data ?? []} accounts={live} />}
      {modal?.kind === "edit" && <CardModal initial={modal.card} onClose={() => setModal(null)} cards={query.data ?? []} accounts={live} />}
      {modal?.kind === "pay" && <PayInvoiceModal card={modal.card} invoice={modal.invoice} accounts={live} onClose={() => setModal(null)} />}
      {modal?.kind === "items" && (
        <Modal title={`${modal.card.name} · fatura de ${monthLabel(modal.invoice.month)}`} onClose={() => setModal(null)} width={1100}>
          <TransactionsTable initialFilter={{ cardId: modal.card.id, invoiceMonth: modal.invoice.month }} />
        </Modal>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- categorias

function CategoryModal({ onClose, initial, categories }: { onClose: () => void; initial?: Category; categories: Category[] }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<"income" | "expense">(initial?.kind ?? "expense");
  const [parentId, setParentId] = useState(initial?.parentId ?? "");
  const [essential, setEssential] = useState(initial?.essential ?? false);
  const [fixed, setFixed] = useState(initial?.fixed ?? false);
  const [passive, setPassive] = useState(initial?.passive ?? false);
  const [color, setColor] = useState(initial?.color ?? 0);
  const save = useFinanceMutation((body: Parameters<typeof createCategory>[0]) => (initial ? updateCategory(initial.id, body) : createCategory(body)));
  const archive = useFinanceMutation(() => updateCategory(initial!.id, { archived: !initial!.archivedAt }));
  return (
    <Modal title={initial ? "Editar categoria" : "Nova categoria"} onClose={onClose}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ name: name.trim(), kind, parentId: parentId || null, essential, fixed, passive, color }, { onSuccess: onClose });
        }}
      >
        <TextInput label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} autoFocus />
        <Select label="Tipo" value={kind} onChange={(v) => setKind(v as "income" | "expense")} disabled={Boolean(initial)}>
          <option value="expense">Despesa</option>
          <option value="income">Receita</option>
        </Select>
        <Select label="Subcategoria de" value={parentId} onChange={setParentId} className="sm:col-span-2">
          <option value="">Nenhuma (categoria principal)</option>
          {categories
            .filter((c) => !c.parentId && c.kind === kind && c.id !== initial?.id && !c.archivedAt)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
        <div className="flex flex-col gap-3 sm:col-span-2">
          {kind === "expense" ? (
            <>
              <Check label="Essencial" description="Custo de vida: entra no cálculo da reserva de emergência." checked={essential} onChange={setEssential} />
              <Check label="Fixa" description="Mesmo valor todo mês (aluguel, mensalidade)." checked={fixed} onChange={setFixed} />
            </>
          ) : (
            <Check label="Renda passiva" description="Juros, dividendos, aluguéis recebidos." checked={passive} onChange={setPassive} />
          )}
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="text-13 text-text-muted mb-2">Cor</legend>
          <div className="flex gap-2">
            {Array.from({ length: 8 }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Cor ${i + 1}`}
                aria-pressed={color === i}
                onClick={() => setColor(i)}
                className={cn("grid size-8 place-items-center rounded-full border", color === i ? "border-text" : "border-transparent")}
              >
                <Swatch color={i} className="size-5" />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="sm:col-span-2">
          <FormError error={save.error ?? archive.error} />
        </div>
        <div className="flex items-center justify-between sm:col-span-2">
          {initial ? (
            <button type="button" className={SECONDARY} onClick={() => archive.mutate(undefined, { onSuccess: onClose })}>
              {initial.archivedAt ? "Reativar" : "Arquivar"}
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className={PRIMARY} disabled={save.isPending}>
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CategoriesCard() {
  const query = useCategories();
  const rules = useRules();
  const [modal, setModal] = useState<{ category?: Category } | null>(null);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [pattern, setPattern] = useState("");
  const [ruleCategory, setRuleCategory] = useState("");
  const addRule = useFinanceMutation(createRule);
  const removeRule = useFinanceMutation(deleteRule);
  const categories = query.data ?? [];
  const roots = categories.filter((c) => !c.parentId && c.kind === kind);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-16 font-medium">Categorias</h2>
        <div className="flex gap-2">
          <button type="button" className={cn(SECONDARY, kind === "expense" && "border-focus")} onClick={() => setKind("expense")}>
            Despesas
          </button>
          <button type="button" className={cn(SECONDARY, kind === "income" && "border-focus")} onClick={() => setKind("income")}>
            Receitas
          </button>
          <button type="button" className={SECONDARY} onClick={() => setModal({})}>
            <Plus size={14} aria-hidden />
            Nova
          </button>
        </div>
      </div>
      {query.isPending ? (
        <Skeleton className="h-40 rounded-[20px]" />
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {roots.map((root) => (
            <li key={root.id} className={cn(root.archivedAt && "opacity-50")}>
              <button type="button" className="text-14 hover:text-text flex items-center gap-2 font-medium" onClick={() => setModal({ category: root })}>
                <Swatch color={root.color} />
                {root.name}
                {root.essential && <Badge>essencial</Badge>}
                {root.fixed && <Badge>fixa</Badge>}
                {root.passive && <Badge>passiva</Badge>}
              </button>
              <div className="mt-1 flex flex-wrap gap-1.5 ps-4.5">
                {categories
                  .filter((c) => c.parentId === root.id)
                  .map((child) => (
                    <button key={child.id} type="button" onClick={() => setModal({ category: child })} className={cn("text-12 text-text-muted hover:text-text", child.archivedAt && "line-through")}>
                      {child.name}
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-border border-t pt-4">
        <h3 className="text-14 flex items-center gap-2 font-medium">
          <Tags size={16} aria-hidden /> Regras de categorização
        </h3>
        <p className="text-12 text-text-muted mt-1">Descrição contendo o texto recebe a categoria — na importação e, ao criar, nos lançamentos ainda sem categoria.</p>
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pattern.trim() || !ruleCategory) return;
            addRule.mutate({ pattern: pattern.trim(), categoryId: ruleCategory, apply: true }, { onSuccess: () => setPattern("") });
          }}
        >
          <TextInput label="Contém" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="ifood" className="min-w-[160px] flex-1" />
          <Select label="Categoria" value={ruleCategory} onChange={setRuleCategory} className="min-w-[200px] flex-1">
            <option value="">Escolha</option>
            {categories
              .filter((c) => !c.archivedAt)
              .map((c) => {
                const parent = categories.find((p) => p.id === c.parentId);
                return (
                  <option key={c.id} value={c.id}>
                    {parent ? `${parent.name} › ${c.name}` : c.name}
                  </option>
                );
              })}
          </Select>
          <button type="submit" className={cn(PRIMARY, "h-11")} disabled={addRule.isPending}>
            Criar regra
          </button>
        </form>
        {addRule.data && <p className="text-12 text-up mt-2">Regra criada · {addRule.data.applied} lançamento(s) categorizado(s).</p>}
        <FormError error={addRule.error} />
        {(rules.data ?? []).length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {rules.data!.map((rule) => (
              <li key={rule.id} className="text-12 border-border flex items-center gap-2 rounded-full border py-1 ps-3 pe-1">
                “{rule.pattern}” → <Swatch color={rule.color} /> {rule.categoryName}
                <button type="button" onClick={() => removeRule.mutate(rule.id)} aria-label={`Remover regra ${rule.pattern}`} className="text-text-muted hover:text-down grid size-6 place-items-center rounded-full">
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {modal && <CategoryModal initial={modal.category} categories={categories} onClose={() => setModal(null)} />}
    </Card>
  );
}

/**
 * Open Finance: a conexão exige uma instituição participante autorizada pelo
 * Banco Central (ou um parceiro que seja uma). Enquanto não há, o card diz
 * isso — e aponta o caminho que funciona hoje: OFX e lançamento manual.
 */
export function OpenFinanceCard() {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Link2 size={18} aria-hidden />
        <h2 className="text-16 font-medium">Open Finance</h2>
        <Badge>em breve</Badge>
      </div>
      <p className="text-13 text-text-muted">
        A conexão direta com bancos pelo Open Finance Brasil depende de uma instituição participante autorizada pelo Banco Central, que receba os
        dados com o seu consentimento. A Hynor nunca vai pedir nem guardar sua senha do banco: a autorização acontece no ambiente do próprio banco,
        só para leitura, com prazo e finalidade, e pode ser revogada a qualquer momento.
      </p>
      <p className="text-13 text-text-muted">
        Por enquanto: importe o extrato OFX ou CSV em Lançamentos (reimportar não duplica) e concilie o saldo com o do banco aqui em Contas.
      </p>
    </Card>
  );
}
