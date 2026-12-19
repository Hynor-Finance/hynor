import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";

import { Public } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { DB, type Database } from "../db/database.ts";
import { INTEREST_PRODUCTS, interestSignups } from "../db/schema.ts";

const InterestBody = z.object({
  email: z
    .email("Informe um e-mail válido.")
    .max(254)
    .transform((value) => value.trim().toLowerCase()),
  name: z.string().trim().max(80).optional(),
  product: z.enum(INTEREST_PRODUCTS),
  note: z.string().trim().max(500).optional(),
  /** The form states the purpose; sending it means the person agreed to it. */
  agree: z.literal(true, { error: "Confirme que podemos usar o e-mail para isso." }),
});

/**
 * Personal beta list and Business pre-registration (F7, REV05 p. 51). Public,
 * tightly throttled, and the answer is the same whether or not the e-mail was
 * already on the list, so the form can't be used to probe addresses.
 */
@Controller("interest")
export class InterestController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @HttpCode(200)
  async register(@Body() body: unknown) {
    const { email, name, product, note } = parseBody(InterestBody, body);
    await this.db
      .insert(interestSignups)
      .values({ email, name: name || null, product, note: note || null })
      .onConflictDoNothing();
    return { ok: true };
  }
}
