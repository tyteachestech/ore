/** The little of SQLite the server's stores use (accounts, the AI ledger, spent sign-in nonces), so the same
 *  code runs on Bun's SQLite (server.ts, the tests) and in a Cloudflare Durable Object's (worker.ts, D402). */
export interface Sql {
  run(query: string, ...args: unknown[]): void;
  get<T>(query: string, ...args: unknown[]): T | null;
  all<T>(query: string, ...args: unknown[]): T[];
}

/** A Durable Object's own database (`ctx.storage.sql`). */
export const objectSql = (sql: { exec(query: string, ...args: unknown[]): { toArray(): unknown[] } }): Sql => ({
  run: (q, ...a) => void sql.exec(q, ...a).toArray(),
  get: <T>(q: string, ...a: unknown[]) => (sql.exec(q, ...a).toArray()[0] as T | undefined) ?? null,
  all: <T>(q: string, ...a: unknown[]) => sql.exec(q, ...a).toArray() as T[],
});
