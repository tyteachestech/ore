import { afterAll, beforeAll, expect, test } from "bun:test";
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileCli } from "../scripts/compile-cli.ts";

// All three checks can use one executable. Libraries and background logs stay separate.
const root = mkdtempSync(join(tmpdir(), "ore-compiled-"));
const app = join(root, "Ore.app");
const bin = join(app, "Contents/MacOS/ore-cli");
beforeAll(async () => {
  mkdirSync(join(app, "Contents/MacOS"), { recursive: true });
  await compileCli(bin);
}, 60_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

// The installed app runs a compiled `ore` (D30), and that file starts its own background work: the day's
// catch-up, a new source's enrich, card remixes, a PDF's tables. Compiled with --bytecode it no longer
// looked compiled to itself, started each job as `ore <checkout>/ore.ts catch-up`, and every one died
// with "unknown command" in a log nobody reads (Tyler's library, 2026-11-09). Every other test runs the
// CLI from source, so this one runs the file the app ships.
test("the compiled CLI starts its background work", async () => {
  const dir = mkdtempSync(join(root, "case-"));
  const env = { ...process.env, ORE_LIBRARY: join(dir, "library"), ORE_NO_ENRICH: "" };
  const run = async (...args: string[]) => expect(await Bun.spawn([bin, ...args], { env, stdout: "ignore", stderr: "inherit" }).exited).toBe(0);
  await run("init");
  await run("today", "--json"); // Home's first read starts the day's catch-up, detached
  const log = join(env.ORE_LIBRARY, ".ore/logs/catch-up.log");
  const said = () => (existsSync(log) ? readFileSync(log, "utf8") : "");
  for (let i = 0; i < 100 && !said().trim(); i++) await Bun.sleep(100);
  expect(said().trim()).toBe("Enriched 0 of 0");
  await run("session", "start", "--json");
  const remix = join(env.ORE_LIBRARY, ".ore/logs/remix.log");
  const message = () => existsSync(remix) ? readFileSync(remix, "utf8").trim() : "";
  for (let i = 0; i < 100 && !message(); i++) await Bun.sleep(100);
  expect(message()).toBe("No pending remixes");
}, 60_000);

// The CMaps a Korean, Japanese or Chinese PDF's font can name (packages/core/src/ingest/pdf-cmaps.ts) are
// carried in the compiled file, so the app reads that text as `bun test` does (Codex sweep 4).
test("the compiled CLI reads a Korean PDF whose font names its encoding", async () => {
  const dir = mkdtempSync(join(root, "case-"));
  const env = { ...process.env, ORE_LIBRARY: join(dir, "library"), ORE_NO_ENRICH: "1" };
  expect(await Bun.spawn([bin, "init"], { env, cwd: dir, stdout: "ignore" }).exited).toBe(0);
  const pdf = join(import.meta.dir, "../../../packages/core/test/fixtures/intake/files/korean.pdf");
  const add = Bun.spawn([bin, "add", pdf, "--no-enrich", "--json"], { env, cwd: dir, stdout: "pipe", stderr: "inherit" });
  const out = await new Response(add.stdout).text();
  expect(out).toContain("기억을 오래 남기는 방법");
}, 60_000);

// The Mac can replace a helper lost in runtime startup only until it gives the go-ahead.
// The helper must leave the rest of stdin intact, even when a whole paste follows in one write.
// F-new-helper-file
test("the bundled command waits for the Mac before it touches the library", async () => {
  const dir = mkdtempSync(join(root, "case-"));
  const env = { ...process.env, ORE_LIBRARY: join(dir, "library"), ORE_NO_ENRICH: "1" };
  async function send(args: string[], input: string) {
    const child = Bun.spawn([bin, "--from-app", ...args, "--json"], { env, cwd: dir, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    const reader = child.stdout.getReader();
    try {
      expect(new TextDecoder().decode((await reader.read()).value)).toBe("R");
      if (args[0] === "init") expect(existsSync(env.ORE_LIBRARY)).toBe(false);
      if (input) child.stdin.write(input);
    } finally {
      await child.stdin.end();
    }
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const out = Buffer.concat(chunks).toString();
    return { code: await child.exited, out, error: await new Response(child.stderr).text() };
  }
  for (const stop of ["", "X"]) {
    const result = await send(["init"], stop);
    expect(result.code).toBe(1);
    expect(result.error).toContain("No command was sent");
    expect(existsSync(env.ORE_LIBRARY)).toBe(false);
  }
  expect((await send(["init"], "G")).code).toBe(0);
  const paste = "# Écouter\n\n" + "音楽 ".repeat(30_000) + "last phrase";
  const saved = await send(["add", "--stdin", "--no-enrich"], "G" + paste);
  expect(saved.code).toBe(0);
  const item = JSON.parse(saved.out);
  expect(item.title).toBe("Écouter");
  expect(readFileSync(join(env.ORE_LIBRARY, item.path), "utf8")).toContain("音楽 last phrase");

  // On Linux spawnSync can back its input with a file. Keep the permission byte
  // out of a paste whether stdin is that file or the Mac's pipe.
  const input = join(dir, "paste");
  writeFileSync(input, "G# Tempo\n\nStart slowly.");
  const fd = openSync(input, "r");
  try {
    const added = Bun.spawnSync([bin, "--from-app", "add", "--stdin", "--no-enrich", "--json"], {
      env, cwd: dir, stdin: fd,
    });
    expect(added.exitCode).toBe(0);
    expect(added.stdout.toString()[0]).toBe("R");
    expect(JSON.parse(added.stdout.toString().slice(1)).title).toBe("Tempo");
  } finally {
    closeSync(fd);
  }

  // Run the same check as CI with a hostile parent environment. Only private scratch files may change.
  const check = join(import.meta.dir, "../scripts/check-bundle.ts");
  const verify = (bundle: string) => Bun.spawnSync([process.execPath, check, bundle], { env: { ...env, ORE_BIN: "/no-such-file", ORE_LIBRARY: join(dir, "untouched") } });
  const shell = join(app, "Contents/MacOS/ore");
  writeFileSync(shell, "#!/bin/sh\n[ \"$1\" = --check-bundle ] && [ \"$ORE_LIBRARY\" = \"$HOME/library\" ] && [ -z \"$ORE_BIN\" ] || exit 1\nexec \"${0%/*}/ore-cli\" today --json\n", { mode: 0o755 });
  const healthy = verify(app);
  expect(healthy.stderr.toString()).toBe("");
  expect(healthy.exitCode).toBe(0);
  expect(healthy.stdout.toString()).toContain("Checked bundled helper");
  expect(healthy.stdout.toString()).toContain("Checked bundled app");
  expect(existsSync(join(dir, "untouched"))).toBe(false);
  const broken = join(dir, "Contents/MacOS");
  mkdirSync(broken, { recursive: true });
  writeFileSync(join(broken, "ore-cli"), "#!/bin/sh\necho '{}'\n", { mode: 0o755 });
  const refused = verify(dir);
  expect(refused.exitCode).not.toBe(0);
  expect(refused.stderr.toString()).toContain("did not signal readiness");
}, 60_000);

// F-new-package-stage, F-new-shell-install-check. The successful check above
// uses the compiled helper. Force each failure independently through the very
// same checker so a helper startup failure cannot stand in for a broken app.
for (const stage of ["helper", "app"]) test(`the package check reports the failing executable and stops at that stage (${stage})`, () => {
  const bundle = mkdtempSync(join(root, "failure-"));
  const folder = join(bundle, "Contents/MacOS");
  mkdirSync(folder, { recursive: true });
  const shell = join(folder, "ore"), helper = join(folder, "ore-cli");
  const check = () => Bun.spawnSync([process.execPath, join(import.meta.dir, "../scripts/check-bundle.ts"), bundle]);
  writeFileSync(shell, '#!/bin/sh\n: > "$0.ran"\nexit 42\n', { mode: 0o755 });
  // Supply only the responses needed to reach the app when the helper is healthy.
  writeFileSync(helper, stage === "helper" ? "#!/bin/sh\nexit 133\n" : `#!/bin/sh
case "$2" in
  init) echo 'R{}' ;;
  skills) echo 'R{"id":"piano"}' ;;
  add) echo 'R{"id":"note"}' ;;
  ls) echo 'R[{"id":"note","title":"Notes on recall"}]' ;;
  search) echo 'R[{"item":"note","title":"Notes on recall"}]' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const failed = check();
  expect(failed.exitCode).not.toBe(0);
  expect(existsSync(shell + ".ran")).toBe(stage === "app");
  const message = stage === "helper" ? "Bundled init failed. exit 133" : "Bundled app failed to read Today. exit 42";
  expect(failed.stderr.toString()).toContain(message);
});
