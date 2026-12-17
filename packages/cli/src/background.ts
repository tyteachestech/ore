import { closeSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { cardsToRemix, catchUpDue, claimTeach, errorLine, findCard, listCards, markCatchUp, markTablesReading, paths, reviewSettings, tryWithLock, type Library } from "@ore/core";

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

export type BackgroundFailure = { job: "remix" | "catch-up"; message: string; card?: string };
type Launch = "started" | "skipped" | BackgroundFailure;

function failed(job: BackgroundFailure["job"], e: unknown, card?: string): BackgroundFailure {
  const task = job === "remix" ? "prepare new exercise versions" : "start the daily catch-up";
  const { code, path } = (e ?? {}) as NodeJS.ErrnoException;
  const why = code === "EEXIST" && path?.endsWith("/.ore/logs")
    ? "A file is blocking Ore’s logs folder. Check .ore/logs in Finder."
    : errorLine(e);
  return { job, message: `Couldn’t ${task}. ${why}`, ...(card && { card }) };
}

// The study action already succeeded. Report each failed launch beside its receipt
// and offer a command that checks what is still needed without repeating the action.
export function studyResult(data: object, text: string, ...jobs: Launch[]) {
  const failures = jobs.filter((result) => typeof result === "object");
  if (!failures.length) return { data, text };
  const warnings = failures.map((failure) => {
    const command = failure.job === "catch-up" ? "catch-up" : "remix " + (failure.card ?? "--pending");
    return `${failure.message} Retry with ore ${command} --background`;
  });
  return { data: { ...data, background_failures: failures }, text: [text, ...warnings].join("\n") };
}

export function retryResult(result: Launch) {
  if (typeof result === "object") throw new Error(result.message);
  return { data: { started: result === "started" }, text: result === "started" ? "Started in the background" : "No work to start" };
}

export function startRemix(lib: Library, after: "session" | "enabled" | { card: string }): Launch {
  if (process.env.ORE_NO_ENRICH) return "skipped";
  try {
    if (after === "session") {
      // Let the worker scan the library so opening Review never waits for it.
      return reviewSettings(lib).remix ? startBackground(lib, ["remix", "--pending"], "remix") : "skipped";
    }
    const ids = cardsToRemix(lib, after === "enabled" ? listCards(lib) : [findCard(lib, after.card)]);
    return ids.length ? startBackground(lib, ["remix", ...ids], "remix") : "skipped";
  } catch (e) {
    return failed("remix", e, typeof after === "object" ? after.card : undefined);
  }
}

// A PDF's tables and formulas (D125): `ore tables <id>` detached, since the page reader takes seconds to minutes.
// Marked as being read before `ore add` returns, so the reader opened next shows it waiting.
export function startTables(lib: Library, itemId: string): "started" | "skipped" {
  return startBackground(lib, ["tables", itemId], `tables-${itemId}`, (pid) => markTablesReading(lib, itemId, pid));
}

// The day's catch-up (D8, D10): `ore catch-up` detached, at most once in 20 hours. Started from Home,
// a review session and the reminder agent, so it runs whether or not the app is open.
export function startCatchUp(lib: Library): Launch {
  try {
    if (process.env.ORE_NO_ENRICH || !catchUpDue(lib)) return "skipped";
    // Home, Review and the reminder can open together. Keep the check and
    // launch together, and only spend the day's attempt once the worker starts.
    return tryWithLock(join(lib.root, ".ore", "catch-up.lock"), () => {
      if (!catchUpDue(lib)) return "skipped";
      const result = startBackground(lib, ["catch-up"], "catch-up");
      if (result === "started") markCatchUp(lib);
      return result;
    }) ?? "skipped";
  } catch (e) {
    return failed("catch-up", e);
  }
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

/** The Mac app runs Home, Start review and a rating with a bare PATH, so they answer before his shell's startup
 *  files have run (cli.rs), and the work they start in the background inherited it: with `claude` or `codex`
 *  installed through nvm, fnm, volta or mise, that work failed where nobody saw it (F2165). The worker has the
 *  time the app does not: it asks his login shell once, only when a tool is missing. */
export function workerPath(env: Record<string, string | undefined> = process.env, wait = 5000): void {
  if (!env.ORE_BACKGROUND) return;
  delete env.ORE_BACKGROUND; // asked once: the commands this worker runs keep its answer
  const PATH = env.PATH ?? "";
  if (Bun.which("claude", { PATH }) && Bun.which("codex", { PATH })) return;
  try {
    const out = Bun.spawnSync([env.SHELL || "/bin/zsh", "-ilc", 'printf "__ORE_PATH__%s" "$PATH"'], { env, stdin: "ignore", stderr: "ignore", timeout: wait }).stdout.toString();
    const login = out.split("__ORE_PATH__")[1]?.trim();
    if (login) env.PATH = PATH ? `${login}:${PATH}` : login;
  } catch { /* no shell to ask: the worker says which tool it could not find */ }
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
      env: { ...process.env, ORE_LIBRARY: lib.root, ORE_BACKGROUND: "1" },
      stdio: ["ignore", log, log],
      detached: true,
    });
    started?.(proc.pid);
    proc.unref();
    return "started";
  } finally { closeSync(log); }
}
