"use client";

import { CalendarClock, Check, CheckCircle2, FileUp, Hand, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Badge, FIELD, GHOST, PRIMARY, SECONDARY } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useConferenciaMutation, useInvestConferencia } from "@/hooks/queries";
import {
  acceptInvestIssue,
  acceptVinculoIssue,
  confirmCredit,
  decideInvestIssue,
  importStatement,
  previewStatement,
  saveTolerance,
  undoInvestLink,
  undoStatement,
  unconfirmCredit,
} from "@/lib/api/resources";
import { cn } from "@/lib/cn";
import { byPriority, monthSentence } from "@/lib/conferencia";
import { formatCurrency, formatSignedCurrency, formatSignedPercent } from "@/lib/format";
import type { CreditStatus, PortfolioVariation, StatementPreview } from "@/types/domain";
import type { ConferenceIssue } from "@/types/finance";

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1]!;
const nonZero = (value: string) => /[1-9]/.test(value);
const negate = (value: string) => (value.startsWith("-") ? value.slice(1) : `-${value}`);

function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** O selo de um provento: o que o prova, ou o que falta para provar. */
export function CreditChip({ status, total }: { status: CreditStatus | undefined; total: string }) {
  if (!status || status.status === "announced") {
    return (
      <span className="text-12 text-text-muted bg-surface-sunken inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium">
        <CalendarClock size={12} aria-hidden /> A receber
      </span>
    );
  }
  if (status.status === "no-date") return <Badge>Sem data de pagamento</Badge>;
  if (status.status === "confirmed") {
    const diff = nonZero(status.difference);
    return (
      <span className="text-12 text-up bg-up/10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium" title={status.note ?? undefined}>
        {status.source === "statement" ? <Check size={12} strokeWidth={2.5} aria-hidden /> : <Hand size={12} aria-hidden />}
        {status.source === "statement" ? "Conferido no extrato" : "Confirmado à mão"}
        {diff && <span className="text-text-muted">· {formatSignedCurrency(status.difference)}</span>}
      </span>
    );
  }
  if (status.status === "difference") {
    const delta = (Number(status.amount) - Number(total)).toFixed(2);
    return (
      <span className="text-12 text-warn inline-flex items-center gap-1 font-medium">
        <TriangleAlert size={12} aria-hidden /> Crédito de {formatCurrency(status.amount)} ({formatSignedCurrency(delta)} a esclarecer)
      </span>
    );
  }
  if (status.status === "missing") {
    return (
      <span className="text-12 text-down inline-flex items-center gap-1 font-medium">
        <TriangleAlert size={12} aria-hidden /> Não apareceu no extrato
      </span>
    );
  }
  return (
    <span className="text-12 text-text-muted inline-flex items-center gap-1 font-medium">
      <CalendarClock size={12} aria-hidden /> Data passou · aguarda extrato
    </span>
  );
}

/** Confirmar à mão, com o valor que chegou. Fica marcado como manual, não como extrato. */
export function ManualConfirm({ eventId, total, payDate, status }: { eventId: string; total: string; payDate: string | null; status: CreditStatus | undefined }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(total);
  const [date, setDate] = useState(payDate ?? "");
  const [note, setNote] = useState("");
  const confirm = useConferenciaMutation(confirmCredit);
  const undo = useConferenciaMutation(unconfirmCredit);

  if (status?.status === "confirmed" && status.source === "manual") {
    return (
      <button type="button" className={GHOST} disabled={undo.isPending} onClick={() => undo.mutate(eventId)}>
        Desfazer confirmação
      </button>
    );
  }
  if (!status || !["missing", "awaiting-statement", "difference"].includes(status.status)) return null;
  if (!open) {
    return (
      <button type="button" className={GHOST} onClick={() => setOpen(true)}>
        Confirmar à mão
      </button>
    );
  }
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        confirm.mutate({ eventId, amount: amount.replace(",", "."), date, note: note || null }, { onSuccess: () => setOpen(false) });
      }}
    >
      <label className="text-12 text-text-muted flex flex-col gap-1">
        Valor recebido
        <input className={cn(FIELD, "h-9 w-28 tabular-nums")} value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="text-12 text-text-muted flex flex-col gap-1">
        Data
        <input className={cn(FIELD, "h-9 w-40 tabular-nums")} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      <label className="text-12 text-text-muted flex flex-col gap-1">
        Onde viu
        <input className={cn(FIELD, "h-9 w-44")} value={note} placeholder="app da corretora" maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" className={SECONDARY} disabled={confirm.isPending}>
        Confirmar
      </button>
      <button type="button" className={GHOST} onClick={() => setOpen(false)}>
        Cancelar
      </button>
      {confirm.isError && <p className="text-12 text-down basis-full">{confirm.error.message}</p>}
    </form>
  );
}

const SEVERITY: Record<ConferenceIssue["severity"], { label: string; tone: "down" | "warn" | "muted" }> = {
  blocking: { label: "Importante", tone: "down" },
  warning: { label: "Atenção", tone: "warn" },
  info: { label: "Para revisar", tone: "muted" },
};

export function IssueItem({ issue }: { issue: ConferenceIssue }) {
  const decide = useConferenciaMutation(({ action }: { action: "resolve" | "dismiss" | "defer" }) =>
    decideInvestIssue(issue.id, action, action === "defer" ? { until: inDays(7) } : {}),
  );
  // As pendências do vínculo (aporte banco → corretora) aceitam pela rota do vínculo.
  const accept = useConferenciaMutation<string | undefined, unknown>((lineId) =>
    issue.key.startsWith("vinculo:") ? acceptVinculoIssue(issue.id, lineId) : acceptInvestIssue(issue.id, lineId),
  );
  const busy = decide.isPending || accept.isPending;
  const candidates = issue.evidence.candidates ?? [];
  const severity = SEVERITY[issue.severity];
  return (
    <li className="border-border flex flex-col gap-2 rounded-[16px] border px-4 py-3">
      <span className="flex items-start gap-2">
        <Badge tone={severity.tone}>{severity.label}</Badge>
        <span className="text-14 font-medium">{issue.title}</span>
      </span>
      <span className="text-13 text-text-muted" data-sensitive>
        {issue.detail}
      </span>
      {issue.proposal?.action === "choose-between-similar" && candidates.length > 1 && (
        <ul className="flex flex-col gap-1">
          {candidates.map((c) => (
            <li key={c.id} className="text-13 flex items-center justify-between gap-2">
              <span className="truncate">
                <span className="text-text-muted tabular-nums">{dm(c.date)}</span> {c.description} <span className="tabular-nums">{formatCurrency(c.amount)}</span>
              </span>
              <button type="button" className={SECONDARY} disabled={busy} onClick={() => accept.mutate(c.id)}>
                É este
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="flex flex-wrap gap-2">
        {issue.proposal?.action === "choose-between-similar" && candidates.length === 1 && (
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => accept.mutate(undefined)}>
            {issue.kind === "difference" ? "É este crédito, com a diferença" : "É este crédito"}
          </button>
        )}
        {issue.kind === "statement-behind" && (
          <Link href="/investimentos/proventos#extrato" className={SECONDARY}>
            <FileUp size={14} aria-hidden /> Enviar extrato
          </Link>
        )}
        {issue.kind === "target-deviation" && (
          <Link href="/investimentos/carteira/distribuicao" className={SECONDARY}>
            Ver composição
          </Link>
        )}
        <button type="button" className={GHOST} disabled={busy} onClick={() => decide.mutate({ action: "defer" })}>
          Lembrar em 7 dias
        </button>
        <button type="button" className={GHOST} disabled={busy} onClick={() => decide.mutate({ action: "dismiss" })}>
          {issue.kind === "target-deviation" ? "Manter a carteira assim" : "Ignorar"}
        </button>
      </span>
    </li>
  );
}

/**
 * Proventos do mês no Início e na página de proventos: a frase da p. 19, a
 * data do extrato e até três pendências.
 */
export function InvestConferenceCard({ className, limit = 3 }: { className?: string; limit?: number }) {
  const query = useInvestConferencia();
  return (
    <Widget title="Conferência" query={query} className={className} skeleton={<Skeleton className="h-40 rounded-[16px]" />} action={limit > 0 ? <WidgetLink href="/investimentos/proventos">Proventos</WidgetLink> : undefined}>
      {(data) => {
        const open = byPriority(data.issues);
        const last = data.statements.map((s) => s.periodEnd).sort().at(-1);
        return (
          <div className="flex flex-col gap-3">
            <p className="text-14" data-sensitive>
              {monthSentence(data.month, data.statements.length > 0)}
            </p>
            <p className="text-12 text-text-muted flex items-center gap-1.5">
              <ShieldCheck size={14} aria-hidden />
              {last ? `Extrato da corretora conferido até ${dm(last)}.` : "Nenhum extrato da corretora ainda: os proventos ficam como previstos."}
            </p>
            {open.length === 0 ? (
              <p className="text-13 text-text-muted flex items-center gap-1.5">
                <CheckCircle2 size={14} aria-hidden /> Nada para conferir.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {open.slice(0, limit).map((issue) => (
                  <IssueItem key={issue.id} issue={issue} />
                ))}
              </ul>
            )}
            {open.length > limit && (
              <p className="text-12 text-text-muted">
                {limit === 0
                  ? `${open.length} ${open.length === 1 ? "pendência" : "pendências"} logo abaixo, em Pendências e vínculos.`
                  : `Mais ${open.length - limit} na página de proventos.`}
              </p>
            )}
          </div>
        );
      }}
    </Widget>
  );
}

/** Todas as pendências de Investimentos e os vínculos com desfazer. */
export function InvestIssuesCard({ className }: { className?: string }) {
  const query = useInvestConferencia();
  const undo = useConferenciaMutation(undoInvestLink);
  return (
    <Widget title="Pendências e vínculos" query={query} className={className} skeleton={<Skeleton className="h-40 rounded-[16px]" />}>
      {(data) => {
        const open = byPriority(data.issues);
        return (
          <div className="flex flex-col gap-4">
            {open.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Nada para conferir" description="Quando um crédito não bater com o previsto, ele aparece aqui com as duas evidências." />
            ) : (
              <ul className="flex flex-col gap-2">
                {open.map((issue) => (
                  <IssueItem key={issue.id} issue={issue} />
                ))}
              </ul>
            )}
            {data.links.length > 0 && (
              <div className="border-border flex flex-col gap-2 border-t pt-3">
                <h3 className="text-13 font-medium">Créditos vinculados</h3>
                {data.links.map((link) => (
                  <p key={link.id} className="text-13 flex items-center justify-between gap-3">
                    <span data-sensitive>
                      {link.title} <span className="text-text-muted">· {link.origin === "automatic" ? "feito pela Hynor" : "feito por você"}</span>
                    </span>
                    <button type="button" className={GHOST} disabled={undo.isPending} onClick={() => undo.mutate(link.id)}>
                      Desfazer
                    </button>
                  </p>
                ))}
              </div>
            )}
          </div>
        );
      }}
    </Widget>
  );
}

const KIND_LABEL: Record<StatementPreview["rows"][number]["kind"], string> = {
  deposit: "Aporte",
  withdrawal: "Retirada",
  trade: "Compra ou venda",
  cost: "Custo",
  income: "Provento",
  other: "Outro",
};

async function readFile(file: File): Promise<{ encoding: "text" | "base64"; content: string }> {
  // Planilha é binária; OFX costuma vir em latin1. Os dois vão em base64 e o servidor decodifica.
  if (/\.(xlsx|ofx)$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return { encoding: "base64", content: btoa(binary) };
  }
  return { encoding: "text", content: await file.text() };
}

/**
 * Extrato da conta da corretora: a prova dos proventos e do dinheiro que
 * entrou de fora. Prévia antes de gravar; desfazer tira o arquivo inteiro.
 */
export function StatementCard({ className }: { className?: string }) {
  const query = useInvestConferencia();
  const [broker, setBroker] = useState("");
  const [file, setFile] = useState<{ name: string; encoding: "text" | "base64"; content: string } | null>(null);
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const previewing = useConferenciaMutation(previewStatement);
  const saving = useConferenciaMutation(importStatement);
  const undo = useConferenciaMutation(undoStatement);
  const [message, setMessage] = useState<string | null>(null);

  const body = () => ({ broker: broker.trim(), fileName: file!.name, encoding: file!.encoding, content: file!.content });

  return (
    <Card className={cn("flex scroll-mt-24 flex-col gap-4", className)}>
      <span id="extrato" aria-hidden className="sr-only" />
      <div>
        <h2 className="text-16 font-medium">Extrato da corretora</h2>
        <p className="text-13 text-text-muted mt-1 max-w-[62ch]">
          OFX, CSV ou .xlsx da conta em que você recebe os proventos. A Hynor usa o extrato para provar cada crédito e para separar o dinheiro que entrou de fora das compras de ativos.
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!file || !broker.trim()) return;
          setMessage(null);
          previewing.mutate(body(), { onSuccess: setPreview });
        }}
      >
        <label className="text-12 text-text-muted flex flex-col gap-1">
          Corretora
          <input className={cn(FIELD, "h-10 w-44")} value={broker} maxLength={60} placeholder="XP, Rico, Nubank…" onChange={(e) => setBroker(e.target.value)} required />
        </label>
        <label className="text-12 text-text-muted flex flex-col gap-1">
          Arquivo
          <input
            ref={input}
            type="file"
            accept=".ofx,.csv,.xlsx,.txt"
            className="text-13 file:border-border file:bg-surface-sunken file:text-13 file:me-3 file:h-10 file:rounded-full file:border file:px-4"
            onChange={async (e) => {
              const chosen = e.target.files?.[0];
              setPreview(null);
              setFile(chosen ? { name: chosen.name, ...(await readFile(chosen)) } : null);
            }}
          />
        </label>
        <button type="submit" className={SECONDARY} disabled={!file || !broker.trim() || previewing.isPending}>
          <FileUp size={14} aria-hidden /> Ver prévia
        </button>
      </form>
      {previewing.isError && <p className="text-13 text-down">{previewing.error.message}</p>}

      {preview && (
        <div className="flex flex-col gap-2">
          <p className="text-13">
            {preview.rows.length} {preview.rows.length === 1 ? "linha" : "linhas"} de {dm(preview.period.start)} a {dm(preview.period.end)}
            {preview.rows.some((r) => r.duplicate) && <span className="text-text-muted"> · {preview.rows.filter((r) => r.duplicate).length} já importadas antes</span>}
          </p>
          <ul className="border-border max-h-64 overflow-auto rounded-[16px] border">
            {preview.rows.map((row) => (
              <li key={row.externalId} className={cn("text-13 border-border flex items-center justify-between gap-3 border-b px-3 py-2 last:border-b-0", row.duplicate && "opacity-50")}>
                <span className="min-w-0 truncate">
                  <span className="text-text-muted tabular-nums">{dm(row.date)}</span> {row.description}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge tone={row.kind === "deposit" || row.kind === "income" ? "up" : "muted"}>{KIND_LABEL[row.kind]}</Badge>
                  <span className="tabular-nums" data-sensitive>
                    {formatSignedCurrency(row.amount)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <span className="flex gap-2">
            <button
              type="button"
              className={PRIMARY}
              disabled={saving.isPending}
              onClick={() =>
                saving.mutate(body(), {
                  onSuccess: (result) => {
                    setPreview(null);
                    setFile(null);
                    if (input.current) input.current.value = "";
                    setMessage(result.repeated && result.created === 0 ? "Este extrato já tinha sido importado: nada mudou." : `${result.created} ${result.created === 1 ? "linha importada" : "linhas importadas"}.`);
                  },
                })
              }
            >
              Importar extrato
            </button>
            <button type="button" className={GHOST} onClick={() => setPreview(null)}>
              Cancelar
            </button>
          </span>
          {saving.isError && <p className="text-13 text-down">{saving.error.message}</p>}
        </div>
      )}
      {message && <p className="text-13 text-text-muted" role="status">{message}</p>}

      {query.data && query.data.statements.length > 0 && (
        <ul className="border-border flex flex-col gap-1 border-t pt-3">
          {query.data.statements.map((s) => (
            <li key={s.id} className="text-13 flex items-center justify-between gap-3">
              <span>
                {s.broker} · <span className="tabular-nums">{dm(s.periodStart)} a {dm(s.periodEnd)}</span>
                <span className="text-text-muted">
                  {" "}
                  · {s.lineCount} linhas · {s.filename}
                </span>
              </span>
              <button type="button" className={GHOST} disabled={undo.isPending} onClick={() => undo.mutate(s.id)} aria-label={`Desfazer o extrato ${s.filename}`}>
                <Trash2 size={14} aria-hidden /> Desfazer
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Por que a carteira mudou no mês: dinheiro novo, proventos e mercado, separados. */
export function VariationCard({ className }: { className?: string }) {
  const query = useInvestConferencia();
  return (
    <Widget title="Por que a carteira mudou" query={query} className={className} skeleton={<Skeleton className="h-40 rounded-[16px]" />}>
      {(data) =>
        data.variation.length === 0 ? (
          <p className="text-13 text-text-muted">Sem lançamentos no período.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {data.variation.map((v) => (
              <VariationBlock key={v.month} v={v} />
            ))}
          </div>
        )
      }
    </Widget>
  );
}

function VariationBlock({ v }: { v: PortfolioVariation }) {
  const name = monthName(v.month);
  const rows: [string, string, string?][] = [
    ["Valor no início", v.start],
    [v.newMoneySource === "statement" ? "Dinheiro novo (extrato)" : "Dinheiro novo (estimado pelas compras)", v.newMoney, "signed"],
    ...(nonZero(v.toCash)
      ? ([[v.toCash.startsWith("-") ? "Saiu do caixa da corretora para compras" : "Ficou em caixa na corretora", negate(v.toCash), "signed"]] as [string, string, string][])
      : []),
    ["Variação de mercado", v.market, "signed"],
    ["Valor no fim", v.end],
  ];
  return (
    <section>
      <h3 className="text-14 mb-2 font-medium">
        {name[0]!.toUpperCase()}
        {name.slice(1)}
        <span className="text-12 text-text-muted ms-2 font-normal tabular-nums">
          {dm(v.from)} a {dm(v.to)}
        </span>
      </h3>
      <dl className="text-13 flex flex-col gap-1.5">
        {rows.map(([label, value, signed]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-text-muted">{label}</dt>
            <dd className="tabular-nums" data-sensitive>
              {signed ? formatSignedCurrency(value) : formatCurrency(value)}
            </dd>
          </div>
        ))}
        <div className="border-border flex justify-between gap-3 border-t pt-1.5">
          <dt>Resultado em reais (mercado + proventos de {formatCurrency(v.proventos)})</dt>
          <dd className="font-medium tabular-nums" data-sensitive>
            {formatSignedCurrency(v.result)}
          </dd>
        </div>
        {v.twr !== null && (
          <div className="flex justify-between gap-3">
            <dt className="text-text-muted">Rentabilidade no mês, sem o efeito do dinheiro novo</dt>
            <dd className="tabular-nums">{formatSignedPercent(v.twr * 100)}</dd>
          </div>
        )}
      </dl>
      <p className="text-12 text-text-muted mt-2">
        {nonZero(v.bought) && v.newMoneySource === "statement" && `Compras de ${formatCurrency(v.bought)} trocaram caixa por ativo: não são dinheiro novo. `}
        {v.newMoneySource === "trades" && "Sem extrato da corretora cobrindo o mês, o dinheiro novo é estimado pelas compras e vendas. "}
        {v.partial && "Há ativos sem cotação, avaliados pelo último preço negociado: a variação de mercado é parcial."}
      </p>
    </section>
  );
}

/**
 * Desvio contra a meta que a pessoa gravou (I02), em pontos percentuais, com
 * a tolerância dela. Sem meta gravada: só a composição. Cotações velhas:
 * suspende o aviso e diz a data.
 */
export function TargetDriftPanel() {
  const query = useInvestConferencia();
  const save = useConferenciaMutation(saveTolerance);
  const drift = query.data?.targets;
  if (!drift) return null;
  const pp = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${String(Math.abs(n)).replace(".", ",")} p.p.`;
  return (
    <div className="border-border mt-6 flex flex-col gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-14 font-medium">Desvio da sua meta</h3>
        <label className="text-13 text-text-muted flex items-center gap-2">
          Tolerância
          <select
            className="text-13 border-border bg-surface hover:border-focus h-9 rounded-full border px-3 tabular-nums"
            value={drift.tolerance}
            disabled={save.isPending}
            onChange={(event) => save.mutate(Number(event.target.value))}
          >
            {[1, 2, 3, 5, 7, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n} p.p.
              </option>
            ))}
          </select>
        </label>
      </div>
      {drift.status === "no-target" ? (
        <p className="text-13 text-text-muted">
          Você ainda não gravou uma meta: a carteira mostra só a composição. Ajuste os números acima e a meta passa a valer. Modelos vistos em Educação não viram meta sozinhos.
        </p>
      ) : (
        <>
          {drift.status === "suspended" && (
            <p className="text-13 text-warn">Cotações de {drift.asOf ? dm(drift.asOf) : "—"}: o aviso de desvio fica suspenso até as cotações atualizarem.</p>
          )}
          {drift.status === "inside" && <p className="text-13 text-up">Todas as classes estão dentro da tolerância de {drift.tolerance} p.p.</p>}
          <ul className="flex flex-col gap-1.5">
            {drift.rows
              .filter((row) => row.target !== null)
              .map((row) => (
                <li key={row.assetClass} className="text-13 flex items-center justify-between gap-3">
                  <span>
                    {row.label}{" "}
                    <span className="text-text-muted tabular-nums">
                      {String(row.share).replace(".", ",")}% · meta {row.target}%
                    </span>
                  </span>
                  <span className={cn("tabular-nums", row.outside ? "text-warn font-medium" : "text-text-muted")}>
                    {row.deviation === null ? "—" : pp(row.deviation)}
                    {row.outside && <span className="ms-1">fora da faixa</span>}
                  </span>
                </li>
              ))}
          </ul>
          <p className="text-12 text-text-muted">A Hynor mostra a diferença; manter a carteira ou revisar a meta é decisão sua.</p>
        </>
      )}
    </div>
  );
}
