import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Query,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import {
  B3_INDEXES,
  MOVER_LISTS,
  TERMINAL_CLASSES,
  UNIVERSES,
} from "../market/terminal.ts";
import { CHART_RANGES, TerminalService } from "../market/terminal.service.ts";
import { RequiresModule } from "../billing/subscription.guard.ts";

const symbol = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Informe o ativo.")
  .max(20, "Código do ativo longo demais.")
  .regex(/^[A-Z0-9&.\- ÓÁ]+$/, "Código do ativo inválido.");

const AssetQuery = z.object({
  symbol,
  assetClass: z.enum(TERMINAL_CLASSES, "Classe de ativo inválida."),
});
const ChartQuery = AssetQuery.extend({
  range: z.enum(CHART_RANGES, "Período inválido.").default("1m"),
});
const WatchlistBody = z.object({
  items: z
    .array(AssetQuery)
    .max(20, "A lista de acompanhamento aceita até 20 ativos.")
    .refine(
      (items) =>
        new Set(items.map((item) => `${item.assetClass}|${item.symbol}`))
          .size === items.length,
      "Ativo repetido na lista.",
    ),
});

const pick = <T extends readonly string[]>(
  values: T,
  raw: unknown,
  label: string,
): T[number] => {
  const value = typeof raw === "string" ? raw.toUpperCase() : "";
  const found = values.find((item) => item.toUpperCase() === value);
  if (!found) throw new BadRequestException(`${label} inválido.`);
  return found;
};

/**
 * The terminal: public market data (the same for everyone, cached in the
 * market layer) plus the account's watchlist. Logged-in only, like the rest:
 * an open install should not be a free proxy to the sources.
 */
@RequiresModule("investimentos")
@Controller("terminal")
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class TerminalController {
  constructor(private readonly terminal: TerminalService) {}

  @Get("asset")
  asset(@Query() query: unknown) {
    const { symbol, assetClass } = parseBody(AssetQuery, query);
    return this.terminal.asset(symbol, assetClass);
  }

  @Get("chart")
  chart(@Query() query: unknown) {
    const { symbol, assetClass, range } = parseBody(ChartQuery, query);
    return this.terminal.chart(symbol, assetClass, range);
  }

  @Get("movers")
  movers(@Query("list") list: unknown) {
    return this.terminal.movers(pick(MOVER_LISTS, list ?? "IBOV", "Lista"));
  }

  @Get("sectors")
  sectors(@Query("index") index: unknown) {
    return this.terminal.sectors(pick(B3_INDEXES, index ?? "IBOV", "Índice"));
  }

  @Get("screener")
  screener(@Query("universe") universe: unknown) {
    return this.terminal.screener(pick(UNIVERSES, universe ?? "acoes", "Aba"));
  }

  @Get("assets")
  assets(@Query("universe") universe: unknown) {
    return this.terminal.assetList(pick(UNIVERSES, universe ?? "acoes", "Aba"));
  }

  @Get("performance")
  performance(@Query() query: unknown) {
    const { symbol, assetClass } = parseBody(AssetQuery, query);
    return this.terminal.performance(symbol, assetClass);
  }

  @Get("rates")
  rates() {
    return this.terminal.rates();
  }

  @Get("calendar")
  calendar() {
    return this.terminal.calendar();
  }

  @Get("watchlist")
  async watchlist(@Auth() { user }: AuthContext) {
    const list = await this.terminal.watchlist(user.id);
    return { ...list, quotes: await this.terminal.quotes(list.items) };
  }

  @Put("watchlist")
  async saveWatchlist(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const { items } = parseBody(WatchlistBody, body);
    const list = await this.terminal.saveWatchlist(user.id, items);
    return { ...list, quotes: await this.terminal.quotes(list.items) };
  }
}
