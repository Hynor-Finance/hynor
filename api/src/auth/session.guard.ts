import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { CookieOptions, Request, Response } from "express";

import { CONFIG, type Config } from "../config.ts";
import { AuthService, type AuthContext, type IssuedSession } from "./auth.service.ts";

export const SESSION_COOKIE = "mc_session";
export const CHALLENGE_COOKIE = "mc_challenge";

/** Routes are private by default; this opts one out. Forgetting it fails closed. */
const IS_PUBLIC = "auth:public";
export const Public = () => SetMetadata(IS_PUBLIC, true);

type AuthedRequest = Request & { auth?: AuthContext };

export function clientMeta(request: Request) {
  return { ip: request.ip, userAgent: request.get("user-agent") };
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    const resolved = typeof token === "string" && token ? await this.auth.resolveSession(token) : null;
    if (resolved) request.auth = resolved;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;
    if (!resolved) throw new UnauthorizedException("Sua sessão terminou. Entre de novo.");
    return true;
  }
}

/** The signed-in user and session, set by `SessionGuard`. */
export const Auth = createParamDecorator((_data: unknown, context: ExecutionContext): AuthContext => {
  const auth = context.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw new UnauthorizedException("Sua sessão terminou. Entre de novo.");
  return auth;
});

/**
 * Cookie writer.
 *
 * `httpOnly`: no script — including an injected one — reads the session.
 * `sameSite: strict`: no other site can make the browser send it.
 * `secure` follows `APP_URL`, see `config.ts`.
 */
@Injectable()
export class Cookies {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  private options(expires: Date, path = "/"): CookieOptions {
    return { httpOnly: true, sameSite: "strict", secure: this.config.secureCookies, path, expires };
  }

  setSession(response: Response, session: IssuedSession): void {
    response.cookie(SESSION_COOKIE, session.token, this.options(session.expiresAt));
  }

  setChallenge(response: Response, challenge: IssuedSession): void {
    response.cookie(CHALLENGE_COOKIE, challenge.token, this.options(challenge.expiresAt, "/api/auth"));
  }

  clearSession(response: Response): void {
    response.clearCookie(SESSION_COOKIE, { ...this.options(new Date(0)), expires: undefined });
  }

  clearChallenge(response: Response): void {
    response.clearCookie(CHALLENGE_COOKIE, { ...this.options(new Date(0), "/api/auth"), expires: undefined });
  }
}
