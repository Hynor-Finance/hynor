/**
 * Subscriptions by hand, while no payment provider is plugged in
 * (`docs/12-cloud.md`, "Provedor de pagamento").
 *
 *   node dist/cli/subscription.js ver      email@x.com
 *   node dist/cli/subscription.js ativar   email@x.com [--oferta financas|investimentos|conjunto] [--plano mensal|anual] [--ate AAAA-MM-DD]
 *   node dist/cli/subscription.js cancelar email@x.com
 *
 * `ativar` without `--ate` pays one period from today (1 or 12 months).
 * `cancelar` keeps access until the end of the paid period; data stays.
 */

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import { accessOf } from "../billing/access.ts";
import { PLANS, planFor, type Offer, type Plan } from "../billing/plans.ts";
import { subscriptions, users } from "../db/schema.ts";

const INTERVAL_OF: Record<string, "month" | "year"> = { mensal: "month", anual: "year" };
const OFFER_OF: Record<string, Offer> = { financas: "financas", investimentos: "investimentos", conjunto: "personal" };

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

async function main() {
  const [command, rawEmail, ...rest] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();
  if (!command || !email || !["ver", "ativar", "cancelar"].includes(command)) {
    fail("Uso: subscription.js ver|ativar|cancelar email@x.com [--oferta financas|investimentos|conjunto] [--plano mensal|anual] [--ate AAAA-MM-DD]");
  }
  if (!process.env.DATABASE_URL) fail("DATABASE_URL não definida. Rode dentro do container: docker compose exec api …");

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const db = drizzle(pool);
  try {
    const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, email));
    if (!user) fail(`Nenhuma conta com o e-mail ${email}.`);
    const [current] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id));

    if (command === "ativar") {
      const interval = INTERVAL_OF[option(rest, "--plano") ?? "mensal"] ?? fail("--plano deve ser mensal ou anual.");
      const offer = OFFER_OF[option(rest, "--oferta") ?? "conjunto"] ?? fail("--oferta deve ser financas, investimentos ou conjunto.");
      const plan: Plan = planFor(offer, interval);
      const until = option(rest, "--ate");
      if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) fail("--ate deve ser AAAA-MM-DD.");
      const currentPeriodEnd = until ? new Date(`${until}T23:59:59-03:00`) : addMonths(new Date(), PLANS[plan].months);
      const values = { plan, status: "active" as const, currentPeriodEnd, provider: "manual", updatedAt: new Date() };
      await db
        .insert(subscriptions)
        .values({ userId: user.id, ...values })
        .onConflictDoUpdate({ target: subscriptions.userId, set: values });
    } else if (command === "cancelar") {
      if (!current) fail("Esta conta não tem assinatura.");
      await db.update(subscriptions).set({ status: "canceled", updatedAt: new Date() }).where(eq(subscriptions.userId, user.id));
    }

    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id));
    console.log(`Conta: ${user.name} <${email}>`);
    if (!row) return console.log("Sem assinatura.");
    console.log(`Plano: ${PLANS[row.plan].label} · status: ${row.status} · acesso: ${accessOf(row, new Date())}`);
    console.log(`Pago até: ${row.currentPeriodEnd?.toISOString() ?? "—"}`);
  } finally {
    await pool.end();
  }
}

await main();
