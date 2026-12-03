import assert from "node:assert/strict";
import { test } from "node:test";

import { base32Decode, base32Encode, generateTotpSecret, hotp, otpauthUri, stepAt, verifyTotp } from "./totp.ts";

/** RFC 6238, appendix B — SHA-1 key, truncated to the 6 digits apps use. */
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));
const RFC_VECTORS: [number, string][] = [
  [59, "287082"],
  [1111111109, "081804"],
  [1111111111, "050471"],
  [1234567890, "005924"],
  [2000000000, "279037"],
];

test("base32 round-trips arbitrary bytes", () => {
  for (const length of [0, 1, 5, 10, 20, 33]) {
    const bytes = Buffer.from(Array.from({ length }, (_, i) => (i * 37) % 256));
    assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
  }
});

test("base32 matches RFC 4648 and tolerates spaces and lowercase", () => {
  assert.equal(base32Encode(Buffer.from("foobar")), "MZXW6YTBOI");
  assert.deepEqual(base32Decode("mzxw 6ytb oi"), Buffer.from("foobar"));
  assert.throws(() => base32Decode("ABC1"));
});

test("hotp matches the RFC 6238 vectors", () => {
  const secret = base32Decode(RFC_SECRET);
  for (const [seconds, code] of RFC_VECTORS) {
    assert.equal(hotp(secret, stepAt(seconds * 1000)), code, `t=${seconds}`);
  }
});

test("verifyTotp accepts the current step and one on each side", () => {
  const now = 1111111111 * 1000;
  const step = stepAt(now);
  const secret = base32Decode(RFC_SECRET);

  for (const offset of [-1, 0, 1]) {
    assert.equal(verifyTotp(RFC_SECRET, hotp(secret, step + offset), { now }), step + offset);
  }
  assert.equal(verifyTotp(RFC_SECRET, hotp(secret, step + 2), { now }), null);
  assert.equal(verifyTotp(RFC_SECRET, hotp(secret, step - 2), { now }), null);
});

test("verifyTotp refuses a spent step — no replay", () => {
  const now = 1234567890 * 1000;
  const step = stepAt(now);

  assert.equal(verifyTotp(RFC_SECRET, "005924", { now, lastUsedStep: step - 1 }), step);
  assert.equal(verifyTotp(RFC_SECRET, "005924", { now, lastUsedStep: step }), null);
});

test("verifyTotp rejects malformed input without throwing", () => {
  for (const code of ["", "12345", "1234567", "abcdef", "12 34 5a"]) {
    assert.equal(verifyTotp(RFC_SECRET, code), null);
  }
  assert.equal(verifyTotp(RFC_SECRET, "005 924", { now: 1234567890 * 1000 }), stepAt(1234567890 * 1000));
});

test("generated secrets are 160 bits and unique", () => {
  const a = generateTotpSecret();
  assert.equal(base32Decode(a).length, 20);
  assert.notEqual(a, generateTotpSecret());
});

test("otpauth URI carries issuer, account and secret", () => {
  const uri = new URL(otpauthUri("ABC", "ana@example.com", "Hynor"));
  assert.equal(uri.protocol, "otpauth:");
  assert.equal(uri.host, "totp");
  assert.equal(decodeURIComponent(uri.pathname), "/Hynor:ana@example.com");
  assert.equal(uri.searchParams.get("secret"), "ABC");
  assert.equal(uri.searchParams.get("issuer"), "Hynor");
});
