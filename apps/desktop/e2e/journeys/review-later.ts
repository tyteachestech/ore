// Review's Later (D192), and the quick quiz window (D76) beside a review.
import { join } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { type Page } from "playwright";
import { showAnswer, hold, loaded, unhold, journey, LIB, ore, oreCalls, reveal, startReview, until, openQuiz, emit, withReviewExercise } from "../harness";

/** The library's review log as it is on disk, every device's file: what Later must leave as it was. */
const reviewLog = () => {
  const dir = join(LIB, "reviews");
  return readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort().map((f) => readFileSync(join(dir, f), "utf8")).join("");
};

type TodayNow = { active_ms: number; due: number };

/** Presses ⌘L until the session ends, at most `total` + 1 times, each time waiting for the exercise on screen to be
 *  replaced (not for its wording to change: two can read alike). Returns how many he put off. */
async function laterAll(page: Page, total: number): Promise<number> {
  const review = page.locator(".review");
  let n = 0;
  for (; n <= total && (await review.count()); n++) {
    const shown = await page.locator(".review-card").elementHandle({ timeout: 4000 });
    await page.keyboard.press("Meta+l");
    // F-new-journey-later-closed. Quick Quiz closes without a receipt on the last Later.
    await page.waitForFunction(el => !el.isConnected &&
      (!document.querySelector(".review") || !!document.querySelector(".review-q")?.getClientRects().length), shown, { timeout: 5000 });
  }
  await review.waitFor({ state: "detached" });
  return n;
}

journey("review: Later puts the exercise off to the end of the session with nothing logged; ⌘Z brings it back as it was, ⇧⌘Z puts it off again (D192)", async (page) => {
  const calls = oreCalls(page);
  const logged = () => calls.calls.filter((a) => a[0] === "review").length;
  const log = reviewLog();
  const today = (await ore("today")) as TodayNow;
  const q = page.locator(".review-q");
  const bar = page.locator(".review");
  const step = async () => `${await bar.getAttribute("data-done")} of ${await bar.getAttribute("data-steps")}`;
  const good = page.getByRole("button", { name: "Good", exact: true });
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  try {
    await startReview(page, /Learning/);
    const first = await q.innerText();
    const total = Number(await bar.getAttribute("data-steps"));
    await reveal(page);
    // With Ask open: ⌘L from its field puts the exercise off too, and ⌘Z brings Ask back open.
    const askToggle = page.getByRole("button", { name: "Ask about this" });
    await askToggle.click();
    await page.getByRole("textbox", { name: "Ask about this exercise" }).focus();
    await page.keyboard.press("Meta+l");
    await until("Later moves on", async () => (await q.innerText()) !== first);
    if (logged()) throw new Error("Later logged a review");
    if ((await step()) !== `0 of ${total}`) throw new Error(`Later moved the session bar: ${await step()}`);
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings it back, its answer still shown", async () => (await q.innerText()) === first && (await good.isVisible()));
    await until("and Ask open as he left it", async () => await page.getByRole("region", { name: "Ask about this" }).isVisible());
    await page.keyboard.press("Escape"); // closes Ask
    await page.keyboard.press("Shift+Meta+z");
    await until("⇧⌘Z puts it off again", async () => (await q.innerText()) !== first);
    // The rest first, with a trip to a source and back on the way; then it comes back, last and asked afresh.
    const open = page.getByRole("button", { name: /Open in source/ });
    let opened = false;
    for (let n = 1; n < total; n++) {
      const was = await q.innerText();
      if (was === first) throw new Error(`the exercise put off came back before the end (${n} of ${total})`);
      await reveal(page);
      if (!opened && (await open.isVisible())) {
        opened = true;
        await open.click();
        await page.locator(".doc-head").waitFor();
        await page.getByRole("button", { name: /Back to Review/ }).click();
        await until("back on the same exercise", async () => (await q.isVisible()) && (await q.innerText()) === was && (await good.isVisible()));
      }
      await good.click();
      await until("the next one", async () => (await q.innerText()) !== was);
    }
    if (!opened) throw new Error("no exercise offered Open in source");
    await until("it comes back last, asked afresh", async () => (await q.innerText()) === first && !(await good.isVisible()));
    if ((await step()) !== `${total - 1} of ${total}`) throw new Error(`the session bar reads ${await step()}`);
    // Nothing left he hasn't put off: Later on it, here by its button, ends the session. It stays due and counts nowhere.
    await reveal(page);
    await page.getByRole("button", { name: "Later", exact: true }).click();
    await doneButton.waitFor();
    // The memories kept stand under the ring, skill by skill: a reader's line names them all.
    const kept = [...((await page.locator(".end-skills .sr-only").textContent()) ?? "").matchAll(/(\d+) kept/g)].reduce((n, m) => n + Number(m[1]), 0);
    if (kept !== total - 1) throw new Error(`the end screen counts ${kept} kept for ${total - 1} rated`);
    if (logged() !== total - 1) throw new Error(`${logged()} reviews logged for ${total - 1} rated`);
    const lines = reviewLog().slice(log.length).trim().split("\n").length;
    if (lines !== total - 1) throw new Error(`the review log gained ${lines} lines for ${total - 1} rated`);
    const after = (await ore("today")) as TodayNow;
    if (after.due !== today.due - (total - 1)) throw new Error(`due went from ${today.due} to ${after.due}: the one put off should still be due`);
    // ⌘Z on the end screen takes the Later back: the session opens again on that exercise, as it was.
    await page.keyboard.press("Meta+z");
    await until("⌘Z leaves the end screen for the exercise put off", async () => !(await doneButton.isVisible()) && (await q.isVisible()) && (await q.innerText()) === first && (await good.isVisible()));
    await page.keyboard.press("Escape");
    await doneButton.waitFor();
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await calls.undoAll();
  }
});

journey("review: Later on the only exercise left ends the session and leaves it due; what he typed and how sure he was come back with it (D192)", async (page) => {
  const calls = oreCalls(page);
  const log = reviewLog();
  const before = (await ore("today")) as TodayNow;
  const minutes = page.locator(".home-goal h1 .roll");
  const shown = await minutes.innerText();
  // Teaching's one exercise is a question he answers in his own words; ⌘L works from inside the answer, as ⌘⌫ does.
  await startReview(page, /Teaching/);
  const actions = page.locator(".answer-bar");
  for (const [name, key] of [["Hint", "⌘'"], ["No idea", "⌘⌫"], ["Later", "⌘L"], ["Check", "⌘↵"]] as const) {
    const button = actions.getByRole("button", { name, exact: true });
    if (!(await button.locator("kbd").isVisible()) || (await button.locator("kbd").innerText()) !== key) throw new Error(`${name} is missing its ${key} key`);
  }
  if (await page.locator(".review-keys").count()) throw new Error("Two rows give the same actions");
  const field = page.getByRole("textbox", { name: "Your answer" });
  const sure = page.getByRole("radio", { name: "Think so" });
  await field.fill("half an answer");
  await sure.click();
  await field.focus();
  await page.keyboard.press("Meta+l");
  await page.locator(".review").waitFor({ state: "detached" });
  if (calls.calls.some((a) => a[0] === "review")) throw new Error("Later logged a review");
  if (reviewLog() !== log) throw new Error("Later changed the review log");
  const after = (await ore("today")) as TodayNow;
  if (after.active_ms !== before.active_ms || after.due !== before.due) throw new Error(`today changed: ${JSON.stringify({ before, after })}`);
  if ((await minutes.innerText()) !== shown) throw new Error(`Home's minutes went from ${shown} to ${await minutes.innerText()}`);
  await startReview(page, /Teaching/);
  await until("the answer is still there", async () => (await field.inputValue()) === "half an answer");
  await until("so is how sure he was", async () => (await sure.getAttribute("aria-checked")) === "true");
  await actions.getByRole("button", { name: "Later", exact: true }).click();
  await page.locator(".review").waitFor({ state: "detached" });
  if (reviewLog() !== log) throw new Error("The Later button logged a review");
  await startReview(page, /Teaching/);
  await until("the button keeps the same draft as ⌘L", async () => (await field.inputValue()) === "half an answer" && (await sure.getAttribute("aria-checked")) === "true");
  await field.fill("");
  await sure.click(); // unpicked again, for the journeys after this one
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // Every skill again, for the journeys after this one.
  await startReview(page, null);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Later moves straight on to the exercise loaded ahead, and the one loaded after it is the right one (D192)", async (page) => {
  const calls = oreCalls(page);
  const q = page.locator(".review-q");
  const good = page.getByRole("button", { name: "Good", exact: true });
  // With every load held, only an exercise loaded ahead can show (real seconds against a line could go either
  // way on a busy runner).
  const ahead = async (from: string, what: string, move: () => Promise<void>) => {
    await loaded(page);
    await hold(page, "card show", 9);
    await move();
    await until(`${what} shows with every load held: it was loaded ahead`, () => page.evaluate((from) => { const el = document.querySelector<HTMLElement>(".review-q"); return !!el && el.innerText !== from; }, from));
    await unhold(page, "card show");
    return q.innerText();
  };
  const moved = async (from: string) => {
    await until("the next exercise", async () => (await q.innerText()) !== from, 8000);
    return q.innerText();
  };
  try {
    await startReview(page, /Learning/);
    const first = await q.innerText();
    const second = await ahead(first, "the next exercise after Later", () => page.keyboard.press("Meta+l"));
    const third = await ahead(second, "the exercise after that", async () => {
      await reveal(page);
      await good.click();
    });
    if (third === first) throw new Error("the exercise put off came next, not last");
    await reveal(page);
    await good.click();
    // F619: it comes back once every other exercise has had its turn, however many there
    // are. A shard that began before midnight has one more here after it: the exercise drafted on the day the
    // library was seeded is held back that day only (D65).
    let last = third;
    for (let n = 0; n < 4 && (last = await moved(last)) !== first; n++) {
      await reveal(page);
      await good.click();
    }
    if (last !== first) throw new Error("the exercise put off never came back");
    await page.keyboard.press("Escape");
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).waitFor();
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await calls.undoAll();
  }
});

journey("review: a held ⌘L puts off one exercise, not the ones after it (D192)", async (page) => {
  await startReview(page, /Learning/);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  await page.keyboard.down("Meta");
  await page.keyboard.down("l");
  for (let n = 0; n < 30; n++) {
    await page.waitForTimeout(40);
    await page.keyboard.down("l"); // held: each repeat comes with repeat: true
  }
  await page.keyboard.up("l");
  await page.keyboard.up("Meta");
  await page.waitForTimeout(400);
  // Three exercises: repeats putting off the next two would have ended the session.
  if (!(await page.locator(".review").count())) throw new Error("the held ⌘L put off every exercise and ended the session");
  await until("one put off", async () => (await q.innerText()) !== first);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: ⌘Z after a quick Later brings the exercise back with its passage, even one that hadn't loaded yet (D192)", async (page) => {
  await page.addInitScript("window.__ORE_SLOW = { show: 1500 }");
  await page.reload();
  await startReview(page, /Learning/);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  await showAnswer(page);
  await page.getByRole("button", { name: "Good", exact: true }).waitFor();
  await page.keyboard.press("Meta+l"); // before its passage lands
  await until("Later moves on", async () => (await q.innerText()) !== first);
  await page.keyboard.press("Meta+z");
  await until("it is back", async () => (await q.innerText()) === first);
  await page.getByRole("button", { name: /Open in source/ }).waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Later, then Retire on the next exercise: ⌘Z twice puts that one back and then the one put off (D192)", async (page) => {
  await startReview(page, /Learning/);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  await page.keyboard.press("Meta+l");
  await until("Later moves on", async () => (await q.innerText()) !== first);
  const second = await q.innerText();
  await page.keyboard.press("Shift+Meta+Backspace");
  await until("Retire moves on", async () => (await q.innerText()) !== second);
  await page.keyboard.press("Meta+z");
  await page.locator(".toast", { hasText: "Exercise restored" }).waitFor();
  await page.keyboard.press("Meta+z");
  await until("the second ⌘Z brings back the one put off", async () => (await q.innerText()) === first, 4000);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F916: read off real seconds (3 s on the end screen, a 2.5 s line), a busy runner's own 2.5 s on the exercise
// failed it. The page's clock is the journey's now: three minutes pass on the end screen, and under one is counted.
journey("review: ⌘Z from the end screen after a Later doesn't count the time spent there, and its toast stands clear of the ratings (D192)", async (page) => {
  const calls = oreCalls(page);
  const q = page.locator(".review-q");
  const good = page.getByRole("button", { name: "Good", exact: true });
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  await page.clock.install();
  try {
    await startReview(page, /Learning/);
    const total = Number(await page.locator(".review").getAttribute("data-steps"));
    for (let n = 1; n < total; n++) {
      const was = await q.innerText();
      await reveal(page);
      await good.click();
      await until("the next one", async () => (await q.innerText()) !== was);
    }
    await reveal(page);
    await page.keyboard.press("Meta+l");
    await doneButton.waitFor();
    await page.clock.fastForward("03:00"); // on the end screen
    await page.keyboard.press("Meta+z");
    await until("back on it", async () => !(await doneButton.isVisible()) && (await good.isVisible()));
    // The toast that says what ⌘Z took back stands above the ratings bar, not over it: a press on Good right away lands.
    const gap = await page.evaluate(() => {
      const bar = document.querySelector(".review-bar")!.getBoundingClientRect();
      const toast = document.querySelector(".toast")?.getBoundingClientRect();
      return toast ? Math.round(bar.top - toast.bottom) : null;
    });
    if (gap === null) throw new Error("no toast said what ⌘Z took back");
    if (gap < 4 || gap > 40) throw new Error(`the toast is ${gap}px above the ratings bar, not just over it`);
    await good.click();
    await doneButton.waitFor();
    const last = calls.calls.filter((a) => a[0] === "review" && !a.some((x) => x.startsWith("--undo"))).at(-1)!;
    const ms = Number(last.find((x) => x.startsWith("--elapsed-ms="))!.split("=")[1]);
    if (ms >= 60_000) throw new Error(`the rating counted ${ms} ms: the three minutes on the end screen went in`);
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await calls.undoAll();
  }
});

// F1883
journey("review: a Later on the one more exercise served after a miss closed the goal passes that turn on, so the mole's goal note still doesn't follow a miss (D177, D192, D246)", async (page) => {
  const calls = oreCalls(page);
  // The first rating closes a one-millisecond goal. Review gets it with the
  // opening queue, and can read it again from Today if the day turns.
  await page.evaluate(() => {
    const w = window as unknown as { __ORE_EDIT: Record<string, (answer: object) => object> };
    const goal = (today: object) => ({ ...today, counts: true, met: false, goal_ms: 1 });
    w.__ORE_EDIT = {
      today: goal,
      due: (answer) => Array.isArray(answer) ? answer : { ...answer, today: goal((answer as { today: object }).today) },
    };
  });
  const q = page.locator(".review-q");
  const again = page.getByRole("button", { name: "Again", exact: true });
  const told = page.locator('.review-goal');
  try {
    await startReview(page, /Learning/);
    const first = await q.innerText();
    await reveal(page);
    await again.click();
    await until("one more exercise after the miss", async () => (await q.count()) > 0 && (await q.innerText()) !== first);
    const win = await q.innerText();
    await page.keyboard.press("Meta+l");
    await until("Later moves on from it", async () => (await q.innerText()) !== win);
    const next = await q.innerText();
    await reveal(page);
    await again.click();
    await until("the miss is logged", async () => calls.rated.length === 2);
    await page.waitForTimeout(800); // a note told on that miss would be up by now
    if (await told.count()) throw new Error("the goal was told on a miss after a Later");
    await until("that miss gets its own one more", async () => (await q.count()) > 0 && (await q.innerText()) !== next);
    // ⌘Z takes that miss back: the turn it earned goes with it, so missing it again still earns one more.
    await page.keyboard.press("Meta+z");
    // It comes back as he left it, answered (F1020), so the ratings are up again.
    await until("⌘Z brings the missed one back", async () => (await q.innerText()) === next && (await again.isVisible()));
    await reveal(page);
    await again.click();
    await until("the miss is logged again", async () => calls.rated.length === 3);
    await page.waitForTimeout(800);
    if (await told.count()) throw new Error("the goal was told on a miss after ⌘Z");
    await until("one more after it", async () => (await q.count()) > 0 && (await q.innerText()) !== next);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await told.waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".review-end").waitFor();
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.evaluate(() => { (window as unknown as { __ORE_EDIT: object }).__ORE_EDIT = {}; });
    await calls.undoAll();
  }
});

journey("review: the quick quiz during a review keeps its own session; the card it rated drops out, and the review still ends on its end screen", async (page) => {
  const main = oreCalls(page);
  await startReview(page, null);
  const q = page.locator(".review-q");
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the next card shows", async () => main.rated.length === 1 && (await q.count()) > 0);
  const quiz = await openQuiz();
  const inQuiz = oreCalls(quiz);
  try {
    await emit(quiz, "quiz-open");
    await quiz.locator(".review-q").waitFor();
    const asked = await quiz.locator(".review-q").innerText();
    if ((await q.innerText()) !== asked) throw new Error(`the quiz asked another card than the one on screen: ${asked}`);
    await reveal(quiz);
    await quiz.getByRole("button", { name: "Good", exact: true }).click();
    await until("the quiz logs it", async () => inQuiz.rated.length === 1);
    await quiz.keyboard.press("Escape");
    await quiz.locator(".review").waitFor({ state: "detached" });
    await emit(page, "quiz-closed");
    await until("the card the quiz rated leaves the main window", async () => (await q.count()) > 0 && (await q.innerText()) !== asked);
    await reveal(page);
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await until("the miss is logged", async () => main.rated.length === 2);
    await page.keyboard.press("Escape");
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).waitFor();
    const sessions = new Set(main.calls.filter((a) => a[0] === "review").map((a) => a.find((x) => x.startsWith("--session="))));
    if (sessions.size !== 1 || sessions.has(undefined)) throw new Error(`the main window's ratings went to sessions ${[...sessions].join(", ")}`);
  } finally {
    await quiz.close();
    await main.undoAll();
    await inQuiz.undoAll();
  }
  await page.keyboard.press("Enter");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: in the quick quiz Later puts the exercise off with nothing logged, ⌘Z brings it back, and putting off every one closes it (D192)", async () => {
  const quiz = await openQuiz();
  const calls = oreCalls(quiz);
  const log = reviewLog();
  // The quick quiz asks everything due (no skill picked here).
  const total = ((await ore("due")) as unknown[]).length;
  try {
    await emit(quiz, "quiz-open");
    const q = quiz.locator(".review-q");
    await q.waitFor();
    const first = await q.innerText();
    await quiz.keyboard.press("Meta+l");
    await until("Later moves on", async () => (await q.innerText()) !== first);
    await quiz.keyboard.press("Meta+z");
    await until("⌘Z brings it back", async () => (await q.innerText()) === first);
    await quiz.keyboard.press("Shift+Meta+z");
    await until("⇧⌘Z puts it off again", async () => (await q.innerText()) !== first);
    // Every one left: one was put off already, so the rest go and the quiz closes.
    const n = await laterAll(quiz, total);
    if (n !== total - 1) throw new Error(`put off ${n} more of ${total} before the quiz closed`);
    if (calls.calls.some((a) => a[0] === "review") || reviewLog() !== log) throw new Error("Later logged a review in the quick quiz");
  } finally {
    await quiz.close();
    await calls.undoAll();
  }
});

journey("review: when the quick quiz closes, a new card it didn't rate stays, even with the day's new cards used up", async (page) => {
  // Storytelling holds only the day's new draft, so it is the first card (over due cards a new one is every fifth, D144).
  await startReview(page, /Storytelling/);
  const q = page.locator(".review-q");
  await page.locator(".review-new").first().waitFor();
  const draft = await q.innerText();
  const goal = (await ore("today")) as { new_per_day: number };
  await ore("goal", "--new-per-day=0");
  try {
    await emit(page, "quiz-closed");
    await page.waitForTimeout(1200);
    if ((await q.innerText()) !== draft) throw new Error("the new card on screen went when the quiz closed");
  } finally {
    await ore("goal", `--new-per-day=${goal.new_per_day}`);
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F-new-quick-drawing. Match the fixed quiz window in tauri.conf.json. A locator click
// scrolls its target into view, hiding this regression, so check hit targets first.
journey("quick quiz: Draw keeps Compare in reach and shows the example in the 640 × 460 window", async () => {
  const quiz = await openQuiz();
  const calls = oreCalls(quiz);
  try {
    await quiz.setViewportSize({ width: 640, height: 460 });
    await withReviewExercise(quiz, exercise => { exercise.kind = "card"; });
    await emit(quiz, "quiz-open");
    // F-new-quick-blank-return. Return reveals a blank Fact and checks a typed one.
    const field = quiz.getByRole("textbox", { name: "Your answer" });
    const returnHint = quiz.locator(".review-keys span:visible").filter({ has: quiz.getByText("↵", { exact: true }) });
    await field.waitFor();
    await loaded(quiz);
    if (!(await returnHint.innerText()).includes("No idea")) throw new Error(`Blank Fact advertises ${await returnHint.innerText()}`);
    await field.fill("From memory");
    if (!(await returnHint.innerText()).includes("Check")) throw new Error(`Typed Fact advertises ${await returnHint.innerText()}`);
    const press = (key: string) => quiz.keyboard.press(key);
    const focus = (name: string) => until(`focus on ${name}`, () => quiz.evaluate(n => document.activeElement?.getAttribute("aria-label") === n, name));
    await press("Tab");
    await press("ArrowRight");
    await focus("Draw");
    await press("Space");
    await focus("Draw your answer");
    // F-new-quick-drawing-keys. The board keeps Enter, Escape, Hint and Later local.
    const unavailable = async () => (await quiz.locator(".review-keys span:visible").allInnerTexts())
      .filter(row => /\b(?:Hint|Later|Leave|No idea|Show answer|In my head)\b|^↵\s+Check\b/.test(row));
    const blocked = await unavailable();
    await press("Enter");
    await press("ArrowRight");
    await press("Enter");
    const compare = quiz.getByRole("button", { name: "Compare", exact: true });
    await compare.waitFor();
    const inView = (el: Element) => {
      const b = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(14, b.height / 2)));
    };
    const visible = await compare.evaluate(inView);
    blocked.push(...await unavailable());
    if (blocked.length) throw new Error(`The focused drawing advertises blocked keys: ${blocked.join(", ")}`);
    await press("Meta+Enter");
    await press("Enter");
    await quiz.getByRole("img", { name: /^Your drawing/ }).waitFor();
    const example = quiz.locator(".review-answer");
    await example.waitFor();
    await loaded(quiz);
    const shown = await example.evaluate(inView);
    if (!visible || !shown) throw new Error(`Visible without a scroll: Compare ${visible}, example ${shown}`);
    if (calls.calls.some(a => a[0] === "review" || a[0] === "grade")) throw new Error("Enter rated or graded a drawing");
  } finally {
    await calls.undoAll();
    await quiz.close();
  }
});

// F-new-quick-drawing-away. A system shortcut can unmount the board without
// first moving focus in the page. Never press Enter or click to commit these edits.
journey("quick quiz: putting it away finishes a valid diagram label and keyboard stroke", async () => {
  const quiz = await openQuiz();
  try {
    await quiz.setViewportSize({ width: 640, height: 460 });
    const board = quiz.getByRole("application", { name: "Draw your answer" });
    const reopen = async (event: string) => {
      await emit(quiz, event);
      await quiz.locator(".review").waitFor({ state: "detached" });
      await emit(quiz, "quiz-open");
      await board.waitFor();
    };
    await emit(quiz, "quiz-open");
    const text = quiz.getByRole("textbox", { name: "Your answer" });
    await text.fill("From memory");
    // F-new-quick-drawing-twice. The first click moves Draw and exposes the board underneath.
    await quiz.getByRole("radio", { name: "Draw", exact: true }).dblclick({ delay: 26 });
    await until("the board has focus", () => board.evaluate(el => el === document.activeElement));
    if (await board.locator("path").count()) throw new Error("Double-clicking Draw left an accidental mark");
    await quiz.getByRole("button", { name: "Label", exact: true }).click();
    await board.press("Enter");
    await quiz.getByRole("textbox", { name: "Diagram label" }).fill("A decision");
    await reopen("quiz-away");
    const label = await board.locator("text").allTextContents();
    await board.press("Space");
    await board.press("ArrowRight");
    await reopen("tauri://blur");
    const strokes = await board.locator("path").count();
    if (label.join("") !== "A decision" || strokes !== 1 || await board.locator("text").count() !== 1)
      throw new Error(`The shortcut kept labels [${label}] and window blur kept ${strokes} strokes`);
    await board.press("Escape");
    const review = quiz.getByRole("dialog", { name: "Review" });
    if (!await review.evaluate(el => el === document.activeElement)) throw new Error("Escape did not return focus to Review");
    await quiz.getByRole("radio", { name: "Text", exact: true }).click();
    if ((await text.inputValue()) !== "From memory") throw new Error("The drawing replaced the text");
  } finally {
    await quiz.close();
  }
});

journey("quick quiz: put away and shown again in one go, it shows afresh with its own session; Esc closes quietly", async (page) => {
  const quiz = await openQuiz();
  const calls = oreCalls(quiz);
  try {
    await emit(quiz, "quiz-open");
    await quiz.locator(".review-q").waitFor();
    // The shortcut twice at once: put away and shown again in one task.
    await quiz.evaluate(() => {
      const w = window as unknown as { __emit: (e: string) => void };
      w.__emit("quiz-away");
      w.__emit("quiz-open");
    });
    await quiz.locator(".review-q").waitFor();
    await reveal(quiz);
    await quiz.getByRole("button", { name: "Again", exact: true }).click();
    await until("the miss is logged", async () => calls.rated.length === 1);
    await quiz.keyboard.press("Escape");
    await quiz.locator(".review").waitFor({ state: "detached" });
    await quiz.waitForTimeout(400);
    // What shows: a quiet step's words for VoiceOver (.sr-only) are not on screen.
    const shown = await quiz.locator(".quick").evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(".sr-only").forEach((s) => s.remove());
      return copy.textContent ?? "";
    });
    if (shown.trim()) throw new Error(`Esc left: ${shown}`);
  } finally {
    await calls.undoAll();
    await quiz.close();
  }
  await page.getByRole("button", { name: "Start review" }).waitFor();
});

journey("quick quiz: clicking the recorder takes keyboard focus in WebKit (F147)", async (page) => {
  await page.keyboard.press("Meta+,");
  const panel = page.getByRole("dialog", { name: "Settings" });
  await panel.getByRole("tab", { name: "Review", exact: true }).click();
  const recorder = panel.getByRole("button", { name: /Quick quiz shortcut:|Record quick quiz shortcut/ });
  await recorder.click();
  await until("the recorder takes focus", () => recorder.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Control+Alt+w");
  await until("the typed shortcut is displayed", async () => (await recorder.innerText()) === "⌃⌥W");
  await recorder.click();
  await page.keyboard.press("Escape");
  if ((await recorder.innerText()) !== "⌃⌥W" || !(await panel.count())) throw new Error("Esc should cancel recording and keep Settings open");
  await panel.getByRole("button", { name: "Close settings" }).click();
  await page.keyboard.press("Meta+,");
  await until("the shortcut survives reopening", async () => (await recorder.innerText()) === "⌃⌥W");
}, "webkit");
