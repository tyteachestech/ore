// Speed benchmark: the built app in a browser on a big seeded library (seed-big at ORE_SEED_SCALE=4:
// ~950 sources, ~2,300 highlights, ~4,400 reviews, a 1.5 MB book), timing what Tyler waits on.
//   bun apps/desktop/scripts/bench.ts                 seeds a library once (kept in $TMPDIR/ore-bench), builds, runs 3 rounds
//   bun apps/desktop/scripts/bench.ts --rounds 5 --only reader   (steps before it still run, unreported)
//   BENCH_LIB=/path   use that library instead
// Each step reports the wall time until the screen is settled: no `ore` call in flight and no long task for 300 ms.
// Numbers are medians across rounds; `calls` is how many `ore` commands the step ran, `cli` the slowest one,
// `long` the main thread's long tasks (ms). --calls lists each call's start and length; --compiled runs a compiled CLI.
//   --check bench-baseline.json   fails when a step's median is over 1.5× its baseline (+150 ms, so a short step's
//   jitter doesn't trip it), or a step fails; CI runs this. Without the file it prints one to save from that machine.
//   Shared CI runners differ: one ran every step 2–8× over (#209). So the bench also times a fixed piece of work no
//   Ore code touches (RUNNER), and a runner slower at it than the baseline's gets that much more room on every step.
//   --stress: the stress library instead (seed-stress.ts, kept in $TMPDIR/ore-stress), the steps only size shows on
//   the Mac build, and the iPhone build's steps in WebKit at 390×844 with touch. --budgets <file> fails a step over its
//   budget (the most he should wait) instead of a baseline; docs/guides/test-libraries.md. --over <file>: the steps
//   over budget are written there, and a pass that finds the file fails only a step that is in it too (CI's two passes).
//   --part mac or --part phone: one device's steps and budgets; CI runs the two side by side.
import { newMutedPage } from "../e2e/test-page";
import { chromium, devices, webkit, type Page } from "playwright";
import { copyFileSync, existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { compileCli } from "./compile-cli.ts";
import { readLimits, RUNNER } from "./bench-limits.ts";
import { openPhoneHome } from "./bench-phone-ux.ts";
import { visibility } from "./bench-ux.ts";
import { stepBody } from "./nightly-walk.ts";
import { phoneShell, serveShell } from "./mock/phone-shell.ts";
import { STRESS_TITLES } from "./mock/stress-limits.ts";
import { stressEpub } from "../../../packages/core/test/fixtures/intake/stress-epub.ts";

const APP = join(import.meta.dir, "..");
const MOCK = join(APP, "scripts/mock");
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const ROUNDS = Number(arg("--rounds") ?? 3);
const ONLY = arg("--only");
const CHECK = arg("--check");
const BUDGETS = arg("--budgets");
const OVER = arg("--over");
const STRESS = process.argv.includes("--stress");
const PART = arg("--part");
if (process.argv.includes("--part") && !(STRESS && (PART === "mac" || PART === "phone"))) throw new Error("--part takes mac or phone, with --stress");
const MAC_PART = PART !== "phone", PHONE_PART = STRESS && PART !== "mac";
/** Every step and budget is in exactly one part, so the two leave none out. */
const inPart = (name: string) => (name.startsWith("iPhone: ") ? PHONE_PART : MAC_PART);
const PORT = 1460, BRIDGE = 1461, PHONE = 1462;
const ORE = join(APP, "../../packages/cli/src/ore.ts");

const lib = process.env.BENCH_LIB ?? join(tmpdir(), STRESS ? "ore-stress" : "ore-bench");
if (!existsSync(join(lib, "skills.yaml"))) {
  console.log(`seeding ${lib} …`);
  // Only the bench's own folder is cleared: a BENCH_LIB that isn't a library is his to keep.
  if (!process.env.BENCH_LIB) rmSync(lib, { recursive: true, force: true });
  if (STRESS) await $`bun ${join(MOCK, "seed-stress.ts")} ${lib}`.quiet();
  else await $`bun ${join(MOCK, "seed-big.ts")} ${lib}`.env({ ...process.env, ORE_SEED_SCALE: "4" }).quiet();
}
await $`bun ${ORE} reindex`.env({ ...process.env, ORE_LIBRARY: lib }).quiet();
if (!process.argv.includes("--no-build")) {
  if (MAC_PART) await $`bunx vite build`.cwd(APP).quiet();
  if (PHONE_PART) await $`bunx vite build`.cwd(APP).env({ ...process.env, ORE_PHONE: "1" }).quiet();
}

// --compiled: the CLI as the release app carries it (scripts/bundle-cli.ts), instead of from source as `bun link` runs it.
const compiled = process.argv.includes("--compiled") ? join(tmpdir(), "ore-bench-cli") : undefined;
if (compiled) await compileCli(compiled);
const bridge = Bun.spawn(["bun", join(MOCK, "bridge.ts")], { env: { ...process.env, ORE_LIBRARY: lib, PORT: String(BRIDGE), ...(compiled && { ORE_BRIDGE_BIN: compiled }) }, stdout: "ignore", stderr: "inherit" });
const vite = MAC_PART ? Bun.spawn(["bunx", "vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: APP, stdout: "ignore", stderr: "ignore" }) : undefined;
const url = `http://localhost:${PORT}/`;
// The iPhone build, on the library as the phone mounts its iCloud folder (through the shell's library commands).
const phoneVite = PHONE_PART ? Bun.spawn(["bunx", "vite", "preview", "--port", String(PHONE), "--strictPort"], { cwd: APP, env: { ...process.env, ORE_PHONE: "1" }, stdout: "ignore", stderr: "ignore" }) : undefined;
const shell = PHONE_PART ? serveShell(() => lib) : undefined;
const phoneUrl = `http://localhost:${PHONE}/`;
for (const u of [...(MAC_PART ? [url] : []), ...(PHONE_PART ? [phoneUrl] : [])]) for (let i = 0; i < 100 && !(await fetch(u).then((r) => r.ok, () => false)); i++) await Bun.sleep(100);

// In the page: every ore call's args and time, and long tasks, so a step can wait until all is quiet.
const PROBE = `
  window.__bench = { calls: [], open: [], inflight: 0, last: performance.now(), long: [], longAt: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__bench.long.push(e.duration); window.__bench.longAt.push([e.startTime, e.duration]); window.__bench.last = Math.max(window.__bench.last, e.startTime + e.duration); } }).observe({ type: "longtask", buffered: true });
  const wrap = () => {
    const t = window.__TAURI_INTERNALS__; if (!t || t.__wrapped) return; t.__wrapped = true;
    const inv = t.invoke;
    t.invoke = async (cmd, args) => {
      if (cmd !== "ore") return inv(cmd, args);
      const b = window.__bench, t0 = performance.now(), name = args.args.join(" ").slice(0, 50); b.inflight++; b.open.push(name);
      try { return await inv(cmd, args); } finally { b.inflight--; b.open.splice(b.open.indexOf(name), 1); const t1 = performance.now(); b.last = Math.max(b.last, t1); b.calls.push({ cmd: args.args.join(" ").slice(0, 50), ms: Math.round(t1 - t0), t0 }); }
    };
  };
  wrap(); document.addEventListener("DOMContentLoaded", wrap);
  // From \`start\` to the first frame that shows \`selector\`, or the end of the last frame over 100 ms within the 300 ms
  // after it: a screen that shows its rows and then hangs is not there yet (WebKit reports no long tasks).
  const watchFrames = (start, selector, settled) => new Promise((ok, no) => {
    ${stepBody(visibility)}
    let ready = 0, before = performance.now();
    const frame = () => {
      const now = performance.now(), slow = now - before > 100;
      before = now;
      if (!ready ? shown(selector) : slow && settled) ready = now;
      if (ready && now - ready > 300) return ok(Math.round(ready - start));
      if (now - start > 60_000) return no(new Error((ready ? "never settled: " : "never showed: ") + selector));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  // A launch reads the library behind the screen it has shown: it counts to the screen.
  window.__fromLoad = (selector) => watchFrames(0, selector, false);
  window.__fromPress = (selector, settled) => {
    window.__waited = new Promise((ok, no) => {
      const go = (e) => {
        if (e.type === "keydown" && e.key !== "Enter") return;
        removeEventListener("click", go, true); removeEventListener("keydown", go, true);
        watchFrames(performance.now(), selector, settled).then(ok, no);
      };
      addEventListener("click", go, true); addEventListener("keydown", go, true);
    });
  };
`;

/** The runner's speed, in ms: fixed work in a page of its own (sorting and copying numbers, laying out a list), and
 *  starting a process 5 times (each `ore` call is one), as the steps do both. */
async function runnerMs(browser: Awaited<ReturnType<typeof chromium.launch>>): Promise<number[]> {
  const page = await browser.newPage();
  const ms: number[] = [];
  for (let i = 0; i < 5; i++) ms.push(await page.evaluate(() => {
    const t0 = performance.now();
    const a = Array.from({ length: 300_000 }, (_, i) => (i * 7919) % 100_003);
    JSON.parse(JSON.stringify(a.sort((x, y) => x - y)));
    const list = document.createElement("div");
    for (let i = 0; i < 3000; i++) list.appendChild(document.createElement("div")).textContent = `row ${i}`;
    document.body.replaceChildren(list);
    void list.offsetHeight;
    return performance.now() - t0;
  }) + (() => {
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) Bun.spawnSync(["bun", "-e", "0"]);
    return performance.now() - t0;
  })());
  await page.close();
  return ms;
}

type Result = { ms: number; calls: number; cli: number; long: number; slowest?: string; log?: string[]; trace?: string[] };
/** Runs `act`, then waits until no call is in flight and nothing ran long for 300 ms. */
async function measure(page: Page, act: () => Promise<unknown>, load = false): Promise<Result> {
  // A page load counts from navigation start (0) in the new document.
  const t0 = load ? 0 : await page.evaluate(() => { const b = (window as any).__bench; b.calls = []; b.long = []; b.longAt = []; return performance.now(); });
  await act();
  const acted = load ? 0 : await page.evaluate(() => performance.now());
  // What the step did itself counts until the next frame is drawn.
  await page.evaluate(() => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(() => { const b = (window as any).__bench; b.last = Math.max(b.last, performance.now()); ok(); }))));
  for (;;) {
    const s = await page.evaluate(() => { const b = (window as any).__bench; return { idle: b.inflight === 0, quiet: performance.now() - b.last }; });
    if (s.idle && s.quiet > 300) break;
    await page.waitForTimeout(50);
  }
  return page.evaluate(({ t0, acted }) => {
    const b = (window as any).__bench;
    const top = [...b.calls].sort((x: any, y: any) => y.ms - x.ms)[0];
    const log = b.calls.map((c: any) => `${String(Math.round(c.t0 - t0)).padStart(6)} +${String(c.ms).padStart(4)}  ${c.cmd}`);
    // Where the time went, for a step over its baseline (F1351): when his press was done with, each call, each long task.
    const trace = [`  acted ${String(Math.round(acted - t0)).padStart(5)}`, ...log.map((l: string) => `  call ${l}`), ...b.longAt.map(([at, ms]: [number, number]) => `  long ${String(Math.round(at - t0)).padStart(6)} +${String(Math.round(ms)).padStart(4)}`)];
    return { ms: Math.round(Math.max(b.last - t0, 0)), calls: b.calls.length, cli: top?.ms ?? 0, long: Math.round(b.long.reduce((a: number, x: number) => a + x, 0)), slowest: top?.cmd, log, trace };
  }, { t0, acted });
}

/** What he waits for: each press, from its event in the page to the frame that shows what it asked for, added up.
 *  `measure` counts the driver's own time too: Playwright looks for a screen again at most every half second, so a
 *  faster Start review read the same to the millisecond. `animated`: counted to its first frame, as what comes
 *  after is a sheet sliding in, which a cloud machine without a graphics card draws at 10 frames a second. */
async function waits(page: Page, presses: [press: () => Promise<unknown>, selector: string, animated?: "animated"][]): Promise<Result> {
  const log: string[] = [];
  let ms = 0;
  const all = await measure(page, async () => {
    for (const [press, selector, animated] of presses) {
      await page.evaluate(([s, settled]) => (window as any).__fromPress(s, settled), [selector, !animated] as const);
      await press();
      const waited = await page.evaluate(() => (window as any).__waited as Promise<number>);
      log.push(`${String(waited).padStart(6)}  until ${selector}`);
      ms += waited;
    }
  });
  return { ...all, ms, log: [...log, ...all.log!] };
}

const BOOK = "The Complete Book of Learning";
const steps: [string, (page: Page) => Promise<Result>][] = [
  ["startup → Home", async (page) => {
    const res = await measure(page, async () => { await page.goto(url); await page.locator(".side-item").first().waitFor(); }, true);
    // What the app does a moment after launch (the iPhone inbox pass at 1.5 s, the reminder check at 3 s) is over
    // before the next step is timed.
    await page.waitForTimeout(3500);
    return res;
  }],
  ["skill page", async (page) => measure(page, () => page.locator(".side-item").filter({ hasText: "Learning" }).first().click())],
  ["All sources", async (page) => waits(page, [[() => page.getByRole("button", { name: /^All sources/ }).click(), ".row"]])],
  ["↓ ×20 in All sources", async (page) => {
    await page.locator(".row").first().waitFor();
    await page.locator("[aria-multiselectable]").focus();
    return measure(page, async () => { for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowDown"); });
  }],
  ["filter sources", async (page) => measure(page, async () => {
    await page.keyboard.press("Meta+f");
    await page.getByLabel("Search sources").pressSequentially("Complete Book", { delay: 30 });
    await page.locator(".row").filter({ hasText: BOOK }).first().waitFor();
  })],
  ["reader: open 1.5 MB book", async (page) => measure(page, async () => {
    await page.locator(".row").filter({ hasText: BOOK }).first().click();
    await page.locator(".doc-head").filter({ hasText: BOOK }).waitFor();
  })],
  ["reader: scroll the book", async (page) => measure(page, async () => {
    for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 2000); await page.waitForTimeout(16); }
  })],
  ["reader: open short source", async (page) => {
    // Back to the whole list first, settled: the step is the open, from his click on the row ("All sources" is
    // its own step; timed together, half of this one was the list of 1,900 drawing, F932).
    await measure(page, async () => {
      await page.getByRole("button", { name: /^All sources/ }).click();
      await page.keyboard.press("Meta+f");
      await page.getByLabel("Search sources").fill("");
      await page.locator(".row").nth(3).waitFor();
    });
    return measure(page, async () => {
      await page.locator(".row").nth(3).click();
      await page.locator(".doc-head").waitFor();
    });
  }],
  ["note: type 40 chars", async (page) => {
    const note = page.locator(".ProseMirror").first();
    await note.click();
    await page.keyboard.press("Meta+ArrowDown");
    return measure(page, () => page.keyboard.type("The spacing effect beats cramming, a lot", { delay: 0 }));
  }],
  // As he writes: a word, then a pause, in a long note. Each pause runs the editor's report of the note (D38's
  // `keepUnedited`, the save), so the step grows with the note when that work does: 2,000 words, about three times
  // his longest note.
  ["note: words and pauses, 2,000 words", async (page) => {
    const words = Array.from({ length: 2000 }, (_, i) => (i % 12 === 11 ? "recall.\n\n- " : ["spacing", "retrieval", "the", "memory", "of", "a"][i % 6])).join(" ");
    const before = await page.locator(".ProseMirror").first().innerText();
    // A step of its own on the note's history (it groups edits under 500 ms apart), so undo takes back only this.
    await page.waitForTimeout(600);
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(words);
    await measure(page, async () => {});
    const res = await measure(page, async () => {
      for (const w of ["Spacing", "beats", "cramming", "when", "the", "gaps", "grow", "longer"]) {
        await page.keyboard.type(` ${w}`, { delay: 0 });
        await page.waitForTimeout(300);
      }
    });
    // Out again by the note's own undo, so the library's note is as it was for the next round (and the next run).
    const note = page.locator(".ProseMirror").first();
    for (let i = 0; i < 40 && (await note.innerText()) !== before; i++) await page.keyboard.press("ControlOrMeta+z");
    if ((await note.innerText()) !== before) throw new Error(`the 2,000 words wouldn't come out of the note (${before.length} chars before, ${(await note.innerText()).length} now)`);
    await measure(page, async () => {});
    return res;
  }],
  ["⌘K search", async (page) => {
    await page.keyboard.press("Escape");
    await page.locator(".side-item").first().click();
    return measure(page, async () => {
      await page.keyboard.press("Meta+k");
      await page.locator("[cmdk-input]").pressSequentially("retrieval practice", { delay: 30 });
    });
  }],
  ["start review", async (page) => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.locator(".side-item").first().click();
    await measure(page, async () => {});
    return waits(page, [
      [() => page.getByRole("button", { name: "Choose skills" }).click(), ".review-pick .pick-row"],
      [() => page.keyboard.press("Enter"), ".review-q"],
    ]);
  }],
  // Real ratings: the scale-4 seed has ~50 cards due; reseed (delete $TMPDIR/ore-bench) once they run out.
  ["review: rate 5 cards", async (page) => {
    // Waited for, never sampled: looked for as the next exercise was still being drawn, it was not there, and the step
    // took another way through that left it stuck (F515, F881).
    const noIdea = page.getByRole("button", { name: "No idea" });
    return measure(page, async () => {
      for (let i = 0; i < 5; i++) {
        await noIdea.or(page.locator(".review-end")).first().waitFor();
        if (!(await noIdea.isVisible())) break;
        await noIdea.click();
        // Good over No idea waits for a second press (D237, F67). Hard is one step over a miss: one press rates it.
        await page.getByRole("button", { name: "Hard", exact: true }).click();
        // The next exercise (it opens on its answer box, so the ratings go), or the end of the session. Not the question's
        // text: the scaled seed repeats questions, so two in a row can read the same and the wait never ends.
        await page.getByRole("button", { name: "Hard", exact: true }).waitFor({ state: "detached" });
      }
    });
  }],
];

// What only size shows, on the stress library (--stress): its extremes opened, scrolled and typed beside, and a big
// book imported. Typing reports ms a key: what he feels as each letter lands.
const BIG = STRESS_TITLES.book;
/** Every source's folder (items/<year>/<slug>-<id>), past the Finder junk the seeds leave. */
const sourceDirs = () => readdirSync(join(lib, "items")).filter((y) => /^\d{4}$/.test(y)).flatMap((y) => readdirSync(join(lib, "items", y)).map((d) => join(lib, "items", y, d)));
async function openSource(page: Page, title: string) {
  // A fresh start of the app: the review the base steps ended in (its end screen) or a source left open is gone.
  await page.goto(url);
  await page.locator(".side-item").first().waitFor();
  await page.waitForTimeout(3500); // what the app does a moment after launch, as in "startup → Home"
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.keyboard.press("Meta+f");
  await page.getByLabel("Search sources").fill(title);
  const row = page.locator(".row").filter({ hasText: title }).first();
  await row.waitFor();
  return measure(page, async () => {
    await row.click();
    await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  });
}
const KEYS = "The spacing effect beats cramming, a lot";
async function perKey(page: Page): Promise<Result> {
  const t0 = performance.now();
  await page.keyboard.type(KEYS, { delay: 0 });
  const ms = Math.round((performance.now() - t0) / KEYS.length);
  await measure(page, async () => {});
  return { ms, calls: 0, cli: 0, long: 0 };
}
const stressSteps: typeof steps = [
  ["stress: open the 6 MB book", (page) => openSource(page, BIG)],
  ["stress: scroll the 6 MB book", (page) => measure(page, async () => {
    for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 2000); await page.waitForTimeout(16); }
  })],
  ["stress: type in its 20,000-word note, ms a key", async (page) => {
    await page.locator(".ProseMirror").first().click();
    await page.keyboard.press("Meta+ArrowDown");
    return perKey(page);
  }],
  ["stress: open the 1,000-page textbook", (page) => openSource(page, STRESS_TITLES.textbook)],
  ["stress: open the 6-hour transcript", (page) => openSource(page, STRESS_TITLES.video)],
  ["stress: import a 6 MB EPUB", async () => {
    const file = join(tmpdir(), "ore-stress-import.epub");
    writeFileSync(file, stressEpub());
    const t0 = performance.now();
    const out = await $`${compiled ? [compiled] : ["bun", ORE]} add ${file} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: lib }).quiet();
    const ms = Math.round(performance.now() - t0);
    // Out again, so each round imports it afresh (a second add of the same file is found, not imported).
    const { id } = JSON.parse(out.stdout.toString()) as { id: string };
    for (const d of sourceDirs()) if (d.endsWith(id)) rmSync(d, { recursive: true });
    await $`bun ${ORE} reindex`.env({ ...process.env, ORE_LIBRARY: lib }).quiet();
    return { ms, calls: 1, cli: ms, long: 0 };
  }],
];

// The iPhone build in WebKit as he holds it (390×844, touch), its library mounted through the shell.
const phoneSteps: typeof steps = [
  ["iPhone: open the app", async (page) => {
    await page.goto(phoneUrl);
    return { ms: await page.evaluate(() => (window as any).__fromLoad(".home .home-go") as Promise<number>), calls: 0, cli: 0, long: 0 };
  }],
  // Every launch but the first: the index and Today's numbers are kept from the last one.
  ["iPhone: open the app again", async (page) => {
    await page.waitForTimeout(3500); // the index is saved a moment after Today paints (core.ts `rememberIndex`)
    await page.goto(phoneUrl);
    const ms = await page.evaluate(() => (window as any).__fromLoad(".home .home-go") as Promise<number>);
    await measure(page, async () => {});
    return { ms, calls: 0, cli: 0, long: 0 };
  }],
  ["iPhone: Sources list", (page) => waits(page, [[() => page.getByRole("navigation", { name: "Library" }).getByRole("button", { name: "Sources" }).tap(), ".phone-sources li button"]])],
  ["iPhone: open the 6 MB book", async (page) => measure(page, async () => {
    await page.locator(".phone-sources button").filter({ hasText: BIG }).first().tap();
    // Open is its text on screen, where he left it: the rest of a long book is drawn behind what he reads (slabs.ts).
    await page.locator(".phone-reader .slab:not(.away)").first().waitFor();
  })],
  // His highlights in what is drawn so far are tinted while the rest is drawn behind (F948).
  ["iPhone: the 6 MB book's highlights where he is", async (page) => measure(page, () => page.waitForFunction(() => [...CSS.highlights].some(([name, h]) => name.startsWith("hl-") && h.size > 0)))],
  // The whole book drawn: a highlight he makes meanwhile is kept and made now.
  ["iPhone: the 6 MB book drawn whole", async (page) => measure(page, () => page.waitForFunction(() => !!document.querySelector(".phone-reader .slab") && !document.querySelector(".phone-reader .slab:not([data-full])"), undefined, { timeout: 120_000 }))],
  ["iPhone: scroll the 6 MB book", async (page) => measure(page, async () => {
    const scroller = page.locator(".phone-reader .reader-scroll");
    for (let i = 0; i < 20; i++) { await scroller.evaluate((el) => el.scrollBy(0, 1500)); await page.waitForTimeout(16); }
  })],
  ["iPhone: open its note", async (page) => measure(page, async () => {
    await page.locator(".phone-tools button").filter({ hasText: "Note" }).tap();
    await page.locator(".reader.noting").waitFor();
  })],
  ["iPhone: type in its note, ms a key", async (page) => perKey(page)],
  ["iPhone: start review, 3,000 due", async (page) => {
    // From Home: the phone opens where he left it (the book), as he would find it. The launch is its own step
    // ("iPhone: open the app"), so this one counts from his tap, as the Mac's does: timed from the reload, it was
    // the launch twice over (F931).
    await page.evaluate(() => localStorage.removeItem("ore-phone-place"));
    await openPhoneHome(page, phoneUrl);
    await measure(page, async () => {});
    return waits(page, [
      [() => page.getByRole("button", { name: "Choose skills" }).first().tap(), ".review-pick .pick-row", "animated"],
      [() => page.locator(".review-pick").getByRole("button", { name: "Start review" }).tap(), ".review-q"],
    ]);
  }],
  // From each tap to the first frame that answers it (F3276). Timed as a whole, a third of it was the
  // driver waiting for the next exercise to finish sliding in: a tap counts before that (phone-review.ts).
  ["iPhone: rate 5 exercises", async (page) => {
    const rated: Result[] = [];
    for (let i = 0; i < 5; i++) {
      const id = await page.locator(".review-card").getAttribute("data-id");
      rated.push(await waits(page, [
        [() => page.getByRole("button", { name: "No idea" }).tap(), ".review-rate", "animated"],
        [() => page.getByRole("button", { name: "Hard", exact: true }).tap(), `.review-card:not([data-id="${id}"])`, "animated"],
      ]));
    }
    return { ...rated[0]!, ms: rated.reduce((n, r) => n + r.ms, 0), log: rated.flatMap((r) => r.log!) };
  }],
];

// Two and a half times his biggest book (638 KB): where a long book is on his phone today.
phoneSteps.push(["iPhone: open the 1.5 MB book", async (page) => {
  await page.evaluate(() => localStorage.removeItem("ore-phone-place"));
  await page.goto(phoneUrl);
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  await page.getByRole("navigation", { name: "Library" }).getByRole("button", { name: "Sources" }).tap();
  const row = page.locator(".phone-sources button").filter({ hasText: BOOK }).first();
  await row.waitFor();
  return measure(page, async () => {
    await row.tap();
    await page.locator(".phone-reader .slab:not(.away)").first().waitFor();
  });
}]);
phoneSteps.push(["iPhone: the 1.5 MB book drawn whole", async (page) => measure(page, () => page.waitForFunction(() => !!document.querySelector(".phone-reader .slab") && !document.querySelector(".phone-reader .slab:not([data-full])"), undefined, { timeout: 120_000 }))]);

const macSteps = MAC_PART ? [...steps, ...(STRESS ? stressSteps : [])] : [];
const all = [...macSteps, ...(PHONE_PART ? phoneSteps : [])];
if (ONLY && !all.some(([n]) => n.includes(ONLY))) {
  bridge.kill();
  vite?.kill();
  phoneVite?.kill();
  throw new Error(`no step matches --only ${ONLY}: ${all.map(([n]) => n).join(", ")}`);
}
const runs = new Map<string, Result[]>();
const failed: string[] = [];
const runner: number[] = [];

/** Runs `list` in order on one page (each starts where the one before left off); --only: the steps before the last
 *  match still run, but only matches report. */
async function run(page: Page, list: typeof steps) {
  const last = ONLY ? list.findLastIndex(([n]) => n.includes(ONLY)) : list.length - 1;
  for (const [name, step] of list.slice(0, last + 1)) {
    try {
      const res = await step(page);
      if (!ONLY || name.includes(ONLY)) runs.set(name, [...(runs.get(name) ?? []), res]);
    } catch (e) {
      console.error(`${name}: ${(e as Error).message.split("\n")[0]}`);
      // What was on screen, so a step that broke names its cause instead of a timeout.
      const seen = await page.evaluate(() => ({
        // The topmost layer first: one selector list gave whichever came first in the page, which was Home under an open review.
        text: (["[role=dialog]", ".review", "main", ".phone-app"].map((q) => document.querySelector<HTMLElement>(q)).find(Boolean))?.innerText.replace(/\s+/g, " ").slice(0, 600),
        open: (window as unknown as { __bench: { open: string[] } }).__bench.open,
      })).catch(() => undefined);
      console.error(`  on screen: ${seen?.text ?? "(nothing)"}\n  calls still running: ${seen?.open.join("; ") || "none"}`);
      failed.push(name);
      // A step that failed leaves the page where the next can't start: the rest of this list waits for the next round.
      if (list === phoneSteps) return;
    }
  }
}

// What the steps type lands in the library's notes: put back once the run ends, so every run starts the same.
const bookDir = STRESS ? sourceDirs().find((d) => d.includes("/the-stress-book-of-everything-")) : undefined;
if (STRESS && !bookDir) {
  for (const p of [bridge, vite, phoneVite]) p?.kill();
  shell?.stop(true);
  throw new Error(`no "${BIG}" in ${lib}: not the stress library? Delete it to reseed`);
}
const bigNote = bookDir && join(bookDir, "notes.md");
const kept = join(tmpdir(), "ore-stress-note.md");
if (bigNote) copyFileSync(bigNote, kept);
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let safari: Awaited<ReturnType<typeof webkit.launch>> | undefined;
try {
  browser = await chromium.launch();
  if (PHONE_PART && (!ONLY || phoneSteps.some(([n]) => n.includes(ONLY)))) safari = await webkit.launch();
  for (let r = 0; r < ROUNDS; r++) {
    runner.push(...(await runnerMs(browser)));
    if (ONLY ? macSteps.some(([n]) => n.includes(ONLY)) : macSteps.length) {
      const page = await newMutedPage(browser, { viewport: { width: 1280, height: 800 } });
      page.setDefaultTimeout(30000);
      await page.addInitScript(`window.__ORE_BRIDGE = ${BRIDGE}`);
      await page.addInitScript({ path: join(MOCK, "tauri.js") });
      await page.addInitScript(PROBE);
      if (process.env.STUB) await page.addInitScript("window.__STUB = 1");
      await run(page, macSteps);
      await page.close();
    }
    if (safari) {
      const phone = await newMutedPage(safari, { ...devices["iPhone 14"], viewport: { width: 390, height: 844 }, colorScheme: "dark" });
      // A minute: what hangs longer than that is a step that failed, said with what was on screen.
      phone.setDefaultTimeout(60000);
      await phone.addInitScript(phoneShell(shell!.port!));
      await phone.addInitScript(PROBE);
      // The check-in before a session asks once a day: asked already, so Start review opens the session.
      await phone.addInitScript(`try { localStorage.setItem("ore.try-checkin", new Date().toLocaleDateString("sv")); } catch {}`);
      await run(phone, phoneSteps);
      await phone.close();
    }
  }
  runner.push(...(await runnerMs(browser)));
} finally {
  await browser?.close();
  await safari?.close();
  bridge.kill();
  vite?.kill();
  phoneVite?.kill();
  shell?.stop(true);
  if (bigNote) copyFileSync(kept, bigNote);
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const W = STRESS ? 48 : 28;
console.log(`\n${"step".padEnd(W)} ${"ms".padStart(6)} ${"calls".padStart(6)} ${"cli".padStart(6)} ${"long".padStart(6)}  slowest call`);
for (const [name, rs] of runs) {
  const m = (k: keyof Result) => median(rs.map((r) => r[k] as number));
  console.log(`${name.padEnd(W)} ${String(m("ms")).padStart(6)} ${String(m("calls")).padStart(6)} ${String(m("cli")).padStart(6)} ${String(m("long")).padStart(6)}  ${rs.at(-1)!.slowest ?? ""}`);
  // --calls: when each `ore` call of the last round started (ms into the step) and how long it took.
  if (process.argv.includes("--calls")) for (const l of rs.at(-1)!.log ?? []) console.log(`    ${l}`);
}

console.log(`${RUNNER.padEnd(W)} ${String(Math.round(median(runner))).padStart(6)}`);

// bench.yml takes a second measurement only for a completed run over its limit.
// A build failure, missing input or broken interaction must fail on that pass.
const SLOW = 75;
if (CHECK) {
  const medians = Object.fromEntries([...runs].map(([name, rs]) => [name, median(rs.map((r) => r.ms))]));
  medians[RUNNER] = Math.round(median(runner));
  if (!existsSync(CHECK)) {
    console.log(`\nno baseline at ${CHECK}; this machine's, to save there:\n${JSON.stringify(medians, null, 2)}`);
    process.exit(1);
  } else {
    const { [RUNNER]: baseRunner, ...base } = readLimits(CHECK, "baseline");
    // Never stricter than the baseline: a fast runner keeps the plain 1.5×.
    const slower = baseRunner ? Math.max(1, medians[RUNNER]! / baseRunner) : 1;
    if (slower > 1.2) console.log(`\nthis runner is ${slower.toFixed(1)}× slower than the baseline's at fixed work; every step gets that much more room`);
    const slow = Object.entries(base).flatMap(([name, ms]) => {
      const now = medians[name];
      return now !== undefined && now > Math.max(ms * 1.5, ms + 150) * slower ? [`${name}: ${now} ms, baseline ${ms}${slower > 1.2 ? ` (×${slower.toFixed(1)} for the runner)` : ""}`] : [];
    });
    const missing = Object.keys(base).filter((n) => !(n in medians) && !failed.includes(n));
    for (const l of [...failed.map((n) => `${n}: failed`), ...slow, ...missing.map((n) => `${n}: not run`)]) console.error(`✗ ${l}`);
    // Every round of a slow step, so a slowness that comes and goes can be traced from the log (F1351: the book's
    // open took 430 or 750 ms with the same calls and long tasks, and nothing said where the 320 went).
    for (const l of slow) {
      const name = l.slice(0, l.lastIndexOf(": "));
      for (const [i, r] of (runs.get(name) ?? []).entries()) console.error(`  ${name}, round ${i + 1}: ${r.ms} ms (ms into the step)\n${(r.trace ?? []).map((t) => `  ${t}`).join("\n")}`);
    }
    if (failed.length || missing.length) process.exit(1);
    if (slow.length) process.exit(SLOW);
    console.log(`\nevery step within 1.5× of ${CHECK}`);
  }
}

// --budgets: each step against the most he should wait (ms; a key for typing), not against a baseline. A step whose
// slowness is a known findings row (`open`) fails only if it gets worse than `now`, its time when the row was written,
// so the run still guards it until the row's fix lands and the budget takes over.
if (BUDGETS) {
  const { [RUNNER]: base, ...budgets } = readLimits(BUDGETS, "budgets");
  const slower = base ? Math.max(1, median(runner) / base.ms) : 1;
  const lines: string[] = [];
  const over: string[] = [];
  for (const [name, b] of Object.entries(budgets)) {
    if (!inPart(name)) continue;
    const rs = runs.get(name);
    if (!rs) {
      if (failed.includes(name) && b.open && !b.now) lines.push(`… ${name}: failed, known (${b.open})`);
      else if (!ONLY || name.includes(ONLY)) { over.push(name); lines.push(`✗ ${name}: ${failed.includes(name) ? "failed" : "not run"}`); }
      continue;
    }
    // The fastest round, not the median: a budget asks whether the app can answer in that time, and a shared
    // runner busy with another job only ever adds to a round (with two rounds the median was the slower one).
    const ms = Math.min(...rs.map((r) => r.ms));
    if (ms <= b.ms * slower) lines.push(`✓ ${name}: ${ms} ms, budget ${b.ms}`);
    else if (b.open && b.now && ms <= b.now * 1.5 * slower) lines.push(`… ${name}: ${ms} ms, over its ${b.ms} budget, known (${b.open}, was ${b.now})`);
    else { over.push(name); lines.push(`✗ ${name}: ${ms} ms, budget ${b.ms}${b.open ? `, known (${b.open}) but worse than ${b.now}` : ""}`); }
  }
  // --over: a second pass fails only the steps the first pass found over too. A real regression is slow both times;
  // a runner's slow minute is a different step each pass, and three runs of one PR each failed another
  // (F946).
  console.log(`\nbudgets${slower > 1.2 ? ` (×${slower.toFixed(1)} for this runner)` : ""}:\n${lines.join("\n")}`);
  if (failed.some((n) => !budgets[n]?.open || budgets[n]?.now) || over.some((n) => !runs.has(n))) process.exit(1);
  const before = OVER && existsSync(OVER) ? new Set<string>(await Bun.file(OVER).json()) : undefined;
  const bad = before ? over.filter((n) => before.has(n)) : over;
  if (OVER && !before) writeFileSync(OVER, JSON.stringify(over));
  if (before && over.length > bad.length) console.log(`over on this pass only, so not failed: ${over.filter((n) => !before.has(n)).join(", ")}`);
  if (bad.length) { if (before) console.error(`over budget on both passes: ${bad.join(", ")}`); process.exit(SLOW); }
}
