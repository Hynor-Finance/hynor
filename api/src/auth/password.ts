/**
 * Password hashing with scrypt, from Node's own `crypto`.
 *
 * scrypt and not bcrypt or argon2: it is memory-hard like argon2 and ships
 * with Node, so the self-hosted image needs no native module compiled per
 * platform. Parameters follow the OWASP recommendation (N=2^17, r=8, p=1).
 *
 * Stored format: `scrypt$<N>$<r>$<p>$<salt>$<hash>`, base64url. Parameters
 * travel with the hash so they can be raised later without invalidating
 * existing passwords — `needsRehash` tells when to upgrade on next login.
 */

import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

const N = 2 ** 17;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** scrypt needs 128·N·r bytes; Node's default ceiling (32 MiB) is below that. */
const maxmem = (n: number, r: number) => 128 * n * r * 2;

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize("NFKC"), salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await scrypt(password, salt, { N, r: R, p: P, maxmem: maxmem(N, R) });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

type Parsed = { n: number; r: number; p: number; salt: Buffer; key: Buffer };

function parse(stored: string): Parsed | null {
  const [scheme, n, r, p, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !n || !r || !p || !salt || !key) return null;
  return {
    n: Number(n),
    r: Number(r),
    p: Number(p),
    salt: Buffer.from(salt, "base64url"),
    key: Buffer.from(key, "base64url"),
  };
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed) return false;

  const key = await scrypt(password, parsed.salt, {
    N: parsed.n,
    r: parsed.r,
    p: parsed.p,
    maxmem: maxmem(parsed.n, parsed.r),
  });
  return key.length === parsed.key.length && timingSafeEqual(key, parsed.key);
}

export function needsRehash(stored: string): boolean {
  const parsed = parse(stored);
  return !parsed || parsed.n < N || parsed.r !== R || parsed.p !== P;
}

/**
 * A real hash of a throwaway password, computed once.
 *
 * Login with an unknown e-mail still runs one full verification against it, so
 * the response takes as long as a wrong password — otherwise timing alone
 * would tell which e-mails have an account.
 */
let decoy: Promise<string> | undefined;
export function decoyHash(): Promise<string> {
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  return decoy;
}
