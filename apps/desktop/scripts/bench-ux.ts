import { $ } from "bun";
import { parseArgs } from "node:util";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createItem, followFeed, listCards, recordReview, refreshFeeds, updateItemMeta, writeNewCard, type Library } from "../../../packages/core/src/index.ts";
import type { ReviewOpening } from "../../../packages/cli/src/answers";
import { compileCli } from "./compile-cli";
import { LIMITS } from "./mock/stress-limits";
import { testSyncEnv } from "./mock/sync-env";
import { withNightlyMac } from "./nightly";
import { stepBody } from "./nightly-walk";

// Absolute waits in the built Mac app. CI's bench.ts separately guards time to settle on shared runners.
const limits = { launch: 1500, skill: 300, feed: 500, feedback: 100, article: 250, start: 500, next: 150 };
type Goal = keyof typeof limits;
export type Round = Record<Goal, number>;

// The Mac's first launch of a new build waits on macOS checking the new app (F1334), so with
// `firstGates: false` round 1's launch is reported against the limit but refuses nothing (F2164,
// D444); every later launch and every click still must pass. The phone keeps it as a sample (F1761).
export function uxReport(rounds: Round[], firstLaunch?: number, { firstGates = true } = {}) {
  const rows = {} as Record<Goal, { limit: number; median: number; worst: number; samples: number[] }>;
  const missed: Goal[] = [];
  let first: { ms: number; limit: number; over: boolean } | undefined;
  if (!firstGates) {
    const ms = rounds[0]?.launch;
    if (rounds.length < 2 || !Number.isFinite(ms) || ms! <= 0) throw new Error("Missing or invalid timing for launch: the first launch is reported apart, so at least two rounds are needed");
    first = { ms: ms!, limit: limits.launch, over: ms! >= limits.launch };
  }
  for (const goal of Object.keys(limits) as Goal[]) {
    const samples = rounds.map((r) => r[goal]);
    if (goal === "launch" && !firstGates) samples.shift();
    if (goal === "launch" && firstLaunch !== undefined) samples.unshift(firstLaunch);
    if (!samples.length || samples.some((ms) => !Number.isFinite(ms) || ms <= 0)) throw new Error(`Missing or invalid timing for ${goal}`);
    const sorted = [...samples].sort((a, b) => a - b);
    const limit = limits[goal], worst = sorted.at(-1)!;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    rows[goal] = { limit, median, worst, samples };
    if (worst >= limit) missed.push(goal);
  }
  return { rows, missed, ...(first && { firstLaunch: first }) };
}

// As in seed-stress, the extra exercises were last seen weeks ago. Reuse seed-big's distribution
// over sources and skills so review starts with its usual picker and a large mixed queue.
export async function fillBacklog(lib: Library, count: number) {
  const cards = listCards(lib);
  if (!cards.length || cards.length > count) throw new Error(`Unexpected seed size: ${cards.length}`);
  const now = Date.now();
  for (let i = cards.length; i < count; i++) {
    const c = cards[i % cards.length]!;
    const card = writeNewCard(lib, {
      kind: "card", item: c.meta.item, skills: c.meta.skills, topics: [], content_type: "fact",
      question: `${c.question} (${i})`, answer: c.answer, rubric: [],
    });
    await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now: new Date(now - (12 + i % 18) * 86400_000 - i) });
  }
}

const count = 10_000;
const title = "Retrieval versus restudy";
const post = "Practising retrieval offline";
const publication = `<?xml version="1.0"?><rss version="2.0"><channel>
  <title>Learning weekly</title><link>https://example.org/</link>
  <item><title>${post}</title><link>https://example.org/retrieval</link></item>
</channel></rss>`;
// Follow through core, then shut down the publication before timing. A network read cannot supply this row.
async function cacheFeed(lib: Library) {
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    fetch: () => new Response(publication, { headers: { "content-type": "application/rss+xml" } }),
  });
  try {
    const url = `http://127.0.0.1:${server.port}/feed.xml`;
    await followFeed(lib, url);
    const { failed } = await refreshFeeds(lib);
    if (failed.length) throw new Error(failed[0]!.error);
    return url;
  } finally {
    server.stop(true);
  }
}
async function seed(lib: Library) {
  await $`bun ${join(import.meta.dir, "mock/seed-big.ts")} ${lib.root}`.env({ ...process.env, ORE_SEED_SCALE: "4" });
  await fillBacklog(lib, count);
  const paragraphs = Array.from({ length: 16 }, (_, i) =>
    `In lesson ${i + 1}, the learner looks away and writes down what they remember. Then they compare their answer with the source. They repeat the test a week later.`);
  const article = await createItem(lib, {
    type: "article", title, body: `# ${title}\n\n${paragraphs.join("\n\n")}`, skills: ["learning"],
  });
  await updateItemMeta(lib, article.meta.id, (m) => ({ ...m, pinned_at: m.captured_at }));
  return article.meta.id;
}

// A modal can leave the page underneath laid out. Check the centre of the visible box,
// accepting a hit on a child (the question's paragraph or a row's title).
export const visibility = `
const shown = (selector, text) => {
  const el = seen(selector, text);
  if (!el || el.matches(":disabled, [disabled]") || el.closest('[inert], [aria-disabled="true"]')) return;
  if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
  const r = el.getBoundingClientRect();
  const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
  const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
  if (right <= left || bottom <= top) return;
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return hit && el.contains(hit) ? el : undefined;
};
`;
/** A Mac skill page he can use, as the speed check waits for it (in the page, with `visibility`): it opens on its
 *  overview, the next thing to do large and what it holds under it. `e2e/journeys/app.ts` runs it on the real page, so
 *  a redesign that leaves it waiting for what is gone fails its PR, not the next promote (F2180). */
export const skillReady = `shown(".sh-ask") && seen(".sh-cover, .sh-open")`;
export const homeProbe = stepBody(`${visibility}
  return shown(".home .home-go") ? String(performance.timeOrigin) : "";
`);

// The same in-page click and wait helpers as the nightly walk. Time the click itself through a frame
// with the requested content, including synchronous work in the handler, excluding WebDriver latency.
export const walk = stepBody(`${visibility}
// This driver joins the signed test app after launch. Mute only the last link,
// even if the app already created its AudioContext. Keep decoding and timing effects.
if (typeof AudioNode !== "undefined") {
  const connect = AudioNode.prototype.connect;
  const outputs = new WeakMap();
  AudioNode.prototype.connect = function (out, ...ports) {
    if (out !== this.context.destination) return connect.call(this, out, ...ports);
    if (!outputs.has(out)) {
      const silent = this.context.createGain();
      silent.gain.value = 0;
      connect.call(silent, out);
      outputs.set(out, silent);
    }
    connect.call(this, outputs.get(out), ...ports);
    return out;
  };
}
const time = async (button, what, ready) => {
  // When another window covers the app WebKit may stop delivering frames, including the one checking the deadline.
  const interrupted = new Error("Keep Ore Nightly visible throughout the speed check.");
  if (document.hidden) throw interrupted;
  let onHide;
  return new Promise((resolve, reject) => {
    onHide = () => reject(interrupted);
    document.addEventListener("visibilitychange", onHide, { once: true });
    const at = performance.now();
    button.click();
    const frame = () => {
      if (performance.now() - at > 15000) return reject(new Error("never saw " + what));
      if (!ready()) return requestAnimationFrame(frame);
      setTimeout(() => resolve(performance.now() - at), 0);
    };
    requestAnimationFrame(frame);
  }).finally(() => document.removeEventListener("visibilitychange", onHide));
};
const skill = await time(await until("Learning", () => shown(".sidebar .side-main", /^Learning/)),
  "the skill's overview", () => ${skillReady});
const feed = await time(await until("Feed", () => shown(".sidebar .side-main", /^Feed/)),
  "the cached post", () => shown(".row.post", /${post}/));
await click(".sidebar .side-main", /^All sources/);
const tab = await until("To read", () => seen('.head-tabs [role=tab]', /^To read/));
if (tab.getAttribute("aria-selected") !== "true") tab.focus();
const row = await until("the pinned article", () => seen("main .row", /${title}/));
row.scrollIntoView({ block: "center", behavior: "instant" });
const target = await until("article row", () => shown("main .row", /${title}/));
const article = await time(target, "article text", () => shown(".doc p")?.textContent.includes("In lesson 1,"));
await click(".sidebar .side-main", /^Home/);
const home = await until("Choose skills", () => shown(".home-path button", /^Choose skills/));
const feedback = await time(home, "What to review", () => shown(".review-pick .pick-row"));
// A previous Nightly run can have left today's picker with some skills off.
if (seen('.review-pick [aria-checked="false"]')) {
  await click(".review-pick .pick-all", /Select all/);
  await gone('.review-pick [aria-checked="false"]');
}
const question = () => shown(".review-q")?.closest(".review-card")?.dataset.id;
const start = await time(await until("confirm", () => shown(".review-pick .home-go")), "first exercise", question);
const id = question();
// The Mac button includes its configurable shortcut in a trailing, aria-hidden kbd.
await click(".review button", /^No idea/);
const hard = await until("Hard", () => shown(".review button.rate-2"));
const next = await time(hard, "a different exercise", () => question() && question() !== id);
return { skill, feed, article, feedback, start, next };
`);

// The first document can reload. Keep the first observation of usable Home in the surviving
// document. The one-second stability check is outside the recorded time.
export function trackHomeLaunch() {
  let origin = "", launch = 0;
  return (page: string | undefined, elapsed: number) => {
    // A lost reply tells us nothing. An empty string is a real observation of Home without Start review.
    if (page === undefined) return;
    if (!page || page !== origin) [origin, launch] = [page, elapsed];
    else if (elapsed - launch >= 1000) return launch;
  };
}

async function native(lib: Library): Promise<Round> {
  return withNightlyMac(lib.root, async ({ started, read, useStepTimeout }) => {
    const driver = Math.round(performance.now() - started);
    const observe = trackHomeLaunch();
    let launch: number | undefined;
    while (performance.now() - started < 30_000) {
      const page = await read(homeProbe);
      launch = observe(page, performance.now() - started);
      if (launch !== undefined) {
        // The driver and the page can start together. These are offsets from process start, not durations to sum.
        const document = Math.round(performance.now() - started - (Date.now() - Number(page)));
        console.log(`Launch offsets in ms, driver ready ${driver}, surviving document ${document}, Home usable ${Math.round(launch)}`);
        break;
      }
      await Bun.sleep(16);
    }
    if (launch === undefined) throw new Error("Home never became ready");
    await useStepTimeout();
    // Printed, never a limit: 60 on a 120 Hz screen means macOS took away the setting main.rs lifts (full_frame_rate).
    await read(`let n = 0; const from = performance.now(); requestAnimationFrame(function f(now) { n++; if (now - from < 1000) requestAnimationFrame(f); else window.__fps = Math.round(n * 1000 / (now - from)); });`);
    await Bun.sleep(1200);
    console.log(`Frames a second: ${await read("return window.__fps")}`);
    await read(`window.__ux = null; (async () => { ${walk} })().then(
      result => window.__ux = { result }, e => window.__ux = { error: String(e) }
    );`);
    for (const end = performance.now() + 60_000; performance.now() < end; await Bun.sleep(100)) {
      const state = await read("return window.__ux");
      if (state?.error) throw new Error(state.error);
      if (state?.result) return { launch, ...state.result };
    }
    throw new Error("The Mac speed walk did not finish");
  });
}

// Command timings alone isolate slow reads or writes. No pass/fail against a screen's target.
export async function diagnose(bin: string, article: string) {
  const ms: Record<string, number> = {};
  async function measure<T>(label: string, ...args: string[]) {
    const at = performance.now();
    const out = await $`${bin} ${args} --json`.quiet();
    const result = JSON.parse(out.text()) as T;
    ms[label] = Math.round(performance.now() - at);
    return result;
  }
  await measure("show article", "show", article);
  const started = performance.now();
  const session = await measure<{ id: string }>("session start", "session", "start");
  const due = ["due", "--review", "--start", "--with-today", "--with-first"];
  const { queue, first } = await measure<ReviewOpening>(due.join(" "), ...due);
  const id = queue[0]!.id;
  if (first?.id !== id) await measure("first exercise", "card", "show", id, "--review");
  ms["start through first exercise"] = Math.round(performance.now() - started);
  await measure("rating", "review", id, "--rating", "2", "--confidence", "1", "--session", session.id);
  await measure("session end", "session", "end", session.id);
  return ms;
}

if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2), options: { cli: { type: "boolean" }, phone: { type: "boolean" }, rounds: { type: "string", default: "3" } },
  });
  const rounds = Number(values.rounds);
  if (!Number.isSafeInteger(rounds) || rounds < 1) throw new Error("--rounds needs a positive integer");
  if (values.cli && values.phone) throw new Error("Choose one of --phone and --cli");
  if (!values.cli && !values.phone && process.platform !== "darwin") throw new Error("Native timing requires macOS. Use --cli for command timings.");
  const dir = mkdtempSync(join(tmpdir(), "ore-speed-"));
  const lib = { root: join(dir, "library") };
  Object.assign(process.env, testSyncEnv(lib.root, {}), { ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" });
  try {
    const article = await seed(lib);
    const url = values.cli ? undefined : await cacheFeed(lib);
    const bin = join(dir, "ore-cli");
    await compileCli(bin);
    await $`${bin} reindex`.quiet();
    const { exercises, due } = await $`${bin} today --json`.quiet().json();
    if (exercises !== count || !Number.isInteger(due) || due < LIMITS.backlog) throw new Error(`Invalid fixture: ${exercises} exercises, ${due} due`);
    console.log(`${exercises} exercises, ${due} due. ${values.cli ? "Compiled CLI only, no UI timings" : values.phone ? "iPhone build (WebKit, simulated file access)" : "Ore Nightly (Tauri + WebKit)"}, ms`);
    let results: Round[] = [];
    let firstLaunch: number | undefined;
    if (values.phone) {
      const { timePhone } = await import("./bench-phone-ux");
      ({ firstLaunch, results } = await timePhone(dir, lib.root, { url: url!, publication, post, title, visibility: stepBody(visibility) }, rounds));
    } else if (values.cli) {
      for (let i = 0; i < rounds; i++) console.log(await diagnose(bin, article));
    } else {
      for (let i = 0; i < rounds; i++) {
        const result = await native(lib);
        console.log(`Round ${i + 1}: ${JSON.stringify(result)}`);
        results.push(result);
      }
    }
    if (!values.cli) {
      const report = uxReport(results, firstLaunch, { firstGates: !!values.phone });
      if (report.firstLaunch?.over) console.log(`First launch of this build ${Math.round(report.firstLaunch.ms)} ms, over the ${report.firstLaunch.limit} ms limit: reported, not a failure (macOS checks a new app on its first open, F1334).`);
      console.log(JSON.stringify(report, null, 2));
      if (report.missed.length) process.exitCode = 75; // slow, not broken: as bench.ts, and auto-update.ts tells them apart
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
