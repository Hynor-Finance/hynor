import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { RequiresModule } from "../billing/subscription.guard.ts";
import { parseBody } from "../common/http.ts";
import { InvestimentosConferencia } from "./conferencia.service.ts";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
const StatementBody = z.object({
  broker: z.string().trim().min(1, "Diga de qual corretora é o extrato.").max(60),
  fileName: z.string().max(200).default("extrato.csv"),
  encoding: z.enum(["text", "base64"]).default("text"),
  content: z.string().min(1, "O arquivo está vazio.").max(11_000_000, "Arquivo grande demais (máx. 8 MB)."),
});
const ManualBody = z.object({
  eventId: z.string().min(1).max(300),
  amount: z.string().trim().regex(/^\d{1,16}(\.\d{1,2})?$/, "Valor inválido."),
  date: day,
  note: z.string().trim().max(200).nullish(),
});
const EventBody = z.object({ eventId: z.string().min(1).max(300) });
const AcceptBody = z.object({ lineId: z.string().uuid().nullish() });

/** Conferência de Investimentos: extratos da corretora, proventos, metas e variação (F4). */
@RequiresModule("investimentos")
@Controller("investments")
export class InvestimentosConferenciaController {
  constructor(@Inject(InvestimentosConferencia) private readonly conferencia: InvestimentosConferencia) {}

  @Get("conferencia")
  overview(@Auth() { user }: AuthContext) {
    return this.conferencia.conferencia(user.id);
  }

  @Post("statements/preview")
  @HttpCode(200)
  preview(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.conferencia.previewStatement(user.id, parseBody(StatementBody, body));
  }

  @Post("statements")
  importStatement(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.conferencia.importStatement(user.id, parseBody(StatementBody, body));
  }

  @Get("statements")
  statements(@Auth() { user }: AuthContext) {
    return this.conferencia.statements(user.id);
  }

  @Delete("statements/:id")
  undoStatement(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.conferencia.undoStatement(user.id, id);
  }

  @Get("credits")
  credits(@Auth() { user }: AuthContext) {
    return this.conferencia.freeCredits(user.id);
  }

  @Post("proventos/confirm")
  @HttpCode(200)
  confirm(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.conferencia.confirmManual(user.id, parseBody(ManualBody, body));
  }

  @Post("proventos/unconfirm")
  @HttpCode(200)
  unconfirm(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.conferencia.undoManual(user.id, parseBody(EventBody, body).eventId);
  }

  @Post("conferencia/issues/:id/accept")
  @HttpCode(200)
  accept(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.conferencia.acceptProposal(user.id, id, parseBody(AcceptBody, body ?? {}).lineId);
  }
}
