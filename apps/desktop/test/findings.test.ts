import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// docs/reviews/findings.md is the one list of every bug and miss found. A sweep reads it instead of a
// hand-written "covered" list, so each row must say where it stands, and a fixed row must name the
// test that keeps it fixed, which must exist.
const root = join(import.meta.dir, "../../..");
// style-check.ts is part of the suite: `bun run e2e` ends with it, and CI fails on its findings.
// The phone job runs the Swift tests and the Rust tests in the phone shell on macOS.
// The release job runs the two standalone Rust modules from the Mac shell.
const SUITE = [
  "packages/core/test", "packages/cli/test", "packages/cloud/test", "apps/desktop/test", "apps/desktop/e2e",
  "apps/phone/test", "apps/phone/src-tauri/src", "apps/desktop/scripts/mock/style-check.ts",
  "apps/desktop/src-tauri/src/cli.rs", "apps/desktop/src-tauri/src/sync_assets.rs",
];
const TEST_FILE = /\.(?:tsx?|swift|rs)$/;

function files(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return TEST_FILE.test(dir) ? [dir] : []; // a single file
  }
  return entries.flatMap((e) => (e.isDirectory() ? (e.name === "fixtures" || e.name === "golden" ? [] : files(join(dir, e.name))) : TEST_FILE.test(e.name) ? [join(dir, e.name)] : []));
}

const suite = SUITE.flatMap((d) => files(join(root, d)))
  .filter((f) => !f.endsWith("findings.test.ts"))
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

const STATUS = /^(open|fixed #\d+|not a bug: .+|Tyler: .+|known limit: .+)$/;

export function rows(md: string) {
  return md
    .split("\n")
    .filter((l) => /^\| F(\d+|-new-[a-z0-9-]+) \|/.test(l))
    .map((l) => {
      const [id, found, where, what, status, guard] = l.slice(1, -1).split(" | ").map((c) => c.trim());
      return { id: id!, found: found ?? "", where: where ?? "", what: what ?? "", status: status ?? "", guard: guard ?? "" };
    });
}

const table = rows(readFileSync(join(root, "docs/reviews/findings.md"), "utf8"));

test("findings: every row has an ID in order, a date, a place, what happened and a known status", () => {
  expect(table.length).toBeGreaterThan(0);
  // A branch's new rows are `F-new-<slug>` until `bun run ship` numbers them at merge; bringing master in puts the
  // rows it gained since below them (#562), and numbering puts every row back in order.
  table.filter((r) => !r.id!.startsWith("F-new-")).forEach((r, i) => expect(r.id).toBe(`F${i + 1}`));
  table.forEach((r) => {
    expect(r.found).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.where.length).toBeGreaterThan(0);
    expect(r.what.length).toBeGreaterThan(0);
    expect({ id: r.id, status: STATUS.test(r.status) }).toEqual({ id: r.id, status: true });
  });
});

test("findings: a fixed row names a test the suite has, or says why no test can reach it", () => {
  const missing = table
    .filter((r) => r.status.startsWith("fixed"))
    .filter((r) => {
      if (/^no test: .+/.test(r.guard)) return false;
      const name = r.guard.match(/^`(.+)`$/)?.[1];
      return !name || !suite.includes(name);
    })
    .map((r) => `${r.id}: ${r.guard}`);
  expect(missing).toEqual([]);
});

test("findings: a row that isn't fixed has no guard yet", () => {
  expect(table.filter((r) => !r.status.startsWith("fixed") && r.guard !== "—").map((r) => r.id)).toEqual([]);
});

// docs/reviews/promises.md: every promise names a check that exists, or says plainly that nothing checks it.
test("promises: each names a test the suite has or a command to run, and says when it last passed", () => {
  const md = readFileSync(join(root, "docs/reviews/promises.md"), "utf8");
  const scripts = Object.keys(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts);
  const promises = md.split("\n").filter((l) => /^\| (?!Promise \||---)/.test(l)).map((l) => l.slice(2, -2).split(" | "));
  expect(promises.length).toBeGreaterThan(30);
  const wrong = promises.filter(([, check = "", passed = ""]) => {
    const names = [...check.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    const known = names.every((n) => suite.includes(n) || n === "ore sync status" || scripts.includes(n.replace(/^bun run /, "")));
    const said = names.length ? /^(every merge|\d{4}-\d{2}-\d{2})/.test(passed) : check === "—" && /^(never|only Tyler can tell)/.test(passed);
    return !known || !said;
  });
  expect(wrong).toEqual([]);
});
