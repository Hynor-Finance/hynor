/**
 * The conferência engine (`docs/conferencia.md`). Products call it; it never
 * reads product tables. Every method takes the workspace explicitly and an
 * optional transaction, so a product writes its rows and the engine's in one
 * commit.
 */

import { NotFoundException } from "@nestjs/common";
import { and, desc, eq, inArray, isNull, lte, ne, notInArray, or, sql } from "drizzle-orm";

import type { Database } from "../db/database.ts";
import {
  auditEvents,
  conferenceClosings,
  conferenceIssues,
  conferenceLinks,
  conferenceRuns,
  conferenceSources,
  type ConferenceClosing,
  type ConferenceIssue,
  type ConferenceLink,
  type ConferenceSource,
} from "../db/schema.ts";
import { assertPermitted, type Action } from "./autonomy.ts";
import { coverageOf, mergePeriods, monthBounds, type Coverage, type Day, type Period } from "./coverage.ts";
import { diffTotals, type Totals } from "./diff.ts";
import { fingerprint } from "./fingerprint.ts";
import { RULE_VERSIONS } from "./rules.ts";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;
export type Module = ConferenceSource["module"];
export type Actor = { actor: "user"; userId: string } | { actor: "hynor" };

export type IssueInput = {
  module: Module;
  key: string;
  kind: string;
  severity: ConferenceIssue["severity"];
  title: string;
  detail?: string;
  subject?: string | null;
  evidence?: Record<string, unknown>;
  proposal?: { action: Action; effect: Record<string, unknown> } | null;
};

/** What a product does when one of its links is undone: restore the records it had merged. */
export type LinkHandler = (tx: Tx, link: ConferenceLink) => Promise<void>;

export type SubjectCoverage = Coverage & { subject: string; label: string; sources: number };

const HYNOR: Actor = { actor: "hynor" };

/** The engine itself, free of Nest so the database tests can build it directly. */
export class ConferenceEngine {
  private readonly linkHandlers = new Map<string, LinkHandler>();
  protected readonly db: Database;

  // No parameter properties: the tests run this file through Node's type stripping.
  constructor(db: Database) {
    this.db = db;
  }

  // ----------------------------------------------------------------- audit

  async audit(
    workspaceId: string,
    by: Actor,
    event: { action: string; subject?: string | null; before?: unknown; after?: unknown; ruleVersion?: string | null },
    tx: Executor = this.db,
  ): Promise<void> {
    await tx.insert(auditEvents).values({
      workspaceId,
      actor: by.actor,
      actorUserId: by.actor === "user" ? by.userId : null,
      action: event.action,
      subject: event.subject ?? null,
      before: event.before ?? null,
      after: event.after ?? null,
      ruleVersion: event.ruleVersion ?? null,
    });
  }

  async auditLog(workspaceId: string, limit = 100) {
    return this.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, workspaceId))
      .orderBy(desc(auditEvents.id))
      .limit(Math.min(Math.max(limit, 1), 500));
  }

  // --------------------------------------------------------------- sources

  /**
   * Registers where data came from and which days it covers. The same file
   * again (same fingerprint) is not a new source: `repeated` says so, and a
   * withdrawn one comes back.
   */
  async recordSource(
    workspaceId: string,
    input: { module: Module; subject: string; kind: ConferenceSource["kind"]; label: string; period: Period; content: unknown; ref?: string | null },
    by: Actor,
    tx: Executor = this.db,
  ): Promise<{ source: ConferenceSource; repeated: boolean }> {
    const hash = fingerprint({ subject: input.subject, content: input.content });
    const [created] = await tx
      .insert(conferenceSources)
      .values({
        workspaceId,
        module: input.module,
        subject: input.subject,
        kind: input.kind,
        label: input.label,
        periodStart: input.period.start,
        periodEnd: input.period.end,
        fingerprint: hash,
        ref: input.ref ?? null,
      })
      .onConflictDoNothing()
      .returning();
    if (created) {
      await this.audit(workspaceId, by, { action: "source.recorded", subject: input.subject, after: { id: created.id, label: input.label, period: input.period } }, tx);
      return { source: created, repeated: false };
    }
    const [existing] = await tx
      .select()
      .from(conferenceSources)
      .where(and(eq(conferenceSources.workspaceId, workspaceId), eq(conferenceSources.module, input.module), eq(conferenceSources.fingerprint, hash)));
    if (existing!.withdrawnAt) {
      const [back] = await tx
        .update(conferenceSources)
        .set({ withdrawnAt: null, ref: input.ref ?? existing!.ref, label: input.label })
        .where(eq(conferenceSources.id, existing!.id))
        .returning();
      await this.audit(workspaceId, by, { action: "source.restored", subject: input.subject, after: { id: back!.id } }, tx);
      return { source: back!, repeated: false };
    }
    return { source: existing!, repeated: true };
  }

  /** The product record behind a source is gone (an import undone): the days it covered are no longer covered. */
  async withdrawSource(workspaceId: string, ref: string, by: Actor, tx: Executor = this.db): Promise<void> {
    const rows = await tx
      .update(conferenceSources)
      .set({ withdrawnAt: new Date() })
      .where(and(eq(conferenceSources.workspaceId, workspaceId), eq(conferenceSources.ref, ref), isNull(conferenceSources.withdrawnAt)))
      .returning({ id: conferenceSources.id, subject: conferenceSources.subject });
    for (const row of rows) await this.audit(workspaceId, by, { action: "source.withdrawn", subject: row.subject, before: { id: row.id, ref } }, tx);
  }

  /** Every live source period per subject, merged: "is this day inside a statement?" */
  async sourcePeriods(workspaceId: string, module: Module, tx: Executor = this.db): Promise<Map<string, Period[]>> {
    const rows = await tx
      .select({ subject: conferenceSources.subject, start: conferenceSources.periodStart, end: conferenceSources.periodEnd })
      .from(conferenceSources)
      .where(and(eq(conferenceSources.workspaceId, workspaceId), eq(conferenceSources.module, module), isNull(conferenceSources.withdrawnAt)));
    const out = new Map<string, Period[]>();
    for (const row of rows) out.set(row.subject, [...(out.get(row.subject) ?? []), { start: row.start, end: row.end }]);
    for (const [subject, periods] of out) out.set(subject, mergePeriods(periods));
    return out;
  }

  /** Coverage per subject of a module between two days. Subjects with no source at all are passed in `expected`. */
  async coverage(
    workspaceId: string,
    module: Module,
    range: Period,
    expected: { subject: string; label: string }[] = [],
    tx: Executor = this.db,
  ): Promise<SubjectCoverage[]> {
    const rows = await tx
      .select()
      .from(conferenceSources)
      .where(and(eq(conferenceSources.workspaceId, workspaceId), eq(conferenceSources.module, module), isNull(conferenceSources.withdrawnAt)));
    const subjects = new Map<string, { label: string; periods: Period[] }>();
    for (const item of expected) subjects.set(item.subject, { label: item.label, periods: [] });
    for (const row of rows) {
      const entry = subjects.get(row.subject) ?? { label: row.label, periods: [] };
      entry.periods.push({ start: row.periodStart, end: row.periodEnd });
      subjects.set(row.subject, entry);
    }
    return [...subjects.entries()]
      .map(([subject, { label, periods }]) => ({ subject, label, sources: periods.length, ...coverageOf(periods, range.start, range.end) }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }

  // ---------------------------------------------------------------- issues

  /**
   * Opens an issue, or updates the open one with the same key. A resolved or
   * dismissed issue stays closed while its evidence is the same — the routine
   * that finds it again does not bother the person again — and reopens when
   * the evidence changes.
   */
  async raise(workspaceId: string, input: IssueInput, tx: Executor = this.db): Promise<{ issue: ConferenceIssue; opened: boolean }> {
    const evidence = input.evidence ?? {};
    const evidenceHash = fingerprint(evidence);
    const values = {
      module: input.module,
      kind: input.kind,
      severity: input.severity,
      title: input.title,
      detail: input.detail ?? "",
      subject: input.subject ?? null,
      evidence,
      evidenceHash,
      proposal: input.proposal ?? null,
    };
    const [created] = await tx
      .insert(conferenceIssues)
      .values({ workspaceId, key: input.key, ...values })
      .onConflictDoNothing()
      .returning();
    if (created) {
      await this.audit(workspaceId, HYNOR, { action: "issue.opened", subject: input.key, after: { title: input.title, severity: input.severity } }, tx);
      return { issue: created, opened: true };
    }
    const [existing] = await tx
      .select()
      .from(conferenceIssues)
      .where(and(eq(conferenceIssues.workspaceId, workspaceId), eq(conferenceIssues.key, input.key)));
    const closed = existing!.status === "resolved" || existing!.status === "dismissed";
    if (existing!.evidenceHash === evidenceHash) return { issue: existing!, opened: false };

    const [updated] = await tx
      .update(conferenceIssues)
      .set({
        ...values,
        updatedAt: new Date(),
        ...(closed ? { status: "open" as const, resolution: null, resolvedBy: null, resolvedAt: null, deferredUntil: null } : {}),
      })
      .where(eq(conferenceIssues.id, existing!.id))
      .returning();
    if (closed) await this.audit(workspaceId, HYNOR, { action: "issue.reopened", subject: input.key, before: existing!.evidence, after: evidence }, tx);
    return { issue: updated!, opened: closed };
  }

  /**
   * A routine's full answer for one scope (keys starting with `prefix`): what
   * it lists is raised, and what it no longer finds is resolved by Hynor.
   */
  async syncIssues(workspaceId: string, prefix: string, found: IssueInput[], tx: Executor = this.db) {
    const keys = found.map((issue) => issue.key);
    if (keys.some((key) => !key.startsWith(prefix))) throw new Error(`Toda pendência de ${prefix} precisa começar com o prefixo.`);
    let opened = 0;
    for (const issue of found) if ((await this.raise(workspaceId, issue, tx)).opened) opened += 1;
    const stale = await tx
      .update(conferenceIssues)
      .set({ status: "resolved", resolvedBy: "hynor", resolution: "Não se aplica mais.", resolvedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(conferenceIssues.workspaceId, workspaceId),
          sql`${conferenceIssues.key} LIKE ${`${prefix.replace(/[\\%_]/g, "\\$&")}%`}`,
          inArray(conferenceIssues.status, ["open", "deferred"]),
          keys.length > 0 ? notInArray(conferenceIssues.key, keys) : sql`true`,
        ),
      )
      .returning({ key: conferenceIssues.key });
    for (const row of stale) await this.audit(workspaceId, HYNOR, { action: "issue.resolved", subject: row.key, after: { by: "hynor" } }, tx);
    return { opened, resolved: stale.length };
  }

  /** Open issues, plus deferred ones whose date has come. */
  async issues(workspaceId: string, filter: { module?: Module; status?: "open" | "all" } = {}, today: Day = new Date().toISOString().slice(0, 10)) {
    const conditions = [eq(conferenceIssues.workspaceId, workspaceId)];
    if (filter.module) conditions.push(eq(conferenceIssues.module, filter.module));
    if (filter.status !== "all") {
      conditions.push(
        or(
          eq(conferenceIssues.status, "open"),
          and(eq(conferenceIssues.status, "deferred"), lte(conferenceIssues.deferredUntil, today)),
        )!,
      );
    }
    return this.db
      .select()
      .from(conferenceIssues)
      .where(and(...conditions))
      .orderBy(sql`case ${conferenceIssues.severity} when 'blocking' then 0 when 'warning' then 1 else 2 end`, desc(conferenceIssues.updatedAt));
  }

  private async issueOf(workspaceId: string, id: string, tx: Executor): Promise<ConferenceIssue> {
    const [issue] = await tx
      .select()
      .from(conferenceIssues)
      .where(and(eq(conferenceIssues.workspaceId, workspaceId), eq(conferenceIssues.id, id)));
    if (!issue) throw new NotFoundException("Pendência não encontrada.");
    return issue;
  }

  async decide(
    workspaceId: string,
    id: string,
    decision: { action: "resolve" | "dismiss" } | { action: "defer"; until: Day },
    by: Actor,
    resolution: string | null = null,
  ): Promise<ConferenceIssue> {
    return this.db.transaction(async (tx) => {
      const issue = await this.issueOf(workspaceId, id, tx);
      const now = new Date();
      const set =
        decision.action === "defer"
          ? { status: "deferred" as const, deferredUntil: decision.until, updatedAt: now }
          : {
              status: decision.action === "resolve" ? ("resolved" as const) : ("dismissed" as const),
              resolution,
              resolvedBy: by.actor,
              resolvedAt: now,
              updatedAt: now,
            };
      const [updated] = await tx.update(conferenceIssues).set(set).where(eq(conferenceIssues.id, issue.id)).returning();
      await this.audit(workspaceId, by, { action: `issue.${decision.action}`, subject: issue.key, before: { status: issue.status }, after: set }, tx);
      return updated!;
    });
  }

  // ----------------------------------------------------------------- links

  onUndo(kind: string, handler: LinkHandler): void {
    this.linkHandlers.set(kind, handler);
  }

  /**
   * Links two records. Hynor links on its own only what `matching` calls
   * unambiguous (`link-unambiguous`); a person's choice between candidates
   * is the confirmation of `choose-between-similar`.
   */
  async link(
    workspaceId: string,
    input: { module: Module; kind: string; leftRef: string; rightRef: string; note?: string | null },
    by: Actor,
    tx: Executor = this.db,
  ): Promise<ConferenceLink> {
    assertPermitted(by.actor === "hynor" ? "link-unambiguous" : "choose-between-similar", by.actor === "user");
    const [created] = await tx
      .insert(conferenceLinks)
      .values({
        workspaceId,
        ...input,
        note: input.note ?? null,
        origin: by.actor === "hynor" ? "automatic" : "user",
        ruleVersion: RULE_VERSIONS.matching,
      })
      .onConflictDoNothing()
      .returning();
    if (created) {
      await this.audit(workspaceId, by, { action: "link.created", subject: `${input.leftRef}↔${input.rightRef}`, after: { kind: input.kind }, ruleVersion: RULE_VERSIONS.matching }, tx);
      return created;
    }
    const [existing] = await tx
      .select()
      .from(conferenceLinks)
      .where(
        and(
          eq(conferenceLinks.workspaceId, workspaceId),
          eq(conferenceLinks.kind, input.kind),
          eq(conferenceLinks.leftRef, input.leftRef),
          eq(conferenceLinks.rightRef, input.rightRef),
          eq(conferenceLinks.active, true),
        ),
      );
    return existing!;
  }

  async links(workspaceId: string, filter: { module?: Module; active?: boolean; ref?: string } = {}) {
    const conditions = [eq(conferenceLinks.workspaceId, workspaceId)];
    if (filter.module) conditions.push(eq(conferenceLinks.module, filter.module));
    if (filter.active !== undefined) conditions.push(eq(conferenceLinks.active, filter.active));
    if (filter.ref) conditions.push(or(eq(conferenceLinks.leftRef, filter.ref), eq(conferenceLinks.rightRef, filter.ref))!);
    return this.db.select().from(conferenceLinks).where(and(...conditions)).orderBy(desc(conferenceLinks.createdAt));
  }

  /** Undoes a link: the product restores its records (`onUndo`) in the same transaction. */
  async undoLink(workspaceId: string, id: string, by: Actor): Promise<ConferenceLink> {
    return this.db.transaction(async (tx) => {
      const [link] = await tx
        .select()
        .from(conferenceLinks)
        .where(and(eq(conferenceLinks.workspaceId, workspaceId), eq(conferenceLinks.id, id)));
      if (!link) throw new NotFoundException("Vínculo não encontrado.");
      if (!link.active) return link;
      const [undone] = await tx
        .update(conferenceLinks)
        .set({ active: false, undoneAt: new Date() })
        .where(eq(conferenceLinks.id, link.id))
        .returning();
      await this.linkHandlers.get(link.kind)?.(tx, undone!);
      await this.audit(workspaceId, by, { action: "link.undone", subject: `${link.leftRef}↔${link.rightRef}`, before: { kind: link.kind, origin: link.origin } }, tx);
      return undone!;
    });
  }

  // --------------------------------------------------------------- closings

  /**
   * Closes `period` with what the product computed. Inputs identical to the
   * latest version's (`inputHash`) return that version: a repeated file makes
   * no new version and no new notice. Anything else becomes version n+1, with
   * the totals that changed.
   *
   * `closed` only when every subject in scope (`expected`) covers the whole month and no
   * blocking issue of the module is open; otherwise a preview that lists what
   * is missing.
   */
  async close(
    workspaceId: string,
    input: {
      module: Module;
      period: string;
      totals: Totals;
      inputs: unknown;
      expected: { subject: string; label: string }[];
      cutoff?: Day;
    },
    tx: Executor = this.db,
  ): Promise<{ closing: ConferenceClosing; created: boolean }> {
    const bounds = monthBounds(input.period);
    // The perimeter is what the person chose: an account outside it never holds the month back.
    const scope = new Set(input.expected.map((e) => e.subject));
    const coverage = (await this.coverage(workspaceId, input.module, bounds, input.expected, tx)).filter((c) => scope.has(c.subject));
    const blocking = await tx
      .select({ key: conferenceIssues.key, title: conferenceIssues.title })
      .from(conferenceIssues)
      .where(
        and(
          eq(conferenceIssues.workspaceId, workspaceId),
          eq(conferenceIssues.module, input.module),
          eq(conferenceIssues.severity, "blocking"),
          inArray(conferenceIssues.status, ["open", "deferred"]),
        ),
      );
    const missing = [
      ...coverage
        .filter((c) => !c.complete)
        .map((c) => ({ kind: "coverage", subject: c.subject, label: c.label, coveredUntil: c.coveredUntil, gaps: c.gaps })),
      ...blocking.map((issue) => ({ kind: "issue", key: issue.key, title: issue.title })),
    ];
    const status = missing.length === 0 ? ("closed" as const) : ("preview" as const);
    const ruleVersion = RULE_VERSIONS.closing;
    const inputHash = fingerprint({ inputs: input.inputs, totals: input.totals, coverage, missing, ruleVersion });

    const [latest] = await tx
      .select()
      .from(conferenceClosings)
      .where(and(eq(conferenceClosings.workspaceId, workspaceId), eq(conferenceClosings.module, input.module), eq(conferenceClosings.period, input.period)))
      .orderBy(desc(conferenceClosings.version))
      .limit(1);
    if (latest?.inputHash === inputHash) return { closing: latest, created: false };

    const coveredUntil = coverage.map((c) => c.coveredUntil).filter((d): d is Day => d !== null);
    const cutoff = input.cutoff ?? (status === "closed" ? bounds.end : (coveredUntil.toSorted()[0] ?? bounds.start));
    const [closing] = await tx
      .insert(conferenceClosings)
      .values({
        workspaceId,
        module: input.module,
        period: input.period,
        version: (latest?.version ?? 0) + 1,
        status,
        cutoff,
        ruleVersion,
        inputHash,
        totals: input.totals,
        coverage,
        missing,
        changes: diffTotals((latest?.totals as Totals | undefined) ?? null, input.totals),
      })
      .returning();
    await this.audit(
      workspaceId,
      HYNOR,
      { action: `closing.${status}`, subject: `${input.module}:${input.period}`, after: { version: closing!.version, cutoff }, ruleVersion },
      tx,
    );
    return { closing: closing!, created: true };
  }

  async closings(workspaceId: string, filter: { module?: Module; period?: string } = {}) {
    const conditions = [eq(conferenceClosings.workspaceId, workspaceId)];
    if (filter.module) conditions.push(eq(conferenceClosings.module, filter.module));
    if (filter.period) conditions.push(eq(conferenceClosings.period, filter.period));
    return this.db
      .select()
      .from(conferenceClosings)
      .where(and(...conditions))
      .orderBy(desc(conferenceClosings.period), desc(conferenceClosings.version));
  }

  // ----------------------------------------------------------------- runs

  /**
   * Runs a routine once per input. The same input again returns the first
   * result without running: no duplicated records, no second message. A
   * failed run may be retried.
   */
  async runOnce<T>(
    workspaceId: string,
    routine: string,
    trigger: "import" | "schedule" | "issue" | "manual",
    input: unknown,
    work: () => Promise<T>,
  ): Promise<{ result: T | null; ran: boolean }> {
    const inputHash = fingerprint(input);
    const [claimed] = await this.db
      .insert(conferenceRuns)
      .values({ workspaceId, routine, trigger, inputHash })
      .onConflictDoUpdate({
        target: [conferenceRuns.workspaceId, conferenceRuns.routine, conferenceRuns.inputHash],
        set: { status: "running", createdAt: new Date(), finishedAt: null },
        setWhere: eq(conferenceRuns.status, "failed"),
      })
      .returning();
    if (!claimed) {
      const [previous] = await this.db
        .select()
        .from(conferenceRuns)
        .where(and(eq(conferenceRuns.workspaceId, workspaceId), eq(conferenceRuns.routine, routine), eq(conferenceRuns.inputHash, inputHash)));
      return { result: (previous?.result as T | null) ?? null, ran: false };
    }
    try {
      const result = await work();
      await this.db
        .update(conferenceRuns)
        .set({ status: "done", result: (result ?? null) as never, finishedAt: new Date() })
        .where(eq(conferenceRuns.id, claimed.id));
      return { result, ran: true };
    } catch (error) {
      await this.db
        .update(conferenceRuns)
        .set({ status: "failed", result: { error: error instanceof Error ? error.message : String(error) }, finishedAt: new Date() })
        .where(and(eq(conferenceRuns.id, claimed.id), ne(conferenceRuns.status, "done")));
      throw error;
    }
  }
}
