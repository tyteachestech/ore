import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileCli } from "../scripts/compile-cli.ts";

// The installed app runs a compiled `ore` (D30), and that file starts its own background work: the day's
// catch-up, a new source's enrich, card remixes, a PDF's tables. Compiled with --bytecode it no longer
// looked compiled to itself, started each job as `ore <checkout>/ore.ts catch-up`, and every one died
// with "unknown command" in a log nobody reads (Tyler's library, 2026-11-09). Every other test runs the
// CLI from source, so this one runs the file the app ships.
test("the compiled CLI starts its background work", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-compiled-"));
  const bin = join(dir, "ore-cli");
  await compileCli(bin);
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
  const dir = mkdtempSync(join(tmpdir(), "ore-compiled-"));
  const bin = join(dir, "ore-cli");
  await compileCli(bin);
  const env = { ...process.env, ORE_LIBRARY: join(dir, "library"), ORE_NO_ENRICH: "1" };
  expect(await Bun.spawn([bin, "init"], { env, cwd: dir, stdout: "ignore" }).exited).toBe(0);
  const pdf = join(import.meta.dir, "../../../packages/core/test/fixtures/intake/files/korean.pdf");
  const add = Bun.spawn([bin, "add", pdf, "--no-enrich", "--json"], { env, cwd: dir, stdout: "pipe", stderr: "inherit" });
  const out = await new Response(add.stdout).text();
  expect(out).toContain("기억을 오래 남기는 방법");
}, 60_000);
