import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// F-new-journey-selection. Like e2e-stall, isolate the harness, which owns the
// process. Neither a bad selection nor a list should launch the browser or Vite.
function pick(names: string[], files: string, list = false, env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ore-journeys-"));
  try {
    const path = join(dir, "names.txt");
    writeFileSync(path, names.join("\r\n"));
    const result = Bun.spawnSync([process.execPath, "-e", `
      import { mock } from "bun:test";
      const engine = { launch() { throw new Error("unexpected browser"); } };
      mock.module("playwright", () => ({ chromium: engine, webkit: engine, devices: {} }));
      Bun.spawn = () => { throw new Error("unexpected server"); };
      process.argv = ["bun", "journeys"];
      if (${list}) process.argv.push("--list", "draft");
      const { from, journey, run } = await import("./e2e/harness");
      from("review");
      journey("other draft", async () => {});
      from("tutor");
      for (const what of ["read", "write", "close"]) journey("draft " + what, async () => {});
      journey("reply", async () => {});
      await run();
    `], {
      cwd: `${import.meta.dir}/..`,
      env: { ORE_E2E_NAMES: path, ORE_E2E_FILE: files, ...env },
      stdout: "pipe", stderr: "pipe", timeout: 4000,
    });
    return { code: result.exitCode, names: result.stdout.toString(), error: result.stderr.toString() };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("a stale journey name beside a valid one fails before launch", () => {
  const title = pick(["draft read", "old title"], "tutor");
  expect(title.code).toBe(1);
  expect(title.error).toContain("old title");
});

test("a stale journey file beside a valid one fails before launch", () => {
  const file = pick(["draft read"], "tutor,old-file");
  expect(file.code).toBe(1);
  expect(file.error).toContain("old-file");
});

test("list generated journey names in run order after intersecting file, title and substring", () => {
  const out = pick(["other draft", "draft write", "reply", "draft read"], "tutor", true, { ORE_E2E_REPEAT: "2" });
  expect(out.code, out.error).toBe(0);
  expect(out.names).toBe("draft read\ndraft write\n");
});

// F-new-journey-empty-shard
test("a focused shard with no journeys fails before listing or launching", () => {
  for (const list of [true, false]) {
    const out = pick(["draft read"], "tutor", list, { ORE_E2E_SHARD: "2/16" });
    expect(out.code).toBe(1);
    expect(out.error).toContain("ORE_E2E_SHARD=2/16");
  }
});

// F-new-journey-zero-repeat
test("journey repeats must be a positive whole number before listing or launching", () => {
  for (const count of ["0", "-1", "1.5", "1e2", "oops", ""]) {
    const out = pick(["draft read"], "tutor", count === "0", { ORE_E2E_REPEAT: count });
    expect(out.code).toBe(1);
    expect(out.error).toContain("ORE_E2E_REPEAT must be a positive whole number");
  }
});
