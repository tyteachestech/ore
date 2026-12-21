import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createItem, initLibrary, writeNewCard, dueQueue, listCards } from "../../../packages/core/src/index";
import { diagnose, fillBacklog, homeProbe, trackHomeLaunch, uxReport, walk } from "../scripts/bench-ux";
import { openPhoneHome } from "../scripts/bench-phone-ux";

const quick = { launch: 1499, skill: 299, feed: 499, feedback: 99, article: 249, start: 499, next: 149 };

test("phone stress charges a late mount to launch and starts Review only when a tap can land (F1964)", async () => {
  // Navigation can return before even the opening message is on screen.
  const doc = new Window().document;
  const frames = ["", '<div class="phone-app"><p class="phone-opening"></p></div>', '<div class="phone-app"></div>',
    '<div class="phone-app"><div class="home"><button class="home-go" disabled>Start review</button></div></div>',
    '<div class="phone-app"><div class="home"><button class="home-go">Start review</button></div></div>'];
  let frame = 0, taps = 0;
  function wait(ready: () => boolean) {
    while (!ready()) {
      if (++frame >= frames.length) throw new Error("Never ready");
      doc.body.innerHTML = frames[frame]!;
    }
  }
  await openPhoneHome({
    goto: async () => {},
    locator: (selector: string) => ({
      waitFor: async ({ state = "visible" } = {}) => wait(() => !!doc.querySelector(selector) === (state !== "detached")),
      tap: async ({ trial = false } = {}) => {
        wait(() => doc.querySelector(selector)?.hasAttribute("disabled") === false);
        if (!trial) taps++;
      },
    }),
  } as unknown as Parameters<typeof openPhoneHome>[0], "http://localhost/");
  expect(frame).toBe(4);
  expect(taps).toBe(0);
});

test("CLI diagnostics time the compact queue that opens Review (F1840)", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-bench-cli-"));
  try {
    const bin = join(root, "ore-cli");
    writeFileSync(bin, `#!/bin/sh
if [ "$1" = due ]; then
  echo "$*" > "$0.args"
  echo '{"today":{"due":1},"queue":[{"id":"first"}],"first":{"id":"first"}}'
else
  echo '{"id":"session"}'
fi
`, { mode: 0o700 });
    const times = await diagnose(bin, "source");
    expect(readFileSync(bin + ".args", "utf8").trim()).toBe("due --review --start --with-today --with-first --json");
    expect(times["due --review --start --with-today --with-first"]).toBeNumber();
    expect(times["first exercise"]).toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The speed check measures the built app. Keep the launch order covered on runners without macOS too.
test("Mac launch starts the login path lookup alongside the window after the reminder exit (F1329)", () => {
  const rust = readFileSync(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
  const launch = rust.slice(rust.indexOf("fn main()"), rust.indexOf("tauri::Builder::default()"));
  expect(launch).toMatch(/return remind\(\);[\s\S]*spawn\(login_path\)/);
  expect(launch).toMatch(/return remind\(\);[\s\S]*spawn\(prepare_today\)/);
});

test("a lost reply neither clears nor confirms the first usable Home in the surviving document (F1331)", () => {
  const observe = trackHomeLaunch();
  expect(observe("old", 400)).toBeUndefined();
  expect(observe("main", 900)).toBeUndefined(); // reload
  expect(observe("", 1100)).toBeUndefined(); // a real reply with Start review unavailable
  expect(observe("main", 1300)).toBeUndefined();
  expect(observe(undefined, 1700)).toBeUndefined();
  expect(observe("main", 2200)).toBeUndefined();
  expect(observe(undefined, 2400)).toBeUndefined();
  expect(observe("main", 2500)).toBe(1300);
});

test("the speed report shows every missed goal, including equality and an isolated slow transition", () => {
  expect(uxReport([quick]).missed).toEqual([]);
  const result = uxReport([quick, { launch: 1500, skill: 300, feed: 500, feedback: 100, article: 250, start: 500, next: 150 }, quick]);
  expect(result.missed).toEqual(["launch", "skill", "feed", "feedback", "article", "start", "next"]);
  expect(result.rows.next).toEqual({ limit: 150, median: 149, worst: 150, samples: [149, 150, 149] });
});

// F1761
test("the phone speed report includes first launch even when every offline reopen passes", () => {
  const report = uxReport([quick, quick], 1600);
  expect(report.rows.launch.samples).toEqual([1600, quick.launch, quick.launch]);
  expect(report.rows.article.samples).toEqual([quick.article, quick.article]);
  expect(report.missed).toEqual(["launch"]);
  expect(() => uxReport([quick], 0)).toThrow();
  expect(uxReport([{ ...quick, article: 270 }], 1300).missed).toEqual(["article"]);
});

// F2164
test("a Mac build's first launch is reported beside the limit but never refuses the install", () => {
  const report = uxReport([{ ...quick, launch: 1763 }, quick, quick], undefined, { firstGates: false });
  expect(report.rows.launch.samples).toEqual([quick.launch, quick.launch]);
  expect(report.firstLaunch).toEqual({ ms: 1763, limit: 1500, over: true });
  expect(report.missed).toEqual([]);
  // Only the launch moves out: the first round's clicks still count, and so do later launches.
  expect(uxReport([{ ...quick, launch: 1763, article: 260 }, quick], undefined, { firstGates: false }).missed).toEqual(["article"]);
  expect(uxReport([quick, { ...quick, launch: 1600 }], undefined, { firstGates: false }).missed).toEqual(["launch"]);
  expect(() => uxReport([{ ...quick, launch: 0 }, quick], undefined, { firstGates: false })).toThrow("launch");
  expect(() => uxReport([quick], undefined, { firstGates: false })).toThrow("launch");
});

test("no result, a missing endpoint or a broken clock can never count as fast", () => {
  expect(() => uxReport([])).toThrow();
  for (const article of [NaN, -3, 0, Infinity, undefined as unknown as number]) {
    expect(() => uxReport([{ ...quick, article }])).toThrow("article");
  }
});

test("the speed fixture counts existing exercises and fills the gap with real overdue reviews", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-speed-test-"));
  try {
    const lib = await initLibrary(root);
    const item = await createItem(lib, { type: "article", title: "Retrieval", body: "Test yourself.", skills: ["learning"] });
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "How?", answer: "Test yourself.", rubric: [] });
    await fillBacklog(lib, 6);
    expect(listCards(lib)).toHaveLength(6);
    expect(dueQueue(lib).filter((e) => e.state === "live")).toHaveLength(5);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The WebDriver script runs on a controlled frame clock here. A title alone isn't reading,
// and the first question can stay up for several frames after Hard, then repeat on a new id.
async function timeScreens(hide?: "before" | "rating", audioNode?: unknown) {
  const w = new Window();
  const doc = w.document;
  function hideWindow() {
    Object.defineProperty(doc, "hidden", { value: true });
    doc.dispatchEvent(new w.Event("visibilitychange"));
  }
  let now = 0;
  const ready = new Map<number, () => void>();
  const frame = (f: () => void) => {
    now += 10;
    ready.get(now)?.();
    if (doc.hidden) return; // WebKit can stop delivering frames entirely.
    f();
  };
  // Each element has a distinct midpoint. A row title and question paragraph receive hits for their parents.
  Object.assign(doc, { elementFromPoint(x: number, y: number) {
    if (y !== 10) return null;
    const el = doc.querySelectorAll("*")[x / 10 - 1];
    return doc.querySelector(".cover") ?? el?.querySelector("p, span") ?? el;
  } });
  function show(html: string) {
    doc.body.insertAdjacentHTML("beforeend", html);
    for (const [i, el] of doc.querySelectorAll("*").entries()) {
      const rect = new w.DOMRect(i * 10 + 5, 0, 10, 20);
      Object.assign(el, { getClientRects: () => [rect], getBoundingClientRect: () => rect, checkVisibility: () => true });
    }
  }
  show('<div class="sidebar"><button class="side-main">All sources</button><button class="side-main">Home</button><button class="side-main">Learning</button><button class="side-main">Feed</button></div>' +
    '<div class="head-tabs"><button role="tab" aria-selected="true">To read</button></div>' +
    '<main><button class="row"><span>Retrieval versus restudy</span></button></main><div class="home"><button class="home-go">Start review</button></div>');
  const home = new Function("document", "performance", "innerWidth", "innerHeight", homeProbe);
  const launch = () => home(doc, { timeOrigin: 123 }, 1000, 800);
  show('<div role="dialog" class="cover"></div>');
  expect(launch()).toBe("");
  doc.querySelector(".cover")!.remove();
  doc.querySelector(".home")!.setAttribute("inert", "");
  expect(launch()).toBe("");
  doc.querySelector(".home")!.removeAttribute("inert");
  const go = doc.querySelector(".home-go")!;
  go.setAttribute("disabled", "");
  expect(launch()).toBe("");
  go.removeAttribute("disabled");
  expect(launch()).toBe("123");

  doc.addEventListener("click", (event) => {
    const label = (event.target as { textContent?: string }).textContent;
    if (label === "Learning") {
      show('<div class="skill-grid"><section class="skill-note">My note</section><aside class="skill-rail"></aside></div>');
      ready.set(now + 40, () => doc.querySelector(".skill-rail")!.insertAdjacentHTML("beforeend", '<button class="question-quote">Why?</button>'));
    }
    if (label === "Feed") {
      show('<div class="feed-list">Opening your feeds…</div>');
      ready.set(now + 20, () => show('<div class="row post">Practising retrieval offline</div>'));
    }
    if (label === "Retrieval versus restudy") {
      show('<div class="doc-head">Retrieval versus restudy</div>');
      ready.set(now + 30, () => show('<article class="doc" inert><p>In lesson 1, …</p></article>'));
      ready.set(now + 50, () => doc.querySelector(".doc")!.removeAttribute("inert"));
    }
    if (label === "Start review") {
      show('<div class="review-pick"><button class="pick-row">AI</button><button class="home-go">Confirm</button></div><div class="cover"></div>');
      ready.set(now + 30, () => doc.querySelector(".cover")!.remove());
    }
    if (label === "Confirm") show('<div class="review"><div class="review-card" data-id="a"><h1 class="review-q"><p>Why?</p></h1><button>No idea<kbd aria-hidden="true">⌘⌫</kbd></button></div></div>');
    // A previous Hard adds a dot with the button's colour class to the timeline (F1332).
    if (label === "No idea⌘⌫") show('<div class="review"><i class="rate-2"></i><button class="rate-2">Hard</button></div>');
    if (label === "Hard") {
      if (hide === "rating") ready.set(now + 10, hideWindow);
      ready.set(now + 40, () => doc.querySelector(".review-card")!.setAttribute("data-id", "b"));
    }
  });
  const run = new Function("document", "performance", "requestAnimationFrame", "innerWidth", "innerHeight", "setTimeout", "AudioNode",
    `return (async () => { ${walk} })()`);
  if (hide === "before") hideWindow();
  return run(doc, { now: () => now }, frame, 1000, 800, (f: () => void, ms = 0) => { if (ms) throw new Error("missing control"); f(); }, audioNode);
}

// F1613
test("timings wait for unobscured, interactive content and a new exercise even when the words repeat", async () => {
  expect(await timeScreens()).toEqual({ skill: 40, feed: 20, article: 50, feedback: 30, start: 10, next: 40 });
});

test("the speed check rejects a hidden window before or during a measurement (F1328)", async () => {
  await expect(timeScreens("rating")).rejects.toThrow("Keep Ore Nightly visible");
  await expect(timeScreens("before")).rejects.toThrow("Keep Ore Nightly visible");
});

// F2142
test("the Mac speed walk mutes only the connection to the speakers", async () => {
  class Node {
    gain = { value: 1 };
    output?: Node;
    constructor(readonly context: { destination?: Node; createGain(): Node }) {}
    connect(output: Node) {
      this.output = output;
      return output;
    }
  }
  const context = { createGain: (): Node => new Node(context) };
  const destination = new Node(context);
  Object.assign(context, { destination });
  const effect = new Node(context), volume = context.createGain();
  await timeScreens(undefined, Node);
  expect(effect.connect(volume)).toBe(volume);
  expect(effect.output).toBe(volume);
  expect(volume.connect(destination)).toBe(destination);
  expect(volume.gain.value).toBe(1);
  expect(volume.output?.gain.value).toBe(0);
  expect(volume.output?.output).toBe(destination);
});
