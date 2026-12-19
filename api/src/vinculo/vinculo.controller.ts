import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { RequiresModule } from "../billing/subscription.guard.ts";
import { parseBody } from "../common/http.ts";
import { VinculoService } from "./vinculo.service.ts";

const SimulateBody = z.object({
  amount: z.string().trim().regex(/^\d{1,16}(\.\d{1,2})?$/, "Valor inválido."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
});
const AcceptBody = z.object({ depositId: z.string().uuid().nullish() });

/** The optional link between Finanças and Investimentos (F5): plano Conjunto only. */
@RequiresModule("financas", "investimentos")
@Controller("vinculo")
export class VinculoController {
  constructor(@Inject(VinculoService) private readonly vinculo: VinculoService) {}

  @Get()
  view(@Auth() { user }: AuthContext) {
    return this.vinculo.view(user.id);
  }

  @Post("enable")
  @HttpCode(200)
  enable(@Auth() { user }: AuthContext) {
    return this.vinculo.enable(user.id);
  }

  @Post("disable")
  @HttpCode(200)
  disable(@Auth() { user }: AuthContext) {
    return this.vinculo.disable(user.id);
  }

  @Post("simulate")
  @HttpCode(200)
  simulate(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.vinculo.simulate(user.id, parseBody(SimulateBody, body));
  }

  @Post("issues/:id/accept")
  @HttpCode(200)
  accept(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vinculo.acceptProposal(user.id, id, parseBody(AcceptBody, body ?? {}).depositId ?? null);
  }
}
