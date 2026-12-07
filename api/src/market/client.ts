/**
 * HTTP to the free sources. Thin on purpose: requests out, the pure parsers
 * of `sources.ts` read the answers.
 *
 * **What leaves the install:** tickers, coin ids, series numbers and date
 * ranges — never anything about the person, the wallet or the quantities. The
 * `User-Agent` is generic for the same reason.
 */

import {
  parseB3Dividends,
  parseBcbSeries,
  parseCoingeckoChart,
  parseYahooDaily,
  parseYahooIntraday,
  parseYahooQuote,
  parseYahooSearch,
  pickCoingeckoId,
  SourceError,
  type DividendEvent,
  type IntradayPoint,
  type Point,
  type TickerSuggestion,
  type YahooQuote,
  type YahooSeries,
} from "./sources.ts";

const USER_AGENT = "Mozilla/5.0 (compatible; self-hosted-portfolio)";
const TIMEOUT_MS = 20_000;

/** CVM files are tens of megabytes: a slow link needs more than the JSON timeout. */
const FILE_TIMEOUT_MS = 180_000;

/**
 * Minimum spacing between calls, per source. CoinGecko's public API allows a
 * handful of calls a minute per IP; Yahoo and the Banco Central are lenient.
 */
const SPACING_MS = { yahoo: 250, coingecko: 6_500, bcb: 300, b3: 500, cvm: 1_000, tesouro: 1_000, binance: 200, ibge: 1_000, fed: 1_000 } as const;
type Provider = keyof typeof SPACING_MS;

const toUnix = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000);
const brDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

export class MarketClient {
  private readonly last = new Map<Provider, number>();
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  private async get(provider: Provider, url: string): Promise<unknown> {
    const wait = (this.last.get(provider) ?? 0) + SPACING_MS[provider] - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.last.set(provider, Date.now());

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers: { "user-agent": USER_AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new SourceError(`Sem resposta de ${provider}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const text = await response.text();
    // The B3 answers an unknown code with 200 and an empty body.
    if (response.ok && provider === "b3" && text.trim() === "") throw new SourceError("Código desconhecido na B3.", true);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new SourceError(`${provider} respondeu ${response.status} fora de JSON.`);
    }
    // Yahoo answers 404 with a JSON body that says "Not Found"; the parser
    // turns it into a not-found error. Anything else non-2xx is transient.
    if (!response.ok && !(provider === "yahoo" && response.status === 404)) {
      throw new SourceError(`${provider} respondeu ${response.status}.`);
    }
    return body;
  }

  /** Daily closes from `from` to today, split-unadjusted, with split events. */
  async yahooDaily(remoteId: string, from: string): Promise<YahooSeries> {
    const now = Math.floor(Date.now() / 1000) + 86_400;
    const url =
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(remoteId)}` +
      `?period1=${toUnix(from)}&period2=${now}&interval=1d&events=split,div`;
    return parseYahooDaily(await this.get("yahoo", url));
  }

  /**
   * The B3's cash distributions of a company or listed fund. The query is
   * base64 JSON in the path — the B3 site's own format; only the four-letter
   * code goes in it.
   */
  async b3Dividends(kind: "company" | "fund", code: string): Promise<DividendEvent[]> {
    const query =
      kind === "company"
        ? { issuingCompany: code, language: "pt-br" }
        : { typeFund: 7, cnpj: "0", identifierFund: code };
    const encoded = Buffer.from(JSON.stringify(query)).toString("base64");
    const url =
      kind === "company"
        ? `https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedSupplementCompany/${encoded}`
        : `https://sistemaswebb3-listados.b3.com.br/fundsProxy/fundsCall/GetListedSupplementFunds/${encoded}`;
    return parseB3Dividends(await this.get("b3", url));
  }

  /** Last price and previous close. */
  async yahooQuote(remoteId: string): Promise<YahooQuote> {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(remoteId)}?range=1d&interval=1d`;
    return parseYahooQuote(await this.get("yahoo", url));
  }

  /** Last session in 5-minute candles, or the last five sessions in 30-minute ones. */
  async yahooIntraday(remoteId: string, range: "1d" | "7d") {
    const query = range === "1d" ? "range=1d&interval=5m" : "range=5d&interval=30m";
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(remoteId)}?${query}`;
    return parseYahooIntraday(await this.get("yahoo", url));
  }

  /** Tickers and names matching what the person typed — only that text leaves. */
  async yahooSearch(query: string): Promise<TickerSuggestion[]> {
    const url =
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}` +
      "&quotesCount=12&newsCount=0&listsCount=0&enableFuzzyQuery=false";
    return parseYahooSearch(await this.get("yahoo", url));
  }

  async coingeckoId(symbol: string): Promise<string | null> {
    const url = `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`;
    return pickCoingeckoId(await this.get("coingecko", url), symbol);
  }

  /**
   * Prices in reais. The public API serves at most 365 days of history;
   * older purchases keep the price they were entered at until then.
   */
  async coingeckoChart(id: string, days: number): Promise<{ daily: Point[]; intraday: IntradayPoint[] }> {
    const span = Math.max(1, Math.min(365, Math.ceil(days)));
    const interval = span > 90 ? "&interval=daily" : "";
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=brl&days=${span}${interval}`;
    return parseCoingeckoChart(await this.get("coingecko", url));
  }

  /**
   * A file from `dados.cvm.gov.br` (a zip). The request carries only the
   * month or file name — the CVM learns nothing about which funds are held.
   */
  async cvmFile(url: string): Promise<Buffer> {
    const wait = (this.last.get("cvm") ?? 0) + SPACING_MS.cvm - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.last.set("cvm", Date.now());
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(FILE_TIMEOUT_MS),
      });
    } catch (error) {
      throw new SourceError(`Sem resposta da CVM: ${error instanceof Error ? error.message : String(error)}`);
    }
    // A month not yet published is a 404: nothing to read, not a failure.
    if (response.status === 404) throw new SourceError("Arquivo ainda não publicado pela CVM.", true);
    if (!response.ok) throw new SourceError(`cvm respondeu ${response.status}.`);
    return Buffer.from(await response.arrayBuffer());
  }

  /** The Tesouro Transparente price file (~15 MB, every title since 2002). */
  async tesouroFile(url: string): Promise<string> {
    const wait = (this.last.get("tesouro") ?? 0) + SPACING_MS.tesouro - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.last.set("tesouro", Date.now());
    let response: Response;
    try {
      response = await this.fetchImpl(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FILE_TIMEOUT_MS) });
    } catch (error) {
      throw new SourceError(`Sem resposta do Tesouro Transparente: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!response.ok) throw new SourceError(`Tesouro Transparente respondeu ${response.status}.`);
    // Latin-1 in older dumps; the names the parser matches are plain ASCII either way.
    return new TextDecoder("latin1").decode(await response.arrayBuffer());
  }

  // ------------------------------------------------------------ terminal

  /** Raw Yahoo `chart` with any range and interval (`range=1y&interval=1d`). */
  async yahooChart(remoteId: string, query: string): Promise<unknown> {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(remoteId)}?${query}`;
    return this.get("yahoo", url);
  }

  /** Last price and previous close of up to 20 symbols in one call. */
  async yahooSpark(remoteIds: string[], range: "1d" | "1y" = "1d"): Promise<unknown> {
    if (remoteIds.length > 20) throw new Error("O spark do Yahoo aceita até 20 símbolos.");
    const url =
      `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${remoteIds.map(encodeURIComponent).join(",")}` +
      `&range=${range}&interval=1d`;
    return this.get("yahoo", url);
  }

  /**
   * Today's composition of a B3 index, with weights and sectors. Same host
   * and base64-JSON path format as the dividends; only the index code goes in.
   */
  async b3IndexPortfolio(index: string): Promise<unknown> {
    const query = { language: "pt-br", pageNumber: 1, pageSize: 1000, index, segment: "2" };
    const encoded = Buffer.from(JSON.stringify(query)).toString("base64");
    return this.get("b3", `https://sistemaswebb3-listados.b3.com.br/indexProxy/indexCall/GetPortfolioDay/${encoded}`);
  }

  /**
   * Binance's market-data-only host: public prices, no key, no account. It
   * serves nothing but market data, so no request here can touch a user.
   */
  async binanceTickers(pairs: string[]): Promise<unknown> {
    const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`;
    return this.get("binance", url);
  }

  async binanceKlines(pair: string, interval: string, limit: number): Promise<unknown> {
    const url =
      `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(pair)}` +
      `&interval=${encodeURIComponent(interval)}&limit=${Math.min(1000, Math.max(1, Math.floor(limit)))}`;
    return this.get("binance", url);
  }

  /** Plain-text sources (iCalendar, HTML): same spacing and timeout, no JSON parsing. */
  private async getText(provider: Provider, url: string): Promise<string> {
    const wait =
      (this.last.get(provider) ?? 0) + SPACING_MS[provider] - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.last.set(provider, Date.now());
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new SourceError(
        `Sem resposta de ${provider}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (!response.ok)
      throw new SourceError(`${provider} respondeu ${response.status}.`);
    return response.text();
  }

  /** One of the Banco Central's public iCalendar feeds ("Reuniões do Copom"…). */
  bcbAgenda(list: string): Promise<string> {
    return this.getText(
      "bcb",
      `https://www.bcb.gov.br/api/exportarics/sitebcb/agendaics?lista=${encodeURIComponent(list)}`,
    );
  }

  /** The Fed's FOMC meeting calendar page. */
  fomcCalendar(): Promise<string> {
    return this.getText(
      "fed",
      "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    );
  }

  /** Latest Focus medians: monthly IPCA by reference month, Selic by meeting. */
  async focusMedians(): Promise<{
    ipca: Record<string, number>;
    selic: Record<string, number>;
  }> {
    const base =
      "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata";
    type Row = {
      Data: string;
      DataReferencia?: string;
      Reuniao?: string;
      Mediana: number;
    };
    const latest = (rows: Row[], key: "DataReferencia" | "Reuniao") => {
      const out: Record<string, number> = {};
      // Newest survey first: the first value seen for a key is the current one.
      for (const row of rows) {
        const id = row[key];
        if (id && !(id in out) && Number.isFinite(row.Mediana))
          out[id] = row.Mediana;
      }
      return out;
    };
    const query = (resource: string, filter: string, select: string) =>
      `${base}/${resource}?$top=200&$format=json&$orderby=Data%20desc&$filter=${encodeURIComponent(filter)}&$select=${select}`;
    const ipca = (await this.get(
      "bcb",
      query(
        "ExpectativaMercadoMensais",
        "Indicador eq 'IPCA' and baseCalculo eq 0",
        "Data,DataReferencia,Mediana",
      ),
    )) as { value?: Row[] };
    const selic = (await this.get(
      "bcb",
      query(
        "ExpectativasMercadoSelic",
        "baseCalculo eq 0",
        "Data,Reuniao,Mediana",
      ),
    )) as { value?: Row[] };
    return {
      ipca: latest(ipca.value ?? [], "DataReferencia"),
      selic: latest(selic.value ?? [], "Reuniao"),
    };
  }

  /** The IBGE release calendar between two dates (YYYY-MM-DD). */
  async ibgeCalendar(from: string, to: string): Promise<unknown> {
    const us = (date: string) => `${date.slice(5, 7)}-${date.slice(8, 10)}-${date.slice(0, 4)}`;
    const url = `https://servicodados.ibge.gov.br/api/v3/calendario/?de=${us(from)}&ate=${us(to)}&qtd=300`;
    return this.get("ibge", url);
  }

  /** SGS series, in windows of up to ten years — the API's limit for daily series. */
  async bcbSeries(code: number, from: string, to: string): Promise<Point[]> {
    const points: Point[] = [];
    for (let start = from; start <= to; ) {
      const year = Number(start.slice(0, 4)) + 9;
      const windowEnd = `${year}${start.slice(4)}` < to ? `${year}${start.slice(4)}` : to;
      const url =
        `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json` +
        `&dataInicial=${brDate(start)}&dataFinal=${brDate(windowEnd)}`;
      const body = await this.get("bcb", url);
      // "No data in the window" comes back as an error object, not `[]`.
      if (Array.isArray(body)) points.push(...parseBcbSeries(body));
      const next = new Date(Date.parse(`${windowEnd}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      start = next;
    }
    return points;
  }
}
