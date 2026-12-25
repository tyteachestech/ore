import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeExecutable } from "./fake-executable";

// A relative symlink target can silently send a request to the next program
// on PATH. Only a dummy fallback is available here. Neither command is run.
test("a relative temporary folder still pins the simulated command after changing directory", () => {
  const root = mkdtempSync(join(tmpdir(), "ore-test-path-"));
  try {
    for (const dir of ["fallback", "my temp", "two:parts", "source"]) mkdirSync(join(root, dir));
    writeFileSync(join(root, "fallback/claude"), "#!/bin/sh\nexit 2\n", { mode: 0o755 });
    writeFileSync(join(root, "lookup.test.ts"), `
      import { test, expect } from "bun:test";
      import { mkdtempSync, writeFileSync } from "node:fs";
      import { tmpdir } from "node:os";
      import { join } from "node:path";
      import { fakeExecutable } from ${JSON.stringify(join(import.meta.dir, "fake-executable.ts"))};
      test("lookup", () => {
        const program = fakeExecutable("#!/bin/sh\\nexit 0\\n");
        try {
          const dir = mkdtempSync(join(tmpdir(), "case-"));
          const file = join(dir, "claude");
          program.link(file);
          const path = dir + ":" + process.env.PATH;
          const picked = Bun.which("claude", { PATH: path, cwd: "source" });
          writeFileSync("picked", picked ?? "none");
          expect(picked).toBe(file);
        } finally { program.cleanup(); }
      });
    `);
    const run = (tmp: string) => Bun.spawnSync([
      process.execPath, "test", "--preload", join(import.meta.dir, "preload.ts"), "./lookup.test.ts",
    ], { cwd: root, env: { ...process.env, TMPDIR: tmp, PATH: join(root, "fallback") } });
    const valid = run("my temp");
    expect(valid.exitCode, valid.stderr.toString()).toBe(0);
    const file = readFileSync(join(root, "picked"), "utf8");
    expect(file).toContain("/my temp/case-");
    const invalid = run("two:parts");
    expect(invalid.exitCode).not.toBe(0);
    expect(invalid.stderr.toString()).toContain("TMPDIR");
    expect(readFileSync(join(root, "picked"), "utf8")).toBe(file);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a fixture outside the test preload refuses an ambiguous command path", () => {
  const program = fakeExecutable("#!/bin/sh\nexit 0\n");
  const root = mkdtempSync(join(tmpdir(), "ore:program-"));
  try {
    expect(() => program.link(join(root, "claude"))).toThrow(/PATH/);
  } finally {
    program.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});
