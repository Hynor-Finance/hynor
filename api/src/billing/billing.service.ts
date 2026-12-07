import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { eq } from "drizzle-orm";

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

  checkout(user: User, plan: Plan) {
    this.requireCloud();
    return this.provider.checkout(user, plan);
  }

  async portal(user: User) {
    this.requireCloud();
    const subscription = await this.get(user.id);
    if (!subscription) return this.provider.checkout(user, "cloud-monthly");
    return this.provider.portal(user, subscription);
  }

  /** A verified provider event: the subscription row follows it. */
  async apply(event: BillingEvent): Promise<void> {
    const values = {
      plan: event.plan,
      status: event.status,
      currentPeriodEnd: event.currentPeriodEnd,
      provider: this.provider.name,
      providerCustomerId: event.providerCustomerId,
      providerSubscriptionId: event.providerSubscriptionId,
      updatedAt: new Date(),
    };
    await this.db
      .insert(subscriptions)
      .values({ userId: event.userId, ...values })
      .onConflictDoUpdate({ target: subscriptions.userId, set: values });
  }

  /** Before an account is deleted: no charge after it is gone. */
  async cancelFor(userId: string): Promise<void> {
    const subscription = await this.get(userId);
    if (subscription && subscription.status !== "canceled") await this.provider.cancel(subscription);
  }
}
