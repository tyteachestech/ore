// The app as one web page to try a change in (a private Artifact, a file server): the real screens and the real core on a
// snapshot of a scratch library, in the Mac's layout on a wide window and the iPhone's on a narrow one. Nothing he does
// in it is kept after a reload, and no AI runs.
//   bun apps/desktop/scripts/preview.ts <library folder> <new folder> [--skill <id>] [--title <name>]
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({ args: process.argv.slice(2), options: { skill: { type: "string" }, title: { type: "string" } }, allowPositionals: true });
const [library, out] = positionals.map((p) => resolve(p));
if (!library || !out) throw new Error("preview.ts <library folder> <new folder>");
if (existsSync(out)) throw new Error(`${out} is there already`);
const app = resolve(import.meta.dir, "..");

const heads: Record<string, string> = {};
for (const kind of ["mac", "phone"]) {
  const env = { ...process.env, ORE_PREVIEW: kind, ORE_PHONE_LIBRARY: library, ORE_SOUNDS: "/nowhere", ...(kind === "phone" ? { ORE_PHONE: "1" } : {}) };
  const r = Bun.spawnSync(["bunx", "vite", "build", "--logLevel", "warn"], { cwd: app, env, stdout: "inherit", stderr: "inherit" });
  if (r.exitCode) process.exit(r.exitCode);
  const dist = join(app, "dist-preview", kind);
  // Both layouts in one folder: a font both use is one file. Left out: what only an old browser or a PDF import asks
  // for, since an Artifact holds 256 files.
  cpSync(join(dist, "assets"), join(out, "assets"), { recursive: true, filter: (f) => !/\.(ttf|woff|bcmap)$/.test(f) && !/(jbig2|openjpeg|qcms)[^/]*\.wasm$/.test(f) });
  heads[kind] = readFileSync(join(dist, "index.html"), "utf8");
  cpSync(join(dist, "library.json"), join(out, "library.json"));
  // The icons this library uses; the picker's others stay blank in a preview.
  const used = new Set([...readFileSync(join(library, "skills.yaml"), "utf8").matchAll(/mc:([\w-]+)/g)].map((m) => m[1]!).concat("pickax"));
  mkdirSync(join(out, "skill-icons"), { recursive: true });
  for (const n of used) if (existsSync(join(dist, "skill-icons", `${n}.svg`))) cpSync(join(dist, "skill-icons", `${n}.svg`), join(out, "skill-icons", `${n}.svg`));
  rmSync(dist, { recursive: true });
}
const entry = (html: string) => ({
  js: /<script[^>]+src="\.\/([^"]+)"/.exec(html)![1]!,
  css: [...html.matchAll(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)"/g)].map((m) => m[1]!),
});
const title = values.title ?? "Ore preview";
writeFileSync(join(out, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${title}</title>
<meta name="claude:search" content="A working preview of the Ore app on a made-up month of learning: its skill page on Mac and iPhone.">
</head>
<body>
<div id="root"></div>
<script>
const phone = matchMedia("(max-width: 700px)").matches;
const skill = ${JSON.stringify(values.skill ?? null)};
// It opens on the skill it is there to show, each time.
try {
  if (skill) phone
    ? localStorage.setItem("ore-phone-place", JSON.stringify({ tab: "skills", skill }))
    : localStorage.setItem("ore.view", JSON.stringify({ status: "toread", skill, sub: null }));
} catch {}
// What the Mac window answers its page with, where there is no window: every call is a no-op.
if (!phone) {
  let n = 0;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: () => ++n, unregisterCallback() {}, convertFileSrc: (p) => p, invoke: async () => null,
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
}
// MOCK: a switch between the options.
const now = (() => { try { return localStorage.getItem("ore.skillhome") === "now" ? "now" : "page"; } catch { return "page"; } })();
const bar = document.createElement("div");
bar.style.cssText = "position:fixed;z-index:99999;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:2px;padding:3px;border-radius:10px;background:#333;font:500 13px system-ui;box-shadow:0 4px 16px #0006";
for (const [id, name] of [["now", "Today"], ["page", "New"]]) {
  const b = document.createElement("button");
  b.textContent = name; b.style.cssText = "padding:6px 12px;border-radius:7px;color:#fff;background:" + (id === now ? "#666" : "none");
  b.onclick = () => { try { localStorage.setItem("ore.skillhome", id); } catch {} location.reload(); };
  bar.append(b);
}
document.body.append(bar);
const at = ${JSON.stringify({ mac: entry(heads.mac!), phone: entry(heads.phone!) })}[phone ? "phone" : "mac"];
for (const href of at.css) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
document.body.append(Object.assign(document.createElement("script"), { type: "module", src: at.js }));
</script>
</body>
</html>
`);
const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
const all = files(out);
console.log(`${out}: ${all.length} files, ${(all.reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB`);
