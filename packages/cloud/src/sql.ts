import { SqliteAdapter, SqliteIntrospector, SqliteQueryCompiler, type DatabaseConnection, type Dialect, type Driver, type QueryResult } from "kysely";

/** The little of SQLite the server's stores use (accounts, the AI ledger, spent sign-in nonces), so the same
 *  code runs on Bun's SQLite (server.ts, the tests) and in a Cloudflare Durable Object's (worker.ts, D402). */
export interface Sql {
  /** All synchronous statements inside this call commit or roll back together. */
  transactionSync<T>(write: () => T): T;
  run(query: string, ...args: unknown[]): void;
  get<T>(query: string, ...args: unknown[]): T | null;
  all<T>(query: string, ...args: unknown[]): T[];
  /** Any statement: the rows it gives and how many it wrote (for better-auth's database, `dialect` below). */
  query(query: string, args: readonly unknown[]): { rows: unknown[]; changes: number };
}

/** A Durable Object's own database and its synchronous transaction boundary. */
export const objectSql = (storage: {
  sql: { exec(query: string, ...args: unknown[]): { toArray(): unknown[] } };
  transactionSync<T>(write: () => T): T;
}): Sql => ({
  transactionSync: (write) => storage.transactionSync(write),
  run: (q, ...a) => void storage.sql.exec(q, ...a).toArray(),
  get: <T>(q: string, ...a: unknown[]) => (storage.sql.exec(q, ...a).toArray()[0] as T | undefined) ?? null,
  all: <T>(q: string, ...a: unknown[]) => storage.sql.exec(q, ...a).toArray() as T[],
  query(q, a) {
    const cursor = storage.sql.exec(q, ...a);
    const rows = cursor.toArray();
    // `rowsWritten` counts index writes too; the rows a write changed are SQLite's own `changes()`, as Bun gives them.
    const write = !rows.length && /^\s*(insert|update|delete|replace)\b/i.test(q);
    return { rows, changes: write ? Number((storage.sql.exec("SELECT changes() AS n").toArray()[0] as { n: number }).n) : 0 };
  },
});

/** better-auth's database (accounts.ts) on an `Sql`: the same queries on Bun and in the Durable Object, which
 *  has no Kysely dialect of its own. No transactions: a Durable Object refuses BEGIN, and better-auth asks for
 *  none on SQLite when told so (`transaction: false`); one asked for anyway is refused, never half kept. */
export function dialect(db: Sql): Dialect {
  const connection: DatabaseConnection = {
    async executeQuery<R>(q: { sql: string; parameters: readonly unknown[] }): Promise<QueryResult<R>> {
      const { rows, changes } = db.query(q.sql, q.parameters);
      return { rows: rows as R[], numAffectedRows: BigInt(changes) };
    },
    // eslint-disable-next-line require-yield
    async *streamQuery() {
      throw new Error("Ore Cloud's database doesn't stream.");
    },
  };
  const none = async () => {
    throw new Error("Ore Cloud's database takes no transactions (a Durable Object refuses BEGIN).");
  };
  const driver: Driver = {
    init: async () => {},
    acquireConnection: async () => connection,
    beginTransaction: none,
    commitTransaction: none,
    rollbackTransaction: none,
    releaseConnection: async () => {},
    destroy: async () => {},
  };
  return {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => driver,
    createIntrospector: (k) => new SqliteIntrospector(k),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  };
}
