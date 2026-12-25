import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { fixtureAI } from "../e2e/fixture-ai";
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
    env: { ...process.env, ORE_AI: "", ORE_MOCK_REAL_AI: "1", ...env, PATH: `${bin}:${process.env.PATH}`, PORT: String(port), ORE_LIBRARY: lib },
    stdout: "ignore",
    stderr: "ignore",
  });
  servers.push(server);
  return server;
}

async function call(port: number, args: string[], stdin?: string): Promise<unknown> {
  for (let i = 0; i < 50; i++) {
    const r = await fetch(`http://localhost:${port}/ore`, { method: "POST", body: JSON.stringify({ args, stdin }) }).catch(() => null);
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

beforeAll(() => {
  Bun.spawnSync(["mkdir", "-p", bin]);
  fakeCli("claude");
  fakeCli("codex");
  Bun.spawnSync(["bun", join(import.meta.dir, "../../../packages/cli/src/ore.ts"), "init"], { env: { ...process.env, ORE_LIBRARY: lib } });
});

test("the bridge's real AI is ChatGPT unless ORE_AI names another", async () => {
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

// F-new-journey-vendor. The command that adds one source normally starts another process.
test("a canned browser journey adds a source without starting real enrichment", async () => {
  const server = startBridge(fixtureAI, 18434);
  try {
    const r = await call(18434, ["add", "--stdin"], "Practice opening an edited transcript.") as { id: string; enrich: string };
    expect(r.id).toBeTruthy();
    expect(r.enrich).toBe("skipped");
    expect(existsSync(join(lib, ".ore/logs", `enrich-${r.id}.log`))).toBe(false);
    // F-new-highlight-prequestions. Reader opens the document and refreshes from the list.
    expect(await call(18434, ["show", r.id, "--annotations"])).toMatchObject({ enrich_skipped: true });
    expect(await call(18434, ["ls", "--ids", r.id])).toMatchObject([{ id: r.id, enrich_skipped: true }]);
  } finally { server.kill(); }
}, 30_000);

test("a canned journey does not inherit the real-AI option from a rehearsal", async () => {
  const server = startBridge(fixtureAI, 18435);
  try {
    const fixture = await Bun.file(join(fixtureAI.ORE_MOCK_AI, "tutor.json")).json();
    expect(await call(18435, ["tutor", "Explain this simply"])).toEqual(fixture);
  } finally { server.kill(); }
}, 30_000);

test("the background PDF journey starts its table reader without starting AI", async () => {
  const server = startBridge({ ...fixtureAI, ORE_PADDLE: join(bin, "read-page") }, 18436);
  try {
    const paddle = join(bin, "read-page");
    writeFileSync(paddle, '#!/bin/sh\necho "[]" > "$3"\n', { mode: 0o755 });
    const r = await call(18436, ["add", fixtureAI.ORE_MOCK_TABLES]) as { id: string; enrich: string };
    expect(r.id).toBeTruthy();
    expect(r.enrich).toBe("skipped");
    expect(existsSync(join(lib, ".ore/logs", `enrich-${r.id}.log`))).toBe(false);
    expect(existsSync(join(lib, ".ore/logs", `tables-${r.id}.log`))).toBe(true);
  } finally { server.kill(); }
}, 30_000);

// F-new-fixture-model-list. Reading the Codex catalog can make a network request
// even when no prompt is sent. Keep the real parser, saved model and fallback.
test("a canned model list keeps the saved pick without running a provider", async () => {
  const ran = join(dir, "codex-ran");
  rmSync(ran, { force: true });
  const server = startBridge(fixtureAI, 18437);
  try {
    await call(18437, ["settings", "--ai=codex"]);
    await call(18437, ["settings", "--model=old-model"]);
    for (const args of [["models", "codex"], ["models"]]) {
      const models = await call(18437, args) as { id: string }[];
      expect(models.map((m) => m.id)).toEqual(["", "old-model"]);
    }
    expect(await call(18437, ["models", "claude"])).toContainEqual(expect.objectContaining({ id: "sonnet" }));
    expect(existsSync(ran)).toBe(false);
  } finally { server.kill(); }
}, 30_000);

test("a deliberate real-AI rehearsal can still ask for its model list", async () => {
  const ran = join(dir, "codex-ran");
  rmSync(ran, { force: true });
  const server = startBridge({ ...fixtureAI, ORE_MOCK_REAL_AI: "1" }, 18438);
  try {
    await call(18438, ["models", "codex"]);
    expect(existsSync(ran)).toBe(true);
  } finally { server.kill(); }
}, 30_000);
