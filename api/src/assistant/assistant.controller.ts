import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { AssistantService } from "./assistant.service.ts";

const AskBody = z.object({ question: z.string().trim().min(3, "Escreva a pergunta.").max(500, "Pergunta longa demais (máx. 500 caracteres).") });

@Controller("assistant")
export class AssistantController {
  constructor(@Inject(AssistantService) private readonly assistant: AssistantService) {}

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Post("ask")
  @HttpCode(200)
  ask(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.assistant.ask(user.id, parseBody(AskBody, body).question);
  }
}
