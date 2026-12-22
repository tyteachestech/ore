import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { libraryRoot, paths, type Library } from "./library.ts";
import { writeAtomic } from "./fsutil.ts";
import { tryWithLock, withLock } from "./lock.ts";
import { defaultSkillsYaml, type Skill } from "./skills.ts";
import template from "./templates/library-agents.md" with { type: "text" };

const DIRS = ["topics", "items", "cards", "reviews", "sessions", "inbox", ".ore", ".index"];

export async function agentsTemplate(): Promise<string> {
  return template;
}

const sha = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex");

/** Brings a library's AGENTS.md up to the rules this Ore ships (F814: `init` writes it only when missing, so a
 *  library made in October kept October's rules). The file Ore last wrote is remembered by its hash in `.ore/`:
 *  one he has not touched is simply replaced; one he has (or one from before the hash was kept) is first copied to
 *  `.ore/AGENTS-before-<date>-<hash>.md`. His own edits stay while the shipped rules are the ones he edited. Best effort:
 *  a busy library waits for the next command. True when it wrote. */
export function refreshAgents(lib: Library, rules: string = template): boolean {
  const file = paths.agents(lib);
  const wrote = join(lib.root, ".ore", "agents-written");
  try {
    if (!existsSync(file)) return false;
    const his = readFileSync(file, "utf8");
    const last = existsSync(wrote) ? readFileSync(wrote, "utf8").trim() : "";
    // His edits to today's rules stay. A file that is today's rules is noted as Ore's, so a line he adds next is known as his.
    if (last === sha(rules)) return false;
    if (his === rules) return writeAtomic(wrote, sha(rules)), false;
    return (
      tryWithLock(paths.lock(lib), () => {
        if (sha(his) !== last) writeAtomic(join(lib.root, ".ore", `AGENTS-before-${new Date().toISOString().slice(0, 10)}-${sha(his).slice(0, 8)}.md`), his);
        writeAtomic(file, rules);
        writeAtomic(wrote, sha(rules));
        return true;
      }) ?? false
    );
  } catch {
    return false;
  }
}

// Idempotent: creates what is missing and never overwrites existing files. Under the library lock,
// so two inits of one folder at once don't trip over each other's AGENTS.md link or git init.
// A new library starts with no skills (D-new-empty-start); `skills` seeds a test library with some.
export async function initLibrary(path?: string, skills: Skill[] = []): Promise<{ root: string; created: string[] }> {
  const lib: Library = { root: libraryRoot(path) };
  const template = await agentsTemplate();
  return withLock(paths.lock(lib), () => create(lib, template, skills));
}

function create(lib: Library, agents: string, skills: Skill[]): { root: string; created: string[] } {
  const created: string[] = [];
  const write = (p: string, content: string) => {
    if (existsSync(p)) return;
    writeFileSync(p, content);
    created.push(p);
  };
  for (const d of DIRS) {
    const p = join(lib.root, d);
    if (!existsSync(p)) {
      mkdirSync(p, { recursive: true });
      created.push(p + "/");
    }
  }
  write(paths.skills(lib), defaultSkillsYaml(skills));
  write(paths.agents(lib), agents);
  write(join(lib.root, ".gitignore"), ".index/\n.ore/\n.DS_Store\n");
  const claude = join(lib.root, "CLAUDE.md");
  if (!existsSync(claude)) {
    symlinkSync("AGENTS.md", claude);
    created.push(claude);
  }
  if (!existsSync(join(lib.root, ".git"))) {
    const r = Bun.spawnSync(["git", "init", "-q"], { cwd: lib.root });
    if (r.exitCode !== 0) throw new Error(`git init failed: ${r.stderr.toString().trim()}`);
    created.push(join(lib.root, ".git/"));
  }
  return { root: lib.root, created };
}
