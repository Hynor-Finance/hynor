import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MarketClient } from "./client.ts";
import { SourceError } from "./sources.ts";

function fakeFetch(answer: (url: string) => { status: number; body: unknown }) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const impl = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const { status, body } = answer(url);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { impl, calls };
}

describe("MarketClient", () => {
  it("pede o SGS em janelas de até dez anos", async () => {
    const fake = fakeFetch(() => ({ status: 200, body: [{ data: "02/01/2015", valor: "0.05" }] }));
    await new MarketClient(fake.impl).bcbSeries(12, "2005-03-01", "2026-12-02");
    const windows = fake.calls.map((call) => /dataInicial=([\d/]+)&dataFinal=([\d/]+)/.exec(call.url)!.slice(1));
    assert.deepEqual(windows, [
      ["01/03/2005", "01/03/2014"],
      ["02/03/2014", "02/03/2023"],
      ["03/03/2023", "02/12/2026"],
    ]);
  });

  it("404 do Yahoo é ticker inexistente, não falha transitória", async () => {
    const fake = fakeFetch(() => ({ status: 404, body: { chart: { result: null, error: { code: "Not Found", description: "No data found" } } } }));
    await assert.rejects(new MarketClient(fake.impl).yahooDaily("XXXX3.SA", "2026-01-01"), (error: unknown) => error instanceof SourceError && error.notFound);
  });

  it("5xx é transitório", async () => {
    const fake = fakeFetch(() => ({ status: 503, body: {} }));
    await assert.rejects(new MarketClient(fake.impl).yahooDaily("PETR4.SA", "2026-01-01"), (error: unknown) => error instanceof SourceError && !error.notFound);
  });

  it("só o ticker sai da instalação, com User-Agent genérico", async () => {
    const fake = fakeFetch(() => ({ status: 200, body: { coins: [] } }));
    await new MarketClient(fake.impl).coingeckoId("SOL");
    assert.equal(fake.calls[0]!.url, "https://api.coingecko.com/api/v3/search?query=SOL");
    assert.deepEqual(Object.keys(fake.calls[0]!.headers).sort(), ["accept", "user-agent"]);
    assert.doesNotMatch(fake.calls[0]!.headers["user-agent"]!, /@|madsen/i);
  });
});
