import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Inject, Injectable, Logger } from "@nestjs/common";

import { CONFIG, type Config } from "../config.ts";
import type { AssetClass } from "../portfolio/asset-classes.ts";
import { logoSource, logoType, type LogoType } from "./logo-sources.ts";

export type Logo = { type: LogoType; body: Buffer };

const USER_AGENT = "Mozilla/5.0 (compatible; self-hosted-portfolio)";
const TIMEOUT_MS = 10_000;
/** A real logo is a few KB. Above this it is not a logo, or not one we want. */
const MAX_BYTES = 256 * 1024;
/** Logos rarely change; a found one is kept a month, a miss a week. */
const HIT_TTL_MS = 30 * 86_400_000;
const MISS_TTL_MS = 7 * 86_400_000;

/**
 * Asset logos, fetched **by the server** and cached on disk.
 *
 * The browser never talks to the logo sources: it asks `/api/logos/...`.
 * Otherwise every page view would hand a third party the list of tickers
 * this person holds, from their own IP. Here the source sees one request per
 * ticker per month, from the server, with a generic `User-Agent` — the same
 * footprint as the quotes.
 *
 * The cache is disposable (a temp dir, not the database): losing it costs a
 * refetch, nothing else. `MARKET_DATA=off` turns this off with the quotes.
 */
@Injectable()
export class LogoService {
  private readonly logger = new Logger(LogoService.name);
  private readonly dir = process.env.LOGO_CACHE_DIR ?? join(tmpdir(), "hynor-logos");
  /** One fetch per ticker at a time: a list of eight rows asks once. */
  private readonly inFlight = new Map<string, Promise<Logo | null>>();

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  async get(assetClass: AssetClass, symbol: string): Promise<Logo | null> {
    if (this.config.MARKET_DATA !== "on") return null;
    const source = logoSource(assetClass, symbol);
    if (!source) return null;

    const pending = this.inFlight.get(source.key);
    if (pending) return pending;

    const task = this.resolve(source.key, source.url).finally(() => this.inFlight.delete(source.key));
    this.inFlight.set(source.key, task);
    return task;
  }

  private async resolve(key: string, url: string): Promise<Logo | null> {
    const cached = await this.read(key);
    if (cached !== undefined) return cached;

    const logo = await this.fetch(url);
    await this.write(key, logo);
    return logo;
  }

  private async fetch(url: string): Promise<Logo | null> {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: "image/svg+xml,image/png,image/*;q=0.8" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: "follow",
      });
      const type = logoType(response.headers.get("content-type"));
      if (!response.ok || !type) return null;
      const body = Buffer.from(await response.arrayBuffer());
      return body.length > 0 && body.length <= MAX_BYTES ? { type, body } : null;
    } catch (error) {
      // Network trouble is not "this ticker has no logo": don't cache it.
      this.logger.warn(`Logo indisponível agora: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /** `undefined` = not cached (or expired); `null` = cached miss. */
  private async read(key: string): Promise<Logo | null | undefined> {
    try {
      const meta = JSON.parse(await readFile(this.path(key, "json"), "utf8")) as { type: LogoType | null; at: number };
      const ttl = meta.type ? HIT_TTL_MS : MISS_TTL_MS;
      if (Date.now() - meta.at > ttl) return undefined;
      if (!meta.type) return null;
      return { type: meta.type, body: await readFile(this.path(key, "bin")) };
    } catch {
      return undefined;
    }
  }

  private async write(key: string, logo: Logo | null): Promise<void> {
    try {
      await mkdir(this.dir, { recursive: true });
      if (logo) await writeFile(this.path(key, "bin"), logo.body);
      else if (await stat(this.path(key, "bin")).catch(() => null)) await rm(this.path(key, "bin"));
      await writeFile(this.path(key, "json"), JSON.stringify({ type: logo?.type ?? null, at: Date.now() }));
    } catch (error) {
      this.logger.warn(`Não foi possível gravar o cache de logos: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** `key` comes from `logoSource`: only `[a-z0-9-]` and B3/US ticker characters. */
  private path(key: string, ext: "json" | "bin") {
    return join(this.dir, `${key}.${ext}`);
  }
}
