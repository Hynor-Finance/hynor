"use client";

import { ArrowRight, MessageCircleQuestion, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge, FIELD, GHOST, PRIMARY, SECONDARY } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { useAskAssistant, useAuthorizationMutation, useAuthorizations, useReport, useReports } from "@/hooks/queries";
import { grantAuthorization } from "@/lib/api/resources";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { MonthlyReport } from "@/types/domain";

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const periodLabel = (period: string) => `${MONTHS[Number(period.slice(5, 7)) - 1]} de ${period.slice(0, 4)}`;

const DELIVERY: Record<string, string> = {
  queued: "na fila",
  sending: "enviando",
  sent: "enviado",
  canceled: "cancelado",
  failed: "não foi possível enviar",
};

function Figure({ figure }: { figure: MonthlyReport["figures"][number] }) {
  return (
    <div className="border-border flex flex-col gap-1 rounded-[16px] border px-4 py-3">
      <span className="text-22 font-medium tabular-nums" data-sensitive>
        {figure.unit === "brl" ? formatCurrency(figure.value) : `${figure.value.replace(".", ",")}%`}
      </span>
      <span className="text-13 text-text-muted">{figure.label}</span>
    </div>
  );
}

/** A entrega da p. 27: cabeçalho com a data de corte, escopo, pendência, números, trabalho feito e próxima ação. */
export function ReportView({ report }: { report: MonthlyReport }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-24 font-medium">{report.title}</h2>
          <span className="text-13 text-text-muted tabular-nums">
            Conferido até {dm(report.cutoff)} · versão {report.version}
          </span>
        </div>
        <Badge tone={report.status === "closed" ? "up" : "muted"}>{report.status === "closed" ? "Fechado" : "Prévia"}</Badge>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-14">{report.scope}</p>
        {report.pending && (
          <p className="text-14 text-warn">
            <TriangleAlert className="mr-1 inline size-4 align-[-3px]" aria-hidden />
            {report.pending}
          </p>
        )}
      </div>

      {report.figures.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {report.figures.map((figure) => (
            <Figure key={figure.label} figure={figure} />
          ))}
        </div>
      )}

      {report.work.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-14 font-medium">Trabalho realizado</h3>
          <dl className="flex flex-col gap-2.5">
            {report.work.map((w) => (
              <div key={w.title} className="grid grid-cols-1 gap-1 md:grid-cols-[200px_1fr] md:gap-4">
                <dt className="text-13 text-text-muted">{w.title}</dt>
                <dd className="text-14" data-sensitive>
                  {w.text}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {report.nextAction && (
        <div className="border-border flex flex-col gap-1 rounded-[16px] border px-4 py-3">
          <span className="text-13 text-text-muted">Próxima ação</span>
          <span className="text-14 font-medium">{report.nextAction.title}</span>
          <span className="text-13 text-text-muted" data-sensitive>
            {report.nextAction.detail}
          </span>
        </div>
      )}

      <p className="text-12 text-text-muted">{report.note}</p>
    </div>
  );
}

export function MonthlyReportCard() {
  const query = useReports();
  const [which, setWhich] = useState<"current" | "previous">("current");
  const [version, setVersion] = useState<string | null>(null);
  const old = useReport(version);

  if (query.isError) {
    return (
      <Card>
        <EmptyState icon={TriangleAlert} title="Não foi possível montar o relatório" description="Tente de novo em instantes." />
      </Card>
    );
  }
  if (!query.data) {
    return (
      <Card>
        <Skeleton className="h-80 w-full" />
      </Card>
    );
  }
  const data = query.data;
  const shown = version && old.data ? old.data : data[which];
  const versions = data.history.filter((h) => h.period === data[which].period);
  const delivery = data.deliveries.find((d) => d.period === data.previous.period);

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        {(["current", "previous"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={cn(which === key && !version ? SECONDARY : GHOST)}
            aria-pressed={which === key && !version}
            onClick={() => {
              setWhich(key);
              setVersion(null);
            }}
          >
            {periodLabel(data[key].period)}
          </button>
        ))}
        {versions.length > 1 && (
          <select
            className={cn(FIELD, "ml-auto w-auto")}
            aria-label="Versão do relatório"
            value={version ?? data[which].id}
            onChange={(e) => setVersion(e.target.value === data[which].id ? null : e.target.value)}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                Versão {v.version} · {dm(v.createdAt.slice(0, 10))}
              </option>
            ))}
          </select>
        )}
      </div>

      <ReportView report={shown} />

      <div className="border-border text-13 text-text-muted flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3">
        {data.email.granted ? (
          <span>
            Resumo por e-mail ligado.
            {delivery
              ? ` ${periodLabel(delivery.period).replace(/^./, (c) => c.toUpperCase())}: ${DELIVERY[delivery.status]}${delivery.sentAt ? ` em ${dm(delivery.sentAt.slice(0, 10))}` : ""}.`
              : " O resumo do mês sai a partir do dia 2 do mês seguinte."}
            {!data.email.configured && " O envio ainda não está ativo nesta instalação; o relatório fica aqui."}
          </span>
        ) : (
          <span>Resumo por e-mail desligado.</span>
        )}
        <Link href="/perfil#autorizacoes" className="hover:text-text inline-flex items-center gap-1 underline-offset-2 hover:underline">
          Autorizações <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}

/**
 * O assistente (S02): explica os números conferidos. Toda resposta passa pela
 * trava do servidor; se um valor não bate, chega a mensagem padrão.
 */
export function AssistantCard() {
  const authorizations = useAuthorizations();
  const grant = useAuthorizationMutation(() => grantAuthorization("assistant"));
  const ask = useAskAssistant();
  const [question, setQuestion] = useState("");
  const granted = authorizations.data?.find((a) => a.kind === "assistant")?.granted;
  const info = authorizations.data?.find((a) => a.kind === "assistant");

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-16 flex items-center gap-2 font-medium">
        <MessageCircleQuestion className="size-4" aria-hidden /> Pergunte sobre os seus números
      </h2>
      {!authorizations.data ? (
        <Skeleton className="h-24 w-full" />
      ) : !granted ? (
        <div className="flex flex-col gap-3">
          <p className="text-13 text-text-muted">{info?.purpose}</p>
          <p className="text-13 text-text-muted">{info?.data}</p>
          <span>
            <button type="button" className={PRIMARY} disabled={grant.isPending} onClick={() => grant.mutate(undefined)}>
              Autorizar o assistente
            </button>
          </span>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim().length >= 3) ask.mutate(question.trim());
          }}
        >
          <textarea
            className={cn(FIELD, "min-h-20 resize-y py-2")}
            maxLength={500}
            placeholder="Ex.: quanto falta para a minha meta de aporte este mês?"
            aria-label="Pergunta"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <span className="flex flex-wrap items-center gap-3">
            <button type="submit" className={SECONDARY} disabled={ask.isPending || question.trim().length < 3}>
              {ask.isPending ? "Conferindo…" : "Perguntar"}
            </button>
            <span className="text-12 text-text-muted">
              <ShieldCheck className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
              Só os totais conferidos saem da Hynor. Nenhuma recomendação de compra ou venda.
            </span>
          </span>
          {ask.isError && <p className="text-13 text-down">{ask.error instanceof Error ? ask.error.message : "Não foi possível perguntar agora."}</p>}
          {ask.data && (
            <div className="border-border flex flex-col gap-2 rounded-[16px] border px-4 py-3">
              <p className="text-14 whitespace-pre-line tabular-nums" data-sensitive>
                {ask.data.text}
              </p>
              {ask.data.source === "standard" && (
                <span className="text-12 text-text-muted">
                  {ask.data.reason === "blocked"
                    ? "A explicação gerada trazia um valor diferente do cálculo e foi descartada."
                    : ask.data.reason === "no-model"
                      ? "O texto explicativo ainda não está ativo; estes são os números conferidos."
                      : ask.data.reason === "limit"
                        ? "No Cloud, o assistente explica até 30 perguntas a cada 30 dias. Os números continuam aqui."
                        : "Estes são os números conferidos."}
                </span>
              )}
            </div>
          )}
        </form>
      )}
    </Card>
  );
}

/** Atalho no cabeçalho dos Relatórios de cada produto. */
export function MonthlyReportLink() {
  return (
    <Link href="/relatorio" className={SECONDARY}>
      Relatório do mês
    </Link>
  );
}
