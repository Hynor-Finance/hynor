import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable } from "rxjs";

import { IS_PUBLIC } from "../auth/public.ts";
import { tenantScope } from "./tenant.ts";

type AuthedRequest = { auth?: { user: { id: string } } };

/**
 * Scopes every private request to its user. Registered globally in
 * `app.module.ts`. Public routes (login, sign-up) stay unscoped even with a
 * session cookie: signing in to another account must still find it.
 */
@Injectable()
export class TenantInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    const userId = context.switchToHttp().getRequest<AuthedRequest>().auth?.user.id;
    if (isPublic || !userId) return next.handle();
    return new Observable((subscriber) => tenantScope(userId, () => next.handle().subscribe(subscriber)));
  }
}
