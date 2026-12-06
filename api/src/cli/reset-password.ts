/**
 * Password reset from the server, for whoever forgot it.
 *
 *   docker compose exec api node dist/cli/reset-password.js [email] [--sem-2fa]
 *
 * A self-hosted install has no e-mail to send a reset link through, and the
 * person with a shell on the server already owns the data. So the reset lives
 * here, never behind an HTTP route. The new password is typed at a hidden
 * prompt (never an argument, which would land in the shell history). Every
 * session of the account ends. `--sem-2fa` also turns 2FA off, for whoever lost
 * the phone and the recovery codes.
 */

import { createInterface } from "node:readline";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import { hashPassword } from "../auth/password.ts";
import { recoveryCodes, sessions, users } from "../db/schema.ts";

const MIN_LENGTH = 12;

/** Reads a line without echoing it. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const write = (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput;
    let muted = false;
    (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
      if (!muted) write.call(rl, text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const disableMfa = args.includes("--sem-2fa");
  const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();

  if (!process.env.DATABASE_URL) fail("DATABASE_URL não definida. Rode dentro do container: docker compose exec api …");
  if (!process.stdin.isTTY) fail("Rode num terminal interativo: a senha nova é digitada, não passada como argumento.");

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const db = drizzle(pool);
  try {
    const accounts = await db.select({ id: users.id, email: users.email, name: users.name }).from(users);
    if (accounts.length === 0) fail("Nenhuma conta ainda. Abra o painel: a primeira tela cria a conta.");
    const account = email ? accounts.find((row) => row.email === email) : accounts.length === 1 ? accounts[0] : undefined;
    if (!account) {
      fail(
        email
          ? `Nenhuma conta com o e-mail ${email}. Contas: ${accounts.map((row) => row.email).join(", ")}`
          : `Há mais de uma conta. Informe o e-mail: ${accounts.map((row) => row.email).join(", ")}`,
      );
    }

    console.log(`Conta: ${account.name} <${account.email}>`);
    const password = await askHidden(`Senha nova (mínimo ${MIN_LENGTH} caracteres): `);
    if (password.length < MIN_LENGTH) fail(`A senha precisa ter pelo menos ${MIN_LENGTH} caracteres. Nada mudou.`);
    if (password.length > 256) fail("A senha pode ter no máximo 256 caracteres. Nada mudou.");
    if ((await askHidden("Repita a senha: ")) !== password) fail("As senhas não conferem. Nada mudou.");

    const passwordHash = await hashPassword(password);
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash,
          ...(disableMfa ? { totpSecret: null, totpPending: null, totpLastStep: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, account.id));
      await tx.delete(sessions).where(eq(sessions.userId, account.id));
      if (disableMfa) await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, account.id));
    });

    console.log("Senha trocada. Todas as sessões desta conta foram encerradas: entre de novo no painel.");
    if (disableMfa) console.log("Verificação em duas etapas desativada. Ative de novo no Perfil.");
  } finally {
    await pool.end();
  }
}

await main();
