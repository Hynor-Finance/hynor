import { BadRequestException, Controller, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { WithoutSubscription } from "../billing/subscription.guard.ts";
import { AUTHORIZATION_KINDS } from "../db/schema.ts";
import { ConsentService, type AuthorizationKind } from "./consent.service.ts";

function kindOf(value: string): AuthorizationKind {
  if (!(AUTHORIZATION_KINDS as readonly string[]).includes(value)) throw new BadRequestException("Autorização desconhecida.");
  return value as AuthorizationKind;
}

/** Permissions (p. 29). Revoking works even without an active plan. */
@Controller("authorizations")
export class ConsentController {
  constructor(@Inject(ConsentService) private readonly consent: ConsentService) {}

  @WithoutSubscription()
  @Get()
  list(@Auth() { user }: AuthContext) {
    return this.consent.list(user.id);
  }

  @Post(":kind/grant")
  @HttpCode(200)
  grant(@Auth() { user }: AuthContext, @Param("kind") kind: string) {
    return this.consent.grant(user.id, kindOf(kind));
  }

  @WithoutSubscription()
  @Post(":kind/revoke")
  @HttpCode(200)
  revoke(@Auth() { user }: AuthContext, @Param("kind") kind: string) {
    return this.consent.revoke(user.id, kindOf(kind));
  }
}
