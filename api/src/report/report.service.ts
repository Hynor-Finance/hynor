import { createHash } from "node:crypto";

import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { and, count, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { BillingService } from "../billing/billing.service.ts";
import { formatFixed, MONEY, parseFixed } from "../common/decimal.ts";
import { ConferenceService } from "../conference/conference.service.ts";
import { ConsentService } from "../consent/consent.service.ts";
import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { withoutTenant } from "../db/tenant.ts";
import {
  accounts,
  authorizations,
  cards,
  cashLines,
  conferenceIssues,
  conferenceLinks,
  monthlyReports,
  productLinks,
  reportDeliveries,
  transactions,
  users,
} from "../db/schema.ts";
import { FinanceService } from "../finance/finance.service.ts";
import { classifyLine } from "../portfolio/checks.ts";
import { InvestimentosConferencia } from "../portfolio/conferencia.service.ts";
import { PortfolioService } from "../portfolio/portfolio.service.ts";
import { reportHtml } from "./email.ts";
import { sendMail } from "./mailer.ts";
import { buildReport, reportText, type MonthlyReport, type ReportInput } from "./report.ts";

const STALE_CLAIM_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const NOT_FOUND = "Relatório não encontrado.";

function previousPeriod(today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

function bounds(period: string) {
  const start = `${period}-01`;
  const [y, m] = period.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { start, next, startAt: new Date(`${start}T00:00:00-03:00`), nextAt: new Date(`${next}T00:00:00-03:00`) };
}

/**
 * The monthly report (p. 27) and its delivery (S01, S03). The report is
 * saved as a new version only when its content changes; the e-mail goes out
 * at most once per month, and a crash between sending and recording is safe
 * because the provider gets the same idempotency key on the retry.
 */
@Injectable()
export class ReportService {
  private readonly logger = new Logger("Relatório");
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
    @Inject(ConsentService) private readonly consent: ConsentService,
    @Inject(FinanceService) private readonly finance: FinanceService,
    @Inject(PortfolioService) private readonly portfolio: PortfolioService,
    @Inject(InvestimentosConferencia) private readonly investimentos: InvestimentosConferencia,
  ) {}

  /**
   * Outside Vercel (the local edition) nobody calls `/reports/cron`, so the
   * API runs the same task itself, hourly. It is idempotent: one delivery per
   * person and month, retried with the same idempotency key.
   */
  onApplicationBootstrap(): void {
    if (this.config.serverless || !this.config.RESEND_API_KEY || !this.config.MAIL_FROM) return;
    const run = () =>
      void withoutTenant(() => this.cron()).catch((error: unknown) =>
        this.logger.warn(`Rotina do relatório falhou: ${error instanceof Error ? error.message : String(error)}`),
      );
    this.timer = setInterval(run, 60 * 60_000);
    this.timer.unref?.();
    setTimeout(run, 60_000).unref?.();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  private async inputs(userId: string, period: string): Promise<ReportInput> {
    const today = this.portfolio.today();
    const modules = await this.billing.modules(userId);
    const { start, next, startAt, nextAt } = bounds(period);
    const finance = modules.includes("financas");
    const invest = modules.includes("investimentos");

    let closing: ReportInput["closing"] = null;
    if (finance) {
      await this.finance.closeMonths(userId);
      const [latest] = await this.conference.closings(userId, { module: "financas", period });
      if (latest) closing = { status: latest.status, cutoff: latest.cutoff, version: latest.version, totals: latest.totals as Record<string, string> };
    }

    const [[accountCount], [cardCount], [reviewed], links, resolved, open] = await Promise.all([
      finance
        ? this.db.select({ n: count() }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.inProjection, true), isNull(accounts.archivedAt)))
        : Promise.resolve([{ n: 0 }]),
      finance ? this.db.select({ n: count() }).from(cards).where(and(eq(cards.userId, userId), isNull(cards.archivedAt))) : Promise.resolve([{ n: 0 }]),
      finance
        ? this.db
            .select({ n: count() })
            .from(transactions)
            .where(and(eq(transactions.userId, userId), gte(transactions.date, start), lt(transactions.date, next)))
        : Promise.resolve([{ n: 0 }]),
      this.db
        .select({ origin: conferenceLinks.origin, n: count() })
        .from(conferenceLinks)
        .where(and(eq(conferenceLinks.workspaceId, userId), isNull(conferenceLinks.undoneAt), gte(conferenceLinks.createdAt, startAt), lt(conferenceLinks.createdAt, nextAt)))
        .groupBy(conferenceLinks.origin),
      this.db
        .select({ by: conferenceIssues.resolvedBy, n: count() })
        .from(conferenceIssues)
        .where(
          and(
            eq(conferenceIssues.workspaceId, userId),
            inArray(conferenceIssues.status, ["resolved", "dismissed"]),
            gte(conferenceIssues.resolvedAt, startAt),
            lt(conferenceIssues.resolvedAt, nextAt),
          ),
        )
        .groupBy(conferenceIssues.resolvedBy),
      this.conference.issues(userId),
    ]);

    let credits: ReportInput["credits"] = null;
    let wallet = false;
    let brokers = 0;
    let aporte: ReportInput["aporte"] = null;
    if (invest) {
      const found = await this.investimentos.creditsFor(userId, period);
      credits = { expected: found.expected, confirmed: found.confirmed, toCheck: found.toCheck, confirmedAmount: found.confirmedAmount };
      wallet = found.wallet;
      brokers = found.brokers;
      const [link] = await this.db.select().from(productLinks).where(eq(productLinks.userId, userId));
      if (finance && link && !link.disabledAt) {
        const lines = await this.db
          .select()
          .from(cashLines)
          .where(and(eq(cashLines.userId, userId), gte(cashLines.date, start), lt(cashLines.date, next)));
        const confirmed = lines.filter((l) => classifyLine(l) === "deposit").reduce((sum, l) => sum + parseFixed(l.amount, MONEY), 0n);
        const plan = await this.portfolio.investorPlan(userId);
        aporte = { confirmed: formatFixed(confirmed, MONEY), goal: plan.goals.monthlyContribution };
      }
    }

    const linkBy = (origin: string) => Number(links.find((l) => l.origin === origin)?.n ?? 0);
    const resolvedBy = (by: string) => Number(resolved.find((r) => r.by === by)?.n ?? 0);
    return {
      period,
      today,
      closing,
      scope: { accounts: Number(accountCount?.n ?? 0), cards: Number(cardCount?.n ?? 0), wallet, brokers },
      work: {
        reviewed: Number(reviewed?.n ?? 0),
        linkedAutomatic: linkBy("automatic"),
        linkedByUser: linkBy("user"),
        resolvedByHynor: resolvedBy("hynor"),
        resolvedByUser: resolvedBy("user"),
      },
      credits,
      aporte,
      open: open.map((i) => ({ title: i.title, detail: i.detail, severity: i.severity, module: i.module })),
    };
  }

  /** Builds the month's report; saves a version only when the content changed. */
  async build(userId: string, period: string) {
    const report = buildReport(await this.inputs(userId, period));
    const contentHash = createHash("sha256").update(JSON.stringify(report)).digest("hex");
    const [latest] = await this.db
      .select()
      .from(monthlyReports)
      .where(and(eq(monthlyReports.userId, userId), eq(monthlyReports.period, period)))
      .orderBy(desc(monthlyReports.version))
      .limit(1);
    if (latest?.contentHash === contentHash) return this.view(latest);
    const [saved] = await this.db
      .insert(monthlyReports)
      .values({ userId, period, version: (latest?.version ?? 0) + 1, status: report.status, content: report, contentHash })
      .onConflictDoNothing()
      .returning();
    if (!saved) {
      // Two builds at once: the other one won; show what it saved.
      const [winner] = await this.db
        .select()
        .from(monthlyReports)
        .where(and(eq(monthlyReports.userId, userId), eq(monthlyReports.period, period)))
        .orderBy(desc(monthlyReports.version))
        .limit(1);
      return this.view(winner!);
    }
    await this.conference.audit(userId, { actor: "hynor" }, { action: "report.version", subject: `relatorio:${period}`, after: { version: saved.version, status: saved.status } });
    return this.view(saved);
  }

  private view(row: typeof monthlyReports.$inferSelect) {
    return { id: row.id, version: row.version, createdAt: row.createdAt.toISOString(), ...(row.content as MonthlyReport) };
  }

  /** The current month and the previous one, plus the versions saved so far. */
  async overview(userId: string) {
    const today = this.portfolio.today();
    const [current, previous] = [await this.build(userId, today.slice(0, 7)), await this.build(userId, previousPeriod(today))];
    const [history, deliveries, email] = await Promise.all([
      this.db
        .select({ id: monthlyReports.id, period: monthlyReports.period, version: monthlyReports.version, status: monthlyReports.status, createdAt: monthlyReports.createdAt })
        .from(monthlyReports)
        .where(eq(monthlyReports.userId, userId))
        .orderBy(desc(monthlyReports.period), desc(monthlyReports.version))
        .limit(36),
      this.db
        .select({ period: reportDeliveries.period, status: reportDeliveries.status, sentAt: reportDeliveries.sentAt, error: reportDeliveries.error })
        .from(reportDeliveries)
        .where(eq(reportDeliveries.userId, userId))
        .orderBy(desc(reportDeliveries.period))
        .limit(12),
      this.consent.granted(userId, "email-summary"),
    ]);
    return {
      current,
      previous,
      history: history.map((h) => ({ ...h, createdAt: h.createdAt.toISOString() })),
      deliveries: deliveries.map((d) => ({ ...d, sentAt: d.sentAt?.toISOString() ?? null })),
      email: { granted: email, configured: this.mailConfigured() },
    };
  }

  /**
   * S01: a report that is not the person's does not exist for them. RLS hides
   * it; the attempt is recorded in their own audit log, with no identifier
   * or value of the other account.
   */
  async byId(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(monthlyReports)
      .where(and(eq(monthlyReports.id, id), eq(monthlyReports.userId, userId)));
    if (!row) {
      await this.conference.audit(userId, { actor: "user", userId }, { action: "access.denied", subject: "relatorio" });
      throw new NotFoundException(NOT_FOUND);
    }
    return this.view(row);
  }

  private mailConfigured(): boolean {
    return Boolean(this.config.RESEND_API_KEY && this.config.MAIL_FROM);
  }

  // ------------------------------------------------------------- delivery

  /**
   * The daily task: from the 2nd of the month, the previous month's report for
   * everyone who authorised the e-mail summary goes into the queue (once),
   * then the queue is worked.
   */
  async cron() {
    const today = this.portfolio.today();
    let queued = 0;
    if (Number(today.slice(8, 10)) >= 2) {
      const period = previousPeriod(today);
      const people = await this.db
        .select({ userId: authorizations.userId })
        .from(authorizations)
        .where(and(eq(authorizations.kind, "email-summary"), isNull(authorizations.revokedAt)));
      for (const { userId } of people) {
        try {
          if ((await this.billing.modules(userId)).length === 0) continue;
          if (await this.queue(userId, period)) queued += 1;
        } catch (error) {
          this.logger.warn(`Relatório de ${period} não entrou na fila: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    return { queued, ...(await this.deliver()) };
  }

  /** Queues the period's e-mail once. Returns false when it was already queued (or sent). */
  async queue(userId: string, period: string): Promise<boolean> {
    const report = await this.build(userId, period);
    const [row] = await this.db
      .insert(reportDeliveries)
      .values({ userId, reportId: report.id, period, channel: "email" })
      // Canceled by a revocation and authorised again: back in the queue
      // (p. 29). Sent, sending or queued stay as they are.
      .onConflictDoUpdate({
        target: [reportDeliveries.userId, reportDeliveries.period, reportDeliveries.channel],
        set: { status: "queued", reportId: report.id, error: null, attempts: 0, updatedAt: new Date() },
        setWhere: eq(reportDeliveries.status, "canceled"),
      })
      .returning({ id: reportDeliveries.id });
    if (row) await this.conference.audit(userId, { actor: "hynor" }, { action: "report.queued", subject: `relatorio:${period}` });
    return Boolean(row);
  }

  /** Works the queue: claims, revalidates the permission, sends with the idempotency key, records. */
  async deliver() {
    if (!this.mailConfigured()) return { sent: 0, canceled: 0, failed: 0, held: true };
    const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
    const pending = await this.db
      .select({ id: reportDeliveries.id })
      .from(reportDeliveries)
      .where(or(eq(reportDeliveries.status, "queued"), and(eq(reportDeliveries.status, "sending"), lt(reportDeliveries.claimedAt, staleBefore))))
      .limit(50);
    let sent = 0;
    let canceled = 0;
    let failed = 0;
    for (const { id } of pending) {
      const [claimed] = await this.db
        .update(reportDeliveries)
        .set({ status: "sending", claimedAt: new Date(), attempts: sql`${reportDeliveries.attempts} + 1`, updatedAt: new Date() })
        .where(
          and(
            eq(reportDeliveries.id, id),
            or(eq(reportDeliveries.status, "queued"), and(eq(reportDeliveries.status, "sending"), lt(reportDeliveries.claimedAt, staleBefore))),
          ),
        )
        .returning();
      if (!claimed) continue;
      // Checked again right before sending: a revocation in between wins (p. 29).
      if (!(await this.consent.granted(claimed.userId, "email-summary"))) {
        await this.db.update(reportDeliveries).set({ status: "canceled", error: "Autorização revogada.", updatedAt: new Date() }).where(eq(reportDeliveries.id, id));
        canceled += 1;
        continue;
      }
      const [[user], [report]] = await Promise.all([
        this.db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, claimed.userId)),
        this.db.select().from(monthlyReports).where(eq(monthlyReports.id, claimed.reportId)),
      ]);
      if (!user || !report) {
        await this.db.update(reportDeliveries).set({ status: "canceled", error: "Conta ou relatório não existe mais.", updatedAt: new Date() }).where(eq(reportDeliveries.id, id));
        canceled += 1;
        continue;
      }
      const content = report.content as MonthlyReport;
      const result = await sendMail(this.config, {
        to: user.email,
        subject: `Hynor · ${content.title}`,
        text: reportText(content, this.config.APP_URL),
        html: reportHtml(content, this.config.APP_URL),
        // One key per delivery row: its retries collapse into one e-mail; a new
        // delivery (the person authorised again) is a new e-mail.
        idempotencyKey: `report-delivery-${id}`,
      });
      if (result.ok) {
        await this.db
          .update(reportDeliveries)
          .set({ status: "sent", providerId: result.id, sentAt: new Date(), error: null, updatedAt: new Date() })
          .where(eq(reportDeliveries.id, id));
        await this.conference.audit(claimed.userId, { actor: "hynor" }, { action: "report.sent", subject: `relatorio:${claimed.period}`, after: { version: report.version } });
        sent += 1;
      } else {
        const final = claimed.attempts >= MAX_ATTEMPTS;
        await this.db
          .update(reportDeliveries)
          .set({ status: final ? "failed" : "queued", error: result.error.slice(0, 300), updatedAt: new Date() })
          .where(eq(reportDeliveries.id, id));
        if (final) failed += 1;
      }
    }
    return { sent, canceled, failed, held: false };
  }
}
