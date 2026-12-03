/**
 * Opaque tokens: session cookies, login challenges and recovery codes.
 *
 * Only the SHA-256 of each token is stored. A database leak then exposes no
 * usable session — and plain SHA-256 is enough here, unlike for passwords,
 * because these tokens carry 256 bits (or 50, rate-limited) of real entropy.
 */

import { createHash, randomBytes, randomInt } from "node:crypto";

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** No 0/o, 1/l/i: recovery codes get copied by hand from paper. */
const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const RECOVERY_CODE_COUNT = 10;

/** `xxxxx-xxxxx`, ~49 bits each. */
export function newRecoveryCode(): string {
  const pick = () =>
    Array.from({ length: 5 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join("");
  return `${pick()}-${pick()}`;
}

/** Case, spaces and the hyphen are presentation; the hash ignores them. */
export function normalizeRecoveryCode(input: string): string {
  return input.toLowerCase().replace(/[\s-]/g, "");
}
