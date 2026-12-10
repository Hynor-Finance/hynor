import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UnauthorizedException } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { z } from "zod";

import { BillingService } from "../billing/billing.service.ts";
import { WithoutSubscription } from "../billing/subscription.guard.ts";
import { AttemptLimiter } from "../common/attempt-limiter.ts";
import { parseBody } from "../common/http.ts";
import { CONFIG, type Config } from "../config.ts";
import type { User } from "../db/schema.ts";
import { AuthService, type AuthContext } from "./auth.service.ts";
import { Auth, CHALLENGE_COOKIE, clientMeta, Cookies, Public } from "./session.guard.ts";

/**
 * Brute-force ceiling per IP for anything that checks a password or a code.
 * The IP can be forged when the dashboard is exposed directly, so each of these
 * routes also counts attempts per account — see `common/attempt-limiter.ts`.
 */
const STRICT = { default: { limit: 10, ttl: 60_000 } };

const email = z
  .email("Informe um e-mail válido.")
  .max(254)
  .transform((value) => value.trim().toLowerCase());

/**
 * 12 characters and no composition rules, per NIST 800-63B: length is what
 * resists guessing; "one uppercase and a symbol" mostly produces `Senha123!`.
 */
const newPassword = z
  .string()
  .min(12, "A senha precisa ter pelo menos 12 caracteres.")
  .max(256, "A senha pode ter no máximo 256 caracteres.");

const code = z.string().trim().min(6, "Informe o código.").max(20);

const SetupBody = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(80),
  email,
  password: newPassword,
});
const LoginBody = z.object({ email, password: z.string().min(1, "Informe a senha.").max(256) });
const CodeBody = z.object({ code });
const PasswordBody = z.object({ currentPassword: z.string().min(1).max(256), newPassword });
const DeleteBody = z.object({ password: z.string().min(1, "Informe a senha.").max(256) });
const DisableBody = z.object({ password: z.string().min(1, "Informe a senha.").max(256), code });

export type AccountView = {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: User["role"];
  twoFactorEnabled: boolean;
  recoveryCodesLeft: number;
  memberSince: string;
};

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts.slice(0, 1);
  return letters.map((part) => part[0]!.toUpperCase()).join("") || "?";
}

// The account works with any subscription state: sign in, change the password, delete it.
@WithoutSubscription()
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(Cookies) private readonly cookies: Cookies,
    @Inject(AttemptLimiter) private readonly attempts: AttemptLimiter,
  ) {}

  private async view(user: User): Promise<AccountView> {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      initials: initialsOf(user.name),
      role: user.role,
      twoFactorEnabled: Boolean(user.totpSecret),
      recoveryCodesLeft: user.totpSecret ? await this.auth.remainingRecoveryCodes(user.id) : 0,
      memberSince: user.createdAt.toISOString(),
    };
  }

  @Public()
  @Get("status")
  async status(@Req() request: Request & { auth?: AuthContext }) {
    return {
      edition: this.config.HYNOR_EDITION,
      needsSetup: await this.auth.needsSetup(),
      authenticated: Boolean(request.auth),
    };
  }

  @Public()
  @Throttle(STRICT)
  @Post("setup")
  async setup(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const input = parseBody(SetupBody, body);
    // One install, one owner: any number of setup attempts is suspicious.
    await this.attempts.check("setup");
    this.cookies.setSession(response, await this.auth.setup(input, clientMeta(request)));
    return { status: "authenticated" as const };
  }

  /** Cloud only (404 in a self-hosted install). Creates the account with a pending subscription. */
  @Public()
  @Throttle(STRICT)
  @Post("signup")
  async signup(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const input = parseBody(SetupBody, body);
    // Per address too: a forged IP must not let one address be hammered.
    await this.attempts.check(`signup:${input.email}`);
    this.cookies.setSession(response, await this.auth.signup(input, clientMeta(request)));
    return { status: "authenticated" as const };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(200)
  @Post("login")
  async login(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const { email: address, password } = parseBody(LoginBody, body);
    await this.attempts.check(`login:${address}`);
    const result = await this.auth.login(address, password, clientMeta(request));

    if (result.status === "mfa_required") {
      this.cookies.setChallenge(response, result.challenge);
      return { status: result.status };
    }
    this.cookies.setSession(response, result.session);
    return { status: result.status };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(200)
  @Post("login/mfa")
  async loginMfa(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const { code: value } = parseBody(CodeBody, body);
    const challenge: unknown = request.cookies?.[CHALLENGE_COOKIE];
    if (typeof challenge !== "string" || !challenge) {
      throw new UnauthorizedException("A verificação expirou. Entre de novo com e-mail e senha.");
    }

    const session = await this.auth.completeMfa(challenge, value, clientMeta(request));
    this.cookies.clearChallenge(response);
    this.cookies.setSession(response, session);
    return { status: "authenticated" as const };
  }

  @HttpCode(200)
  @Post("logout")
  async logout(@Auth() auth: AuthContext, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(auth.sessionId);
    this.cookies.clearSession(response);
    return { status: "signed_out" as const };
  }

  /** Cloud only: deletes the account and its data, after cancelling future charges. */
  @Throttle(STRICT)
  @HttpCode(200)
  @Post("account/delete")
  async deleteAccount(@Auth() { user }: AuthContext, @Body() body: unknown, @Res({ passthrough: true }) response: Response) {
    const { password } = parseBody(DeleteBody, body);
    await this.attempts.check(`delete:${user.id}`);
    await this.auth.deleteAccount(user, password, () => this.billing.cancelFor(user.id));
    this.cookies.clearSession(response);
    return { status: "deleted" as const };
  }

  @Get("me")
  async me(@Auth() auth: AuthContext) {
    return this.view(auth.user);
  }

  @Throttle(STRICT)
  @HttpCode(200)
  @Post("password")
  async changePassword(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { currentPassword, newPassword: next } = parseBody(PasswordBody, body);
    await this.attempts.check(`password:${auth.user.id}`);
    await this.auth.changePassword(auth, currentPassword, next);
    return { status: "updated" as const };
  }

  @HttpCode(200)
  @Post("mfa/setup")
  async mfaSetup(@Auth() auth: AuthContext) {
    return this.auth.startMfaSetup(auth.user);
  }

  @Throttle(STRICT)
  @HttpCode(200)
  @Post("mfa/enable")
  async mfaEnable(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { code: value } = parseBody(CodeBody, body);
    await this.attempts.check(`mfa-enable:${auth.user.id}`);
    return this.auth.enableMfa(auth, value);
  }

  @Throttle(STRICT)
  @HttpCode(200)
  @Post("mfa/disable")
  async mfaDisable(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { password, code: value } = parseBody(DisableBody, body);
    await this.attempts.check(`mfa-disable:${auth.user.id}`);
    await this.auth.disableMfa(auth, password, value);
    return { status: "disabled" as const };
  }
}
