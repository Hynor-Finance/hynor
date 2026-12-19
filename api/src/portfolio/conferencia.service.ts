import { BadRequestException, Inject, Injectable, Logger, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import readXlsxFile from "read-excel-file/node";

import { ConferenceService } from "../conference/conference.service.ts";
import { DB, type Database } from "../db/database.ts";
import { cashImports, cashLines, dividendConfirmations } from "../db/schema.ts";
import { parseOfx } from "../finance/importer.ts";
import { csvGrid, parseWorkbook, type Grid } from "../finance/spreadsheet.ts";
import { formatFixed, parseFixed, MONEY } from "../common/decimal.ts";
import { CLASS_LABEL, type AssetClass } from "./asset-classes.ts";
import { checkDividends, checkTargets, classifyLine, monthCredits, type CashLine, type ExpectedCredit, type Period } from "./checks.ts";
import { dailyValues } from "./performance.ts";
import { DEFAULT_TOLERANCE, PortfolioService } from "./portfolio.service.ts";
import { explainMonth } from "./variation.ts";
import { buildWallet } from "./views.ts";

const CREDIT_LINK = "dividend-credit";
const lineRef = (id: string) => `investimentos.cash_lines:${id}`;
const eventRef = (id: string) => `investimentos.proventos:${id}`;
const LINE_PREFIX = "investimentos.cash_lines:";
const EVENT_PREFIX = "investimentos.proventos:";

export const brokerSubject = (broker: string) =>
  `corretora:${broker
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

export type StatementInput = { broker: string; fileName: string; encoding: "text" | "base64"; content: string };

/**
 * The Investimentos conferência (`checks.ts`, `variation.ts`): broker cash
 * statements as evidence, proventos proven or waiting, the person's own
 * targets, and the month's change explained. Once per input (`runOnce`).
 */
@Injectable()
export class InvestimentosConferencia implements OnModuleInit {
  private readonly logger = new Logger("Investimentos");

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(PortfolioService) private readonly portfolio: PortfolioService,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
  ) {}

  onModuleInit(): void {
    // A credit link keeps nothing outside itself: undoing it is enough.
    this.conference.onUndo(CREDIT_LINK, async () => {});
  }

  // ------------------------------------------------------------ statements

  private async parse(input: StatementInput, key: string) {
    const name = input.fileName.toLowerCase();
    if (name.endsWith(".ofx") || /<OFX>/i.test(input.content.slice(0, 2000))) {
      const text = input.encoding === "base64" ? Buffer.from(input.content, "base64").toString("latin1") : input.content;
      return parseOfx(text, key);
    }
    let grids: { sheet: string; data: Grid }[];
    if (name.endsWith(".xlsx")) {
      try {
        grids = await readXlsxFile(Buffer.from(input.content, "base64"), { parseNumber: (value: string) => value });
      } catch {
        throw new BadRequestException("Não consegui ler a planilha. Confira se o arquivo é .xlsx e não está protegido por senha.");
      }
    } else if (/\.(xls|ods|numbers|pdf)$/.test(name)) {
      throw new BadRequestException("Formato não suportado. Exporte o extrato da corretora em OFX, CSV ou .xlsx.");
    } else {
      grids = [{ sheet: "", data: csvGrid(input.encoding === "base64" ? Buffer.from(input.content, "base64").toString("utf8") : input.content) }];
    }
    const parsed = parseWorkbook(grids, key);
    return { rows: parsed.rows.map(({ date, description, amount, externalId }) => ({ date, description, amount, externalId })), errors: parsed.errors };
  }

  /** What the file holds, saving nothing: lines, period and what each line is. */
  async previewStatement(userId: string, input: StatementInput) {
    const subject = brokerSubject(input.broker);
    const { rows, errors } = await this.parse(input, `${userId}:${subject}`);
    if (rows.length === 0) throw new BadRequestException(errors[0] ?? "Nenhuma linha reconhecida. O extrato precisa ter data, descrição e valor.");
    const dates = rows.map((r) => r.date).sort();
    const existing = await this.db
      .select({ externalId: cashLines.externalId })
      .from(cashLines)
      .where(and(eq(cashLines.userId, userId), eq(cashLines.broker, input.broker.trim())));
    const known = new Set(existing.map((r) => r.externalId));
    return {
      broker: input.broker.trim(),
      period: { start: dates[0]!, end: dates.at(-1)! },
      errors,
      rows: rows.map((row) => ({ ...row, kind: classifyLine(row), duplicate: known.has(row.externalId) })),
    };
  }

  async importStatement(userId: string, input: StatementInput) {
    const preview = await this.previewStatement(userId, input);
    const broker = preview.broker;
    const result = await this.db.transaction(async (tx) => {
      const [batch] = await tx
        .insert(cashImports)
        .values({ userId, broker, filename: input.fileName, periodStart: preview.period.start, periodEnd: preview.period.end, lineCount: 0 })
        .returning();
      const inserted = await tx
        .insert(cashLines)
        .values(preview.rows.map((row) => ({ userId, importId: batch!.id, broker, date: row.date, description: row.description, amount: row.amount, externalId: row.externalId })))
        .onConflictDoNothing()
        .returning({ id: cashLines.id });
      const recorded = await this.conference.recordSource(
        userId,
        {
          module: "investimentos",
          subject: brokerSubject(broker),
          kind: "import",
          label: broker,
          period: preview.period,
          content: preview.rows.map((row) => [row.date, row.amount, row.externalId]).sort(),
          ref: `investimentos.cash_imports:${batch!.id}`,
        },
        { actor: "user", userId },
        tx,
      );
      if (inserted.length === 0) {
        // Nothing new: the batch would be empty. The source above already says the file was seen.
        await tx.delete(cashImports).where(eq(cashImports.id, batch!.id));
        return { importId: null, created: 0, repeated: true, period: preview.period };
      }
      await tx.update(cashImports).set({ lineCount: inserted.length }).where(eq(cashImports.id, batch!.id));
      return { importId: batch!.id, created: inserted.length, repeated: recorded.repeated, period: preview.period };
    });
    await this.afterChange(userId);
    return result;
  }

  async statements(userId: string) {
    return this.db.select().from(cashImports).where(eq(cashImports.userId, userId)).orderBy(desc(cashImports.createdAt));
  }

  /** Removes the file's lines, withdraws it as a source and undoes the links that rested on it. */
  async undoStatement(userId: string, importId: string) {
    const [batch] = await this.db.select().from(cashImports).where(and(eq(cashImports.id, importId), eq(cashImports.userId, userId)));
    if (!batch) throw new NotFoundException("Extrato não encontrado.");
    const lineIds = (await this.db.select({ id: cashLines.id }).from(cashLines).where(eq(cashLines.importId, importId))).map((r) => r.id);
    const refs = new Set(lineIds.map(lineRef));
    const active = await this.conference.links(userId, { module: "investimentos", active: true });
    for (const link of active.filter((l) => refs.has(l.leftRef))) {
      await this.conference.undoLink(userId, link.id, { actor: "user", userId });
    }
    await this.db.transaction(async (tx) => {
      await this.conference.withdrawSource(userId, `investimentos.cash_imports:${importId}`, { actor: "user", userId }, tx);
      await tx.delete(cashImports).where(eq(cashImports.id, importId));
    });
    await this.afterChange(userId);
    return { ok: true as const };
  }

  // ------------------------------------------------------------- the check

  private async inputs(userId: string) {
    const data = await this.portfolio.load(userId);
    const today = this.portfolio.today();
    const [dividends, market, plan, lines, manual, links, undone, periods] = await Promise.all([
      this.portfolio.dividends(userId),
      this.portfolio.prices(data),
      this.portfolio.investorPlan(userId),
      this.db.select().from(cashLines).where(eq(cashLines.userId, userId)),
      this.db.select().from(dividendConfirmations).where(eq(dividendConfirmations.userId, userId)),
      this.conference.links(userId, { module: "investimentos", active: true }),
      this.conference.links(userId, { module: "investimentos", active: false }),
      this.conference.sourcePeriods(userId, "investimentos"),
    ]);
    const events: ExpectedCredit[] = dividends.payments.map((p) => ({ id: p.id, symbol: p.symbol, kind: p.kind, exDate: p.exDate, payDate: p.payDate, total: p.total }));
    const linked = new Map(
      links.filter((l) => l.kind === CREDIT_LINK).map((l) => [l.rightRef.slice(EVENT_PREFIX.length), l.leftRef.slice(LINE_PREFIX.length)]),
    );
    const refused = new Set(
      undone.filter((l) => l.kind === CREDIT_LINK).map((l) => `${l.rightRef.slice(EVENT_PREFIX.length)}|${l.leftRef.slice(LINE_PREFIX.length)}`),
    );
    const brokerNames = [...new Set(lines.map((l) => l.broker))];
    const brokers = new Map<string, Period[]>(brokerNames.map((b) => [b, periods.get(brokerSubject(b)) ?? []]));
    const cash: CashLine[] = lines.map((l) => ({ id: l.id, broker: l.broker, date: l.date, description: l.description, amount: l.amount }));
    return { data, today, dividends, market, plan, events, linked, refused, brokers, cash, manual, links };
  }

  async conferir(userId: string, trigger: "import" | "manual" = "manual") {
    const input = await this.inputs(userId);
    const dividends = checkDividends({
      today: input.today,
      events: input.events,
      lines: input.cash,
      linked: input.linked,
      manual: input.manual.map((m) => ({ eventId: m.eventId, amount: m.amount, date: m.date, note: m.note })),
      refused: input.refused,
      brokers: input.brokers,
    });
    const wallet = buildWallet(input.data.assets, input.data.entries, input.market);
    const targets = this.targets(input, wallet);
    const key = {
      today: input.today,
      events: input.events.map((e) => [e.id, e.total, e.payDate]),
      lines: input.cash.map((l) => [l.id, l.amount, l.date]).sort(),
      linked: [...input.linked].sort(),
      refused: [...input.refused].sort(),
      manual: input.manual.map((m) => [m.eventId, m.amount]).sort(),
      brokers: [...input.brokers].sort(),
      targets: targets.issues.map((i) => [i.key, i.evidence]),
      status: targets.status,
    };
    const { result } = await this.conference.runOnce(userId, "investimentos.conferir", trigger, key, async () =>
      this.db.transaction(async (tx) => {
        let linked = 0;
        for (const link of dividends.links) {
          await this.conference.link(
            userId,
            { module: "investimentos", kind: CREDIT_LINK, leftRef: lineRef(link.lineId), rightRef: eventRef(link.eventId) },
            { actor: "hynor" },
            tx,
          );
          linked += 1;
        }
        let opened = 0;
        let resolved = 0;
        const groups: [string, typeof targets.issues][] = [
          ...Object.entries(dividends.issues),
          // Suspended (stale quotes) keeps what was open: no news is not good news.
          ...(targets.status === "suspended" ? [] : ([["investimentos:meta:", targets.issues]] as [string, typeof targets.issues][])),
        ];
        for (const [prefix, issues] of groups) {
          const sync = await this.conference.syncIssues(userId, prefix, issues, tx);
          opened += sync.opened;
          resolved += sync.resolved;
        }
        return { linked, opened, resolved };
      }),
    );
    return result;
  }

  private targets(input: Awaited<ReturnType<InvestimentosConferencia["inputs"]>>, wallet: ReturnType<typeof buildWallet>) {
    const quoted = wallet.positions.filter((p) => p.priceSource === "quote").map((p) => p.priceDate).sort();
    return checkTargets({
      today: input.today,
      groups: wallet.groups.map((g) => ({ assetClass: g.assetClass, label: g.label, share: g.share })),
      targets: input.plan.targetsConfirmedAt ? input.plan.targets : null,
      tolerance: input.plan.tolerance ?? DEFAULT_TOLERANCE,
      oldestQuote: quoted[0] ?? null,
      labelOf: (assetClass) => CLASS_LABEL[assetClass as AssetClass] ?? assetClass,
    });
  }

  async afterChange(userId: string): Promise<void> {
    try {
      await this.conferir(userId, "import");
    } catch (error) {
      this.logger.warn(`Conferência de Investimentos falhou: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Everything the panel shows: queue, proventos by status, month, targets, variation, statements. */
  /** Proventos of one month for the monthly report: how many were expected, proven and still without proof. */
  async creditsFor(userId: string, period: string) {
    const input = await this.inputs(userId);
    const { status } = checkDividends({
      today: input.today,
      events: input.events,
      lines: input.cash,
      linked: input.linked,
      manual: input.manual.map((m) => ({ eventId: m.eventId, amount: m.amount, date: m.date, note: m.note })),
      refused: input.refused,
      brokers: input.brokers,
    });
    let expected = 0;
    let confirmed = 0;
    let toCheck = 0;
    let amount = 0n;
    for (const event of input.events) {
      const day = event.payDate ?? event.exDate;
      if (day.slice(0, 7) !== period) continue;
      expected += 1;
      const s = status.get(event.id);
      if (s?.status === "confirmed") {
        confirmed += 1;
        amount += parseFixed(s.amount, MONEY);
      } else if (s?.status !== "announced") toCheck += 1;
    }
    return { expected, confirmed, toCheck, confirmedAmount: formatFixed(amount, MONEY), wallet: input.data.entries.length > 0, brokers: input.brokers.size };
  }

  async conferencia(userId: string) {
    const summary = await this.conferir(userId, "manual");
    const input = await this.inputs(userId);
    const dividends = checkDividends({
      today: input.today,
      events: input.events,
      lines: input.cash,
      linked: input.linked,
      manual: input.manual.map((m) => ({ eventId: m.eventId, amount: m.amount, date: m.date, note: m.note })),
      refused: input.refused,
      brokers: input.brokers,
    });
    const wallet = buildWallet(input.data.assets, input.data.entries, input.market);
    const targets = this.targets(input, wallet);
    const [issues, statements] = await Promise.all([this.conference.issues(userId, { module: "investimentos" }), this.statements(userId)]);

    const days = dailyValues(input.data.entries, input.market?.book ?? null, input.today);
    const lastTradePriced = wallet.positions.some((p) => p.priceSource !== "quote");
    const months = [input.today.slice(0, 7), prevMonth(input.today.slice(0, 7))];
    const variation = months.flatMap((month) => {
      const proventos = [...dividends.status.entries()].reduce((sum, [id, s]) => {
        if (s.status !== "confirmed" || s.date.slice(0, 7) !== month) return sum;
        return input.events.some((e) => e.id === id) ? sum + parseFixed(s.amount, MONEY) : sum;
      }, 0n);
      const v = explainMonth({ month, days, today: input.today, proventos, statementFlow: this.statementFlow(input, month), lastTradePriced });
      return v ? [v] : [];
    });

    const lineById = new Map(input.cash.map((l) => [l.id, l]));
    const eventById = new Map(input.events.map((e) => [e.id, e]));
    const links = input.links
      .filter((l) => l.kind === CREDIT_LINK)
      .map((l) => {
        const line = lineById.get(l.leftRef.slice(LINE_PREFIX.length));
        const event = eventById.get(l.rightRef.slice(EVENT_PREFIX.length));
        return {
          ...l,
          title: event && line ? `${event.symbol} ↔ ${line.description}, R$ ${line.amount.replace(".", ",")} em ${line.date.slice(8, 10)}/${line.date.slice(5, 7)} (${line.broker})` : "Provento ↔ crédito",
        };
      });

    return {
      summary,
      issues,
      statements,
      links,
      credits: Object.fromEntries(dividends.status),
      month: monthCredits(input.events, dividends.status, input.today),
      targets: { status: targets.status, tolerance: targets.tolerance, asOf: targets.asOf, rows: targets.rows, confirmedAt: input.plan.targetsConfirmedAt },
      variation,
    };
  }

  /**
   * Deposits minus withdrawals in `month`, when every broker's statement
   * covers the whole month; otherwise null and the trades stand in.
   */
  private statementFlow(input: Awaited<ReturnType<InvestimentosConferencia["inputs"]>>, month: string): bigint | null {
    if (input.brokers.size === 0) return null;
    const start = `${month}-01`;
    const end = month === input.today.slice(0, 7) ? input.today : lastDay(month);
    for (const periods of input.brokers.values()) {
      const merged = periods.toSorted((a, b) => (a.start < b.start ? -1 : 1));
      let cursor = start;
      for (const p of merged) {
        if (p.start > cursor) break;
        if (p.end >= cursor) cursor = nextDay(p.end);
      }
      if (cursor <= end) return null;
    }
    let flow = 0n;
    for (const line of input.cash) {
      if (line.date < start || line.date > end) continue;
      const kind = classifyLine(line);
      if (kind === "deposit" || kind === "withdrawal") flow += parseFixed(line.amount, MONEY);
    }
    return flow;
  }

  // ------------------------------------------------------------- decisions

  /** The person says the provento came, how much and when. Recorded as manual, never as a statement. */
  async confirmManual(userId: string, input: { eventId: string; amount: string; date: string; note?: string | null }) {
    const known = await this.inputs(userId);
    if (!known.events.some((e) => e.id === input.eventId)) throw new NotFoundException("Provento não encontrado.");
    await this.db
      .insert(dividendConfirmations)
      .values({ userId, eventId: input.eventId, amount: input.amount, date: input.date, note: input.note ?? null })
      .onConflictDoUpdate({
        target: [dividendConfirmations.userId, dividendConfirmations.eventId],
        set: { amount: input.amount, date: input.date, note: input.note ?? null },
      });
    await this.conference.audit(userId, { actor: "user", userId }, { action: "credit.confirmed-manually", subject: eventRef(input.eventId), after: input });
    await this.afterChange(userId);
    return { ok: true as const };
  }

  async undoManual(userId: string, eventId: string) {
    const removed = await this.db
      .delete(dividendConfirmations)
      .where(and(eq(dividendConfirmations.userId, userId), eq(dividendConfirmations.eventId, eventId)))
      .returning();
    if (removed.length === 0) throw new NotFoundException("Confirmação não encontrada.");
    await this.conference.audit(userId, { actor: "user", userId }, { action: "credit.manual-undone", subject: eventRef(eventId), before: removed[0] });
    await this.afterChange(userId);
    return { ok: true as const };
  }

  /** Accepts a proposal: the chosen statement line becomes the evidence of the provento. */
  async acceptProposal(userId: string, issueId: string, lineId?: string | null) {
    const [issue] = (await this.conference.issues(userId, { module: "investimentos", status: "all" })).filter((i) => i.id === issueId);
    const proposal = issue?.proposal as { action: string; effect: { eventId: string; candidates: string[] } } | null | undefined;
    if (!issue || proposal?.action !== "choose-between-similar") throw new NotFoundException("Esta pendência não tem proposta.");
    const chosen = lineId ?? (proposal.effect.candidates.length === 1 ? proposal.effect.candidates[0] : null);
    if (!chosen || !proposal.effect.candidates.includes(chosen)) throw new BadRequestException("Escolha um dos créditos sugeridos.");
    const [line] = await this.db.select().from(cashLines).where(and(eq(cashLines.id, chosen), eq(cashLines.userId, userId)));
    if (!line) throw new NotFoundException("Crédito não encontrado.");
    const taken = await this.conference.links(userId, { module: "investimentos", active: true, ref: lineRef(chosen) });
    if (taken.length > 0) throw new BadRequestException("Este crédito já está ligado a outro provento.");
    await this.conference.link(userId, { module: "investimentos", kind: CREDIT_LINK, leftRef: lineRef(chosen), rightRef: eventRef(proposal.effect.eventId) }, { actor: "user", userId });
    await this.conference.decide(userId, issue.id, { action: "resolve" }, { actor: "user", userId }, "Crédito vinculado.");
    await this.afterChange(userId);
    return { ok: true as const };
  }

  /** Lines a provento could be matched to by hand: credits not yet linked. */
  async freeCredits(userId: string) {
    const active = await this.conference.links(userId, { module: "investimentos", active: true });
    const taken = new Set(active.filter((l) => l.kind === CREDIT_LINK).map((l) => l.leftRef.slice(LINE_PREFIX.length)));
    const lines = await this.db.select().from(cashLines).where(eq(cashLines.userId, userId)).orderBy(desc(cashLines.date));
    return lines.filter((l) => !taken.has(l.id) && parseFixed(l.amount, MONEY) > 0n).slice(0, 200);
  }
}

function prevMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

function lastDay(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
