// A valid signature alone doesn't tell us whether the packaged app can run its own helper
// with the final permissions. Use the built copy only, with no user home, library or keys.
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddedSource, Item, SearchHit, Skill, Today } from "../../../packages/cli/src/answers";
import { testSyncEnv } from "./mock/sync-env";

const app = process.argv[2];
if (!app) throw new Error("Give the path to the Mac app to check.");
const bin = join(realpathSync(app), "Contents/MacOS/ore-cli");
if (realpathSync(bin) !== bin) throw new Error("Expected the helper inside the app.");
const home = realpathSync(mkdtempSync(join(tmpdir(), "ore-bundle-")));
const lib = join(home, "library");
const env = {
  HOME: home, TMPDIR: home, PATH: "/usr/bin:/bin", ORE_LIBRARY: lib,
  ORE_NO_ENRICH: "1", ...testSyncEnv(lib, {}),
};

function failure(r: SpawnSyncReturns<string>) {
  const reason = r.error?.message || r.signal || `exit ${r.status}`;
  return r.stderr?.trim() ? reason + "\n" + r.stderr.trim() : reason;
}

function command<T>(args: string[], body = ""): T {
  const r = spawnSync(bin, ["--from-app", ...args, "--json"], {
    cwd: home, env, input: "G" + body, encoding: "utf8", timeout: 30_000,
  });
  if (r.status !== 0) throw new Error(`Bundled ${args[0]} failed. ${failure(r)}`);
  if (!r.stdout.startsWith("R")) throw new Error(`Bundled ${args[0]} did not signal readiness.`);
  return JSON.parse(r.stdout.slice(1));
}

const start = performance.now();
try {
  command(["init"]);
  const skill = command<Skill>(["skills", "add", "Piano"]);
  const title = "Notes on recall";
  const source = command<AddedSource>(["add", "--stdin", "--no-enrich", "--skill", skill.id], `# ${title}\n\nRetrieval beats rereading.`);
  const rows = command<Item[]>(["ls"]);
  const hits = command<SearchHit[]>(["search", "recall"]);
  if (!source.id || rows.length !== 1 || rows[0]?.id !== source.id || rows[0]?.title !== title ||
      !hits.some(hit => hit.item === source.id && hit.title === title))
    throw new Error("The bundled helper could not save and find its test source.");
  console.log(`Checked bundled helper in ${Math.round(performance.now() - start)} ms.`);

  // From the main executable through its actual command bridge, before allowing a swap.
  const shell = join(realpathSync(app), "Contents/MacOS/ore");
  if (realpathSync(shell) !== shell) throw new Error("Expected the main executable inside the app.");
  const opening = performance.now();
  const r = spawnSync(shell, ["--check-bundle"], { cwd: home, env, encoding: "utf8", timeout: 30_000 });
  if (r.status !== 0) throw new Error(`Bundled app failed to read Today. ${failure(r)}`);
  const today: Today = JSON.parse(r.stdout);
  if (today.exercises !== 0 || !today.skills.some(s => s.skill === skill.id))
    throw new Error("Bundled app did not find the test skill in Today.");
  console.log(`Checked bundled app in ${Math.round(performance.now() - opening)} ms.`);
} finally {
  rmSync(home, { recursive: true, force: true });
}
