import type { Config } from "../config.ts";

export type MailResult = { ok: true; id: string | null } | { ok: false; error: string };

/**
 * Sends one e-mail through Resend's HTTP API. `idempotencyKey` makes a retry
 * of the same delivery return the first send instead of a second e-mail
 * (S03); Resend keeps the key for 24 hours, longer than a stale claim lives.
 */
export async function sendMail(
  config: Pick<Config, "RESEND_API_KEY" | "MAIL_FROM" | "MAIL_API_URL">,
  mail: { to: string; subject: string; text: string; html?: string; idempotencyKey: string },
): Promise<MailResult> {
  if (!config.RESEND_API_KEY || !config.MAIL_FROM) return { ok: false, error: "Envio de e-mail não configurado." };
  try {
    const response = await fetch(`${config.MAIL_API_URL}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": mail.idempotencyKey,
      },
      body: JSON.stringify({ from: config.MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return { ok: false, error: `Resend respondeu ${response.status}.` };
    const body = (await response.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: body.id ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
