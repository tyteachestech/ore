import { afterAll, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Tyler, 2026-11-30: a test run that doesn't care which AI answers (a sweep, a rehearsal) uses ChatGPT (codex).
// The bridge's real AI fell back to the library's `ai:`, which a seeded library leaves at claude.
const dir = mkdtempSync(join(tmpdir(), "ore-bridge-vendor-"));
const bin = join(dir, "bin"), lib = join(dir, "lib");
const servers: ReturnType<typeof Bun.spawn>[] = [];
afterAll(() => {
  for (const s of servers) s.kill();
  rmSync(dir, { recursive: true, force: true });
});

// A stand-in for each vendor's CLI: it notes that it ran and fails, so no usage is spent.
function fakeCli(name: string) {
  const path = join(bin, name);
  writeFileSync(path, `#!/bin/sh\ntouch ${JSON.stringify(join(dir, `${name}-ran`))}\nexit 1\n`);
  chmodSync(path, 0o755);
}

function startBridge(env: Record<string, string>, port: number) {
  const server = Bun.spawn(["bun", join(import.meta.dir, "../scripts/mock/bridge.ts")], {
    env: { ...process.env, ORE_AI: "", ...env, PATH: `${bin}:${process.env.PATH}`, PORT: String(port), ORE_LIBRARY: lib, ORE_MOCK_REAL_AI: "1" },
    stdout: "ignore",
    stderr: "ignore",
  });
  servers.push(server);
  return server;
}

async function call(port: number, args: string[]): Promise<unknown> {
  for (let i = 0; i < 50; i++) {
    const r = await fetch(`http://localhost:${port}/ore`, { method: "POST", body: JSON.stringify({ args }) }).catch(() => null);
    if (r) return r.json();
    await Bun.sleep(100);
  }
}

async function vendorThatRan(env: Record<string, string>, port: number): Promise<string[]> {
  for (const v of ["claude", "codex"]) rmSync(join(dir, `${v}-ran`), { force: true });
  const server = startBridge(env, port);
  await call(port, ["tutor", "What is spaced repetition?"]);
  server.kill();
  return ["claude", "codex"].filter((v) => existsSync(join(dir, `${v}-ran`)));
}

test("the bridge's real AI is ChatGPT unless ORE_AI names another", async () => {
  Bun.spawnSync(["mkdir", "-p", bin]);
  fakeCli("claude");
  fakeCli("codex");
  Bun.spawnSync(["bun", join(import.meta.dir, "../../../packages/cli/src/ore.ts"), "init"], { env: { ...process.env, ORE_LIBRARY: lib } });
  expect(await vendorThatRan({}, 18431)).toEqual(["codex"]);
  expect(await vendorThatRan({ ORE_AI: "claude" }, 18432)).toEqual(["claude"]);
}, 30_000);

// Code review: ORE_AI on every call locked Settings' AI picker ("set by ORE_AI") in a real-AI run.
test("Settings is not told ORE_AI, so its AI picker stays his", async () => {
  const server = startBridge({}, 18433);
  const r = (await call(18433, ["settings"])) as { ai_env: string | null };
  server.kill();
  expect(r.ai_env).toBeNull();
}, 30_000);
