import { Database, type SQLQueryBindings } from "bun:sqlite";
import type { Sql } from "./sql.ts";

/** A SQLite file (or ":memory:") on Bun, for the server run with Bun and for tests. */
export function sqlite(path: string): Sql {
  const db = new Database(path, { create: true, strict: true });
  const q = (query: string) => db.query<unknown, SQLQueryBindings[]>(query);
  return {
    transactionSync: (write) => db.transaction(write)(),
    run: (query, ...args) => void q(query).run(...(args as SQLQueryBindings[])),
    get: <T>(query: string, ...args: unknown[]) => (q(query).get(...(args as SQLQueryBindings[])) as T | null) ?? null,
    all: <T>(query: string, ...args: unknown[]) => q(query).all(...(args as SQLQueryBindings[])) as T[],
    query(query, args) {
      const stmt = q(query);
      // Only what a Durable Object's database takes, so a value it would refuse fails here, in the tests, too.
      for (const a of args) if (!(a === null || typeof a === "string" || typeof a === "number")) throw new TypeError(`a Durable Object can't store a ${typeof a}`);
      const bind = args as SQLQueryBindings[];
      if (stmt.columnNames.length) return { rows: stmt.all(...bind), changes: 0 };
      return { rows: [], changes: stmt.run(...bind).changes };
    },
  };
}
