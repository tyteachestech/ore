// Short feedback during editing. The full test and CI commands do not use these selections.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = join(import.meta.dir, "../../..");
const app = "apps/desktop/test", core = "packages/core/test", cloud = "packages/cloud/test";
const uiChecks = ["hints.test.ts", "menu-focus.test.ts"];

// Each stem includes its hyphenated family, e.g. review-pending and review-session.
const areas = {
  review: {
    [app]: ["review", "timeline", "past", "answer", "drawing", "exercise-text", "cue", "fact-check", "history", "kept", "key-dispatch", "end-screen", "rehearsal-review", "retry-gap"],
    [core]: ["review", "study", "queue", "scheduling", "answer", "card-edit", "grade-evidence", "session"],
  },
  tutor: {
    [app]: ["tutor", "chat", "ask", "cite", "mole-says", "kept", "key-dispatch", "ore-answer", "mend", "steady"],
    [core]: ["tutor", "chats", "eval-tutor", "ask-library"],
  },
  rewards: {
    [app]: ["reward", "rewards", "gem", "gems", "memory", "first-gems", "dot-ring", "moment", "timeline", "review-end", "review-pick", "review-session", "end-screen", "lap", "cart-tip", "roll"],
    [core]: ["reward", "rewards", "gem", "gems", "memory", "fsrs", "study", "queue", "scheduling", "today", "learner-sim", "level-filing", "local-days", "midnight", "remix", "weekly-time", "session"],
  },
  sync: {
    [app]: ["sync", "mock-sync", "phone-icloud", "phone-library", "phone-fs", "phone-directory-reads", "phone-push", "phone-shims"],
    [core]: ["sync", "restore", "history", "recovery", "index-recovery"],
    [cloud]: ["sync", "push"],
  },
};

export function focusFiles(area: string | string[], list = (dir: string) => readdirSync(join(root, dir))): string[] {
  if (Array.isArray(area)) return [...new Set(area.flatMap(name => focusFiles(name, list)))];
  const group = Object.entries(areas).find(([name]) => name === area)?.[1];
  if (!group) throw new Error(`Unknown area "${area}". Choose ${Object.keys(areas).join(", ")}.`);
  return Object.entries(group).flatMap(([dir, stems]) => {
    const available = list(dir);
    const files = available.filter((file) => {
      const name = /^(.+)\.test\.tsx?$/.exec(file)?.[1];
      // Folder migration, live connections and watch timing stay in the full run.
      if (!name || (dir === core && ["sync-local", "sync-live", "sync-watch"].includes(name))) return false;
      return stems.some(stem => name === stem || name.startsWith(stem + "-"));
    });
    if (!files.length) throw new Error(`No ${area} tests found in ${dir}.`);
    // Shared UI checks must not mask a missing area's own tests.
    if (dir === app && area !== "sync") files.push(...available.filter(file => uiChecks.includes(file)));
    return files.sort().map(file => `./${dir}/${file}`);
  });
}

if (import.meta.main) {
  const selected = [...new Set(process.argv.slice(2))];
  try {
    if (!selected.length || (selected.length === 1 && selected[0] === "list")) {
      for (const key of Object.keys(areas)) console.log(`bun run check:focus ${key}  (${focusFiles(key).length} files)`);
    } else {
      const files = focusFiles(selected);
      console.log(`Checking ${selected.join(", ")} · ${files.length} files`);
      // A combined run can leave hundreds of temporary libraries and programs behind.
      // Own only this child's files. Preserve failed runs so their state can be inspected.
      const scratch = mkdtempSync(resolve(tmpdir(), "of-"));
      try {
        const run = Bun.spawnSync([process.execPath, "test", ...files], {
          cwd: root, env: { ...process.env, TMPDIR: scratch }, stdout: "inherit", stderr: "inherit",
        });
        if (run.exitCode === 0 && !run.signalCode) rmSync(scratch, { recursive: true });
        else {
          console.error(`Test files kept in ${scratch}`);
          process.exitCode = run.exitCode || 1;
        }
      } catch (error) {
        console.error(`Check temporary files in ${scratch}`);
        throw error;
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}
