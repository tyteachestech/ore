import { afterEach, expect, test } from "bun:test";
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { snapshot } from "../src/history.ts";
import { tryWithLock } from "../src/lock.ts";
import { tempLibrary } from "./helpers.ts";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

async function note(path = "note.md", earlier = "First draft.\n", latest = "Latest edit.\n") {
  const lib = await tempLibrary();
  const { root } = lib;
  roots.push(root);
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  const save = (text: string) => writeFileSync(file, text);
  const read = () => readFileSync(file, "utf8");
  const git = (...args: string[]) => {
    const p = Bun.spawnSync(["git", ...args], { cwd: root });
    if (p.exitCode) throw new Error(p.stderr.toString());
    return p.stdout.toString();
  };
  const head = () => git("rev-parse", "HEAD").trim();
  const cli = (...args: string[]) => Bun.spawnSync([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), "snapshot", ...args], {
    env: { ...process.env, HOME: root, ORE_LIBRARY: root, ORE_NO_ENRICH: "1", ORE_SYNC_HOME: join(root, ".ore", "test-sync"), ORE_CLOUD_URL: "http://127.0.0.1:9" },
  });
  save(earlier);
  expect(snapshot(lib, { force: true }).committed).toBe(true);
  const revision = head();
  save(latest);
  return { root, file, path, revision, save, read, git, head, cli };
}

// F-new-snapshot-uncertain
test("a busy snapshot never says the latest edit was already saved", async () => {
  const n = await note();
  const result = tryWithLock(join(n.root, ".ore", "snapshot.lock"), () => n.cli())!;
  expect(result.exitCode).toBe(0);
  expect(result.stdout.toString()).not.toContain("Nothing changed");
  expect(n.git("show", "HEAD:note.md")).toBe("First draft.\n");
  expect(n.read()).toBe("Latest edit.\n");
});

// F-new-local-history-pattern
test("preview shows one literal note and the live draft without saving either", async () => {
  const n = await note("notes [12].md");
  const sibling = join(n.root, "notes 1.md");
  writeFileSync(sibling, "Leave this alone.");
  const show = n.cli("preview", n.revision, n.path, "--json");
  expect(show.exitCode).toBe(0);
  const view = JSON.parse(show.stdout.toString());
  expect(view).toMatchObject({ state: "preview", revision: n.revision, path: n.path, earlier: "First draft.\n", current: "Latest edit.\n" });
  expect(view.preview).toMatch(/^[0-9a-f]{64}$/);
  expect(n.read()).toBe("Latest edit.\n");
  expect(n.head()).toBe(n.revision);
  expect(readFileSync(sibling, "utf8")).toBe("Leave this alone.");
});

type Note = Awaited<ReturnType<typeof note>>;
function preview(n: Note) {
  const show = n.cli("preview", n.revision, n.path, "--json");
  expect(show.exitCode).toBe(0);
  return JSON.parse(show.stdout.toString()).preview as string;
}
function restore(n: Note, receipt: string, revision = n.revision, path = n.path) {
  const result = n.cli("restore", revision, path, "--preview", receipt, "--json");
  return { exit: result.exitCode, data: JSON.parse(result.stdout.toString()), stderr: result.stderr.toString() };
}

// F-new-local-history-draft-arrival
test("without the same preview a restore leaves the draft and shows both versions", async () => {
  const n = await note();
  const receipt = preview(n);
  expect(n.cli("restore", n.revision, n.path, "--json").exitCode).toBe(1);
  n.save("New work after the preview.");
  const result = restore(n, receipt);
  expect(result.exit).toBe(1);
  expect(result.data).toMatchObject({ state: "changed", current: "New work after the preview.", earlier: "First draft.\n" });
  expect(result.stderr).toBe(`ore: ${result.data.error}\n`); // F-new-history-restore-diagnostic
  expect(n.read()).toBe("New work after the preview.");
  expect(n.head()).toBe(n.revision);
});

test("explicit restore saves the exact draft first and the saved version can undo it", async () => {
  const n = await note("notes [12].md");
  const sibling = join(n.root, "notes 1.md");
  writeFileSync(sibling, "Untouched.\n");
  const result = restore(n, preview(n));
  expect(result.exit).toBe(0);
  expect(result.data).toMatchObject({ state: "restored", previous: n.head(), revision: n.revision, path: n.path });
  expect(n.read()).toBe("First draft.\n");
  expect(readFileSync(sibling, "utf8")).toBe("Untouched.\n");
  const undo = { ...n, revision: result.data.previous };
  expect(restore(undo, preview(undo)).exit).toBe(0);
  expect(n.read()).toBe("Latest edit.\n");
});

test("an absent note can return after preview, and a draft created in between wins", async () => {
  const n = await note();
  rmSync(n.file);
  const receipt = preview(n);
  n.save("");
  const changed = restore(n, receipt);
  expect(changed.exit).toBe(1);
  expect(changed.data.current).toBe("");
  expect(n.read()).toBe("");
  rmSync(n.file);
  const result = restore(n, preview(n));
  expect(result.exit).toBe(0);
  expect(result.data).toMatchObject({ state: "restored", previous: null });
  expect(n.read()).toBe("First draft.\n");
});

// F-new-skill-restore-lock
test("a busy history, an active write or a failed commit never gives permission to replace the note", async () => {
  const n = await note();
  const receipt = preview(n);
  for (const lock of [".ore/snapshot.lock", ".ore/lock", ".git/index.lock"]) {
    const result = tryWithLock(join(n.root, lock), () => restore(n, receipt))!;
    expect(result.exit).toBe(1);
    expect(result.data).toMatchObject({ state: "blocked", current: n.read(), earlier: "First draft.\n" });
    expect(n.read()).toBe("Latest edit.\n");
    expect(n.head()).toBe(n.revision);
  }
  expect(restore(n, receipt).exit).toBe(0);
});

// F-new-local-history-directory
test("a folder or link at the note path is left intact, including files Git never tracked", async () => {
  const n = await note();
  const receipt = preview(n);
  rmSync(n.file);
  mkdirSync(n.file);
  const child = join(n.file, "new.md");
  writeFileSync(child, "Untouched.");
  expect(restore(n, receipt).exit).toBe(1);
  expect(readFileSync(child, "utf8")).toBe("Untouched.");
  rmSync(n.file, { recursive: true });
  const other = join(n.root, "other.md");
  writeFileSync(other, "Latest edit.\n");
  symlinkSync(other, n.file);
  expect(restore(n, receipt).exit).toBe(1);
  expect(readFileSync(other, "utf8")).toBe("Latest edit.\n");
  expect(n.head()).toBe(n.revision);
});

test("a preview doesn't authorize a different path or commit", async () => {
  const n = await note();
  const receipt = preview(n);
  const other = join(n.root, "other.md");
  writeFileSync(other, "Latest edit.\n");
  n.git("add", "other.md");
  n.git("-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-qm", "Second path");
  expect(restore(n, receipt, n.head(), n.path).exit).toBe(1);
  expect(restore(n, receipt, n.head(), "other.md").exit).toBe(1);
  for (const path of ["../note.md", ".git/HEAD", ".ore/lock", ".", "./note.md", n.file]) {
    expect(n.cli("preview", n.head(), path, "--json").exitCode).toBe(1);
  }
  expect(n.read()).toBe("Latest edit.\n");
  expect(readFileSync(other, "utf8")).toBe("Latest edit.\n");
  expect(readdirSync(join(n.root, ".ore")).filter(f => f.startsWith("recovery-"))).toEqual([]);
});

function duringExchange(n: Note, action: "edit" | "remove") {
  // A separate editor needn't use Ore's lock. Save at the last boundary and run the real file exchange.
  const code = `
    import { unlinkSync, writeFileSync } from "node:fs";
    const original = Bun.FFI.dlopen;
    Bun.FFI.dlopen = (...args) => {
      Bun.FFI.dlopen = original;
      const path = ${JSON.stringify(n.file)};
      if (${JSON.stringify(action)} === "edit") writeFileSync(path, "Last-moment draft.");
      else unlinkSync(path);
      return original(...args);
    };
    const { restoreNote } = await import(${JSON.stringify(join(import.meta.dir, "../src/restore-note.ts"))});
    console.log(JSON.stringify(restoreNote({root: ${JSON.stringify(n.root)}}, ${JSON.stringify(n.revision)}, ${JSON.stringify(n.path)}, ${JSON.stringify(preview(n))})));
  `;
  const run = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, HOME: n.root, ORE_LIBRARY: n.root, ORE_NO_ENRICH: "1" } });
  expect(run.exitCode, run.stderr.toString()).toBe(0);
  return JSON.parse(run.stdout.toString());
}

test("a draft saved at the instant of replacement stays in place with both versions to compare", async () => {
  const n = await note();
  const result = duringExchange(n, "edit");
  expect(n.read()).toBe("Last-moment draft.");
  expect(result).toMatchObject({ state: "changed", current: "Last-moment draft.", earlier: "First draft.\n" });
  expect(readdirSync(join(n.root, ".ore")).filter(f => f.startsWith("recovery-"))).toEqual([]);
});

// D-new-note-recovery. Run the guide's actual commands with spaces and brackets in the name.
test("both recovery guides preview one exact note before explicit approval and use that preview to restore", async () => {
  const docs = ["skills/ore/SKILL.md", "packages/core/src/templates/library-agents.md"];
  const recipes = docs.map(doc => {
    const guide = readFileSync(join(import.meta.dir, "../../..", doc), "utf8");
    const commands = Array.from(guide.matchAll(/`(ore snapshot (?:preview|restore) [^`]+)`/g), m => m[1]!);
    expect(commands).toHaveLength(2);
    expect(guide).not.toMatch(/git (?:checkout|restore)\b/);
    expect(guide).toMatch(/explicitly ask/);
    return commands;
  });
  expect(recipes[0]).toEqual(recipes[1]);
  const n = await note("a [12].md");
  const run = (command: string, token = "") => {
    const env = { ...process.env, HOME: n.root, ORE_LIBRARY: n.root, ORE_SYNC_HOME: join(n.root, ".ore/test-sync"), ORE_CLOUD_URL: "http://127.0.0.1:9", ORE_NO_ENRICH: "1",
      BUN_EXE: process.execPath, CLI_ENTRY: join(import.meta.dir, "../../cli/src/ore.ts"), REV: n.revision, FILE: n.path, TOKEN: token };
    const p = Bun.spawnSync(["/bin/sh", "-c", 'ore() { "$BUN_EXE" "$CLI_ENTRY" "$@"; }\n' + command], { cwd: n.root, env });
    expect(p.exitCode, p.stderr.toString()).toBe(0);
    return JSON.parse(p.stdout.toString());
  };
  const view = run(recipes[0]![0]!);
  expect(view.earlier).toBe("First draft.\n");
  expect(n.read()).toBe("Latest edit.\n");
  expect(run(recipes[0]![1]!, view.preview).state).toBe("restored");
  expect(n.read()).toBe("First draft.\n");
});

test("a snapshot that normalized the line endings cannot protect the exact draft", async () => {
  const n = await note();
  n.git("config", "core.autocrlf", "true");
  n.save("Latest edit.\r\n");
  const result = restore(n, preview(n));
  expect(n.git("show", "HEAD:note.md")).toBe("Latest edit.\n");
  expect(result.data).toMatchObject({ state: "blocked", current: "Latest edit.\r\n" });
  expect(result.exit).toBe(1);
  expect(n.read()).toBe("Latest edit.\r\n");
});

test("undo preserves the draft's UTF-8 signature, line endings and trailing whitespace", async () => {
  const n = await note();
  const exact = "\uFEFF声を録音しました。 🎤  \r\n\r\n";
  n.save(exact);
  const restored = restore(n, preview(n));
  expect(restored.exit).toBe(0);
  expect(n.read()).toBe("First draft.\n");
  const undo = { ...n, revision: restored.data.previous };
  expect(restore(undo, preview(undo)).exit).toBe(0);
  expect(n.read()).toBe(exact);
});

// F-new-history-stale-blocked
test("a file removed during the exchange is reported as missing in the comparison", async () => {
  const n = await note();
  expect(duringExchange(n, "remove")).toMatchObject({ state: "changed", current: null, earlier: "First draft.\n" });
});

// F-new-history-log-replacement. D78 reserves each device's append-only log for its own records.
test("a note preview cannot roll back reviews, source documents or exercise definitions", async () => {
  for (const path of ["reviews/2026-12.test.jsonl", "items/2026/example/doc.md", "cards/exercise.md"]) {
    const first = '{"id":"first"}\n', both = first + '{"id":"second"}\n';
    const n = await note(path, first, both);
    const result = restore(n, preview(n));
    expect(result.exit).toBe(1);
    expect(result.data.error).toMatch(/Markdown note/);
    expect(n.read()).toBe(both);
    expect(n.head()).toBe(n.revision);
  }
});

// F-new-history-open-editor
test("an editor saving through a still-open draft can find its late edit in the recovery copy", async () => {
  const n = await note();
  const receipt = preview(n);
  const editor = openSync(n.file, "a");
  let result;
  try {
    result = restore(n, receipt);
    expect(result.exit).toBe(0);
    writeFileSync(editor, "Last sentence.\n");
  } finally { closeSync(editor); }
  expect(n.read()).toBe("First draft.\n");
  const copies = readdirSync(join(n.root, ".ore")).filter(f => f.startsWith("recovery-"));
  expect(copies).toHaveLength(1);
  expect(result.data.copy).toBe(".ore/" + copies[0]);
  expect(readFileSync(join(n.root, result.data.copy), "utf8")).toBe("Latest edit.\nLast sentence.\n");
  expect(n.git("show", result.data.previous + ":" + n.path)).toBe("Latest edit.\n");
  expect(n.git("check-ignore", result.data.copy).trim()).toBe(result.data.copy);
});


// F-new-history-partial-copy
test("a disk error during recovery leaves the original intact and no partial copy", async () => {
  const n = await note();
  const code = `
    import { mock } from "bun:test";
    import * as fs from "node:fs";
    const write = fs.writeFileSync;
    mock.module("node:fs", () => ({ ...fs,
      writeFileSync(file, text, ...args) {
        if (String(text) !== "First draft.\\n") return write(file, text, ...args);
        write(file, "First d", ...args);
        throw Object.assign(new Error("Disk full"), {code: "ENOSPC"});
      }
    }));
    const { restoreNote } = await import(${JSON.stringify(join(import.meta.dir, "../src/restore-note.ts"))});
    try {
      restoreNote({root: ${JSON.stringify(n.root)}}, ${JSON.stringify(n.revision)}, ${JSON.stringify(n.path)}, ${JSON.stringify(preview(n))});
    } catch (e) { console.log(e.code); }
  `;
  const run = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, HOME: n.root, ORE_LIBRARY: n.root, ORE_NO_ENRICH: "1" } });
  expect(run.exitCode, run.stderr.toString()).toBe(0);
  expect(run.stdout.toString().trim()).toBe("ENOSPC");
  expect(n.read()).toBe("Latest edit.\n");
  expect(readdirSync(join(n.root, ".ore")).filter(f => f.startsWith("recovery-") || f.endsWith(".tmp"))).toEqual([]);
});


// F-new-history-duplicate-restore
test("restoring the same bytes twice makes no extra draft and leaves the note alone", async () => {
  const n = await note();
  expect(restore(n, preview(n)).exit).toBe(0);
  const original = n.head();
  const copies = () => readdirSync(join(n.root, ".ore")).filter(f => f.startsWith("recovery-"));
  const before = copies();
  const result = restore(n, preview(n));
  expect(result.exit).toBe(0);
  expect(result.data).toMatchObject({ state: "unchanged", path: n.path, revision: n.revision });
  expect(n.read()).toBe("First draft.\n");
  expect(copies()).toEqual(before);
  expect(n.head()).toBe(original);
});
