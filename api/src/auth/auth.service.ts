import { createHmac } from "node:crypto";

import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { and, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import QRCode from "qrcode";

import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { accountDeletions, loginChallenges, recoveryCodes, sessions, subscriptions, users, type User } from "../db/schema.ts";
import { Cipher } from "./cipher.ts";
import { decoyHash, hashPassword, needsRehash, verifyPassword } from "./password.ts";
import {
  hashToken,
  newRecoveryCode,
  newToken,
  normalizeRecoveryCode,
  RECOVERY_CODE_COUNT,
} from "./tokens.ts";
import { generateTotpSecret, otpauthUri, verifyTotp } from "./totp.ts";
import { createPersonalWorkspace } from "../workspaces/personal.ts";

const ISSUER = "Hynor";
const CHALLENGE_MINUTES = 5;
const CHALLENGE_MAX_ATTEMPTS = 5;
/** `last_seen_at` is written at most this often, not on every request. */
const TOUCH_INTERVAL_MS = 5 * 60_000;

export type ClientMeta = { ip?: string; userAgent?: string };
export type IssuedSession = { token: string; expiresAt: Date };
export type AuthContext = { user: User; sessionId: string };

export type LoginResult =
  | { status: "authenticated"; session: IssuedSession }
  | { status: "mfa_required"; challenge: IssuedSession };

const INVALID_LOGIN = "E-mail ou senha incorretos.";
const INVALID_CODE = "Código inválido ou expirado.";

@Injectable()
export class AuthService {
  private readonly totpCipher: Cipher;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
  ) {
    this.totpCipher = new Cipher(config.APP_SECRET, "totp-secret");
  }

  /**
   * Sign-up: a member account with a pending subscription. The unique
   * index on `users.email` settles two sign-ups racing for the same address.
   */
  async signup(input: { name: string; email: string; password: string }, meta: ClientMeta): Promise<IssuedSession> {
    const passwordHash = await hashPassword(input.password);

    const user = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash, role: "member" })
        .onConflictDoNothing({ target: users.email })
        .returning();
      if (!created) throw new ConflictException("Já existe uma conta com este e-mail. Entre com ela.");
      await tx.insert(subscriptions).values({ userId: created.id });
      await createPersonalWorkspace(tx, created.id);
      return created;
    });

    return this.createSession(user.id, meta);
  }

  /**
   * Cloud: deletes the account and everything in it (LGPD). Asks for the
   * password again; a stolen session cookie alone cannot do it. The caller
   * cancels future charges first.
   */
  /** `beforeDelete` runs only once the password checks out (the billing cancellation). */
  async deleteAccount(user: User, password: string, beforeDelete?: () => Promise<void>): Promise<void> {
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException("A senha não confere.");
    }
    await beforeDelete?.();
    // The request and its fulfilment are recorded (p. 29) with no copy of the
    // data: an HMAC of the id, so a repeated request is recognisable, and
    // what stays elsewhere and why.
    // One transaction: the record says "completed" only if the delete happened.
    // Insert only, no RETURNING: the table is unreadable from a user session.
    const requestedAt = new Date();
    await this.db.transaction(async (tx) => {
      // Every owned table cascades from users.
      await tx.delete(users).where(eq(users.id, user.id));
      await tx.insert(accountDeletions).values({
        subjectHash: createHmac("sha256", this.config.APP_SECRET).update(`account-deletion:${user.id}`).digest("hex"),
        requestedAt,
        completedAt: new Date(),
        retained: [{ what: "Registros de cobrança da assinatura", where: "Stripe", why: "Obrigação fiscal e contábil do pagamento já feito" }],
      });
    });
  }

  // ----------------------------------------------------------------- login

  async login(email: string, password: string, meta: ClientMeta): Promise<LoginResult> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!user) {
      await verifyPassword(password, await decoyHash());
      throw new UnauthorizedException(INVALID_LOGIN);
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException(INVALID_LOGIN);
    }
    if (needsRehash(user.passwordHash)) {
      await this.db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
    }

    if (!user.totpSecret) {
      return { status: "authenticated", session: await this.createSession(user.id, meta) };
    }

    const token = newToken();
    const expiresAt = new Date(Date.now() + CHALLENGE_MINUTES * 60_000);
    await this.db.delete(loginChallenges).where(lt(loginChallenges.expiresAt, new Date()));
    await this.db.insert(loginChallenges).values({ id: hashToken(token), userId: user.id, expiresAt });
    return { status: "mfa_required", challenge: { token, expiresAt } };
  }

  /** Second step: a TOTP code or one of the recovery codes. */
  async completeMfa(challengeToken: string, code: string, meta: ClientMeta): Promise<IssuedSession> {
    const id = hashToken(challengeToken);
    const [challenge] = await this.db
      .select()
      .from(loginChallenges)
      .where(and(eq(loginChallenges.id, id), gt(loginChallenges.expiresAt, new Date())))
      .limit(1);

    if (!challenge) throw new UnauthorizedException("A verificação expirou. Entre de novo com e-mail e senha.");

    if (await this.consumeSecondFactor(challenge.userId, code)) {
      await this.db.delete(loginChallenges).where(eq(loginChallenges.id, id));
      return this.createSession(challenge.userId, meta);
    }

    const attempts = challenge.attempts + 1;
    if (attempts >= CHALLENGE_MAX_ATTEMPTS) {
      await this.db.delete(loginChallenges).where(eq(loginChallenges.id, id));
      throw new UnauthorizedException("Tentativas esgotadas. Entre de novo com e-mail e senha.");
    }
    await this.db.update(loginChallenges).set({ attempts }).where(eq(loginChallenges.id, id));
    throw new UnauthorizedException(INVALID_CODE);
  }

  /**
   * Accepts a TOTP code or an unused recovery code, and spends it.
   *
   * Both spends are conditional UPDATEs, so two requests carrying the same
   * code cannot both succeed — the database decides, not a read-then-write.
   */
  private async consumeSecondFactor(userId: string, code: string): Promise<boolean> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user?.totpSecret) return false;

    const step = verifyTotp(this.totpCipher.decrypt(user.totpSecret), code, { lastUsedStep: user.totpLastStep });
    if (step !== null) {
      const spent = await this.db
        .update(users)
        .set({ totpLastStep: step })
        .where(and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
        .returning({ id: users.id });
      return spent.length > 0;
    }

    const normalized = normalizeRecoveryCode(code);
    if (normalized.length !== 10) return false;
    const used = await this.db
      .update(recoveryCodes)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(recoveryCodes.userId, userId),
          eq(recoveryCodes.codeHash, hashToken(normalized)),
          isNull(recoveryCodes.usedAt),
        ),
      )
      .returning({ id: recoveryCodes.id });
    return used.length > 0;
  }

  // -------------------------------------------------------------- sessions

  private async createSession(userId: string, meta: ClientMeta): Promise<IssuedSession> {
    const token = newToken();
    const expiresAt = new Date(Date.now() + this.config.SESSION_DAYS * 86_400_000);
    await this.db.insert(sessions).values({
      id: hashToken(token),
      userId,
      expiresAt,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 400) ?? null,
    });
    return { token, expiresAt };
  }

  async resolveSession(token: string): Promise<AuthContext | null> {
    const id = hashToken(token);
    const [row] = await this.db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.id, id))
      .limit(1);

    if (!row) return null;
    if (row.session.expiresAt <= new Date()) {
      await this.db.delete(sessions).where(eq(sessions.id, id));
      return null;
    }
    if (Date.now() - row.session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, id));
    }
    return { user: row.user, sessionId: id };
  }

  async logout(sessionId: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  /** Signs out every other device — after a password change, the old one may be known. */
  private async revokeOtherSessions(userId: string, keepSessionId: string): Promise<void> {
    await this.db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
  }

  // -------------------------------------------------------------- password

  async changePassword(auth: AuthContext, current: string, next: string): Promise<void> {
    if (!(await verifyPassword(current, auth.user.passwordHash))) {
      throw new UnauthorizedException("A senha atual não confere.");
    }
    await this.db
      .update(users)
      .set({ passwordHash: await hashPassword(next), updatedAt: new Date() })
      .where(eq(users.id, auth.user.id));
    await this.revokeOtherSessions(auth.user.id, auth.sessionId);
  }

  // ---------------------------------------------------------- two-factor

  /** Step 1: a fresh key, held as pending until a code proves the app has it. */
  async startMfaSetup(user: User): Promise<{ secret: string; otpauthUri: string; qrSvg: string }> {
    if (user.totpSecret) throw new ConflictException("A verificação em duas etapas já está ativa.");

    const secret = generateTotpSecret();
    await this.db
      .update(users)
      .set({ totpPending: this.totpCipher.encrypt(secret), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const uri = otpauthUri(secret, user.email, ISSUER);
    const qrSvg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return { secret, otpauthUri: uri, qrSvg };
  }

  /** Step 2: the first valid code turns 2FA on and yields the recovery codes, shown once. */
  async enableMfa(auth: AuthContext, code: string): Promise<{ recoveryCodes: string[] }> {
    const { user } = auth;
    if (user.totpSecret) throw new ConflictException("A verificação em duas etapas já está ativa.");
    if (!user.totpPending) throw new ConflictException("Comece a configuração de novo: a chave expirou.");

    const secret = this.totpCipher.decrypt(user.totpPending);
    const step = verifyTotp(secret, code);
    if (step === null) throw new UnauthorizedException("Código incorreto. Confira o relógio do celular e tente de novo.");

    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ totpSecret: user.totpPending, totpPending: null, totpLastStep: step, updatedAt: new Date() })
        .where(eq(users.id, user.id));
      await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, user.id));
      await tx
        .insert(recoveryCodes)
        .values(codes.map((plain) => ({ userId: user.id, codeHash: hashToken(normalizeRecoveryCode(plain)) })));
    });
    await this.revokeOtherSessions(user.id, auth.sessionId);
    return { recoveryCodes: codes };
  }

  /** Turning 2FA off asks for both factors: a hijacked session alone cannot. */
  async disableMfa(auth: AuthContext, password: string, code: string): Promise<void> {
    if (!auth.user.totpSecret) throw new ConflictException("A verificação em duas etapas já está desativada.");
    if (!(await verifyPassword(password, auth.user.passwordHash))) {
      throw new UnauthorizedException("A senha não confere.");
    }
    if (!(await this.consumeSecondFactor(auth.user.id, code))) throw new UnauthorizedException(INVALID_CODE);

    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ totpSecret: null, totpPending: null, totpLastStep: null, updatedAt: new Date() })
        .where(eq(users.id, auth.user.id));
      await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, auth.user.id));
    });
  }

  async remainingRecoveryCodes(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(recoveryCodes)
      .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));
    return row?.count ?? 0;
  }
}
