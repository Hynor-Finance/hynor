import { Controller, Get } from "@nestjs/common";

import { initialsOf } from "./auth.controller.ts";
import type { AuthContext } from "./auth.service.ts";
import { WithoutSubscription } from "../billing/subscription.guard.ts";
import { Auth } from "./session.guard.ts";

const ROLE_LABEL = { owner: "Proprietário da instalação", member: "Hynor Cloud" } as const;

/**
 * `/profile`, in the exact shape of the dashboard's `Profile` type, so the
 * front swaps the mock for this route without touching the card.
 */
@WithoutSubscription()
@Controller("profile")
export class ProfileController {
  @Get()
  profile(@Auth() { user }: AuthContext) {
    return {
      name: user.name,
      email: user.email,
      planLabel: ROLE_LABEL[user.role],
      memberSince: user.createdAt.toISOString(),
      initials: initialsOf(user.name),
      twoFactorEnabled: Boolean(user.totpSecret),
      // Broker connections arrive with the import stage.
      brokers: [] as { id: string; name: string; connectedAt: string }[],
    };
  }
}
