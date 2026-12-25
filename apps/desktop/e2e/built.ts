// What the journeys run on: the Mac app built once (the page is 5 files to load, where the dev server sent 362) and
// the `ore` CLI compiled as the release app carries it (41 ms a call, not 102 from source). A build has no late
// re-bundling either, which reloaded pages under a journey (F749). `import.meta.env.DEV` stays on: the journeys
// listen and slow things down through it. The release build itself is release-check.ts's.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { compileCli } from "../scripts/compile-cli";

/** Builds both (or the CLI alone) into a folder of its own; the environment names it, so lanes started beside this one share it. */
export async function build(mac = true): Promise<() => void> {
  if (process.env.ORE_E2E_BUILT) return () => {};
  const dir = (process.env.ORE_E2E_BUILT = mkdtempSync(join(tmpdir(), "ore-e2e-built-")));
  await Promise.all([
    compileCli(join(dir, "ore")),
    // The ambience radio plays plain tones of its own (e2e/sounds), never the sounds on the Mac (D254).
    mac && $`bunx vite build --mode development --minify false --outDir ${join(dir, "mac")}`.cwd(join(import.meta.dir, "..")).env({ ...process.env, NODE_ENV: "development", ORE_SOUNDS: join(import.meta.dir, "sounds") }).quiet(),
  ]);
  return () => rmSync(dir, { recursive: true, force: true });
}

/** A built app's folder on a port (0: any free one). */
export const serveBuilt = (dist: string, port: number, headers: Record<string, string> = {}) =>
  Bun.serve({
    port,
    idleTimeout: 0,
    async fetch(req) {
      const path = decodeURIComponent(new URL(req.url).pathname);
      const file = Bun.file(join(dist, path === "/" || path.includes("..") ? "index.html" : path));
      return (await file.exists()) ? new Response(file, { headers }) : new Response("not found", { status: 404 });
    },
  });
