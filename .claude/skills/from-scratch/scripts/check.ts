// Usage: bun check.ts <iphone|mac> <file.html> [state-js]   (run from the repo root, which has axe-core)
// Prints every failure: contrast, names, touch targets (iPhone 44 pt), text under 11 pt, a page wider than the screen.
import { chromium } from "playwright";
import { readFileSync } from "fs";
import { size } from "./device";
const [device, file, state] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ ...size(device), colorScheme: "dark" })).newPage();
await p.goto("file://" + file);
await p.waitForTimeout(600);
if (state) { await p.evaluate(state); await p.waitForTimeout(500); }
await p.addScriptTag({ content: readFileSync(require.resolve("axe-core", { paths: [process.cwd()] }), "utf8") });
const rules = ["color-contrast", "button-name", "image-alt", "aria-allowed-role", "aria-required-children", "nested-interactive", "label", ...(device === "iphone" ? ["target-size"] : [])];
const axe: string[] = await p.evaluate(async (rules) => (await (window as any).axe.run(document, { runOnly: rules })).violations.map((v: any) => `${v.id}: ${v.nodes.length} (${v.nodes.slice(0, 3).map((n: any) => n.target.join(" ")).join(" | ")})`), rules);
const own: string[] = await p.evaluate((minTarget) => {
  const out: string[] = [];
  const shown = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && +s.opacity > 0.05; };
  const small: string[] = [];
  if (minTarget) document.querySelectorAll("button, a, [role=button], [role=tab], input, textarea, [onclick]").forEach((e) => {
    if (!shown(e)) return;
    const r = e.getBoundingClientRect(), after = getComputedStyle(e, "::after");
    if (after.content !== "none" && after.position === "absolute") return; // a larger hit area drawn by ::after
    if (r.width < minTarget || r.height < minTarget) small.push(`${(e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  });
  if (small.length) out.push(`targets under ${minTarget} pt: ${small.length}: ${small.slice(0, 8).join("; ")}`);
  const tiny: string[] = [];
  document.querySelectorAll("body *").forEach((e) => {
    if (!shown(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) return;
    const fs = parseFloat(getComputedStyle(e).fontSize);
    if (fs < 11) tiny.push(`${e.textContent!.trim().slice(0, 20)} ${fs}px`);
  });
  if (tiny.length) out.push(`text under 11 pt: ${tiny.slice(0, 8).join("; ")}`);
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page wider than the screen: ${document.documentElement.scrollWidth}`);
  return out;
}, device === "iphone" ? 44 : 0);
console.log([...axe, ...own].join("\n") || "all checks pass");
await b.close();
