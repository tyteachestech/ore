// Stand-in for the Tauri `ore` command when the UI runs in a plain browser (screenshots, Playwright).
// POST /ore {args, stdin, job} -> runs the real ore CLI against $ORE_LIBRARY, returns its JSON (or 500 with the error line).
// POST /cancel {job} stops that run with SIGTERM, as the app's ore_cancel does.
import { callsAi } from "../../src/ai-commands";
import { testSyncEnv } from "./sync-env";
const CLI = `${import.meta.dir}/../../../../packages/cli/src/ore.ts`;
// ORE_BRIDGE_BIN=<compiled ore>: run that instead of the source (bench.ts --compiled, as a release app does).
const RUN = process.env.ORE_BRIDGE_BIN ? [process.env.ORE_BRIDGE_BIN] : [process.execPath, CLI];
const jobs = new Map<string, ReturnType<typeof Bun.spawn>>();
Bun.serve({
  port: Number(process.env.PORT ?? 1421),
  // Never hang up on a quiet connection. Bun's default closes one idle for 10 s, and a journey that sends its next
  // call down that connection as it closes gets ECONNRESET (F452); a long `ore` run is quiet too.
  idleTimeout: 0,
  // A throw in here answered a bare 500 with no CORS header, which WebKit reports only as a fetch refused "due to
  // access control checks", naming nothing (F749): it answers with the error, and the log says which call threw.
  async fetch(req) {
    try {
      return await answer(req);
    } catch (e) {
      console.error(`bridge: ${req.method} ${new URL(req.url).pathname} threw: ${(e as Error).stack ?? e}`);
      return new Response(JSON.stringify(`bridge: ${(e as Error).message}`), { status: 500, headers: H });
    }
  },
});
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
async function answer(req: Request): Promise<Response> {
    const h = H;
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    // convertFileSrc in tauri.js: files inside the library (thumbnails, note images), as the asset protocol serves them.
    const url = new URL(req.url);
    if (url.pathname === "/file") {
      const path = url.searchParams.get("p") ?? "";
      const lib = process.env.ORE_LIBRARY ?? "";
      if (!lib || !path.startsWith(lib + "/") || path.includes("..")) return new Response(null, { status: 404 });
      // A byte range when asked, as the asset protocol answers it: WebKit's player asks for one to seek, and took a
      // whole file back as a failed load ("This recording won't play here").
      const file = Bun.file(path);
      const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
      if (!range) return new Response(file, { headers: { ...h, "accept-ranges": "bytes" } });
      const size = file.size;
      const start = range[1] ? +range[1] : Math.max(0, size - +range[2]!);
      const end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      // A seek to the very end asks from the last byte on: an empty part, which WebKit's player takes; a 416 failed the file.
      if (start >= size) return new Response(new Uint8Array(0), { status: 206, headers: { ...h, "accept-ranges": "bytes", "content-range": `bytes ${size}-${size - 1}/${size}`, "content-length": "0" } });
      return new Response(file.slice(start, end + 1), { status: 206, headers: { ...h, "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
    }
    if (url.pathname === "/cancel") {
      const { job } = await req.json();
      jobs.get(job)?.kill("SIGTERM");
      return new Response("null", { headers: h });
    }
    const { args, stdin, job, now } = await req.json();
    // ORE_BRIDGE_PAGE_CLOCK=1 (a simulated learner's days): `ore` runs at the page's time, which page.clock moves (F739).
    const gap = process.env.ORE_BRIDGE_PAGE_CLOCK && typeof now === "number" ? now - Date.now() : 0;
    // `recall --text` only stores what he wrote: it runs. `check --covered` calls no AI either, but marks a check
    // the canned AI never wrote down, so it is answered as the check was.
    const ai = callsAi(args) || args[0] === "check";
    // ORE_MOCK_REAL_AI=1: AI commands run for real (a rehearsal on a copy of a real library; spends usage).
    if (ai && !process.env.ORE_MOCK_REAL_AI) {
      // ORE_MOCK_AI=<dir>: <dir>/<command>.json answers that AI command (after a moment, as the AI would).
      // A command with more than one AI step names the step by its flag: dig.ask.json, dig.answer.json.
      const flag = (args as string[]).find((a) => a.startsWith("--"))?.slice(2).split("=")[0];
      const stepped = process.env.ORE_MOCK_AI && Bun.file(`${process.env.ORE_MOCK_AI}/${args[0]}.${flag}.json`);
      const canned = stepped && (await stepped.exists()) ? stepped : process.env.ORE_MOCK_AI && Bun.file(`${process.env.ORE_MOCK_AI}/${args[0]}.json`);
      if (canned && (await canned.exists())) return new Promise((ok) => setTimeout(async () => ok(new Response(await canned.text(), { headers: h })), Number(process.env.ORE_MOCK_DELAY ?? 600)));
      return new Response(JSON.stringify(null), { headers: h });
    }
    // No background enrichment unless ORE_MOCK_ENRICH=1: `ore add` would start the real claude or codex CLI and spend real usage.
    // Real AI is ChatGPT (codex) unless ORE_AI names one (Tyler, 2026-11-30): a run on the bridge tests the app, not
    // which AI answers, and a seeded library's `ai:` would leave it on claude. Not for Settings: ORE_AI there locks
    // its AI picker ("set by ORE_AI"), and a canned run calls no AI, so it gets none.
    // The PDF journey needs the local page reader in the background. Only that add can start a
    // worker, and --no-enrich keeps it from also asking a vendor to write exercises.
    const tables = process.env.ORE_MOCK_TABLES && process.env.ORE_PADDLE && args[0] === "add" && args.includes(process.env.ORE_MOCK_TABLES);
    // F-new-highlight-prequestions. ORE_NO_ENRICH stops workers. The flag also tells
    // Reader that no prequestions are coming for a new source in a canned run.
    const cannedAdd = args[0] === "add" && process.env.ORE_MOCK_AI && !process.env.ORE_MOCK_REAL_AI && !process.env.ORE_MOCK_ENRICH;
    if ((tables || cannedAdd) && !args.includes("--no-enrich")) args.splice(1, 0, "--no-enrich");
    const codex = (process.env.ORE_MOCK_REAL_AI || process.env.ORE_MOCK_ENRICH) && !process.env.ORE_AI && !["settings", "models"].includes(args[0]);
    const env: Record<string, string | undefined> = { ...process.env, ...testSyncEnv(process.env.ORE_LIBRARY ?? ""), ORE_NO_ENRICH: tables || process.env.ORE_MOCK_ENRICH ? "" : "1", ...(codex && { ORE_AI: "codex" }), ...(Math.abs(gap) > 60_000 && { ORE_CLOCK_OFFSET_MS: String(gap) }) };
    // F-new-fixture-model-list. A catalog refresh may go online. Exercise the CLI's
    // installed-without-Codex path for this call only, retaining the saved pick.
    if (args[0] === "models" && process.env.ORE_MOCK_AI && !process.env.ORE_MOCK_REAL_AI) env.PATH = "";
    const p = Bun.spawn([...RUN, ...args, "--json"], { env, stdin: stdin == null ? "ignore" : new TextEncoder().encode(stdin), stdout: "pipe", stderr: "pipe" });
    if (job) jobs.set(job, p);
    const [out, err, code] = [await new Response(p.stdout).text(), await new Response(p.stderr).text(), await p.exited];
    if (job) jobs.delete(job);
    // As the app's one_line_error (src-tauri/src/main.rs): the "ore: …" line without its prefix, so code that reads an
    // error's start (firstRun's "no library at") runs here as it does on the Mac.
    const lines = err.split("\n").map((l) => l.trim()).filter(Boolean);
    const line = lines.find((l) => l.startsWith("ore:"))?.slice(4).trim() ?? lines.pop();
    if (code !== 0) return new Response(JSON.stringify(line || "ore failed"), { status: 500, headers: h });
    return new Response(out.trim() || "null", { headers: h });
}
console.log(`ore bridge on ${process.env.PORT ?? 1421}, library ${process.env.ORE_LIBRARY}`);
