import { workspaceMembers, workspaces } from "../db/schema.ts";
import type { Database } from "../db/database.ts";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * The personal space of a new account: same id as the user, the user as
 * owner. Called inside the transaction that creates the user.
 */
export async function createPersonalWorkspace(tx: Tx, userId: string): Promise<void> {
  await tx.insert(workspaces).values({ id: userId, kind: "personal", name: "Pessoal", ownerUserId: userId });
  await tx.insert(workspaceMembers).values({ workspaceId: userId, userId, role: "owner" });
}
