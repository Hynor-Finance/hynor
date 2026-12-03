/**
 * Encryption at rest for values the server must read back — today, the TOTP
 * key. Passwords are hashed, never encrypted; this is for what cannot be.
 *
 * AES-256-GCM with a key derived from `APP_SECRET` by HKDF, one key per
 * purpose. A stolen database dump alone does not yield second factors: the
 * attacker also needs the `.env`.
 *
 * Format: `v1.<iv>.<tag>.<ciphertext>`, base64url. The version prefix lets the
 * scheme change without a migration that decrypts everything at once.
 */

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const VERSION = "v1";
const IV_LENGTH = 12;

export class Cipher {
  private readonly key: Buffer;

  constructor(appSecret: string, purpose: string) {
    this.key = Buffer.from(hkdfSync("sha256", appSecret, "madsen-capital", purpose, 32));
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv, tag, ciphertext].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
  }

  /** Throws when the value was tampered with or encrypted under another secret. */
  decrypt(sealed: string): string {
    const [version, iv, tag, ciphertext] = sealed.split(".");
    if (version !== VERSION || !iv || !tag || ciphertext === undefined) {
      throw new Error("Unrecognized sealed value.");
    }
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  }
}
