// The release build under the release app's CSP, in WebKit (the Mac app's engine): the journeys run on the vite dev
// server in Chromium with no CSP, so what only the built app breaks (an asset inlined as data: that font-src
// refuses, 2026-11-11) passes them. Seeds a library, serves apps/desktop/dist with the exact CSP from
// src-tauri/tauri.conf.json (plus the mock bridge's origin, which the browser stand-in scripts/mock/tauri.js talks
// to over http), walks Home, a source, a skill, All sources and a review, loads every font the CSS declares, and
// fails on any CSP refusal, failed load (a request, a 4xx/5xx from the page's server, a font) or page error. On CI
// WebKit must start; elsewhere it falls back to Chromium with a warning.
// F1695, F1929
//   bun run --cwd apps/desktop build && bun run release:check
//   ORE_RELEASE_PORT=1632 ORE_RELEASE_MOCK_PORT=1633   the page's and the bridge's ports (free ones by default)
import { serveBuilt } from "./built";
import { newMutedPage } from "./test-page";
import { chromium, webkit, type Browser, type Request } from "playwright";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";

const APP = join(import.meta.dir, "..");
const MOCK = join(APP, "scripts/mock");
const DIST = join(APP, "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error(`no build at ${DIST}: run \`bun run --cwd apps/desktop build\` first`);

/** A port nothing listens on now (the OS picks it), unless one is given. */
const freePort = (given?: string) => {
  if (given) return Number(given);
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const port = probe.port!;
  probe.stop(true);
  return port;
};
const BRIDGE = freePort(process.env.ORE_RELEASE_MOCK_PORT);
const bridgeOrigin = `http://localhost:${BRIDGE}`;
const conf = await Bun.file(join(APP, "src-tauri/tauri.conf.json")).json();
let csp: string = conf.app.security.csp;
for (const d of ["connect-src", "img-src", "media-src"]) {
  if (!csp.includes(`${d} 'self'`)) throw new Error(`the CSP has no "${d} 'self'" to add the bridge to: ${csp}`);
  csp = csp.replace(`${d} 'self'`, `${d} 'self' ${bridgeOrigin}`);
}

const problems: string[] = [];
let engine = "WebKit";
let lib: string | undefined;
let bridge: ReturnType<typeof Bun.spawn> | undefined;
let server: ReturnType<typeof Bun.serve> | undefined;
let browser: Browser | undefined;
let at = "the start";
/** What the page asked for as it was being sent away, which is cut with it; nothing while it stays. */
const cut = new Set<Request>();
let leaving = false;
let shown: (() => Promise<string>) | undefined; // the screen the walk is on, so a timeout says where
try {
  lib = mkdtempSync(join(tmpdir(), "ore-release-"));
  await $`bun ${join(MOCK, "seed.ts")} ${lib}`.quiet();
  bridge = Bun.spawn(["bun", join(MOCK, "bridge.ts")], { env: { ...process.env, ORE_LIBRARY: lib, PORT: String(BRIDGE), ORE_MOCK_AI: join(import.meta.dir, "ai"), ORE_MOCK_DELAY: "50" }, stdout: "ignore", stderr: "inherit" });
  server = serveBuilt(DIST, Number(process.env.ORE_RELEASE_PORT ?? 0), { "content-security-policy": csp });
  const origin = `http://localhost:${server.port}`;

  try {
    browser = await webkit.launch();
  } catch (e) {
    const why = (e as Error).message.split("\n")[0];
    // On CI WebKit is installed for the journeys, so one that won't start is a broken check, not a reason to pass in another engine.
    if (process.env.CI) throw new Error(`WebKit won't start on CI (${why}): the release check needs the Mac app's engine`);
    console.warn(`WebKit won't start (${why}); checking in Chromium instead`);
    browser = await chromium.launch();
    engine = "Chromium";
  }

  let up = false;
  for (let i = 0; i < 100 && !(up = await fetch(`${bridgeOrigin}/ore`, { method: "OPTIONS" }).then((r) => r.ok, () => false)); i++) await Bun.sleep(100);
  if (!up) throw new Error(`the mock bridge never came up on ${bridgeOrigin}`);

  const page = await newMutedPage(browser, { viewport: { width: 1180, height: 800 } });
  page.setDefaultTimeout(10000);
  // What was on screen when the walk broke (F64): a broken walk names its cause.
  shown = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      const dialog = document.querySelector('[role="dialog"]')?.getAttribute("aria-label");
      return `dialog: ${dialog ?? "none"}; focus: ${a ? `${a.tagName.toLowerCase()}.${a.className}` : "none"}; page: ${((document.querySelector('[role="dialog"]') ?? document.querySelector("main") ?? document.body) as HTMLElement).innerText.replace(/\s+/g, " ").slice(0, 160)}`;
    });
  const ours = (url: string) => url.startsWith(origin) || url.startsWith(bridgeOrigin);
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text().slice(0, 240));
  });
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("request", (r) => leaving && cut.add(r));
  page.on("framenavigated", () => void (leaving = false));
  page.on("requestfailed", (r) => {
    // With the step and, for an `ore` call, its words (F2270): a cut-off call names what cut it.
    if (!ours(r.url()) || (cut.has(r) && /cancel/.test(r.failure()?.errorText ?? ""))) return;
    let call = "";
    try {
      if (r.url().endsWith("/ore")) call = ` (ore ${(JSON.parse(r.postData() ?? "{}").args ?? []).slice(0, 2).join(" ")})`;
    } catch {}
    problems.push(`failed to load ${r.url()}${call} at ${at}: ${r.failure()?.errorText ?? "?"}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(origin)) problems.push(`${r.status()} for ${r.url()}`);
  });
  await page.addInitScript(`window.__ORE_BRIDGE = ${BRIDGE}`);
  await page.addInitScript({ path: join(MOCK, "tauri.js") });
  await page.goto(`${origin}/`);

  at = "Home";
  await page.locator(".side-item").first().waitFor();
  at = "All sources";
  await page.getByRole("button", { name: /^All sources/ }).click();
  at = "a recording loads before leaving the source";
  await page.locator(".row", { hasText: "Lecture 4" }).click();
  await page.locator(".doc-head").waitFor();
  // Leaving during WebKit's first range request cancels it. Check the length
  // read from the recording before navigating, keeping every failed load visible.
  await page.locator(".player.audio .time", { hasText: "1:00" }).waitFor();
  at = "a skill";
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  at = "All sources again";
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").first().waitFor();
  at = "a review";
  await page.keyboard.press("Meta+r");
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  // A font is fetched only when a glyph needs it (KaTeX's big delimiters, say), so load every one the CSS declares;
  // one that fails to load fails the check.
  const fonts = await page.evaluate(() =>
    Promise.all([...document.fonts].map((f) => f.load().then(() => null, (e: Error) => `${f.family} ${f.weight} ${f.style}: ${e.message || e.name}`))),
  );
  for (const f of fonts) if (f) problems.push(`font failed to load: ${f}`);
  await page.waitForTimeout(300);

  // A scanned book's pages are JPEG 2000: pdf.js decodes them with a decoder it loads (Wasm, or its JavaScript
  // stand-in), which the CSP must let in, or the Original tab draws white pages (the simulated learner, 2026-11-27).
  at = "a scan's Original";
  const scan = join(import.meta.dir, "../../../packages/core/test/fixtures/intake/files/laplace-scan-pages19-20.pdf");
  const added = (await (await fetch(`${bridgeOrigin}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", scan, "--no-enrich"] }) })).json()) as { title: string };
  // A read the page begins as it is sent away is cut, and is no failed load (F2270).
  await page.waitForFunction(() => !(window as unknown as { __ORE_PENDING?: number }).__ORE_PENDING);
  leaving = true;
  await page.goto(`${origin}/`);
  await page.locator(".side-item").first().waitFor();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row", { hasText: added.title.slice(0, 30) }).first().click();
  await page.locator(".doc-head").waitFor();
  const panel = page.getByRole("button", { name: "Show side panel" });
  if (await panel.count()) await panel.click();
  await page.getByRole("tab", { name: "Original" }).click();
  const sheet = page.locator('.original canvas[data-page="1"]');
  await sheet.waitFor();
  const ink = await sheet.evaluate((c: HTMLCanvasElement) => {
    const px = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3]! > 0 && px[i]! + px[i + 1]! + px[i + 2]! < 600) n++;
    return n;
  });
  if (ink < 300) problems.push(`a scan's Original page drew ${ink} dark pixels: its JPEG 2000 images didn't decode`);
  // Finish with the source note open (F1004): only the built app showed it. The journeys' dev
  // build runs every effect twice as a screen mounts (React's strict mode), which gave the recall box the last word.
  at = "Finish with the note open";
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row", { hasText: "The Testing Effect: Why Retrieval Beats Rereading" }).click();
  await page.locator(".doc-head").waitFor();
  await page.getByRole("tab", { name: "Source note" }).click();
  const note = page.locator(".mynotes .ProseMirror");
  await note.click();
  await page.keyboard.type("A line in the note.");
  for (let n = 0; n < 3 && (await page.evaluate(() => !!document.activeElement?.closest(".mynotes"))); n++) await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+Meta+Enter");
  const recall = page.getByLabel("Free recall");
  await recall.waitFor();
  await page.waitForTimeout(600);
  await page.keyboard.type("Recall practice helps.");
  if ((await recall.inputValue()) !== "Recall practice helps.") problems.push(`Finish with the source note open left the caret out of Free recall: it holds “${await recall.inputValue()}”`);
} catch (e) {
  problems.push(`the walk broke at ${at}: ${(e as Error).message.split("\n")[0]} (${await shown?.().catch(() => "the page is gone")})`);
} finally {
  await browser?.close();
  server?.stop(true);
  bridge?.kill();
  if (lib) rmSync(lib, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`release check (${engine}, release CSP): ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`release check (${engine}, release CSP): Home, a source, a skill, All sources, a review and a scan's Original load clean`);
