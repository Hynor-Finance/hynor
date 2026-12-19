import { Controller, Get, Inject } from "@nestjs/common";
import { eq } from "drizzle-orm";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { WithoutSubscription } from "../billing/subscription.guard.ts";
import { DB, type Database } from "../db/database.ts";
import { workspaceMembers, workspaces } from "../db/schema.ts";

/**
 * `/workspaces`: os espaços em que a pessoa entra. Hoje, só o pessoal; os de
 * empresa chegam com o Business (`docs/espacos.md`). RLS limita às participações dela.
 */
@WithoutSubscription()
@Controller("workspaces")
export class WorkspaceController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  async list(@Auth() { user }: AuthContext) {
    return this.db
      .select({ id: workspaces.id, kind: workspaces.kind, name: workspaces.name, role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, user.id))
      .orderBy(workspaces.createdAt);
  }
}
