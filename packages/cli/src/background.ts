import { closeSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { cardsToRemix, catchUpDue, claimTeach, findCard, listCards, markCatchUp, markTablesReading, paths, reviewSettings, type Library } from "@ore/core";

// Run `ore enrich <id>` detached so `ore add` returns immediately.
// Output goes to .ore/logs/enrich-<id>.log.
export function startEnrich(lib: Library, itemId: string): "started" | "skipped" {
  return startBackground(lib, ["enrich", itemId], `enrich-${itemId}`);
}

// Several sources (a course's lessons) enriched one after another in one detached run, each with its own error file.
export function startEnrichMany(lib: Library, itemIds: string[]): "started" | "skipped" {
  if (!itemIds.length) return "skipped";
  return startBackground(lib, ["enrich", ...itemIds], `enrich-${itemIds[0]}`);
}

// A rating, rejection, goal or session is already saved. Keep its Undo receipt even if
// checking settings, preparing a log or spawning the optional worker fails (D66).
export function startRemix(lib: Library, after: "session" | "enabled" | { card: string }): void {
  if (process.env.ORE_NO_ENRICH) return;
  try {
    if (after === "session") {
      // Let the worker scan the library so opening Review never waits for it.
      if (reviewSettings(lib).remix) startBackground(lib, ["remix", "--pending"], "remix");
      return;
    }
    const ids = cardsToRemix(lib, after === "enabled" ? listCards(lib) : [findCard(lib, after.card)]);
    if (ids.length) startBackground(lib, ["remix", ...ids], "remix");
  } catch { /* A later session can fill missing variants. */ }
}

// A PDF's tables and formulas (D125): `ore tables <id>` detached, since the page reader takes seconds to minutes.
// Marked as being read before `ore add` returns, so the reader opened next shows it waiting.
export function startTables(lib: Library, itemId: string): "started" | "skipped" {
  return startBackground(lib, ["tables", itemId], `tables-${itemId}`, (pid) => markTablesReading(lib, itemId, pid));
}

// The day's catch-up (D8, D10): `ore catch-up` detached, at most once in 20 hours. Started from Home,
// a review session and the reminder agent, so it runs whether or not the app is open.
export function startCatchUp(lib: Library): "started" | "skipped" {
  try {
    if (process.env.ORE_NO_ENRICH || !catchUpDue(lib)) return "skipped";
    markCatchUp(lib);
    return startBackground(lib, ["catch-up"], "catch-up");
  } catch { return "skipped"; }
}

// The Feed's line per post on what it would teach him (D384): `ore feed teach` detached after a
// refresh, one AI call for every unread post without a line. Never on the iPhone or the mock (ORE_NO_ENRICH). The
// run is claimed first (the check and the mark in one locked step), and spawned only by the call that claimed it,
// which hands it its mark; "running" when another call's run is already in flight.
export async function startTeach(lib: Library): Promise<"started" | "running" | "skipped"> {
  if (process.env.ORE_NO_ENRICH) return "skipped";
  const { run, busy } = await claimTeach(lib);
  if (!run) return busy ? "running" : "skipped";
  return startBackground(lib, ["feed", "teach", "--run", run], "feed-teach");
}

function startBackground(lib: Library, args: string[], logName: string, started?: (pid: number) => void): "started" | "skipped" {
  if (process.env.ORE_NO_ENRICH) return "skipped";
  mkdirSync(paths.logs(lib), { recursive: true });
  const log = openSync(join(paths.logs(lib), `${logName}.log`), "a");
  // Compiled into the app (one file), `ore` is process.execPath itself; from a checkout, Bun runs ore.ts.
  // Bun.main says which: compiled, it is a path inside the file ("/$bunfs/…"). import.meta.dir does not:
  // a --bytecode build keeps the checkout's path there (apps/desktop/test/compiled-cli.test.ts).
  const self = Bun.main.startsWith("/$bunfs") ? [process.execPath] : [process.execPath, join(import.meta.dir, "ore.ts")];
  try {
    const proc = Bun.spawn([...self, ...args], {
      cwd: lib.root,
      env: { ...process.env, ORE_LIBRARY: lib.root },
      stdio: ["ignore", log, log],
      detached: true,
    });
    started?.(proc.pid);
    proc.unref();
    return "started";
  } finally { closeSync(log); }
}
