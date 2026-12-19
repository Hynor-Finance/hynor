/**
 * The engine against a real Postgres, with the migrations and RLS applied.
 * Runs only with TEST_DATABASE_URL (a throwaway database whose role has no
 * SUPERUSER and no BYPASSRLS); skipped otherwise.
 *
 *   TEST_DATABASE_URL=postgres://app:app@127.0.0.1:5544/hynor node --test src/conference/conference.db.test.ts
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";

import type { Database } from "../db/database.ts";
import { migrateLocked } from "../db/migrate.ts";
import * as schema from "../db/schema.ts";
import { TenantPool, tenantScope } from "../db/tenant.ts";
import { ConferenceEngine } from "./engine.ts";

const url = process.env.TEST_DATABASE_URL;

describe("motor de conferência no banco", { skip: !url && "defina TEST_DATABASE_URL" }, () => {
  let pool: TenantPool;
  let db: Database;
  let engine: ConferenceEngine;
  let ana: string;
  let beto: string;
  const me = () => ({ actor: "user" as const, userId: ana });

  before(async () => {
    pool = new TenantPool({ connectionString: url, max: 4 });
    await migrateLocked(pool);
    db = drizzle(pool, { schema });
    engine = new ConferenceEngine(db);
    const stamp = Date.now();
    const make = async (name: string) => {
      const [user] = await db
        .insert(schema.users)
        .values({ name, email: `${name}-${stamp}@teste.com`, passwordHash: "x", role: "member" })
        .returning();
      await db.insert(schema.workspaces).values({ id: user!.id, kind: "personal", name: "Pessoal", ownerUserId: user!.id });
      await db.insert(schema.workspaceMembers).values({ workspaceId: user!.id, userId: user!.id, role: "owner" });
      return user!.id;
    };
    ana = await make("ana");
    beto = await make("beto");
  });

  after(async () => {
    await db.delete(schema.users).where(sql`${schema.users.id} in (${ana}, ${beto})`);
    await pool.end();
  });

  it("o mesmo arquivo duas vezes é uma fonte só; desfeito, a cobertura encolhe", () =>
    tenantScope(ana, async () => {
      const input = {
        module: "financas" as const,
        subject: "account:a1",
        kind: "import" as const,
        label: "Nubank",
        period: { start: "2026-12-01", end: "2026-12-15" },
        content: [["2026-12-01", "-10.00", "x1"]],
        ref: "financas.imports:i1",
      };
      assert.equal((await engine.recordSource(ana, input, me())).repeated, false);
      assert.equal((await engine.recordSource(ana, input, me())).repeated, true);
      const [cov] = await engine.coverage(ana, "financas", { start: "2026-12-01", end: "2026-12-31" });
      assert.equal(cov!.coveredUntil, "2026-12-15");
      await engine.withdrawSource(ana, "financas.imports:i1", me());
      const [gone] = await engine.coverage(ana, "financas", { start: "2026-12-01", end: "2026-12-31" }, [{ subject: "account:a1", label: "Nubank" }]);
      assert.equal(gone!.coveredUntil, null);
      // Importar de novo traz a mesma fonte de volta.
      assert.equal((await engine.recordSource(ana, input, me())).repeated, false);
    }));

  it("pendência: mesma chave não duplica, resolvida não reabre com a mesma evidência, reabre com outra", () =>
    tenantScope(ana, async () => {
      const issue = { module: "financas" as const, key: "financas:energia:2027-01", kind: "difference", severity: "warning" as const, title: "Energia veio R$ 13,00 acima", evidence: { previsto: "161.00", real: "174.00" } };
      assert.equal((await engine.raise(ana, issue)).opened, true);
      const again = await engine.raise(ana, issue);
      assert.equal(again.opened, false);
      await engine.decide(ana, again.issue.id, { action: "resolve" }, me(), "Confere.");
      assert.equal((await engine.raise(ana, issue)).opened, false);
      assert.equal((await engine.issues(ana)).length, 0);
      assert.equal((await engine.raise(ana, { ...issue, evidence: { previsto: "161.00", real: "180.00" } })).opened, true);
      assert.equal((await engine.issues(ana)).length, 1);
      // A rotina não encontra mais nada no escopo: a Hynor resolve.
      assert.deepEqual(await engine.syncIssues(ana, "financas:energia:", []), { opened: 0, resolved: 1 });
    }));

  it("fechamento: mesma entrada não cria versão; arquivo tardio cria a seguinte só com o que mudou", () =>
    tenantScope(ana, async () => {
      const base = { module: "financas" as const, period: "2026-11", expected: [{ subject: "account:a2", label: "Itaú" }] };
      const first = await engine.close(ana, { ...base, totals: { despesas: "1823.51" }, inputs: ["v1"] });
      assert.equal(first.closing.version, 1);
      assert.equal(first.closing.status, "preview");
      assert.equal((await engine.close(ana, { ...base, totals: { despesas: "1823.51" }, inputs: ["v1"] })).created, false);
      await engine.recordSource(ana, { module: "financas", subject: "account:a2", kind: "import", label: "Itaú", period: { start: "2026-11-01", end: "2026-11-30" }, content: ["nov"] }, me());
      const second = await engine.close(ana, { ...base, totals: { despesas: "1836.51" }, inputs: ["v2"] });
      assert.equal(second.closing.version, 2);
      assert.equal(second.closing.status, "closed");
      assert.deepEqual(second.closing.changes, [{ key: "despesas", before: "1823.51", after: "1836.51", delta: "13.00" }]);
    }));

  it("vínculo desfeito chama o produto e fica no histórico", () =>
    tenantScope(ana, async () => {
      let restored = "";
      engine.onUndo("payment-forecast", async (_tx, link) => {
        restored = link.leftRef;
      });
      const link = await engine.link(ana, { module: "financas", kind: "payment-forecast", leftRef: "tx:1", rightRef: "rec:1" }, me());
      const same = await engine.link(ana, { module: "financas", kind: "payment-forecast", leftRef: "tx:1", rightRef: "rec:1" }, me());
      assert.equal(same.id, link.id);
      await engine.undoLink(ana, link.id, me());
      assert.equal(restored, "tx:1");
      assert.equal((await engine.links(ana, { active: false })).length, 1);
    }));

  it("rotina com a mesma entrada roda uma vez", () =>
    tenantScope(ana, async () => {
      let runs = 0;
      const work = async () => ({ n: ++runs });
      await engine.runOnce(ana, "previsao", "import", { file: "f1" }, work);
      const second = await engine.runOnce(ana, "previsao", "import", { file: "f1" }, work);
      assert.equal(runs, 1);
      assert.equal(second.ran, false);
      assert.deepEqual(second.result, { n: 1 });
    }));

  it("auditoria só aceita acréscimo, e cada espaço só vê o seu", async () => {
    await tenantScope(ana, async () => {
      assert.ok((await engine.auditLog(ana)).length > 0);
      const updated = await db.update(schema.auditEvents).set({ action: "adulterado" }).where(eq(schema.auditEvents.workspaceId, ana)).returning();
      assert.equal(updated.length, 0);
      const deleted = await db.delete(schema.auditEvents).where(eq(schema.auditEvents.workspaceId, ana)).returning();
      assert.equal(deleted.length, 0);
    });
    await tenantScope(beto, async () => {
      assert.equal((await engine.auditLog(ana)).length, 0);
      assert.equal((await engine.issues(ana, { status: "all" })).length, 0);
      await assert.rejects(engine.raise(ana, { module: "financas", key: "intruso", kind: "x", severity: "info", title: "x" }));
    });
  });
});
