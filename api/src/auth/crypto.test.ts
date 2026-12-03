import assert from "node:assert/strict";
import { test } from "node:test";

import { Cipher } from "./cipher.ts";
import { hashPassword, needsRehash, verifyPassword } from "./password.ts";
import { hashToken, newRecoveryCode, newToken, normalizeRecoveryCode } from "./tokens.ts";

const SECRET = "x".repeat(64);

test("password hash verifies the right password only", async () => {
  const stored = await hashPassword("correct horse battery staple");
  assert.match(stored, /^scrypt\$131072\$8\$1\$/);
  assert.equal(await verifyPassword("correct horse battery staple", stored), true);
  assert.equal(await verifyPassword("correct horse battery stapler", stored), false);
  assert.equal(needsRehash(stored), false);
});

test("password hashes are salted", async () => {
  assert.notEqual(await hashPassword("same"), await hashPassword("same"));
});

test("password verification normalizes unicode", async () => {
  // "é" precomposed vs "e" + combining acute: same password typed on two keyboards.
  const stored = await hashPassword("café-senha");
  assert.equal(await verifyPassword("café-senha", stored), true);
});

test("malformed or weaker stored hashes are handled", async () => {
  assert.equal(await verifyPassword("x", "not-a-hash"), false);
  assert.equal(needsRehash("scrypt$16384$8$1$AA$AA"), true);
});

test("cipher round-trips and is randomized", () => {
  const cipher = new Cipher(SECRET, "totp");
  const a = cipher.encrypt("JBSWY3DPEHPK3PXP");
  assert.notEqual(a, cipher.encrypt("JBSWY3DPEHPK3PXP"));
  assert.equal(cipher.decrypt(a), "JBSWY3DPEHPK3PXP");
});

test("cipher rejects tampering, other purposes and other secrets", () => {
  const sealed = new Cipher(SECRET, "totp").encrypt("value");
  const parts = sealed.split(".");
  const flipped = Buffer.from(parts[3]!, "base64url");
  flipped[0] = flipped[0]! ^ 1;
  parts[3] = flipped.toString("base64url");

  assert.throws(() => new Cipher(SECRET, "totp").decrypt(parts.join(".")));
  assert.throws(() => new Cipher(SECRET, "other").decrypt(sealed));
  assert.throws(() => new Cipher("y".repeat(64), "totp").decrypt(sealed));
});

test("tokens are unique and stored as SHA-256", () => {
  const token = newToken();
  assert.notEqual(token, newToken());
  assert.match(hashToken(token), /^[0-9a-f]{64}$/);
  assert.equal(hashToken(token), hashToken(token));
});

test("recovery codes are readable and normalize for comparison", () => {
  const code = newRecoveryCode();
  assert.match(code, /^[a-z2-9]{5}-[a-z2-9]{5}$/);
  assert.doesNotMatch(code, /[01ilo]/);
  assert.equal(normalizeRecoveryCode(` ${code.toUpperCase().replace("-", " - ")} `), code.replace("-", ""));
});
