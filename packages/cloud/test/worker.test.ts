// Ore Cloud as Cloudflare runs it (D402, #550): the Worker and its Durable Object in Cloudflare's own runtime
// (workerd, through `wrangler dev`), with the import Container left out (it needs Docker; cloud.yml builds it).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Subprocess } from "bun";

const dir = join(import.meta.dir, "..");
// wrangler runs on Node: without it (a Bun-only machine) these are skipped, said here; CI's runner has it.
const node = !!Bun.which("node");
if (!node) console.warn("worker.test.ts skipped: wrangler needs Node.js on PATH");
let dev: Subprocess;
let base = "";

describe.skipIf(!node)("Cloudflare runtime", () => {
beforeAll(async () => {
  const free = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const port = free.port;
  free.stop(true);
  base = `http://127.0.0.1:${port}`;
  // No secrets: the Durable Object makes its own session secret.
  const vars = join(mkdtempSync(join(tmpdir(), "ore-worker-")), ".dev.vars");
  writeFileSync(vars, "");
  const state = mkdtempSync(join(tmpdir(), "ore-worker-state-"));
  dev = Bun.spawn([join(dir, "node_modules/.bin/wrangler"), "dev", "--enable-containers=false", "--ip", "127.0.0.1", "--port", String(port), "--env-file", vars, "--persist-to", state, "--log-level", "error", "--show-interactive-dev-session=false"], { cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) return;
    } catch {}
    await Bun.sleep(500);
  }
  throw new Error("wrangler dev didn't answer /health in a minute");
}, 70_000);

afterAll(() => dev?.kill());

test("the Worker answers /health in Cloudflare's runtime", async () => {
  const res = await fetch(`${base}/health`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

test("its Durable Object signs a nonce with the secret it made itself, and every route past sign-in wants a session", async () => {
  const nonce = (await (await fetch(`${base}/auth/nonce`, { method: "POST" })).json()) as { nonce: string };
  expect(nonce.nonce).toMatch(/^n1\.[\w-]+\.[\w-]+$/);
  for (const [path, method] of [["/import", "POST"], ["/ai", "POST"], ["/account", "DELETE"], ["/session", "DELETE"], ["/sync/changes?since=0", "GET"], ["/sync/live", "GET"], [`/sync/files/${"a".repeat(43)}?base=0`, "PUT"]] as const) {
    const res = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer v1.${btoa("{}")}.x` } });
    expect(res.status).toBe(401);
  }
  expect((await fetch(`${base}/nope`)).status).toBe(404);
});

test("a sign-in that isn't Apple's is refused, and one address gets ten tries a quarter hour, counted by the one Durable Object", async () => {
  const signIn = () => fetch(`${base}/auth/apple`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identityToken: "a.b.c", nonce: "n" }) });
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await signIn()).status);
  expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
  expect(statuses[10]).toBe(429);
});
});
