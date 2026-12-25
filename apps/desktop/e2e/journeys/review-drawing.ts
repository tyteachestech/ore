import type { Page } from "playwright";
import type { CardFull, DrawingAttempt } from "../../src/ore";
import { failNext, journey, loaded, ore, oreCalls, startReview, until, withReviewExercise } from "../harness";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const board = (page: Page) => page.getByRole("application", { name: "Draw your answer" });
const picture = (page: Page) => page.getByRole("img", { name: /^Your drawing/ });

async function line(page: Page) {
  // A second click in the same place can land on the newly revealed drawing.
  await page.getByRole("radio", { name: "Draw", exact: true }).dblclick({ delay: 26 });
  await board(page).focus();
  if (await button(page, "Undo drawing").isEnabled()) throw new Error("A second click on Draw left a dot");
  if (await page.locator(".review-head .quiz-close kbd:visible, .review-foot button:not(#review-check) kbd:visible").count())
    throw new Error("The board has focus but the app advertises blocked shortcuts");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await until("the line was added", () => button(page, "Undo drawing").isEnabled());
}

// F-new-review-illustration-focus. Image loading changes the height after focus.
journey("review: the first line of the focused answer is visible with an illustration at 720 × 480", async (page) => {
  await page.setViewportSize({ width: 720, height: 480 });
  const url = new URL("/practice/illustration.svg", page.url()).href;
  await page.route(url, route => route.fulfill({ contentType: "image/svg+xml", body:
    '<svg xmlns="http://www.w3.org/2000/svg" width="568" height="142"><path d="M5 71H555M540 56L555 71L540 86" fill="none" stroke="gray" stroke-width="3"/></svg>' }));
  const example = new URL("/practice/example.svg", page.url()).href;
  let showFigure!: () => void;
  const beforeFigure = new Promise<void>(resolve => { showFigure = resolve; });
  await page.route(example, async route => {
    await beforeFigure;
    await route.fulfill({ contentType: "image/svg+xml", body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="128"><path d="M8 64H220L500 12M220 64L500 116" stroke="gray" stroke-width="4" fill="none"/></svg>' });
  });
  await withReviewExercise(page, row => {
    row.question = "How does routing differ from prompt chaining?\n\n![Workflow](" + url + ")";
    row.answer = "Routing picks a path. Chaining takes each step in turn.\n\n![Paths](" + example + ")";
  });
  await startReview(page, /Teaching/);
  await page.getByRole("img", { name: "Workflow" }).evaluate((img: HTMLImageElement) => img.decode());
  await loaded(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const fit = () => field.evaluate(b => {
    const box = b.getBoundingClientRect();
    const view = b.closest(".review-body")!.getBoundingClientRect();
    const q = document.querySelector(".review-q")!.getBoundingClientRect();
    const media = document.querySelector(".review-q img")!.getBoundingClientRect();
    return b === document.activeElement && q.top >= view.top - 1 && media.width >= 264 && media.bottom <= box.top && box.top + 40 <= view.bottom + 1;
  });
  await until("the question, illustration and focused line fit above the action bar", fit);
  await page.keyboard.type("When");
  if (!await fit()) throw new Error("the first key displaced the question");
  // The example fits in the window. A slow picture must not finish loading under the ratings.
  await line(page);
  await button(page, "Compare").click();
  const image = page.getByRole("img", { name: "Paths" });
  await image.waitFor({ state: "attached" });
  await loaded(page);
  showFigure();
  await image.evaluate((img: HTMLImageElement) => img.decode());
  const inFrame = () => image.evaluate(img => {
    const frame = img.closest(".review-body")!.getBoundingClientRect();
    const answer = img.closest(".review-part")!.getBoundingClientRect();
    return answer.top >= frame.top - 1 && answer.bottom <= frame.bottom + 1;
  });
  await until("the whole example, including the late diagram, is visible above the ratings", inFrame);
  await page.setViewportSize({ width: 1120, height: 770 });
  await until("the example still fits after the window grows", inFrame);
  await page.setViewportSize({ width: 720, height: 480 });
  await until("shrinking the window keeps the example in view", inFrame);
  // A learner who went back to the question owns the scroll position.
  await image.evaluate(img => { img.closest(".review-body")!.scrollTop = 0; });
  await page.setViewportSize({ width: 860, height: 560 });
  await loaded(page);
  const top = await image.evaluate(img => img.closest(".review-body")!.scrollTop);
  if (top > 1) throw new Error("Resizing took the learner away from the question");
  await page.keyboard.press("Escape");
});

journey("review: text and a drawing survive a reopen, failed save, rating and Undo as one self-rated attempt", async (page) => {
  const calls = oreCalls(page);
  try {
    await page.setViewportSize({ width: 720, height: 480 });
    await startReview(page, /Teaching/);
    const id = (await page.locator(".review-card").getAttribute("data-id"))!;
    const field = page.getByRole("textbox", { name: "Your answer" });
    const text = "Fluency can feel like recall.";
    await field.fill(text);
    await line(page);
    await page.getByRole("radio", { name: "Text", exact: true }).click();
    if (await field.inputValue() !== text) throw new Error("Text was cleared");
    await page.getByRole("radio", { name: "Draw", exact: true }).click();
    await board(page).focus();
    await page.keyboard.press("Meta+KeyZ");
    if (await button(page, "Undo drawing").isEnabled() || !await button(page, "Redo drawing").isEnabled()) throw new Error("Undo went outside the pad");
    await page.keyboard.press("Meta+Shift+KeyZ");
    await until("the line is back", () => button(page, "Undo drawing").isEnabled());
    await loaded(page);
    await page.reload();
    await startReview(page, /Teaching/);
    await board(page).waitFor();
    await page.getByRole("radio", { name: "Text", exact: true }).click();
    if (await field.inputValue() !== text) throw new Error("mixed draft lost its text");
    // In a small Mac window Easy appears in the former position of Compare.
    await button(page, "Compare").dblclick({ delay: 28 });
    await loaded(page);
    if (calls.rated.length || !(await picture(page).isVisible())) throw new Error("Double-clicking Compare chose a rating");
    const same = async () => {
      await picture(page).waitFor();
      await page.locator(".review-answer").waitFor();
      if (await page.locator(".quiz-yours").innerText() !== text) throw new Error("the text is missing from comparison");
      if (await page.locator(".review-rate .suggested,.review-grade-failed,.review-grading").count()) throw new Error("a drawing got a grade or a suggested rating");
    };
    await same();
    await loaded(page);
    await page.reload();
    await startReview(page, /Teaching/);
    await same();
    await failNext(page, "review", "No room for this review");
    await button(page, "Good").click();
    await page.getByText("No room for this review", { exact: true }).first().waitFor();
    await same();
    await failNext(page, "review", null);
    await button(page, "Good").click();
    await until("one saved rating", async () => calls.rated.length === 1);
    const saved = calls.rated[0]!;
    if (saved.card !== id || calls.calls.some(a => a[0] === "grade")) throw new Error("wrong exercise or AI graded a partial answer");
    const card = await ore("card", "show", id, "--review") as CardFull;
    const entry = card.history?.reviews.find(r => r.ts === saved.ts);
    if (!entry?.drawing || entry.rating !== 3) throw new Error("missing drawing reference");
    const attempt = await page.evaluate(async (args) => {
      const { ore } = await import("/src/ore.ts" as string) as typeof import("../../src/ore");
      return ore<DrawingAttempt>(...args);
    }, ["review", id, "--show-drawing", saved.ts, "--line", entry.drawing]);
    await loaded(page);
    if (calls.rated.length !== 1) throw new Error("Reading past work counted as a second rating");
    if (attempt.answer !== text || attempt.drawing.marks.length !== 1 || attempt.drawing.marks[0]?.kind !== "pen") throw new Error("saved answer changed");
    await page.keyboard.press("Meta+KeyZ");
    await same();
    await until("Undo removes the saved entry", async () => !((await ore("card", "show", id, "--review")) as CardFull).history?.reviews.some(r => r.ts === saved.ts));
  } finally {
    await calls.undoAll();
  }
});

journey("review: a drawing alone on a Fact shows the example without a grade or a guess", async (page) => {
  const calls = oreCalls(page);
  try {
    await startReview(page, null);
    for (let i = 0; i < 14 && !(await page.locator(".quiz-answer-line").count()); i++) {
      const q = page.locator(".review-card");
      const id = await q.getAttribute("data-id");
      await page.keyboard.press("Meta+KeyL");
      await until("the next exercise", async () => await q.getAttribute("data-id") !== id);
    }
    await page.locator(".quiz-answer-line").waitFor();
    await line(page);
    await board(page).focus();
    await page.keyboard.press("Meta+Enter");
    await picture(page).waitFor();
    await page.locator(".review-answer").waitFor();
    if (await page.locator(".review-rate .suggested,.review-retry,.quiz-faint").count()) throw new Error("the drawing was treated as empty or graded");
    await button(page, "Hard").click();
    await until("saved one drawn Fact", async () => calls.rated.length === 1);
    const args = calls.calls.find(a => a[0] === "review") ?? [];
    if (!args.includes("--drawing") || !args.includes("--rating=2") || args.some(x => /^--(answer|confidence|ai-|in-head)/.test(x)) || calls.calls.some(a => a[0] === "grade"))
      throw new Error("a drawing sent an invented text, confidence or grade");
  } finally {
    await calls.undoAll();
  }
});

journey("review: quitting mid-drawing keeps the latest answer through a second long break", async (page) => {
  const start = Date.now();
  await page.clock.install({ time: start });
  const open = async (day: number) => {
    await page.clock.setSystemTime(start + day * 864e5);
    await page.reload();
    await startReview(page, /Teaching/);
  };
  const field = page.getByRole("textbox", { name: "Your answer", exact: true });
  const restore = button(page, "Restore earlier answer");
  const pad = board(page);
  // The shell can quit without DOM blur, pagehide or a final render.
  const quit = () => page.evaluate(() => {
    (window as unknown as { __emit: (event: string) => void }).__emit("quitting");
    return localStorage.getItem("ore.review-drafts") ?? "";
  });
  await open(0);
  await field.fill("A first idea");
  await quit();
  await open(2);
  await restore.waitFor();
  await page.getByRole("radio", { name: "Draw", exact: true }).click();
  await button(page, "Label").click();
  await pad.press("Enter");
  const label = page.getByRole("textbox", { name: "Diagram label" });
  await label.fill("Turn left");
  // F-new-review-label-ring. The reload below would erase the control sweep’s findings.
  const issues = await page.evaluate(() => (window as unknown as { __controlsCheck: () => Promise<string[]> }).__controlsCheck());
  if (issues.some((s) => s.includes("double ring"))) throw new Error(issues.join("\n"));
  if (!await label.evaluate((el) => {
    const style = getComputedStyle(el);
    return document.activeElement === el && style.outlineStyle === "none" && style.boxShadow !== "none" &&
      getComputedStyle(el.closest(".review-response")!).boxShadow === "none";
  })) throw new Error("The diagram label should be the only field showing focus");
  if (!(await quit()).includes("Turn left")) throw new Error("Quitting lost the label");
  await open(2);
  await pad.locator("text").waitFor();
  await pad.press("Space");
  await pad.press("ArrowRight");
  if (!(await quit()).includes('"kind":"pen"')) throw new Error("Quitting lost the keyboard stroke");
  await page.setViewportSize({ width: 720, height: 480 });
  await open(4);
  if (await field.inputValue()) throw new Error("An older answer was filled in before recall");
  await restore.click();
  if (!await pad.isVisible() || (await pad.locator("text").allTextContents()).join("") !== "Turn left" || await pad.locator("path").count() !== 1)
    throw new Error("Restore lost the most recent drawing after two breaks");
  await until("restoring a drawing gives the pad the keyboard", () => pad.evaluate(el => document.activeElement === el));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await restore.waitFor();
  if (!await field.isVisible() || await field.inputValue()) throw new Error("Undo did not restore the blank answer");
  await page.keyboard.press("Meta+Shift+z");
  await pad.locator("text").waitFor();
  if (await pad.locator("path").count() !== 1) throw new Error("Redo lost the keyboard stroke");
  // A short window must still leave the drawing usable while Redo offers Undo.
  await page.locator(".toasts .toast").filter({ hasText: "Restore earlier answer" }).last().waitFor();
  await pad.evaluate(async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const view = el.closest(".review-body")!.getBoundingClientRect();
    const top = document.querySelector(".toasts")!.getBoundingClientRect().top;
    const response = el.closest(".review-response")!.getBoundingClientRect();
    if (response.top < view.top - 1 || response.bottom > Math.min(view.bottom, top) + 1)
      throw new Error("Redo left the tools, drawing or mode switch outside Review or under its confirmation");
  });
});

journey("review: rating a drawing brought back with Undo Later clears only its own draft", async (page) => {
  const calls = oreCalls(page);
  try {
    await startReview(page, /Learning/);
    const q = page.locator(".review-card");
    const a = (await q.getAttribute("data-id"))!;
    await line(page);
    await button(page, "Later").click();
    await until("a different exercise", async () => await q.count() === 1 && (await q.getAttribute("data-id")) !== a);
    const b = (await q.getAttribute("data-id"))!;
    const text = page.getByRole("textbox", { name: "Your answer", exact: true });
    await text.fill("My other answer");
    await page.getByRole("dialog", { name: "Review", exact: true }).focus();
    await page.keyboard.press("Meta+z");
    await board(page).waitFor();
    if (await q.getAttribute("data-id") !== a || await board(page).locator("path").count() !== 1)
      throw new Error("Undo Later mixed up the two exercises");
    await button(page, "Compare").click();
    await button(page, "Good").click();
    await until("the next draft stayed with its exercise", async () => await q.getAttribute("data-id") === b && await text.inputValue() === "My other answer");
    const keys = await page.evaluate(() => {
      (window as unknown as { __emit: (event: string) => void }).__emit("quitting");
      return Array.from(new Map(JSON.parse(localStorage.getItem("ore.review-drafts") ?? "[]")).keys());
    });
    if (keys.includes(a) || !keys.includes(b)) throw new Error("Saving the restored drawing left the wrong drafts");
  } finally {
    await calls.undoAll();
  }
});

// The timeline can collapse several reviews to one pixel. Even the same timestamp
// can belong to two attempts on different devices. No answer is read before Check.
journey("review: past answers on overlapping dots open the exact text or drawing and never rate the exercise", async (page) => {
  const ts = new Date(Date.now() - 864e5).toISOString();
  const text = "abcb0123deff0123", drawing = "abcb0123deff0124";
  const remix = "Which detail from the previous scene changes the meaning here?";
  let current = "", retry = false;
  await withReviewExercise(page, ({ history, question }) => {
    current = question;
    history.next[4] = new Date(+new Date(ts) + 49 * 864e5).toISOString();
    history.reviews = [
      { ts: new Date(+new Date(ts) - 864e5).toISOString(), rating: 3, text: "abcb0123deff0121" },
      { ts, rating: 2, text }, { ts, rating: 3, drawing },
    ];
  });
  const log = oreCalls(page);
  const reads = () => log.calls.filter(a => a.includes("--show-answer"));
  await page.route(/\/ore$/, async route => {
    const { args } = route.request().postDataJSON() as { args: string[] };
    if (!args.includes("--show-answer")) return route.fallback();
    const line = args[args.indexOf("--line") + 1];
    const time = args[args.indexOf("--show-answer") + 1];
    if (line === "abcb0123deff0121" && retry)
      return route.fulfill({ json: { card: args[1], ts: time, line, rating: 3, question: current, answer: "Original answer" } });
    if (time !== ts || (line !== text && line !== drawing))
      return route.fulfill({ status: 404, json: "Unknown attempt" });
    await route.fulfill({ json: { card: args[1], ts, line, ...(line === text
      ? { rating: 2, answer: "First answer" }
      : { rating: 3, question: remix, answer: "Revised answer", drawing: { v: 1, marks: [{ kind: "label", text: "Second scene", at: [100, 74] }] } }) } });
  });
  try {
    await startReview(page, /Teaching/);
    const open = button(page, "Past answers");
    if (await open.count() || reads().length) throw new Error("History gave the answer away");
    await page.getByRole("textbox", { name: "Your answer" }).fill("My current words");
    await button(page, "Check").click();
    await page.locator(".timeline").waitFor();
    if (!await open.count() || reads().length) throw new Error("Missing history control or past work read without asking");
    const dots = page.locator(".timeline button[aria-haspopup=dialog]");
    const panel = page.getByRole("dialog", { name: /^Past answers/ });
    // Keep the first dot's center and its extra clickable space away from the next dot.
    const first = dots.first();
    const reachable = await first.evaluate(el => {
      const r = el.getBoundingClientRect();
      return [0, -10].every(dx => el.contains(document.elementFromPoint(r.left + r.width / 2 + dx, r.top + r.height / 2)));
    });
    if (!reachable) throw new Error("The first dot lost part of its click area");
    await dots.last().focus();
    await page.keyboard.press("Enter");
    await panel.getByText("Revised answer").waitFor();
    if (!(await panel.getByText(remix, { exact: true }).isVisible())) throw new Error("Remix answer appeared against the current question");
    if (!await button(page, "Close history").evaluate(el => el === document.activeElement))
      throw new Error("The opening dot kept the keys when history opened");
    await page.keyboard.press("3");
    const art = button(page, "Open drawing");
    await art.focus();
    await page.keyboard.press("Enter");
    // A body-level hint can have a visible box while hidden behind the native dialog.
    const enlarged = page.getByRole("dialog", { name: "Drawing", exact: true });
    await button(page, "Zoom in").hover();
    await enlarged.locator(".hint", { hasText: "Zoom in" }).waitFor();
    await button(page, "Zoom in").click();
    await button(page, "Close drawing").hover();
    await enlarged.locator(".hint", { hasText: /Close drawing\s*Esc/ }).waitFor();
    await page.keyboard.press("Escape");
    await enlarged.waitFor({ state: "detached" });
    await until("focus returns to the drawing", () => art.evaluate(el => el === document.activeElement));
    await panel.getByText("Revised answer").waitFor();
    await page.keyboard.press("ArrowLeft");
    await panel.getByText("First answer").waitFor();
    if (await panel.locator("svg.answer-drawing-picture").count()) throw new Error("Drawing leaked between attempts");
    if (await panel.getByText(remix).count() || !(await panel.getByText("Original question unavailable").isVisible()))
      throw new Error("An unverified attempt inherited a question");
    await page.keyboard.press("ArrowLeft");
    await panel.getByText("Couldn’t open this answer.").waitFor();
    if (await panel.getByText("First answer").count()) throw new Error("Showing another answer after a failed read");
    retry = true;
    await panel.getByRole("button", { name: "Try again" }).click();
    await panel.getByText("Original answer").waitFor();
    if (!current || await panel.getByText(current, { exact: true }).count() || await panel.getByText("Original question unavailable").count())
      throw new Error("The same question was repeated or disclaimed");
    await button(page, "Close history").hover();
    await page.locator(".hint", { hasText: /Close history\s*Esc/ }).waitFor();
    await page.keyboard.press("Escape");
    await until("focus returns to the opening dot", () => dots.last().evaluate(el => document.activeElement === el));
    if (await dots.last().evaluate(el => getComputedStyle(el).clipPath !== "none" || getComputedStyle(el.querySelector("i")!).outlineStyle === "none"))
      throw new Error("The drawing dot clips its pencil or has no keyboard focus ring");
    await open.click();
    await panel.getByText("Revised answer").waitFor();
    await button(page, "Close history").click();
    await panel.waitFor({ state: "detached" });
    await until("focus returns to History", () => open.evaluate(el => el === document.activeElement));
    if (log.calls.some(a => a[0] === "review" && !a.includes("--show-answer"))) throw new Error("History wrote a rating");
    if (!await page.locator(".review-rate").isVisible()) throw new Error("Closing history closed Review");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await log.undoAll();
  }
});
