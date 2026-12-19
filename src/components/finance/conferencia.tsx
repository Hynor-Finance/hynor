"use client";

import { CheckCircle2, FileUp, ShieldCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge, GHOST, Money, SECONDARY, brDate, monthLabel, shortDate } from "@/components/finance/kit";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useConferencia, useFinanceMutation, useMarginScenario } from "@/hooks/finance-queries";
import * as api from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import { byPriority, coverageLine } from "@/lib/conferencia";
import type { Closing, ConferenceIssue, Margin, MarginScenario } from "@/types/finance";

const SEVERITY: Record<ConferenceIssue["severity"], { label: string; tone: "down" | "warn" | "muted" }> = {
  blocking: { label: "Muda a margem", tone: "down" },
  warning: { label: "Atenção", tone: "warn" },
  info: { label: "Para revisar", tone: "muted" },
};

const REASON: Record<Margin["excluded"][number]["reason"], string> = {
  missing: "não apareceu no extrato",
  stale: "atrasada, extrato desatualizado",
  scenario: "fora no cenário",
};

/**
 * O cartão de margem (REV05 p. 28): quanto sobra no pior dia até o horizonte,
 * acima do mínimo protegido; o dia crítico; a data da fonte; e o que ficou de
 * fora. Os interruptores mudam só o cenário — nada é gravado.
 */
export function MarginCard({ className }: { className?: string }) {
  const query = useConferencia();
  const [exclude, setExclude] = useState<string[]>([]);
  const [include, setInclude] = useState<string[]>([]);
  const scenario: MarginScenario | null = exclude.length + include.length > 0 ? { exclude, include } : null;
  const simulated = useMarginScenario(scenario);

  return (
    <Widget title="Margem" query={query} className={className} skeleton={<MarginSkeleton />} action={<WidgetLink href="/financas/fluxo">Fluxo</WidgetLink>}>
      {(data) => {
        const shown = scenario && simulated.data?.scenario ? simulated.data.scenario : data.base;
        const toggle = (list: string[], set: (v: string[]) => void, key: string) => set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
        const upcoming = data.upcoming.filter((e) => Number(e.cents) < 0).slice(0, 5);
        return (
          <div className="flex flex-1 flex-col gap-4">
            <div>
              <p className={cn("text-34 font-semibold", shown.deficit && "text-down")}>
                <Money value={shown.deficit ? `-${shown.deficit.amount}` : shown.margin} tone={false} />
              </p>
              <p className="text-13 text-text-muted mt-1">
                {shown.deficit ? (
                  <>
                    Faltam para o mínimo protegido em <strong className="text-text font-medium">{brDate(shown.deficit.date)}</strong>.
                  </>
                ) : (
                  <>
                    livres até {brDate(shown.horizon)}. Dia crítico: <strong className="text-text font-medium">{brDate(shown.lowest.date)}</strong>, com{" "}
                    <Money value={shown.lowest.balance} tone={false} /> na conta.
                  </>
                )}
              </p>
              {scenario && <p className="text-12 text-warn mt-1">Cenário: só uma simulação, nada foi alterado.</p>}
            </div>

            <p className="text-12 text-text-muted flex items-center gap-1.5">
              <ShieldCheck size={14} aria-hidden />
              {coverageLine(data.coverage)}
            </p>

            {data.base.excluded.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-13 font-medium">Fora da conta</h3>
                {data.base.excluded.map((item) => (
                  <label key={item.key} className="text-13 flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <input type="checkbox" checked={include.includes(item.key)} onChange={() => toggle(include, setInclude, item.key)} />
                      <span className="truncate">
                        {item.label} <span className="text-text-muted">· {REASON[item.reason]}</span>
                      </span>
                    </span>
                    <Money value={item.cents} signed="auto" />
                  </label>
                ))}
                <p className="text-12 text-text-muted">Marque para simular a entrada chegando.</p>
              </div>
            )}

            {upcoming.length > 0 && (
              <div className="border-border mt-auto flex flex-col gap-1.5 border-t pt-3">
                <h3 className="text-13 font-medium">Saídas consideradas</h3>
                {upcoming.map((event) => (
                  <label key={event.key} className="text-13 flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <input type="checkbox" checked={!exclude.includes(event.key)} onChange={() => toggle(exclude, setExclude, event.key)} />
                      <span className="truncate">
                        <span className="text-text-muted tabular-nums">{shortDate(event.date)}</span> {event.label}
                      </span>
                    </span>
                    <Money value={event.cents} signed="auto" />
                  </label>
                ))}
                <p className="text-12 text-text-muted">Desmarque para ver a margem sem essa saída.</p>
              </div>
            )}
          </div>
        );
      }}
    </Widget>
  );
}

function MarginSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-10 w-48 rounded-full" />
      <Skeleton className="h-4 w-64 rounded-full" />
      <Skeleton className="h-4 w-56 rounded-full" />
      <Skeleton className="h-24 rounded-[16px]" />
    </div>
  );
}

/** Uma pendência e o que dá para fazer com ela, ali mesmo. */
export function IssueItem({ issue }: { issue: ConferenceIssue }) {
  const decide = useFinanceMutation(({ action }: { action: "resolve" | "dismiss" | "defer" }) =>
    api.decideIssue(issue.id, action, action === "defer" ? { until: inDays(7) } : {}),
  );
  const accept = useFinanceMutation((transactionId?: string) => api.acceptIssue(issue.id, transactionId));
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
      {issue.kind === "ambiguous" && candidates.length > 1 && (
        <ul className="flex flex-col gap-1">
          {candidates.map((c) => (
            <li key={c.id} className="text-13 flex items-center justify-between gap-2">
              <span className="truncate">
                <span className="text-text-muted tabular-nums">{shortDate(c.date)}</span> {c.description}
              </span>
              <button type="button" className={SECONDARY} disabled={busy} onClick={() => accept.mutate(c.id)}>
                É este
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="flex flex-wrap gap-2">
        {issue.proposal?.action === "accept-recurrence" && (
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => accept.mutate(undefined)}>
            Prever os próximos
          </button>
        )}
        {issue.proposal?.action === "choose-between-similar" && candidates.length === 1 && (
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => accept.mutate(undefined)}>
            É o mesmo pagamento
          </button>
        )}
        {issue.kind === "statement-behind" && (
          <Link href="/financas/contas" className={SECONDARY}>
            <FileUp size={14} aria-hidden /> Importar extrato
          </Link>
        )}
        {issue.kind !== "statement-behind" && issue.kind !== "duplicate-charge" && issue.proposal === null && (
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => decide.mutate({ action: "resolve" })}>
            Já conferi
          </button>
        )}
        <button type="button" className={GHOST} disabled={busy} onClick={() => decide.mutate({ action: "defer" })}>
          Lembrar em 7 dias
        </button>
        <button type="button" className={GHOST} disabled={busy} onClick={() => decide.mutate({ action: "dismiss" })}>
          {issue.kind === "recurrence-suggestion" ? "Não é recorrente" : issue.kind === "duplicate-charge" ? "São legítimas" : "Ignorar"}
        </button>
      </span>
    </li>
  );
}

function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Fila curta: até três pendências, a mais relevante primeiro. */
export function IssueQueueCard({ className, limit = 3 }: { className?: string; limit?: number }) {
  const query = useConferencia();
  return (
    <Widget title="Pendências" query={query} className={className} skeleton={<Skeleton className="h-40 rounded-[16px]" />} action={<WidgetLink href="/financas/conferencia">Ver todas</WidgetLink>}>
      {(data) => {
        const open = byPriority(data.issues);
        if (open.length === 0) {
          return <EmptyState icon={CheckCircle2} title="Nada para conferir" description={coverageLine(data.coverage)} />;
        }
        return (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-2">
              {open.slice(0, limit).map((issue) => (
                <IssueItem key={issue.id} issue={issue} />
              ))}
            </ul>
            {open.length > limit && (
              <Link href="/financas/conferencia" className="text-13 text-text-muted hover:text-text">
                Mais {open.length - limit} {open.length - limit === 1 ? "pendência" : "pendências"}
              </Link>
            )}
          </div>
        );
      }}
    </Widget>
  );
}

/** Fechamentos por competência (REV05 p. 28, Relatórios): versão, corte e o que mudou. */
export function ClosingsCard({ className }: { className?: string }) {
  const query = useConferencia();
  return (
    <Widget title="Fechamentos" query={query} className={className} skeleton={<Skeleton className="h-40 rounded-[16px]" />}>
      {(data) => {
        if (data.closings.length === 0) {
          return <EmptyState icon={CheckCircle2} title="Sem fechamentos ainda" description="O primeiro aparece quando houver lançamentos no mês." />;
        }
        return (
          <ul className="flex flex-col gap-2">
            {latestByPeriod(data.closings).map(({ latest, older }) => (
              <ClosingRow key={latest.id} closing={latest} older={older} />
            ))}
          </ul>
        );
      }}
    </Widget>
  );
}

/** A versão vigente de cada competência; as anteriores ficam como histórico. */
function latestByPeriod(closings: Closing[]): { latest: Closing; older: Closing[] }[] {
  const groups = new Map<string, Closing[]>();
  for (const closing of closings) groups.set(closing.period, [...(groups.get(closing.period) ?? []), closing]);
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([, list]) => {
      const [latest, ...older] = list.toSorted((a, b) => b.version - a.version);
      return { latest: latest!, older };
    });
}

/** Despesa, pendência e aporte que sobem não são boa notícia: a cor segue o sentido, não o sinal. */
const COST = new Set(["despesas", "pendentes", "aportes"]);

const TOTAL_LABEL: Record<string, string> = {
  receitas: "Receitas",
  despesas: "Despesas",
  resultado: "Resultado",
  aportes: "Aportes",
  resgates: "Resgates",
  pendentes: "Pendentes",
};

function ClosingRow({ closing, older }: { closing: Closing; older: Closing[] }) {
  const [open, setOpen] = useState(false);
  const month = monthLabel(`${closing.period}-01`);
  const label = month.charAt(0).toUpperCase() + month.slice(1);
  return (
    <li className="border-border rounded-[16px] border px-4 py-3">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="flex items-center gap-2">
          <span className="text-14 font-medium">{label}</span>
          <Badge tone={closing.status === "closed" ? "up" : "muted"}>{closing.status === "closed" ? "Fechado" : "Prévia"}</Badge>
          <span className="text-12 text-text-muted">v{closing.version}</span>
        </span>
        <span className="text-14">
          <Money value={closing.totals.resultado ?? "0"} signed="auto" />
        </span>
      </button>
      {open && (
        <div className="text-13 mt-3 flex flex-col gap-2">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            {Object.keys(TOTAL_LABEL)
              .filter((key) => key in closing.totals)
              .map((key) => [key, closing.totals[key]!] as const)
              .map(([key, value]) => (
              <div key={key} className="flex justify-between gap-2">
                <dt className="text-text-muted">{TOTAL_LABEL[key] ?? key}</dt>
                <dd>
                  <Money value={value} tone={false} />
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-12 text-text-muted">
            Corte em {brDate(closing.cutoff)} · regra {closing.ruleVersion}
          </p>
          {closing.changes.length > 0 && closing.version > 1 && (
            <p className="text-12">
              Mudou desde a versão anterior:{" "}
              {closing.changes.map((c) => (
                <span key={c.key} className={cn("me-3", COST.has(c.key) !== c.delta.startsWith("-") ? "text-down" : "text-up")}>
                  {TOTAL_LABEL[c.key] ?? c.key} {c.delta.startsWith("-") ? "↓" : "↑"} <Money value={c.delta} signed="auto" tone={false} />
                </span>
              ))}
            </p>
          )}
          {closing.missing.length > 0 && (
            <p className="text-12 text-warn">
              Falta para fechar:{" "}
              {closing.missing
                .map((m) =>
                  m.kind !== "coverage"
                    ? m.title
                    : m.subject.startsWith("periodo:")
                      ? m.label.toLowerCase()
                      : `${m.label}${m.coveredUntil ? ` (conferido até ${shortDate(m.coveredUntil)})` : " (sem extrato)"}`,
                )
                .join("; ")}
            </p>
          )}
          {older.length > 0 && (
            <p className="text-12 text-text-muted">
              Versões anteriores:{" "}
              {older.map((o, i) => (
                <span key={o.id}>
                  {i > 0 && " · "}v{o.version} em {brDate(o.createdAt.slice(0, 10))}, resultado <Money value={o.totals.resultado ?? "0"} signed="auto" tone={false} />
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/** Vínculos que a Hynor ou a pessoa fizeram, cada um com o seu desfazer. */
export function LinksCard({ className }: { className?: string }) {
  const query = useConferencia();
  const undo = useFinanceMutation((id: string) => api.undoLink(id));
  return (
    <Widget title="Vínculos" query={query} className={className} skeleton={<Skeleton className="h-32 rounded-[16px]" />}>
      {(data) =>
        data.links.length === 0 ? (
          <p className="text-13 text-text-muted">Nenhum vínculo ativo. Quando um pagamento do extrato bater com uma previsão, ele aparece aqui.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.links.map((link) => (
              <li key={link.id} className="text-13 flex items-center justify-between gap-3">
                <span>
                  <span data-sensitive>{link.title ?? (link.kind === "forecast-payment" ? "Previsão ↔ pagamento" : link.kind)}</span>
                  <span className="text-text-muted">
                    {" "}
                    · {link.origin === "automatic" ? "feito pela Hynor" : "feito por você"} em {brDate(link.createdAt.slice(0, 10))}
                  </span>
                </span>
                <button type="button" className={GHOST} disabled={undo.isPending} onClick={() => undo.mutate(link.id)}>
                  <Undo2 size={14} aria-hidden /> Desfazer
                </button>
              </li>
            ))}
          </ul>
        )
      }
    </Widget>
  );
}

/** Todas as pendências, agrupadas pelo que pedem. */
export function IssueList() {
  const query = useConferencia();
  const groups = useMemo(() => {
    const open = byPriority(query.data?.issues ?? []);
    const deferred = (query.data?.issues ?? []).filter((i) => i.status === "deferred");
    return { open, deferred };
  }, [query.data]);
  if (query.isPending) return <Skeleton className="h-64 rounded-[24px]" />;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-16 font-medium">Pendências</h2>
      {groups.open.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="Nada para conferir" description={coverageLine(query.data?.coverage ?? [])} />
      ) : (
        <ul className="flex flex-col gap-2">
          {groups.open.map((issue) => (
            <IssueItem key={issue.id} issue={issue} />
          ))}
        </ul>
      )}
      {groups.deferred.length > 0 && (
        <p className="text-12 text-text-muted">
          {groups.deferred.length === 1 ? "1 pendência adiada" : `${groups.deferred.length} pendências adiadas`}: voltam na data escolhida.
        </p>
      )}
    </Card>
  );
}
