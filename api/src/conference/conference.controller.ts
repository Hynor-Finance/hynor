import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { CONFERENCE_MODULES } from "../db/schema.ts";
import { ConferenceService } from "./conference.service.ts";
import { monthBounds } from "./coverage.ts";

const Module = z.enum(CONFERENCE_MODULES, "Produto deve ser financas ou investimentos.");
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD.");
const Period = z.string().regex(/^\d{4}-\d{2}$/, "Competência no formato AAAA-MM.");
const Decision = z.object({ resolution: z.string().trim().max(500).optional() });
const Defer = z.object({ until: Day });

/** Parâmetro de consulta opcional: ausente fica ausente (`parseBody` trataria como `{}`). */
function optional<S extends z.ZodType>(schema: S, value: string | undefined): z.infer<S> | undefined {
  return value === undefined ? undefined : parseBody(schema, value);
}

/** O espaço da requisição. Hoje, sempre o pessoal (mesmo id da conta); o Business traz a escolha. */
function workspaceOf({ user }: AuthContext): string {
  return user.id;
}

/**
 * `/conference`: o que o motor de conferência guarda para a pessoa —
 * cobertura, pendências, vínculos, fechamentos e o log de auditoria
 * (`docs/conferencia.md`). Exige assinatura ativa, de qualquer produto.
 */
@Controller("conference")
export class ConferenceController {
  constructor(@Inject(ConferenceService) private readonly conference: ConferenceService) {}

  /** Cobertura por conta no intervalo (padrão: o mês corrente). Contas sem nenhuma fonte entram pelo produto (F3). */
  @Get("coverage")
  coverage(@Auth() auth: AuthContext, @Query("module") module?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const month = new Date().toISOString().slice(0, 7);
    const bounds = monthBounds(month);
    return this.conference.coverage(workspaceOf(auth), optional(Module, module) ?? "financas", {
      start: optional(Day, from) ?? bounds.start,
      end: optional(Day, to) ?? bounds.end,
    });
  }

  @Get("issues")
  issues(@Auth() auth: AuthContext, @Query("module") module?: string, @Query("status") status?: string) {
    return this.conference.issues(workspaceOf(auth), {
      module: optional(Module, module),
      status: status === "all" ? "all" : "open",
    });
  }

  @Post("issues/:id/resolve")
  @HttpCode(200)
  resolve(@Auth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { resolution } = parseBody(Decision, body ?? {});
    return this.conference.decide(workspaceOf(auth), id, { action: "resolve" }, { actor: "user", userId: auth.user.id }, resolution ?? null);
  }

  @Post("issues/:id/dismiss")
  @HttpCode(200)
  dismiss(@Auth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { resolution } = parseBody(Decision, body ?? {});
    return this.conference.decide(workspaceOf(auth), id, { action: "dismiss" }, { actor: "user", userId: auth.user.id }, resolution ?? null);
  }

  @Post("issues/:id/defer")
  @HttpCode(200)
  defer(@Auth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { until } = parseBody(Defer, body);
    return this.conference.decide(workspaceOf(auth), id, { action: "defer", until }, { actor: "user", userId: auth.user.id });
  }

  @Get("links")
  links(@Auth() auth: AuthContext, @Query("module") module?: string, @Query("active") active?: string) {
    return this.conference.links(workspaceOf(auth), {
      module: optional(Module, module),
      active: active === undefined ? undefined : active !== "false",
    });
  }

  @Post("links/:id/undo")
  @HttpCode(200)
  undo(@Auth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.conference.undoLink(workspaceOf(auth), id, { actor: "user", userId: auth.user.id });
  }

  @Get("closings")
  closings(@Auth() auth: AuthContext, @Query("module") module?: string, @Query("period") period?: string) {
    return this.conference.closings(workspaceOf(auth), {
      module: optional(Module, module),
      period: optional(Period, period),
    });
  }

  @Get("audit")
  audit(@Auth() auth: AuthContext, @Query("limit") limit?: string) {
    return this.conference.auditLog(workspaceOf(auth), limit ? Number(limit) || 100 : 100);
  }
}
