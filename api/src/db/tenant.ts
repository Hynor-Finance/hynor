/**
 * Whose data the current request may touch, for Row-Level Security.
 *
 * `TenantInterceptor` (`tenant.interceptor.ts`) runs each authenticated request inside `tenantScope`.
 * `TenantPool` reads the scope when a query or transaction asks for a
 * connection — in the caller's own async context, never in pg-pool's — and
 * writes it to the Postgres session as `app.user_id` before anything else runs
 * on that connection. It writes on every checkout, empty when there is no user,
 * so a value can never carry over from one request to the next.
 *
 * The policies in migration `0010_tenant_rls` read the setting
 * (`docs/12-cloud.md`, "Isolamento entre clientes").
 */

import { AsyncLocalStorage } from "node:async_hooks";

import pg from "pg";


const storage = new AsyncLocalStorage<string>();

export function currentTenant(): string {
  return storage.getStore() ?? "";
}

export function tenantScope<T>(userId: string, run: () => T): T {
  return storage.run(userId, run);
}

/**
 * Runs with no tenant. For work that serves everybody — the market sync reads
 * every account's assets to know what to fetch — even when a request is what
 * set it off. Timers and promises started inside inherit the empty scope.
 */
export function withoutTenant<T>(run: () => T): T {
  return storage.exit(run);
}

const SET_TENANT = "select set_config('app.user_id', $1, false)";

export class TenantPool extends pg.Pool {
  // Drizzle calls `query(config)` or `query(text, values)` and awaits the promise.
  override query(...args: unknown[]): never {
    const tenant = currentTenant();
    const run = async () => {
      const client = await super.connect();
      try {
        await client.query(SET_TENANT, [tenant]);
        return await (client.query as (...a: unknown[]) => Promise<unknown>)(...args);
      } finally {
        client.release();
      }
    };
    return run() as never;
  }

  // Transactions and the migrator check out a client and keep it.
  override connect(): never {
    const tenant = currentTenant();
    const run = async () => {
      const client = await super.connect();
      try {
        await client.query(SET_TENANT, [tenant]);
      } catch (error) {
        client.release(error as Error);
        throw error;
      }
      return client;
    };
    return run() as never;
  }
}
