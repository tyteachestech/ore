// Usage: bun board.ts <run folder> [iphone|mac]
// Builds <run>/board.html and board.png: the current screen first (<run>/current/shots/), then each direction
// folder (a/, b/, …) with the first line of its RATIONALE.md "Concept:", "Anchor:" and "Drops:" lines and its shots.
import { chromium } from "playwright";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
const [run, device = "iphone"] = process.argv.slice(2);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const field = (text: string, name: string) => text.match(new RegExp(`^\\**${name}:?\\**:?\\s*(.+)$`, "mi"))?.[1]?.trim() ?? "";
const dirs = ["current", ...readdirSync(run).filter((d) => /^[a-z]$/.test(d)).sort()].filter((d) => existsSync(join(run, d, "shots")));
const rows = dirs.map((d) => {
  const why = existsSync(join(run, d, "RATIONALE.md")) ? readFileSync(join(run, d, "RATIONALE.md"), "utf8") : "";
  const title = d === "current" ? "Current" : `${d.toUpperCase()}. ${field(why, "Name") || ""}`;
  const lines = ["Concept", "Anchor", "Drops"].map((n) => [n, field(why, n)]).filter(([, v]) => v);
  const shots = readdirSync(join(run, d, "shots")).filter((f) => f.endsWith(".png")).sort();
  return `<section><h2>${esc(title)}</h2>${lines.map(([n, v]) => `<p><b>${n}</b> ${esc(v)}</p>`).join("")}
  <div class="shots">${shots.map((s) => `<figure><img src="${d}/shots/${s}"><figcaption>${esc(s.replace(/\.png$/, ""))}</figcaption></figure>`).join("")}</div></section>`;
});
const w = device === "iphone" ? 260 : 520;
writeFileSync(join(run, "board.html"), `<!doctype html><meta charset="utf-8"><title>From scratch</title><style>
body{background:#111;color:#eee;font:15px/1.4 -apple-system,system-ui,sans-serif;margin:32px}
section{margin:0 0 48px}h2{font-size:22px;margin:0 0 6px}p{margin:2px 0;max-width:900px;color:#ccc}b{color:#fff;margin-right:6px}
.shots{display:flex;gap:16px;overflow-x:auto;margin-top:12px}figure{margin:0}img{width:${w}px;border-radius:${device === "iphone" ? 28 : 8}px;display:block}
figcaption{color:#999;font-size:12px;margin-top:4px}</style>${rows.join("")}`);
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 2200, height: 900 } })).newPage();
await p.goto("file://" + join(run, "board.html"));
await p.waitForTimeout(800);
await p.screenshot({ path: join(run, "board.png"), fullPage: true });
await b.close();
console.log(`board: ${join(run, "board.html")}`);
