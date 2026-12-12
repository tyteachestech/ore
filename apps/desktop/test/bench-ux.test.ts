import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createItem, initLibrary, writeNewCard, dueQueue, listCards } from "../../../packages/core/src/index";
import { fillBacklog, uxReport, walk } from "../scripts/bench-ux";

const quick = { launch: 1499, feedback: 99, article: 249, start: 499, next: 149 };

test("the speed report shows every missed goal, including equality and an isolated slow transition", () => {
  expect(uxReport([quick]).missed).toEqual([]);
  const result = uxReport([quick, { launch: 1500, feedback: 100, article: 250, start: 500, next: 150 }, quick]);
  expect(result.missed).toEqual(["launch", "feedback", "article", "start", "next"]);
  expect(result.rows.next).toEqual({ limit: 150, median: 149, worst: 150, samples: [149, 150, 149] });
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
test("timings wait for the article body and for a different exercise even when the words repeat", async () => {
  const w = new Window();
  const doc = w.document;
  let now = 0;
  const ready = new Map<number, () => void>();
  const frame = (f: () => void) => {
    now += 10;
    ready.get(now)?.();
    f();
  };
  function show(html: string) {
    doc.body.insertAdjacentHTML("beforeend", html);
    for (const el of doc.querySelectorAll("*")) {
      const rect = new w.DOMRect(0, 0, 60, 20);
      Object.assign(el, { getClientRects: () => [rect], getBoundingClientRect: () => rect, checkVisibility: () => true });
    }
  }
  show('<div class="sidebar"><button class="side-main">All sources</button><button class="side-main">Home</button></div>' +
    '<div class="head-tabs"><button role="tab" aria-selected="true">To read</button></div>' +
    '<main><button class="row">Retrieval versus restudy</button></main><div class="home"><button class="home-go">Start review</button></div>');
  doc.addEventListener("click", (event) => {
    const label = (event.target as { textContent?: string }).textContent;
    if (label === "Retrieval versus restudy") {
      show('<div class="doc-head">Retrieval versus restudy</div>');
      ready.set(now + 30, () => show('<article class="doc"><p>In lesson 1, …</p></article>'));
    }
    if (label === "Start review") show('<div class="review-pick"><button class="pick-row">AI</button><button class="home-go">Confirm</button></div>');
    if (label === "Confirm") show('<div class="review"><div class="review-card" data-id="a"><h1 class="review-q">Why?</h1><button>No idea</button></div></div>');
    if (label === "No idea") show('<div class="review"><button class="rate-2">Hard</button></div>');
    if (label === "Hard") ready.set(now + 40, () => doc.querySelector(".review-card")!.setAttribute("data-id", "b"));
  });
  const run = new Function("document", "performance", "requestAnimationFrame", "innerWidth", "innerHeight", "setTimeout",
    `return (async () => { ${walk} })()`);
  expect(await run(doc, { now: () => now }, frame, 1000, 800, (f: () => void, ms = 0) => { if (ms) throw new Error("missing control"); f(); })).toEqual({ article: 30, feedback: 10, start: 10, next: 40 });
});
