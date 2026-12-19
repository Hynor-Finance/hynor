import { BadRequestException, Inject, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { and, eq, gte, inArray } from "drizzle-orm";

import { parseFixed, MONEY } from "../common/decimal.ts";
import { ConferenceService } from "../conference/conference.service.ts";
import { DB, type Database } from "../db/database.ts";
import { accounts, cashLines, productLinks, transactions } from "../db/schema.ts";
import { FinanceService } from "../finance/finance.service.ts";
import { classifyLine } from "../portfolio/checks.ts";
import { brokerSubject } from "../portfolio/conferencia.service.ts";
import { PortfolioService } from "../portfolio/portfolio.service.ts";
import { addDays, checkTransfers, goalAgainstMargin, monthContribution, type Deposit, type Outflow, type Period } from "./checks.ts";

const APORTE_LINK = "aporte";
const RECLASSIFIED = "reclassificado: despesa → aporte";
const txRef = (id: string) => `financas.transactions:${id}`;
const lineRef = (id: string) => `investimentos.cash_lines:${id}`;
const TX_PREFIX = "financas.transactions:";
const LINE_PREFIX = "investimentos.cash_lines:";
const ISSUE_PREFIX = "vinculo:aporte:";
const OFF_KEY = "vinculo:desligado";

/**
 * The optional link between Finanças and Investimentos (F5, `checks.ts`).
 * Off by default; on, the bank end and the broker end of an aporte become one
 * event, and the month's contribution goal is set against the margin. Off
 * again, joint calculations stop; the history stays.
 */
@Injectable()
export class VinculoService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(FinanceService) private readonly finance: FinanceService,
    @Inject(PortfolioService) private readonly portfolio: PortfolioService,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
  ) {}

  onModuleInit(): void {
    // Undoing an aporte gives the bank movement back its kind, if the link had changed it.
    this.conference.onUndo(APORTE_LINK, async (tx, link) => {
      if (link.note !== RECLASSIFIED) return;
      await tx
        .update(transactions)
        .set({ kind: "expense", updatedAt: new Date() })
        .where(and(eq(transactions.id, link.leftRef.slice(TX_PREFIX.length)), eq(transactions.kind, "investment")));
    });
  }

  private async state(userId: string) {
    const [row] = await this.db.select().from(productLinks).where(eq(productLinks.userId, userId));
    return { enabled: Boolean(row && !row.disabledAt), enabledAt: row?.enabledAt.toISOString() ?? null, disabledAt: row?.disabledAt?.toISOString() ?? null };
  }

  async enable(userId: string) {
    await this.db
      .insert(productLinks)
      .values({ userId })
      .onConflictDoUpdate({ target: productLinks.userId, set: { enabledAt: new Date(), disabledAt: null } });
    await this.conference.syncIssues(userId, OFF_KEY, []);
    await this.conference.audit(userId, { actor: "user", userId }, { action: "link.enabled", subject: "vinculo" });
    return this.view(userId);
  }

  /**
   * V02: joint calculations stop and the joint issues close. Aportes already
   * confirmed stay as aportes in Finanças (each one can still be undone in
   * Vínculos); one summary goes to the queue.
   */
  async disable(userId: string) {
    const state = await this.state(userId);
    if (!state.enabled) throw new BadRequestException("O vínculo já está desligado.");
    await this.db.update(productLinks).set({ disabledAt: new Date() }).where(eq(productLinks.userId, userId));
    const kept = (await this.conference.links(userId, { module: "investimentos", active: true })).filter((l) => l.kind === APORTE_LINK);
    const closed = await this.conference.syncIssues(userId, ISSUE_PREFIX, []);
    await this.conference.raise(userId, {
      module: "investimentos",
      key: OFF_KEY,
      kind: "link-disabled",
      severity: "info",
      title: "Vínculo entre Finanças e Investimentos desligado",
      detail:
        `Os dois serviços seguem independentes: margem e orçamento no Finanças, carteira e proventos no Investimentos. ` +
        `${kept.length === 0 ? "Nenhum aporte conferido em conjunto." : `${kept.length} ${kept.length === 1 ? "aporte conferido continua registrado" : "aportes conferidos continuam registrados"} como aporte no Finanças; cada um pode ser desfeito em Vínculos.`} ` +
        `${closed.resolved > 0 ? `${closed.resolved} ${closed.resolved === 1 ? "pendência conjunta foi encerrada" : "pendências conjuntas foram encerradas"}. ` : ""}Nada novo será cruzado até você ligar de novo.`,
      subject: null,
      evidence: { disabledAt: new Date().toISOString().slice(0, 10), kept: kept.length },
    });
    await this.conference.audit(userId, { actor: "user", userId }, { action: "link.disabled", subject: "vinculo", after: { kept: kept.length, closed: closed.resolved } });
    return { ...(await this.state(userId)), kept: kept.length, closed: closed.resolved };
  }

  private async inputs(userId: string) {
    const today = this.portfolio.today();
    const since = addDays(today, -75);
    const [rows, lines, periods, links, undone] = await Promise.all([
      this.db
        .select({
          id: transactions.id,
          kind: transactions.kind,
          date: transactions.date,
          amount: transactions.amount,
          description: transactions.description,
          negative: transactions.negative,
          status: transactions.status,
          cardId: transactions.cardId,
          accountName: accounts.name,
        })
        .from(transactions)
        .innerJoin(accounts, eq(accounts.id, transactions.accountId))
        .where(and(eq(transactions.userId, userId), inArray(transactions.kind, ["investment", "expense"]), gte(transactions.date, since))),
      this.db.select().from(cashLines).where(eq(cashLines.userId, userId)),
      this.conference.sourcePeriods(userId, "investimentos"),
      this.conference.links(userId, { module: "investimentos", active: true }),
      this.conference.links(userId, { module: "investimentos", active: false }),
    ]);
    const outflows: Outflow[] = rows
      .filter((r) => r.status === "paid" && !r.negative && !r.cardId)
      .map((r) => ({ id: r.id, kind: r.kind as "investment" | "expense", date: r.date, amount: r.amount, description: r.description, accountName: r.accountName }));
    const deposits: Deposit[] = lines
      .filter((l) => classifyLine(l) === "deposit")
      .map((l) => ({ id: l.id, broker: l.broker, date: l.date, amount: l.amount, description: l.description }));
    const brokers = new Map<string, Period[]>([...new Set(lines.map((l) => l.broker))].map((b) => [b, periods.get(brokerSubject(b)) ?? []]));
    const aporte = links.filter((l) => l.kind === APORTE_LINK);
    const linked = new Map(aporte.map((l) => [l.leftRef.slice(TX_PREFIX.length), l.rightRef.slice(LINE_PREFIX.length)]));
    const refused = new Set(
      undone.filter((l) => l.kind === APORTE_LINK).map((l) => `${l.leftRef.slice(TX_PREFIX.length)}|${l.rightRef.slice(LINE_PREFIX.length)}`),
    );
    return { today, outflows, deposits, brokers, linked, refused, aporte };
  }

  /** Links the unambiguous, keeps the joint queue in step. Nothing while the link is off. */
  async conferir(userId: string, trigger: "import" | "manual" = "manual") {
    if (!(await this.state(userId)).enabled) return null;
    const input = await this.inputs(userId);
    const found = checkTransfers(input);
    const key = {
      today: input.today,
      outflows: input.outflows.map((o) => [o.id, o.amount, o.date, o.kind]).sort(),
      deposits: input.deposits.map((d) => [d.id, d.amount, d.date]).sort(),
      linked: [...input.linked].sort(),
      refused: [...input.refused].sort(),
      brokers: [...input.brokers].sort(),
    };
    const { result } = await this.conference.runOnce(userId, "vinculo.conferir", trigger, key, async () =>
      this.db.transaction(async (tx) => {
        let linked = 0;
        for (const link of found.links) {
          if (link.reclassify) {
            await tx
              .update(transactions)
              .set({ kind: "investment", updatedAt: new Date() })
              .where(and(eq(transactions.id, link.outflowId), eq(transactions.userId, userId), eq(transactions.kind, "expense")));
          }
          await this.conference.link(
            userId,
            { module: "investimentos", kind: APORTE_LINK, leftRef: txRef(link.outflowId), rightRef: lineRef(link.depositId), note: link.reclassify ? RECLASSIFIED : null },
            { actor: "hynor" },
            tx,
          );
          linked += 1;
        }
        const sync = await this.conference.syncIssues(userId, ISSUE_PREFIX, found.issues, tx);
        return { linked, opened: sync.opened, resolved: sync.resolved };
      }),
    );
    return result;
  }

  /** Status, and with the link on: the month's aporte, the goal against the margin and each transfer. */
  async view(userId: string) {
    const state = await this.state(userId);
    if (!state.enabled) return { ...state, joint: null };
    const summary = await this.conferir(userId);
    const input = await this.inputs(userId);
    const found = checkTransfers(input);
    const month = monthContribution({ today: input.today, outflows: input.outflows, deposits: input.deposits, status: found.status });
    const plan = await this.portfolio.investorPlan(userId);
    const goal = plan.goals.monthlyContribution === null ? null : parseFixed(plan.goals.monthlyContribution, MONEY);
    const remaining = goal === null ? 0n : goal - month.confirmed - month.inTransit;
    const margin = (await this.finance.margin(userId, remaining > 0n ? { scenario: { extra: [{ date: input.today, amount: formatCents(remaining), negative: true, label: "Aporte da meta" }] } } : {})) as unknown as MarginView;
    const after = margin.scenario ?? margin.base;
    const goalView = goalAgainstMargin({
      goal,
      confirmed: month.confirmed,
      inTransit: month.inTransit,
      margin: parseFixed(margin.base.margin, MONEY),
      floor: parseFixed(margin.base.floor, MONEY),
      lowestAfter: parseFixed(after.lowest.balance, MONEY),
      lowestDate: after.lowest.date,
    });
    const issues = (await this.conference.issues(userId, { module: "investimentos" })).filter((i) => i.key.startsWith("vinculo:"));
    const depositById = new Map(input.deposits.map((d) => [d.id, d]));
    const transfers = input.outflows
      .filter((o) => found.status.has(o.id))
      .toSorted((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 30)
      .map((o) => {
        const status = found.status.get(o.id)!;
        const deposit = status.status === "confirmed" ? depositById.get(status.depositId) : undefined;
        const link = input.aporte.find((l) => l.leftRef === txRef(o.id));
        return { ...o, status: status.status, deposit: deposit ?? null, linkId: link?.id ?? null, origin: link?.origin ?? null };
      });
    return {
      ...state,
      joint: {
        summary,
        month: { month: month.month, confirmed: formatCents(month.confirmed), inTransit: formatCents(month.inTransit) },
        goal: goalView,
        margin: { margin: margin.base.margin, floor: margin.base.floor, lowest: margin.base.lowest },
        transfers,
        issues,
      },
    };
  }

  /** "E se eu aportar X em tal dia?" — only the margin answers; nothing is saved. */
  async simulate(userId: string, input: { amount: string; date: string }) {
    const today = this.portfolio.today();
    const date = input.date < today ? today : input.date;
    const margin = (await this.finance.margin(userId, { scenario: { extra: [{ date, amount: input.amount, negative: true, label: "Aporte simulado" }] } })) as unknown as MarginView;
    const after = margin.scenario!;
    const below = parseFixed(after.floor, MONEY) - parseFixed(after.lowest.balance, MONEY);
    return { date, amount: input.amount, lowest: after.lowest, floor: after.floor, below: below > 0n ? formatCents(below) : null };
  }

  async acceptProposal(userId: string, issueId: string, depositId?: string | null) {
    const [issue] = (await this.conference.issues(userId, { module: "investimentos", status: "all" })).filter((i) => i.id === issueId && i.key.startsWith(ISSUE_PREFIX));
    const proposal = issue?.proposal as { action: string; effect: { outflowId: string; candidates: string[] } } | null | undefined;
    if (!issue || proposal?.action !== "choose-between-similar") throw new NotFoundException("Esta pendência não tem proposta.");
    const chosen = depositId ?? (proposal.effect.candidates.length === 1 ? proposal.effect.candidates[0] : null);
    if (!chosen || !proposal.effect.candidates.includes(chosen)) throw new BadRequestException("Escolha um dos créditos sugeridos.");
    const taken = await this.conference.links(userId, { module: "investimentos", active: true, ref: lineRef(chosen) });
    if (taken.length > 0) throw new BadRequestException("Este crédito já está ligado a outra saída.");
    const [row] = await this.db.select().from(transactions).where(and(eq(transactions.id, proposal.effect.outflowId), eq(transactions.userId, userId)));
    if (!row) throw new NotFoundException("Saída não encontrada.");
    const reclassify = row.kind === "expense";
    await this.db.transaction(async (tx) => {
      if (reclassify) await tx.update(transactions).set({ kind: "investment", updatedAt: new Date() }).where(eq(transactions.id, row.id));
      await this.conference.link(
        userId,
        { module: "investimentos", kind: APORTE_LINK, leftRef: txRef(row.id), rightRef: lineRef(chosen), note: reclassify ? RECLASSIFIED : null },
        { actor: "user", userId },
        tx,
      );
    });
    await this.conference.decide(userId, issue.id, { action: "resolve" }, { actor: "user", userId }, "Aporte vinculado.");
    return this.view(userId);
  }
}

type MarginSide = { margin: string; floor: string; lowest: { date: string; balance: string } };
type MarginView = { base: MarginSide; scenario: MarginSide | null };

function formatCents(units: bigint): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  return `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}
