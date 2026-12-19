import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray } from "drizzle-orm";

import { ConferenceService } from "../conference/conference.service.ts";
import { DB, type Database } from "../db/database.ts";
import { AUTHORIZATION_KINDS, authorizations, productLinks, reportDeliveries } from "../db/schema.ts";

export type AuthorizationKind = (typeof AUTHORIZATION_KINDS)[number];

/** What each permission lets the Hynor do, shown before the person grants it. */
export const AUTHORIZATION_INFO: Record<AuthorizationKind | "vinculo", { label: string; purpose: string; data: string }> = {
  assistant: {
    label: "Assistente",
    purpose: "Explicar em texto os números que a Hynor já conferiu.",
    data: "Só totais calculados (margem, metas, proventos, aportes, pendências). Nenhum extrato, descrição de lançamento ou nome de pessoa sai da Hynor. O texto é gerado pela API da Anthropic; pelos termos comerciais dela, o que chega pela API não é usado para treinar modelos.",
  },
  "email-summary": {
    label: "Resumo mensal por e-mail",
    purpose: "Mandar o relatório do mês para o seu e-mail quando o mês fechar.",
    data: "Os totais do relatório. Revogar cancela o que estiver na fila, mesmo que já tenha sido preparado.",
  },
  vinculo: {
    label: "Vínculo Finanças ↔ Investimentos",
    purpose: "Juntar as duas pontas de cada aporte e comparar a meta com a margem.",
    data: "Saídas do banco para a corretora e créditos do extrato da corretora. Desligar mantém os dois serviços separados.",
  },
};

/**
 * Permissions (REV05 p. 29): the assistant, the e-mail summary and the
 * link are separate, each checked again every time it is used. Revoking the
 * e-mail summary cancels deliveries already queued.
 */
@Injectable()
export class ConsentService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
  ) {}

  async granted(userId: string, kind: AuthorizationKind): Promise<boolean> {
    const [row] = await this.db
      .select({ revokedAt: authorizations.revokedAt })
      .from(authorizations)
      .where(and(eq(authorizations.userId, userId), eq(authorizations.kind, kind)));
    return Boolean(row && !row.revokedAt);
  }

  async list(userId: string) {
    const [rows, [link]] = await Promise.all([
      this.db.select().from(authorizations).where(eq(authorizations.userId, userId)),
      this.db.select().from(productLinks).where(eq(productLinks.userId, userId)),
    ]);
    const byKind = new Map(rows.map((r) => [r.kind, r]));
    return [
      ...AUTHORIZATION_KINDS.map((kind) => {
        const row = byKind.get(kind);
        return {
          kind,
          ...AUTHORIZATION_INFO[kind],
          granted: Boolean(row && !row.revokedAt),
          grantedAt: row?.grantedAt.toISOString() ?? null,
          revokedAt: row?.revokedAt?.toISOString() ?? null,
        };
      }),
      {
        kind: "vinculo" as const,
        ...AUTHORIZATION_INFO.vinculo,
        granted: Boolean(link && !link.disabledAt),
        grantedAt: link?.enabledAt.toISOString() ?? null,
        revokedAt: link?.disabledAt?.toISOString() ?? null,
      },
    ];
  }

  async grant(userId: string, kind: AuthorizationKind) {
    await this.db
      .insert(authorizations)
      .values({ userId, kind })
      .onConflictDoUpdate({ target: [authorizations.userId, authorizations.kind], set: { grantedAt: new Date(), revokedAt: null } });
    await this.conference.audit(userId, { actor: "user", userId }, { action: "authorization.granted", subject: kind });
    return this.list(userId);
  }

  /** Revocation in the middle of a run: whatever depends on it and has not gone out yet is canceled (p. 29). */
  async revoke(userId: string, kind: AuthorizationKind) {
    const canceled = await this.db.transaction(async (tx) => {
      await tx
        .update(authorizations)
        .set({ revokedAt: new Date() })
        .where(and(eq(authorizations.userId, userId), eq(authorizations.kind, kind)));
      if (kind !== "email-summary") return 0;
      const rows = await tx
        .update(reportDeliveries)
        .set({ status: "canceled", error: "Autorização revogada.", updatedAt: new Date() })
        .where(and(eq(reportDeliveries.userId, userId), inArray(reportDeliveries.status, ["queued", "sending"])))
        .returning({ id: reportDeliveries.id });
      return rows.length;
    });
    await this.conference.audit(userId, { actor: "user", userId }, { action: "authorization.revoked", subject: kind, after: { canceled } });
    return { list: await this.list(userId), canceled };
  }
}
