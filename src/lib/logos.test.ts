import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { logoFit, logoStamp, logoUrl } from "./logos.ts";

describe("logoUrl", () => {
  it("pede sempre à própria API, com classe e ticker", () => {
    assert.equal(logoUrl("stocks", "petr4"), "/api/logos/stocks/PETR4");
    assert.equal(logoUrl("reit", "MXRF11"), "/api/logos/reit/MXRF11");
    assert.equal(logoUrl("stocks-us", "BRK.B"), "/api/logos/stocks-us/BRK.B");
    assert.equal(logoUrl("crypto", "BTC"), "/api/logos/crypto/BTC");
  });

  it("não pede o que não tem marca", () => {
    assert.equal(logoUrl("treasury", "Tesouro Selic 2029"), null);
    assert.equal(logoUrl("fixed", "CDB"), null);
    assert.equal(logoUrl("stocks", "PETRO"), null);
  });
});

describe("logoFit e logoStamp", () => {
  it("ícone da B3 preenche; marca solta ganha respiro", () => {
    assert.equal(logoFit("PETR4"), "cover");
    assert.equal(logoFit("AAPL"), "contain");
  });

  it("FII e ETF levam o ticker, ação não", () => {
    assert.equal(logoStamp("reit", "MXRF11"), "MXRF");
    assert.equal(logoStamp("etf", "IVVB11"), "IVVB");
    assert.equal(logoStamp("stocks", "PETR4"), null);
  });
});
