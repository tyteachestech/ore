#!/usr/bin/env bun
// The nightly pass on Tyler's Mac (Tyler, 2026-11-29; docs/guides/nightly.md): the built app in the Mac's own WebKit
// and the iPhone build in the Simulator, on a seeded scratch library (never ~/Ore), a picture of each main screen,
// compared with the night before. It sees what CI's Linux WebKit cannot draw (a blurred backdrop, F914).
//   bun run nightly              one pass (--mac or --phone for one side)
//   bun run nightly install      a launchd job, each night at 3:30 (on wake if the Mac slept through it)
//   bun run nightly uninstall
// The Mac side is its own build, "Ore Nightly" (the `webdriver` cargo feature, tauri.nightly.json): it carries a
// WebDriver server the app he uses never has, keeps its own window state and settings, and leaves his reminder alone.
// Pictures, report and log: ~/Library/Caches/ore/nightly/
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { loaded } from "./auto-update";
import { MAC_WALK, stepBody } from "./nightly-walk";
import { testSyncEnv } from "./mock/sync-env";

const LABEL = "com.tylerpoelking.ore.nightly";
const repo = resolve(import.meta.dir, "../../..");
const desktop = join(repo, "apps/desktop");
const cache = join(homedir(), "Library/Caches/ore");
const root = join(cache, "nightly");
const target = join(cache, "target-nightly");
const plist = join(homedir(), "Library/LaunchAgents", `${LABEL}.plist`);
/** A screen counts as changed above this share of its pixels: a date or a clock digit stays under it. */
export const LIMIT = 0.3;
const KEEP = 14;

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

/** The share of pixels (0 to 100) that differ between two PNGs, and a picture of where; 100 when their sizes differ. */
export function compare(before: Buffer, after: Buffer): { pct: number; diff?: Buffer } {
  const [a, b] = [PNG.sync.read(before), PNG.sync.read(after)];
  if (a.width !== b.width || a.height !== b.height) return { pct: 100 };
  const out = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
  return { pct: (n / (a.width * a.height)) * 100, diff: n ? PNG.sync.write(out) : undefined };
}

/** Where to tap for a label: the centre of the first element so named in the Simulator driver's `tree`. */
export function centre(tree: string, label: string): [number, number] | null {
  for (const m of tree.matchAll(/\{\{(-?[\d.]+), (-?[\d.]+)\}, \{([\d.]+), ([\d.]+)\}\}[^\n]*?label: '([^'\n]*)'/g)) {
    if (m[5] === label && Number(m[3]) && Number(m[4])) return [Number(m[1]) + Number(m[3]) / 2, Number(m[2]) + Number(m[4]) / 2];
  }
  return null;
}

/** A fresh library per side: the Mac walk opens a source and starts a review, which the iPhone must not start from. */
function seed(name: string): string {
  const lib = join(root, name);
  rmSync(lib, { recursive: true, force: true });
  const r = spawnSync("bun", [join(desktop, "scripts/mock/seed.ts"), lib], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`seeding failed: ${r.stderr.slice(-500)}`);
  return lib;
}

/** Builds "Ore Nightly" unless this commit's is already there. Holds the installer's lock: both write apps/desktop/dist. */
async function build(): Promise<string> {
  const app = join(target, "release/bundle/macos/Ore Nightly.app");
  const stamp = join(root, "built");
  const head = spawnSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  if (existsSync(app) && existsSync(stamp) && readFileSync(stamp, "utf8") === head) return app;
  const lock = join(cache, "app-install.lock");
  for (let i = 0; ; i++) {
    try {
      mkdirSync(lock);
      break;
    } catch {
      if (i > 120) throw new Error("the app installer held its lock for 20 minutes");
      await Bun.sleep(10_000);
    }
  }
  // Stopped part-way (Ctrl-C, a logout), the lock must not stay: the installer skips while it is there.
  // The build runs in its own process group, so a stop reaches cargo and rustc under `bun run tauri` too (killing
  // only the child left them building, 2026-11-29).
  let child: ReturnType<typeof spawn> | undefined;
  const free = () => rmSync(lock, { recursive: true, force: true });
  const stop = () => {
    try {
      if (child?.pid) process.kill(-child.pid, "SIGTERM");
    } catch {}
    free();
    process.exit(130);
  };
  process.on("SIGINT", stop).on("SIGTERM", stop);
  try {
    log("building Ore Nightly");
    const c = (child = spawn("bun", ["run", "tauri", "build", "--features", "webdriver", "--config", "src-tauri/tauri.release.json", "--config", "src-tauri/tauri.nightly.json", "--bundles", "app"], {
      cwd: desktop, env: { ...process.env, CARGO_TARGET_DIR: target }, stdio: ["ignore", "pipe", "pipe"], detached: true,
    }));
    let said = "";
    c.stdout!.on("data", (d) => (said = (said + d).slice(-20_000)));
    c.stderr!.on("data", (d) => (said = (said + d).slice(-20_000)));
    const code = await new Promise<number | null>((done) => c.on("close", done));
    if (code !== 0) throw new Error(`the build failed:\n${said.trim().split("\n").slice(-20).join("\n")}`);
  } finally {
    free();
    process.off("SIGINT", stop).off("SIGTERM", stop);
    // A pull that landed during the build found the lock and skipped its install (the hook counts on the lock's
    // holder to install the latest): run it now, as the auto-update's retry does.
    const built = existsSync(join(cache, "app-built")) ? readFileSync(join(cache, "app-built"), "utf8").trim() : "";
    const at = (...a: string[]) => spawnSync("git", ["-C", repo, ...a], { encoding: "utf8" }).stdout.trim();
    if (at("rev-parse", "--abbrev-ref", "HEAD") === "master" && built && built !== at("rev-parse", "HEAD"))
      spawnSync("/bin/sh", [join(repo, ".githooks/post-commit")], { cwd: repo, env: { ...process.env, ORE_INSTALL_RETRY: "1" } });
  }
  writeFileSync(stamp, head);
  return app;
}

export async function startMacSession(call: (method: string, path: string, body: unknown) => Promise<unknown>) {
  // Without a label the driver takes the first window, which can be the hidden Quick quiz.
  const capabilities = { alwaysMatch: { "wdio:tauriServiceOptions": { windowLabel: "main" } } };
  const { sessionId } = await call("POST", "/session", { capabilities }) as { sessionId: string };
  const s = `/session/${sessionId}`;
  // The first document can disappear mid-probe. Keep polling without losing five seconds to the old page.
  // Only the read-only startup probes use this short timeout. Restore the usual one before any clicks.
  const timeout = async (script: number) => { await call("POST", `${s}/timeouts`, { script }); };
  await timeout(250);
  await call("POST", `${s}/window/rect`, { width: 1180, height: 800 }).catch(() => {});
  return { path: s, useStepTimeout: () => timeout(5_000) };
}

/** One fresh process of the test build, shared with the native speed bench. */
export async function withNightlyMac<T>(lib: string, work: (driver: {
  started: number;
  useStepTimeout: () => Promise<void>;
  read: (script: string) => Promise<any>;
  screenshot: () => Promise<string>;
}) => Promise<T>): Promise<T> {
  mkdirSync(root, { recursive: true });
  const app = await build();
  const bin = readdirSync(join(app, "Contents/MacOS")).find((f) => !f.startsWith("ore-cli"));
  if (!bin) throw new Error(`no binary in ${app}`);
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const port = probe.port!;
  probe.stop(true);
  const started = performance.now();
  const proc = spawn(join(app, "Contents/MacOS", bin), [], { stdio: "ignore", env: { ...process.env, ...testSyncEnv(lib), ORE_LIBRARY: lib, ORE_NO_ENRICH: "1", TAURI_WEBDRIVER_PORT: String(port) } });
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = (await r.json()) as { value: any };
    if (!r.ok) throw new Error(`${method} ${path}: ${j.value?.message ?? r.status}`);
    return j.value;
  };
  try {
    let up = false;
    for (let i = 0; i < 300 && !(up = await fetch(`${base}/status`).then((r) => r.ok, () => false)); i++) await Bun.sleep(100);
    if (!up) throw new Error("Ore Nightly never answered: was it built with the webdriver feature?");
    const { path: s, useStepTimeout } = await startMacSession(call);
    // WebKit sometimes never answers a call into the page (one hung a whole start-up, 2026-11-29; the plugin's notes
    // say the same of macOS 26.4 on): a read that gets no answer is read again.
    const read = (script: string): Promise<any> => call("POST", `${s}/execute/sync`, { script, args: [] }).catch(() => undefined);
    try {
      return await work({ started, useStepTimeout, read, screenshot: () => call("GET", `${s}/screenshot`) });
    } finally {
      await call("DELETE", s).catch(() => {});
    }
  } finally {
    proc.kill();
  }
}

async function mac(lib: string, out: string): Promise<string[]> {
  return withNightlyMac(lib, async ({ read, screenshot, useStepTimeout }) => {
    const failed: string[] = [];
    // The window loads its page twice at start (the second about a quarter second after the first), and a step begun
    // on a page that goes is lost with it: wait for the sidebar on a page that has not changed for a second.
    const settle = async () => {
      let page = "";
      for (let since = Date.now(), end = since + 60_000; ; await Bun.sleep(100)) {
        const now = (await read(`return document.querySelector(".sidebar .side-main") ? String(performance.timeOrigin) : ""`)) ?? "";
        if (!now || now !== page) [page, since] = [now, Date.now()];
        else if (Date.now() - since > 1000) return page;
        if (Date.now() > end) throw new Error("the window never settled on its first screen");
      }
    };
    // A step starts with a sync call that leaves its outcome on `window`, then short sync calls read it. Not
    // `execute/async`: WebKit drops a callAsyncJavaScript's completion when the page reloads under it ("Completion
    // handler for function call is no longer reachable", the first run, 2026-11-29), and the plugin's own retry
    // (`/wdio/eval`) would run a step twice whatever happened (a second ⌘K closes the palette). Here a step runs
    // again only when it never started, or its page went and took what it had done with it.
    let page = await settle();
    await useStepTimeout();
    const run = async (body: string) => {
      for (let tries = 0; ; tries++) {
        // Its answer may never come: what the page holds afterwards says whether it ran.
        await read(`window.__nightly = null; (async () => { ${body} })().then(() => { window.__nightly = { ok: true }; }, (e) => { window.__nightly = { ok: false, error: String((e && e.message) || e) }; });`);
        let again = "";
        for (const end = Date.now() + 60_000; !again && Date.now() < end; await Bun.sleep(100)) {
          const r = await read(`return [String(performance.timeOrigin), window.__nightly === undefined ? "none" : window.__nightly]`);
          if (!r) continue;
          const [o, v] = r;
          if (o !== page) again = "the page reloaded during a step";
          else if (v === "none") again = "a step never started";
          else if (v?.ok) return;
          else if (v) throw new Error(v.error ?? "the step gave no answer");
        }
        if (!again) throw new Error("the step took over a minute");
        log(`${again}: running it again`);
        if (tries === 2) throw new Error(`${again}, three times`);
        page = await settle();
      }
    };
    for (const step of MAC_WALK) {
      try {
        await run(stepBody(step.go));
        // The window opens wherever his pointer is: a hovered row or a hint under it would differ night to night
        // (seen 2026-11-29, a skill row's gem hint on Home). The picture is taken with the page deaf to the pointer;
        // the steps' own clicks come from code and still land.
        await run(`if (!document.getElementById("nightly-still")) document.head.insertAdjacentHTML("beforeend", '<style id="nightly-still">* { pointer-events: none !important } .hint { visibility: hidden !important }</style>');
          await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));`);
        await Bun.sleep(900); // a sheet or menu growing in
        writeFileSync(join(out, `mac-${step.name}.png`), Buffer.from(await screenshot(), "base64"));
      } catch (e) {
        // The steps lean on each other, so the walk ends at the first that breaks.
        failed.push(`Mac, ${step.name}: ${(e as Error).message.split("\n")[0]}`);
        break;
      }
    }
    return failed;
  });
}

async function phone(lib: string, out: string): Promise<string[]> {
  const dir = join(root, "sim");
  const sim = (...args: string[]) => {
    const r = spawnSync("bun", [join(repo, "apps/phone/scripts/sim.ts"), ...args], { encoding: "utf8", env: { ...process.env, ORE_SIM_DIR: dir }, maxBuffer: 1 << 28 });
    const j = JSON.parse(r.stdout.trim().split("\n").pop() || "{}") as { ok?: boolean; error?: string; shot?: string; tree?: string };
    if (r.status !== 0 || j.error) throw new Error(j.error ?? r.stderr.slice(-300));
    return j;
  };
  // One driver on the Simulator at a time: a tester's session there is left alone.
  if (spawnSync("pgrep", ["-f", "xcodebuild test-without-building"]).status === 0) return ["iPhone: another Simulator driver is running, skipped tonight"];
  const failed: string[] = [];
  let at = "start";
  try {
    const first = sim("start", "--lib", lib);
    // The status bar's clock would differ every night.
    spawnSync("xcrun", ["simctl", "status_bar", readFileSync(join(dir, "device"), "utf8").trim(), "override", "--time", "9:41"]);
    const keep = (name: string, shot?: string) => cpSync(shot ?? sim("shot").shot!, join(out, `iphone-${name}.png`));
    const tap = (label: string) => {
      const at = centre(readFileSync(sim("tree").tree!, "utf8"), label);
      if (!at) throw new Error(`nothing named "${label}" on screen`);
      return sim("tap", String(at[0]), String(at[1]));
    };
    sim("wait", "2");
    void first;
    keep((at = "today"));
    at = "menu";
    tap("Open menu");
    sim("wait", "1");
    keep(at);
    at = "sources";
    tap("Sources");
    sim("wait", "1");
    keep(at);
  } catch (e) {
    failed.push(`iPhone, ${at}: ${(e as Error).message.split("\n")[0]}`);
  } finally {
    try {
      sim("stop");
    } catch {}
    // The Simulator stays booted for whoever uses it next: give it back its real clock.
    if (existsSync(join(dir, "device"))) spawnSync("xcrun", ["simctl", "status_bar", readFileSync(join(dir, "device"), "utf8").trim(), "clear"]);
  }
  return failed;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Compares tonight's pictures with the last night that has each one, and writes the report. */
function report(night: string, out: string, failed: string[], head: string) {
  const before = readdirSync(root).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d) && d < night).sort().reverse();
  const rows: { name: string; pct: number | null; was?: string }[] = [];
  for (const f of readdirSync(out).filter((f) => f.endsWith(".png") && !f.includes(".diff.")).sort()) {
    const was = before.find((d) => existsSync(join(root, d, f)));
    if (!was) {
      rows.push({ name: f, pct: null });
      continue;
    }
    const { pct, diff } = compare(readFileSync(join(root, was, f)), readFileSync(join(out, f)));
    if (pct >= LIMIT && diff) writeFileSync(join(out, f.replace(/\.png$/, ".diff.png")), diff);
    rows.push({ name: f, pct, was });
  }
  const changed = rows.filter((r) => r.pct !== null && r.pct >= LIMIT);
  const title = failed.length || changed.length ? `${changed.length} screen(s) changed${failed.length ? `, ${failed.length} not reached` : ""}` : "nothing changed";
  const img = (src: string, cap: string) => `<figure><img src="${esc(src)}" loading="lazy"><figcaption>${cap}</figcaption></figure>`;
  writeFileSync(
    join(out, "report.html"),
    `<!doctype html><meta charset="utf-8"><title>Ore nightly ${night}</title>
<style>body{font:14px system-ui;background:#141413;color:#eee;margin:24px}img{max-width:100%;border-radius:6px}figure{margin:0}figcaption{color:#999;margin-top:4px}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:8px 0 32px}.same{color:#999}</style>
<h1>${night}: ${title}</h1><p class="same">${esc(head)}</p>
${failed.map((f) => `<p>Not reached: ${esc(f)}</p>`).join("")}
${changed.map((r) => `<h2>${esc(r.name.slice(0, -4))} · ${r.pct!.toFixed(1)}% differs</h2><div class="three">${img(`../${r.was}/${r.name}`, r.was!)}${img(r.name, night)}${existsSync(join(out, r.name.replace(/\.png$/, ".diff.png"))) ? img(r.name.replace(/\.png$/, ".diff.png"), "where") : "<p>The picture's size changed.</p>"}</div>`).join("")}
<p class="same">Same as before: ${rows.filter((r) => r.pct !== null && r.pct < LIMIT).map((r) => esc(r.name.slice(0, -4))).join(", ") || "none"}</p>
<p class="same">First picture: ${rows.filter((r) => r.pct === null).map((r) => esc(r.name.slice(0, -4))).join(", ") || "none"}</p>`,
  );
  writeFileSync(join(out, "report.json"), JSON.stringify({ night, head, failed, screens: rows }, null, 2));
  for (const old of readdirSync(root).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse().slice(KEEP)) rmSync(join(root, old), { recursive: true, force: true });
  return { title, quiet: !failed.length && !changed.length };
}

async function pass(sides: { mac: boolean; phone: boolean }) {
  const why = loaded();
  if (why) return log(`skipped: ${why}`);
  const d = new Date();
  const night = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const out = join(root, night);
  mkdirSync(out, { recursive: true });
  // Only this pass's sides are taken again: `--phone` after a Mac pass keeps that night's Mac pictures.
  const mine = [sides.mac && "mac-", sides.phone && "iphone-"].filter(Boolean) as string[];
  for (const f of readdirSync(out)) if (mine.some((p) => f.startsWith(p))) rmSync(join(out, f));
  const failed: string[] = [];
  if (sides.mac) failed.push(...(await (async () => mac(seed("lib"), out))().catch((e: Error) => [`Mac: ${e.message}`])));
  if (sides.phone) failed.push(...(await (async () => phone(seed("lib-phone"), out))().catch((e: Error) => [`iPhone: ${e.message}`])));
  const head = spawnSync("git", ["-C", repo, "log", "-1", "--format=%h %s"], { encoding: "utf8" }).stdout.trim();
  const { title, quiet } = report(night, out, failed, head);
  log(`${title}: ${join(out, "report.html")}`);
  for (const f of failed) log(`not reached: ${f}`);
  // Only a night with something to look at speaks up.
  if (!quiet) spawnSync("osascript", ["-e", `display notification ${JSON.stringify(`${title}. Report: ${join(out, "report.html")}`)} with title "Ore nightly"`]);
}

if (import.meta.main) {
  mkdirSync(root, { recursive: true });
  const [cmd] = process.argv.slice(2);
  const domain = `gui/${process.getuid?.()}`;
  const launchctl = (...args: string[]) => spawnSync("launchctl", args, { encoding: "utf8" });
  if (cmd === "install") {
    const path = `${join(homedir(), ".bun/bin")}:${join(homedir(), ".cargo/bin")}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`;
    writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Written by ${repo}/apps/desktop/scripts/nightly.ts: pictures of Ore's main screens each night. -->
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${process.execPath}</string><string>${join(desktop, "scripts/nightly.ts")}</string></array>
  <key>WorkingDirectory</key><string>${repo}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${path}</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>30</integer></dict>
  <key>StandardOutPath</key><string>${join(root, "nightly.log")}</string>
  <key>StandardErrorPath</key><string>${join(root, "nightly.log")}</string>
</dict>
</plist>
`);
    launchctl("bootout", `${domain}/${LABEL}`);
    const r = launchctl("bootstrap", domain, plist);
    console.log(r.status === 0 ? `loaded ${LABEL}: a pass each night at 3:30, log ${join(root, "nightly.log")}` : `bootstrap failed: ${r.stderr}`);
    process.exit(r.status ?? 1);
  } else if (cmd === "uninstall") {
    launchctl("bootout", `${domain}/${LABEL}`);
    rmSync(plist, { force: true });
    console.log(`removed ${LABEL}`);
  } else if (!cmd || cmd === "--mac" || cmd === "--phone") {
    await pass({ mac: cmd !== "--phone", phone: cmd !== "--mac" });
  } else {
    console.error("usage: bun run nightly [--mac|--phone] | install | uninstall");
    process.exit(1);
  }
}
