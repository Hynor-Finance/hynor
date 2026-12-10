import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { subscriptions, type Subscription, type User } from "../db/schema.ts";
import { accessOf, allows, type Access } from "./access.ts";
import { PLANS, type Plan } from "./plans.ts";
import { BILLING_PROVIDER, type BillingEvent, type BillingProvider } from "./provider.ts";

export type BillingView =
  | { edition: "self-hosted" }
  | {
      edition: "cloud";
      plan: Plan;
      status: Subscription["status"];
      currentPeriodEnd: string | null;
      access: Access;
      allowed: boolean;
      provider: string;
      plans: typeof PLANS;
    };

@Injectable()
export class BillingService {
  private readonly logger = new Logger("Billing");

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(BILLING_PROVIDER) private readonly provider: BillingProvider,
  ) {}

  async get(userId: string): Promise<Subscription | null> {
    const [row] = await this.db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
    return row ?? null;
  }

  async access(userId: string): Promise<Access> {
    return accessOf(await this.get(userId), new Date());
  }

  async view(userId: string): Promise<BillingView> {
    if (!this.config.cloud) return { edition: "self-hosted" };
    const subscription = await this.get(userId);
    const access = accessOf(subscription, new Date());
    return {
      edition: "cloud",
      plan: subscription?.plan ?? "cloud-monthly",
      status: subscription?.status ?? "pending",
      currentPeriodEnd: subscription?.currentPeriodEnd?.toISOString() ?? null,
      access,
      allowed: allows(access),
      provider: this.provider.name,
      plans: PLANS,
    };
  }

  private requireCloud(): void {
    if (!this.config.cloud) throw new NotFoundException("Assinatura só existe no Hynor Cloud.");
  }

  /**
   * Someone already paying goes to the portal instead: a second checkout would
   * mean a second subscription, charged twice.
   */
  async checkout(user: User, plan: Plan) {
    this.requireCloud();
    const subscription = await this.get(user.id);
    if (
      subscription?.provider === this.provider.name &&
      subscription.providerSubscriptionId &&
      allows(accessOf(subscription, new Date()))
    ) {
      return this.provider.portal(user, subscription);
    }
    const { url, providerCustomerId } = await this.provider.checkout(user, plan, subscription);
    // Stored before the person pays, so the webhook finds the account by it.
    const values = { provider: this.provider.name, providerCustomerId, updatedAt: new Date() };
    await this.db
      .insert(subscriptions)
      .values({ userId: user.id, plan, ...values })
      .onConflictDoUpdate({ target: subscriptions.userId, set: values });
    return { url };
  }

  async portal(user: User) {
    this.requireCloud();
    const subscription = await this.get(user.id);
    if (!subscription?.providerCustomerId) return this.checkout(user, subscription?.plan ?? "cloud-monthly");
    return this.provider.portal(user, subscription);
  }

  /** A provider webhook: verified, translated, applied. Unscoped: no session, no tenant. */
  async webhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<void> {
    if (!this.config.cloud) throw new NotFoundException();
    const event = await this.provider.parseWebhook(rawBody, headers);
    if (event) await this.apply(event);
  }

  /** A verified provider event: the subscription row follows it. */
  async apply(event: BillingEvent): Promise<void> {
    const [row] = await this.db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.provider, this.provider.name), eq(subscriptions.providerCustomerId, event.providerCustomerId)));
    if (!row) {
      // A customer created outside the Hynor (by hand in the Stripe Dashboard).
      this.logger.warn(`Evento para o cliente ${event.providerCustomerId}, que não pertence a nenhuma conta.`);
      return;
    }
    // A late event about an older subscription never overwrites the current one.
    const replacing = row.providerSubscriptionId !== null && row.providerSubscriptionId !== event.providerSubscriptionId;
    if (replacing && event.status !== "active" && event.status !== "past_due") return;

    await this.db
      .update(subscriptions)
      .set({
        plan: event.plan,
        status: event.status,
        currentPeriodEnd: event.currentPeriodEnd,
        providerSubscriptionId: event.providerSubscriptionId,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.userId, row.userId));
  }

  /** Before an account is deleted: no charge after it is gone. */
  async cancelFor(userId: string): Promise<void> {
    const subscription = await this.get(userId);
    if (subscription) await this.provider.cancel(subscription);
  }
}
