import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { logoSource, logoType } from "./logo-sources.ts";

describe("logoSource", () => {
  it("B3 tickers go to the brapi icon set, whatever the class", () => {
    assert.equal(logoSource("stocks", "petr4")?.url, "https://icons.brapi.dev/icons/PETR4.svg");
    assert.equal(logoSource("reit", "MXRF11")?.key, "b3-MXRF11");
    assert.equal(logoSource("bdr", "AAPL34")?.key, "b3-AAPL34");
    assert.equal(logoSource("etf", "IVVB11")?.key, "b3-IVVB11");
  });

  it("plain US tickers go to FMP, with the class suffix as a dash", () => {
    assert.equal(logoSource("stocks-us", "AAPL")?.url, "https://financialmodelingprep.com/image-stock/AAPL.png");
    assert.equal(logoSource("stocks-us", "BRK.B")?.key, "us-BRK-B");
    assert.equal(logoSource("etf", "IVV")?.key, "us-IVV");
  });

  it("a Brazilian class never asks FMP for a letters-only code", () => {
    assert.equal(logoSource("stocks", "PETRO"), null);
  });

  it("crypto goes to CoinCap by lowercase symbol", () => {
    assert.equal(logoSource("crypto", "BTC")?.url, "https://assets.coincap.io/assets/icons/btc@2x.png");
  });

  it("no brand for treasury, fixed income, funds and other", () => {
    for (const assetClass of ["treasury", "fixed", "funds", "other"] as const) {
      assert.equal(logoSource(assetClass, "TESOURO SELIC 2029"), null);
    }
  });

  it("never builds a URL out of path tricks", () => {
    assert.equal(logoSource("stocks", "../../etc"), null);
    assert.equal(logoSource("crypto", "btc/../x"), null);
  });
});

describe("logoType", () => {
  it("accepts images, refuses HTML error pages", () => {
    assert.equal(logoType("image/svg+xml; charset=utf-8"), "image/svg+xml");
    assert.equal(logoType("image/png"), "image/png");
    assert.equal(logoType("text/html; charset=utf-8"), null);
    assert.equal(logoType(null), null);
  });
});
