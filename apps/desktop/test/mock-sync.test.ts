// F1258: the mock bridge ran `ore sync` with Tyler's real sync key and Ore Cloud session, so a local
// journey run synced its throwaway library with his real one and deleted his files on the server.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "../../..");

test("the mock bridge's ore never sees the Mac's real Ore Sync key or session", async () => {
  // A home like Tyler's: Ore Sync on and signed in.
  const home = mkdtempSync(join(tmpdir(), "ore-real-home-"));
  const support = join(home, "Library/Application Support/com.tylerpoelking.ore");
  mkdirSync(support, { recursive: true });
  writeFileSync(join(support, "sync-key"), "real-key");
  writeFileSync(join(support, "cloud-session"), "real-session");
  const lib = mkdtempSync(join(tmpdir(), "ore-test-lib-"));
  const { ORE_SYNC_HOME: _h, ORE_CLOUD_URL: _c, ...outer } = process.env;
  const env = { ...outer, HOME: home, ORE_LIBRARY: lib };
  spawnSync("bun", [join(root, "packages/cli/src/ore.ts"), "init"], { env: { ...env, ORE_SYNC_HOME: join(lib, ".ore/x") } });
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const port = probe.port!;
  probe.stop(true);
  const bridge = Bun.spawn(["bun", join(root, "apps/desktop/scripts/mock/bridge.ts")], { env: { ...env, PORT: String(port) }, stdout: "ignore", stderr: "ignore" });
  try {
    let status: unknown;
    for (let i = 0; i < 100 && status === undefined; i++) {
      status = await fetch(`http://127.0.0.1:${port}/ore`, { method: "POST", body: JSON.stringify({ args: ["sync", "status"] }) })
        .then((r) => r.json())
        .catch(() => Bun.sleep(100).then(() => undefined));
    }
    expect(status).toEqual({ on: false, signedIn: false });
  } finally {
    bridge.kill();
    await bridge.exited;
  }
}, 30_000);
