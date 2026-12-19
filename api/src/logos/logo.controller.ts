import { Controller, Get, NotFoundException, Param, Res, ServiceUnavailableException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Response } from "express";
import { z } from "zod";

import { ASSET_CLASSES } from "../portfolio/asset-classes.ts";
import { LogoService } from "./logo.service.ts";
import { RequiresModule } from "../billing/subscription.guard.ts";

const Params = z.object({
  assetClass: z.enum(ASSET_CLASSES),
  symbol: z.string().trim().min(1).max(30),
});

@RequiresModule("investimentos")
@Controller("logos")
export class LogoController {
  constructor(private readonly logos: LogoService) {}

  /**
   * The image itself, not the JSON envelope: the browser loads it with
   * `<img src>`, which carries the session cookie like any same-origin call.
   *
   * SVG is served with a sandboxing CSP and `nosniff`. Rendered through
   * `<img>` it can't run scripts anyway; the headers cover someone opening
   * the URL directly.
   */
  @Get(":assetClass/:symbol")
  // A page with forty rows asks forty logos at once; the cache answers.
  @SkipThrottle()
  async logo(@Param() params: unknown, @Res() response: Response) {
    const parsed = Params.safeParse(params);
    if (!parsed.success) throw new NotFoundException("Logo não encontrado.");

    let logo;
    try {
      logo = await this.logos.get(parsed.data.assetClass, parsed.data.symbol);
    } catch {
      throw new ServiceUnavailableException("Fonte de logos indisponível agora.");
    }

    response.setHeader("Cache-Control", "private, max-age=86400");
    if (!logo) {
      response.status(404).end();
      return;
    }

    response.setHeader("Content-Type", logo.type);
    response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(logo.body);
  }
}
