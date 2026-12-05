import { Database, type SQLQueryBindings } from "bun:sqlite";
import type { Sql } from "./sql.ts";

/** A SQLite file (or ":memory:") on Bun, for the server run with Bun and for tests. */
export function sqlite(path: string): Sql {
  const db = new Database(path, { create: true, strict: true });
  const q = (query: string) => db.query<unknown, SQLQueryBindings[]>(query);
  return {
    run: (query, ...args) => void q(query).run(...(args as SQLQueryBindings[])),
    get: <T>(query: string, ...args: unknown[]) => (q(query).get(...(args as SQLQueryBindings[])) as T | null) ?? null,
    all: <T>(query: string, ...args: unknown[]) => q(query).all(...(args as SQLQueryBindings[])) as T[],
  };
}
