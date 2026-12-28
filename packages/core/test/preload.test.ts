import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("a test run removes the scratch folders of runs that ended, and leaves one still going its own", () => {
  const root = mkdtempSync(join(tmpdir(), "ore-preload-")), tmp = join(root, "tmp");
  mkdirSync(join(tmp, `ore-test-runs/${process.pid}-going`), { recursive: true });
  mkdirSync(join(tmp, "ore-run-999999-export")); // another program's
  writeFileSync(join(root, "one.test.ts"), `import { test } from "bun:test"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; test("one", () => void mkdtempSync(tmpdir() + "/lib-"));`);
  for (let i = 0; i < 2; i++) expect(Bun.spawnSync([process.execPath, "test", "--preload", join(import.meta.dir, "preload.ts"), "./one.test.ts"], { cwd: root, env: { ...process.env, TMPDIR: tmp } }).exitCode).toBe(0);
  expect(readdirSync(join(tmp, "ore-test-runs")).length).toBe(2);
  expect(readdirSync(tmp)).toContain("ore-run-999999-export");
});
