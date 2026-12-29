// Review's exercise once answered: its passage, editing it, key points, retiring, failures to load, and the try check-in.
import { type Page } from "playwright";
import type { ReviewOpening } from "../../src/ore";
import { ownClock, answered, duringReply, settled, typeFact, awayAndBack, hold, isHeld, journey, loaded, openSource, ore, oreCalls, passageIn, release, reveal, startReview, TESTING, type TryRec, unhold, until } from "../harness";

for (const ratedBefore of [false, true]) journey(`review: a Tutor card with no passage still offers Open in source after the answer, and it opens that source; ${ratedBefore ? "earned end screen" : "no ratings"} (F107)`, async (page) => {
  const log = oreCalls(page);
  // The full list identifies the exercise. The queue sent to Review omits questions (F1844).
  const due = await ore("due") as { id: string; kind: string; question: string }[];
  const question = "Which word links the Story Spine's middle beats?";
  const tutor = due.find(x => x.question === question);
  if (!tutor) throw new Error("the seeded Tutor exercise is missing");
  const donor = due.find(x => x.kind === "card" && !x.question.includes("Story Spine"));
  if (ratedBefore && !donor) throw new Error("needs a due Fact exercise before the Tutor exercise");
  // Force both exits on every run, independent of earlier journeys' ratings and queue order.
  await page.route(/\/ore$/, async route => {
    const args = (route.request().postDataJSON() as { args?: string[] }).args ?? [];
    if (args[0] !== "due" || !args.includes("--skill=storytelling-writing")) return route.fallback();
    const response = await route.fetch();
    const reply = await response.json();
    const items: { id: string }[] = args.includes("--with-today") ? reply.queue : reply;
    const target = items.find(x => x.id === tutor.id);
    if (!target) throw new Error("the Tutor exercise is missing from the Storytelling queue");
    const queue = ratedBefore ? [donor, target] : [target];
    await route.fulfill({ response, json: args.includes("--with-today") ? { ...reply, queue } : queue });
  });
  try {
    // The seed's Storytelling card: the tutor kept it, so it has its source but no passage in it.
    await startReview(page, /Storytelling/);
    const q = page.locator(".review-q");
    // Reach the target through the same rating path that made the original journey depend on queue order.
    let rated = 0;
    for (let n = 0; (await q.innerText()) !== question; n++) {
      if (n === 8) throw new Error(`the card is ${await q.innerText()}`);
      await reveal(page);
      await page.waitForTimeout(350);
      await page.getByRole("button", { name: "Good" }).click();
      rated++;
      await until("the next card", async () => (await q.innerText()) !== "" && (await page.locator(".review-rate").count()) === 0);
    }
    if (rated !== Number(ratedBefore)) throw new Error(`expected ${Number(ratedBefore)} earlier ratings, got ${rated}`);
    await reveal(page);
    await page.getByRole("button", { name: /Open in source/ }).click();
    await page.locator(".doc-head").filter({ hasText: "The Story Spine" }).waitFor();
    await page.keyboard.press("Escape");
    await until("back on the card", async () => (await q.isVisible()) && (await q.innerText()) === question);
    await page.keyboard.press("Escape");
    if (rated) {
      // These ratings earn the ordinary end screen; its Done leaves Review. No ratings closes directly.
      await page.locator(".review-end").waitFor();
      await page.locator(".review-end").getByRole("button", { name: "Done", exact: true }).click();
    }
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.unroute(/\/ore$/);
    await log.undoAll();
  }
});

journey("review: editing an Explain card corrects a key point too; it's there when the editor opens again, and ⌘Z puts it back", async (page) => {
  await startReview(page, /Teaching/);
  const was = "Names fluency or familiarity";
  const now = "Names fluency (it reads easily)";
  const id = ((await ore("due")) as { id: string; question: string }[]).find((e) => e.question.startsWith("Explain why rereading"))!.id;
  const rubric = async () => ((await ore("card", "show", id)) as { rubric: string[] }).rubric;
  await reveal(page);
  const points = page.locator(".quiz-points");
  await points.getByText(was).waitFor();
  await page.getByRole("button", { name: "Edit exercise" }).click();
  const field = page.getByRole("textbox", { name: "Key points" });
  await until("the editor lists the key points, one a line", async () => (await field.inputValue()).split("\n")[0] === was);
  await field.fill((await field.inputValue()).replace(was, now));
  await page.getByRole("button", { name: "Save" }).click();
  await points.getByText(now).waitFor();
  if ((await rubric())[0] !== now) throw new Error(`saved ${await rubric()}`);
  await page.getByRole("button", { name: "Edit exercise" }).click();
  await until("opened again, the editor has the new point", async () => (await field.inputValue()).split("\n")[0] === now);
  await page.keyboard.press("Escape");
  await page.locator(".review").focus();
  await page.keyboard.press("Meta+z");
  await points.getByText(was).waitFor();
  await until("⌘Z saved the old point back", async () => (await rubric())[0] === was);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: saving an edit to the question keeps an answer changed outside meanwhile (F174)", async (page) => {
  await startReview(page, /Teaching/);
  const entry = ((await ore("due")) as { id: string; question: string }[]).find((e) => e.question.startsWith("Explain why rereading"))!;
  const show = async () => (await ore("card", "show", entry.id)) as { question: string; answer: string };
  const original = await show();
  await reveal(page);
  await page.getByRole("button", { name: "Edit exercise" }).click();
  const field = page.locator(".review textarea").first();
  await until("the editor has the question", async () => (await field.inputValue()) === original.question);
  await field.fill(`${original.question} (edited)`);
  // The /ore skill (or the phone) rewrites the answer while the editor is open.
  await ore("card", "set", entry.id, "--answer", "An answer written outside");
  try {
    await page.getByRole("button", { name: "Save" }).click();
    await until("the question saved", async () => (await show()).question === `${original.question} (edited)`);
    const now = await show();
    if (now.answer !== "An answer written outside") throw new Error(`the outside answer was written over: ${now.answer}`);
  } finally {
    await ore("card", "set", entry.id, "--question", original.question, "--answer", original.answer);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  }
});

journey("review: back from time away, the exercise on screen shows a question changed outside (F173)", async (page) => {
  await startReview(page, /Teaching/);
  const q = page.locator(".review-q");
  const shown = await q.innerText();
  const entry = ((await ore("due", "--all")) as { id: string; question: string }[]).find((e) => shown.includes(e.question.slice(0, 30)))!;
  const original = ((await ore("card", "show", entry.id)) as { question: string }).question;
  try {
    await ore("card", "set", entry.id, "--question", `${original} (rewritten outside)`);
    await awayAndBack(page);
    await until("the new question shows", async () => (await q.innerText()).includes("(rewritten outside)"));
  } finally {
    await ore("card", "set", entry.id, "--question", original);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  }
});

journey("review: an exercise he has answered that was rated elsewhere says so, and Move on leaves it without a second rating (real-use round 19)", async (page) => {
  // Two Mac windows: answered in one, rated in the other. The first still took a rating, unsaid: two reviews on the record.
  await startReview(page, /Teaching/);
  const q = page.locator(".review-q");
  const shown = await q.innerText();
  const entry = ((await ore("due", "--all")) as { id: string; question: string }[]).find((e) => shown.includes(e.question.slice(0, 30)))!;
  await reveal(page);
  const outside = (await ore("review", entry.id, "--rating=3", "--confidence=3")) as { card: string; ts: string };
  try {
    await awayAndBack(page);
    const said = page.locator(".review-elsewhere");
    await said.getByText("Already reviewed elsewhere.").waitFor();
    if ((await q.innerText()) !== shown) throw new Error("the exercise he had answered was taken away");
    const before = ((await ore("card", "show", entry.id)) as { history: { reviews: unknown[] } }).history.reviews.length;
    await said.getByRole("button", { name: "Move on" }).click();
    await until("the next exercise, or the end", async () => !(await q.count()) || (await q.innerText()) !== shown);
    const after = ((await ore("card", "show", entry.id)) as { history: { reviews: unknown[] } }).history.reviews.length;
    if (before !== after) throw new Error(`Move on recorded a review: ${before} then ${after}`);
  } finally {
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    await ore("review", outside.card, `--undo=${outside.ts}`);
  }
});

journey("review: retiring a card keeps ⌘Z for the ratings before it, and so does a retire that fails", async (page) => {
  await startReview(page, null);
  const q = page.locator(".review-q");
  const good = page.getByRole("button", { name: "Good", exact: true });
  const rated: string[] = [];
  for (let n = 0; n < 2; n++) {
    rated.push(await q.innerText());
    await reveal(page);
    await good.click();
    await until("the next card", async () => (await q.innerText()) !== rated[n]);
  }
  const third = await q.innerText();
  await reveal(page);
  const retire = page.getByRole("button", { name: /^(Retire|Delete) exercise$/ });
  // The write fails: the card stays, and so does Undo for the two ratings.
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"retire"')) return route.fallback();
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify("Couldn’t write the card.") });
  });
  await retire.click();
  await page.locator(".toast", { hasText: "Couldn’t write the card." }).waitFor();
  await page.unroute(/\/ore$/);
  if (!(await page.getByRole("button", { name: "Undo last rating" }).isVisible())) throw new Error("a failed retire dropped Undo for the ratings before it");
  await retire.click();
  await until("the retired card goes", async () => !(await q.isVisible()) || (await q.innerText()) !== third);
  await page.locator(".review").focus();
  const restored = page.waitForResponse((r) => (r.request().postData() ?? "").includes('"restore"'));
  await page.keyboard.press("Meta+z");
  await restored;
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes back the second rating", async () => (await q.isVisible()) && (await q.innerText()) === rated[1]);
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes back the first rating", async () => (await q.isVisible()) && (await q.innerText()) === rated[0]);
  if (await page.getByRole("button", { name: "Undo last rating" }).isVisible()) throw new Error("a rating is left to undo");
  // The retire was taken back too: the card is in review again.
  if (!((await ore("due")) as { question: string }[]).some((e) => e.question === third)) throw new Error("the retired card didn't come back");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F2059
journey("review: a slow check-in can be skipped or closed before its answer returns", async (page) => {
  await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
  await page.clock.setFixedTime(new Date(Date.now() + 26 * 3600e3));
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  const home = page.getByRole("button", { name: "Start review" });
  const picker = page.getByRole("dialog", { name: "What to review" });
  const waiting = page.getByRole("dialog", { name: "Review", exact: true });
  const { calls } = oreCalls(page);
  for (const close of [true, false]) {
    await settled(page);
    calls.length = 0;
    // The picker asks for the plans as it opens; a pick he changes is asked for again on Start.
    await duringReply(page, "tries", async () => {
      await home.click();
      await picker.getByRole("checkbox").first().waitFor();
      for (const row of await picker.getByRole("checkbox").all()) {
        const want = close || /Teaching|Storytelling/.test(await row.innerText());
        if ((await row.getAttribute("aria-checked") === "true") !== want) await row.click();
      }
      await page.keyboard.press("Enter");
    }, async () => {
      await waiting.getByRole("status").filter({ hasText: "Checking your plans…" }).waitFor({ timeout: 3000 });
      if (!await waiting.evaluate(el => el.contains(document.activeElement))) throw new Error("focus stayed behind Review");
      if (close) {
        // F2072. WebKit reaches buttons with ⌥Tab.
        const webkit = page.context().browser()?.browserType().name() === "webkit";
        await page.keyboard.press(webkit ? "Alt+Tab" : "Tab");
        const hint = page.getByRole("tooltip").filter({ hasText: "Leave review" });
        await hint.waitFor({ timeout: 3000 });
        // F2073
        if (!(await hint.textContent())?.includes("Esc")) throw new Error("Leave review was missing its Escape shortcut");
        await page.keyboard.press("Escape");
        await page.locator(".review").waitFor({ state: "detached", timeout: 3000 });
        await until("focus returns to Start review", () => home.evaluate(el => el === document.activeElement));
      } else {
        await waiting.getByRole("button", { name: "Skip check-in" }).click();
        await page.locator(".review-q").waitFor();
      }
    });
    await settled(page);
    if (await page.evaluate(() => localStorage.getItem("ore.try-checkin"))) throw new Error("a late check-in counted as asked");
    const reads = calls.filter(a => a[0] === "tries").map(a => a.filter(x => x.startsWith("--skill=")).length);
    if (!close && reads.join() !== "0,2") throw new Error(`read the plans for picks of ${reads.join()} skills, not once as the picker opened and once for the pick he started with`);
    if (close) {
      if (await page.locator(".review").count() || calls.some(a => a[0] === "session")) throw new Error("a cancelled session started");
    } else {
      if (!await page.locator(".review-q").isVisible()) throw new Error("a late check-in took over the exercise");
      await page.keyboard.press("Escape");
    }
  }
  // F2060. Start fresh so a previous exercise session's
  // exit callback cannot accidentally close the new check-in.
  await page.locator(".review").waitFor({ state: "detached" });
  await page.reload();
  await settled(page);
  await duringReply(page, "tries", async () => {
    await home.click();
    await picker.getByRole("checkbox").first().waitFor();
    await page.keyboard.press("Enter");
  }, async () => {
    await page.keyboard.press("Meta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.waitFor();
    await until("the palette owns the keyboard", () => palette.locator("input").evaluate(el => el === document.activeElement));
    await page.keyboard.type("Go to Feed");
    await page.keyboard.press("Enter");
    await page.locator(".home-goal").waitFor({ state: "detached" });
    await page.locator(".review").waitFor({ state: "detached", timeout: 3000 });
  });
  await settled(page);
  if (await page.locator(".review").count()) throw new Error("a late check-in took over Feed");
});

journey("review: a day after he last touched what he is trying, a session starts by asking if he did it; Not yet goes on, it asks once a day, and what he writes is a use (D324)", async (page) => {
  // His own try, the one left alone longest: every other one in the works is touched now.
  const mine = (await ore("try", "--skill", "habits", "--plan", "Shoes by the door", "--when", "I lock up at night")) as { id: string };
  try {
    await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
    await Bun.sleep(1100);
    for (const t of (await ore("tries", "--now")) as { id: string }[]) if (t.id !== mine.id) await ore("try", t.id, "--pick");
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await startReview(page, null);
    if (await page.locator(".checkin").count()) throw new Error("asked on the day he made the try");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    await ownClock(page, new Date(Date.now() + 26 * 3600e3));
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await startReview(page, null, false, "check-in");
    const ask = page.locator(".checkin");
    await ask.filter({ hasText: "Shoes by the door" }).waitFor();
    await ask.getByText("I lock up at night").waitFor();
    // F2073. Now Escape means Not yet.
    const leave = page.getByRole("button", { name: "Leave review" });
    await leave.hover();
    const hint = page.getByRole("tooltip").filter({ hasText: "Leave review" });
    await hint.waitFor();
    if ((await hint.textContent())?.includes("Esc")) throw new Error("Leave review still claimed Escape on the question");
    // F2071. The loaded question took focus from
    // the waiting dialog, which must still remember the way back to Home.
    await leave.click();
    await page.locator(".review").waitFor({ state: "detached" });
    const home = page.getByRole("button", { name: "Start review" });
    await until("leaving the check-in question returns focus to Home", () => home.evaluate(el => el === document.activeElement));
    await page.evaluate(() => (localStorage.removeItem("ore.try-checkin"), localStorage.removeItem("ore.try-asked"))); // a new day
    await startReview(page, null, false, "check-in");
    await page.keyboard.press("Escape"); // Not yet
    await ask.waitFor({ state: "detached" });
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    // Asked once today.
    await startReview(page, null);
    if (await page.locator(".checkin").count()) throw new Error("asked a second time the same day");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    // A new day: he writes how it went, and it is a use of that try.
    await page.evaluate(() => (localStorage.removeItem("ore.try-checkin"), localStorage.removeItem("ore.try-asked"))); // a new day
    await startReview(page, null, false, "check-in");
    await ask.getByRole("button", { name: "Yes, I used it" }).click();
    // One press is the whole answer: the use is saved, with its gem, and the two questions after it are his to leave.
    await page.locator(".try-moment").filter({ hasText: "Your first real use of this" }).waitFor();
    const uses = async () => ((await ore("tries", "--skill", "habits")) as TryRec[]).find(t => t.id === mine.id)?.uses ?? [];
    await until("the use is kept on the try", async () => (await uses()).length === 1);
    // ⌘Z takes the use back, and its two questions with it: their words would have gone on an older use.
    await ask.getByLabel("What happened").waitFor();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await ask.getByRole("button", { name: "Yes, I used it" }).waitFor();
    if (await ask.getByLabel("What happened").count()) throw new Error("How did it go? outlived the use it was about");
    await until("the use is taken back", async () => (await uses()).length === 0);
    await ask.getByRole("button", { name: "Yes, I used it" }).click();
    await until("he used it after all", async () => (await uses()).length === 1);
    await ask.getByLabel("What happened").fill("The shoes got me out");
    await ask.getByRole("button", { name: "Save" }).click();
    await until("his words go on that same use", async () => { const u = await uses(); return u.length === 1 && (u[0] as { reflection?: string }).reflection === "The shoes got me out"; });
    // Undone and redone, both steps: the words come back on the use, though it was saved anew.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await page.keyboard.press("Meta+z");
    await until("both steps are taken back", async () => (await uses()).length === 0);
    await page.keyboard.press("Shift+Meta+z");
    await page.keyboard.press("Shift+Meta+z");
    await until("both steps are back", async () => { const u = await uses(); return u.length === 1 && (u[0] as { reflection?: string }).reflection === "The shoes got me out"; });
    await until("they no longer wait as a draft, to be saved twice", () => page.evaluate(() => !JSON.stringify({ ...localStorage }).includes("The shoes got me out")));
    await ask.getByRole("button", { name: "Start review" }).click();
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("annotate", mine.id, "--status", "deleted");
  }
});

journey("review: ⌘Z while the check-in's use is being saved takes back that use (code review of the Codex UX sweep)", async (page) => {
  const mine = (await ore("try", "--skill", "habits", "--plan", "Stretch at the kettle", "--when", "the kettle boils")) as { id: string };
  try {
    await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
    for (const t of (await ore("tries", "--now")) as { id: string }[]) if (t.id !== mine.id) await ore("try", t.id, "--pick");
    await ownClock(page, new Date(Date.now() + 26 * 3600e3));
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await startReview(page, null, false, "check-in");
    await page.locator(".checkin").filter({ hasText: "Stretch at the kettle" }).waitFor();
    await hold(page, "tried");
    await page.getByRole("button", { name: "Yes, I used it" }).click();
    await until("the use's write is out", () => isHeld(page, "tried"));
    await page.keyboard.press("Meta+z");
    const landed = answered(page, "tried");
    await release(page, "tried");
    await landed;
    await Bun.sleep(300); // an Undo that waited for it runs now
    await until("⌘Z took back the use", async () => !((await ore("tries", "--skill", "habits")) as TryRec[]).find((t) => t.id === mine.id)?.uses?.length);
    await page.keyboard.press("Escape");
  } finally {
    await ore("annotate", mine.id, "--status", "deleted");
  }
});

journey("review: the end asks for the plan he is on from memory, Enter shows the real one and then leaves, and the next end doesn't ask for it again", async (page) => {
  const calls = oreCalls(page);
  const toEnd = async () => {
    await startReview(page, null);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.locator(".review-end").waitFor();
  };
  const mine = (await ore("try", "--skill", "habits", "--plan", "Shoes by the door", "--when", "I lock up at night")) as { id: string };
  try {
    // His is the only one left to say: the others were asked for lately.
    const others = ((await ore("tries")) as { id: string }[]).filter((t) => t.id !== mine.id).map((t) => [t.id, { v: true, at: Date.now() }]);
    await page.evaluate((rows) => localStorage.setItem("ore.try-plan-asked", JSON.stringify(rows)), others);
    await ore("try", mine.id, "--pick");
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await toEnd();
    const plan = page.locator(".end-plan");
    await plan.filter({ hasText: "What’s your plan for Habits?" }).waitFor();
    if ((await plan.innerText()).includes("Shoes by the door")) throw new Error("the plan he should say from memory is on screen");
    await until("the field has the keys", () => plan.locator("textarea").evaluate((el) => el === document.activeElement));
    await page.keyboard.type("Put my shoes out at night");
    await page.keyboard.press("Enter");
    await plan.filter({ hasText: "I lock up at night" }).filter({ hasText: "Shoes by the door" }).filter({ hasText: "Put my shoes out at night" }).waitFor();
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
    await toEnd();
    if (await plan.count()) throw new Error("the plan was asked for twice in a day");
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await ore("annotate", mine.id, "--status", "deleted");
  }
  await calls.undoAll(); // the rating, for the journeys after this one
});

// F1858
journey("review: a first day with no exercises yet says how to get one, not that he is caught up (Codex sweep 4)", async (page) => {
  await page.reload();
  await page.locator(".home-goal h1").waitFor();
  await page.evaluate(() => {
    const w = window as unknown as { __ORE_EDIT: Record<string, (j: unknown) => unknown> };
    // Preserve the real opening response, including the minimum progress fields Review reads.
    w.__ORE_EDIT = { due: (opening) => {
      const { today } = opening as { today: object };
      return { queue: [], today: { ...today, due: 0, new_waiting: 0, exercises: 0 } };
    } };
  });
  await page.keyboard.press("Meta+KeyR");
  const pick = page.getByRole("dialog", { name: "What to review" });
  if (await pick.waitFor({ timeout: 3000 }).then(() => true, () => false)) await pick.getByRole("button", { name: "Start review" }).click();
  await page.locator(".toast").filter({ hasText: "No exercises yet" }).waitFor();
  await page.evaluate(() => {
    (window as unknown as { __ORE_EDIT: Record<string, unknown> }).__ORE_EDIT = {};
  });
});

journey("how sure: one Tab stop in Review and the finish quiz, ← → move between the three, Space picks", async (page) => {
  const focused = () => page.evaluate(() => ({ role: document.activeElement?.getAttribute("role"), name: (document.activeElement as HTMLElement | null)?.innerText.trim() }));
  const walk = async (field: ReturnType<Page["getByRole"]>) => {
    // The library is shared: the finish quiz journey before this one saved Think so on this question,
    // and the quiz opens with it picked. Start from Guess, so Tab lands on a known one.
    await page.getByRole("radio", { name: "Guess" }).click();
    await until("Guess is picked first", async () => (await page.getByRole("radio", { name: "Guess" }).getAttribute("aria-checked")) === "true");
    await field.fill("an answer");
    await field.focus();
    await page.keyboard.press("Tab");
    // Checked before → so the wait below sees focus move, not the Tab's own landing on Think so
    // (which passed only when it looked before Radix moved it on).
    const first = await focused();
    if (first.role !== "radio" || first.name !== "Guess") throw new Error(`Tab from the answer went to ${JSON.stringify(first)}`);
    // Radix moves focus a tick after the key.
    await page.keyboard.press("ArrowRight");
    await until("→ moves to Think so", async () => (await focused()).name === "Think so", 2000);
    await page.keyboard.press("ArrowRight");
    await until("→ moves to Sure", async () => (await focused()).name === "Sure", 2000);
    await page.keyboard.press("Space");
    await until("Sure is picked", async () => (await page.getByRole("radio", { name: "Sure" }).getAttribute("aria-checked")) === "true");
    await page.keyboard.press("Tab");
    if ((await focused()).role === "radio") throw new Error("Tab stopped on another of the three");
    // Back into the row, focus lands on the one he picked, by key or by click.
    await page.keyboard.press("Shift+Tab");
    await until("⇧Tab lands on Sure", async () => (await focused()).name === "Sure", 2000);
    await page.getByRole("radio", { name: "Guess" }).click();
    await until("Guess is picked", async () => (await page.getByRole("radio", { name: "Guess" }).getAttribute("aria-checked")) === "true");
    await field.focus();
    await page.keyboard.press("Tab");
    await until("Tab lands on Guess", async () => (await focused()).name === "Guess", 2000);
    await page.getByRole("radio", { name: "Think so" }).click();
    await field.focus();
    await page.keyboard.press("Tab");
    await until("Tab lands on Think so, the one picked", async () => (await focused()).name === "Think so", 2000);
    // A click on the one picked clears it; Tab back in still lands on one of the three, so ← → work.
    await page.getByRole("radio", { name: "Think so" }).click();
    await until("Think so is cleared", async () => (await page.getByRole("radio", { name: "Think so" }).getAttribute("aria-checked")) === "false");
    await field.focus();
    await page.keyboard.press("Tab");
    await until("Tab after clearing lands on one of the three", async () => (await focused()).role === "radio", 2000);
  };
  await startReview(page, /Teaching/);
  await walk(page.getByRole("textbox", { name: "Your answer" }));
  await page.getByRole("textbox", { name: "Your answer" }).fill("");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await openSource(page, TESTING);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Skip to questions" }).click();
  await walk(page.getByLabel("Your answer"));
  await page.getByRole("button", { name: "Close quiz" }).click();
});

journey("review that can't start because ore failed offers Try again, focused, which starts it", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { due: "The `ore` command isn’t answering." }));
  await page.getByRole("button", { name: "Start review" }).click();
  await page.getByRole("dialog", { name: "What to review" }).waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".review .err").filter({ hasText: "isn’t answering" }).waitFor();
  const retry = page.locator(".review").getByRole("button", { name: "Try again" });
  await until("Try again is focused", () => retry.evaluate((el) => el === document.activeElement));
  // Only `due` failed: the session that started stays the one, with no second one left open.
  const starts: string[] = [];
  page.on("request", (r) => r.method() === "POST" && (r.postData() ?? "").includes('"args":["session","start"]') && starts.push(r.url()));
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  await page.keyboard.press("Enter");
  await page.locator(".review-q").waitFor();
  if (starts.length) throw new Error(`Try again started ${starts.length} more session(s)`);
  await page.keyboard.press("Escape");
});

journey("review: a card that fails to load offers Try again, focused, which loads it without losing the rating before it; Undo clears the error", async (page) => {
  const q = page.locator(".review-q");
  const session = page.locator(".review");
  // F2083. The first exercise may come with the queue.
  // Fail every read of the next one, including the one made while he answers.
  let firstId: string | undefined;
  const failNext = async () => {
    await page.route(/\/ore$/, async (route) => {
      const { args } = JSON.parse(route.request().postData() ?? "{}") as { args?: string[] };
      if (args?.[0] === "due" && args.includes("--with-today")) {
        const response = await route.fetch();
        const { queue } = await response.json() as ReviewOpening;
        firstId = queue[0]!.id;
        return route.fulfill({ response });
      }
      if (args?.[0] !== "card" || args[1] !== "show" || !args.includes("--review") || firstId === args[2]) return route.fallback();
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify("Couldn’t read the card.") });
    });
  };
  const error = page.getByText("Couldn’t read the card.");
  const retry = page.getByRole("button", { name: "Try again" });
  // Enter on Undo takes the rating back (it is Undo's Enter, not Try again's): its card loads, and the
  // error goes with the card it was about.
  await failNext();
  await startReview(page, null);
  if (!firstId || await page.locator(".review-card").getAttribute("data-id") !== firstId) throw new Error("expected to start on the queue's first exercise");
  const first = await q.innerText();
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await error.waitFor();
  await page.unroute(/\/ore$/);
  // The first card loads again on Undo; the next one, loaded ahead, fails again.
  await failNext();
  await page.getByRole("button", { name: "Undo last rating" }).focus();
  await page.keyboard.press("Enter");
  await until("Undo puts the first card back", async () => (await q.isVisible()) && (await q.innerText()) === first);
  if (await error.count()) throw new Error("the load error stayed on the card Undo brought back");
  // Try again takes the focus, and Enter loads the card.
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await error.waitFor();
  await page.unroute(/\/ore$/);
  await until("Try again has the focus", () => retry.evaluate((b) => b === document.activeElement));
  await page.keyboard.press("Enter");
  await until("the next card shows", async () => (await q.isVisible()) && (await q.innerText()) !== first);
  if ((await session.getAttribute("data-done")) !== "1") throw new Error("the rating before it was lost");
  // Undo still takes that rating back (and leaves the card due for the journeys after this one).
  await page.getByRole("button", { name: "Undo last rating" }).click();
  await until("Undo puts the first card back", async () => (await q.isVisible()) && (await q.innerText()) === first);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: once an Explain exercise is checked, the bottom bar is the four ratings; the suggested one (Hard) and Retire name their keys on hover", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"grade",')) return route.fallback();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ rating: 2, gaps: [], feedback: "", covered: [true, false] }) });
  });
  try {
    await startReview(page, /Teaching/);
    await page.getByRole("textbox", { name: "Your answer" }).fill("Fluency feels like knowing");
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    const suggested = page.locator(".review-rate .suggested");
    await suggested.waitFor();
    const name = (await suggested.innerText()).trim();
    if (name !== "Hard") throw new Error(`the suggested button reads ${name}, not Hard`);
    // The ratings took the key bar's place (F865), so each key is said where its button is, on hover.
    if (await page.locator(".review-keys").count()) throw new Error("the key bar is still there beside the ratings");
    if (!(await suggested.evaluate((b) => !!b.closest(".review-bar")))) throw new Error("the ratings are not the bottom bar");
    const tip = page.getByRole("tooltip");
    await suggested.hover();
    await until("Hard's hint names ↵", async () => /↵/.test((await tip.allInnerTexts()).join(" "))).catch(async () => {
      throw new Error(`Hard's hint reads: ${(await tip.allInnerTexts()).join(" | ") || "nothing"}`);
    });
    // F134: Retire is a tool under the answer like Ask, Edit and Later, and names its key too.
    // In steps, as a hand moves: a hint lets its neighbour open on the second move, not a jump's one. Many small
    // steps, so the pointer crosses Edit and Later on its way: Later's wide hint must not stay over Retire (F2204).
    const retire = (await page.getByRole("button", { name: "Retire exercise" }).boundingBox())!;
    await page.mouse.move(retire.x + retire.width / 2, retire.y + retire.height / 2, { steps: 40 });
    await until("Retire's hint names ⇧⌘⌫", async () => /⇧⌘⌫/.test((await tip.allInnerTexts()).join(" "))).catch(async () => {
      throw new Error(`Retire's hint reads: ${(await tip.allInnerTexts()).join(" | ") || "nothing"}`);
    });
  } finally {
    await page.unroute(/\/ore$/);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("review: changing an Explain card's key points after it was checked keeps the marks of points left as they were, but suggests nothing until he marks; an undo refreshes an untouched open editor only", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"grade",')) return route.fallback();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ rating: 3, gaps: [], feedback: "", covered: [true, true] }) });
  });
  await startReview(page, /Teaching/);
  await page.getByRole("textbox", { name: "Your answer" }).fill("Fluency feels like knowing, so you overrate yourself");
  await page.getByRole("radio", { name: "Think so" }).click();
  await hold(page, "show");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const points = page.locator(".quiz-points");
  const suggested = page.locator(".review-rate .suggested");
  await until("the AI marked both points", async () => (await points.locator("li.got").count()) === 2);
  await suggested.waitFor();
  // The passage it came from lands above Edit exercise and pushed it down: pressed as that happened, the click was
  // lost. The button is there to press only once it stays put (F2404).
  const pencil = page.locator(".review-tools button[aria-label='Edit exercise']");
  await until("its source is asked for", () => isHeld(page, "show"));
  const early = (await pencil.isVisible()) ? (await pencil.boundingBox())!.y : null;
  await unhold(page, "show");
  await loaded(page);
  const y = (await pencil.boundingBox())!.y;
  if (early !== null && early !== y) throw new Error(`Edit exercise moved ${y - early} px when the passage landed`);
  await pencil.click();
  const field = page.getByRole("textbox", { name: "Key points" });
  const was = await field.inputValue();
  const [kept, changed] = was.split("\n") as [string, string];
  const save = async (text: string, shows: string) => {
    if (!(await field.isVisible())) await page.getByRole("button", { name: "Edit exercise" }).click();
    await field.fill(text);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await points.locator("li").first().filter({ hasText: shows }).waitFor();
  };
  // Only reordered: both marks stay, but they were the AI's, so nothing is suggested until he marks.
  await save(`${changed}\n${kept}`, changed);
  await page.unroute(/\/ore$/);
  await page.locator(".review-grade-failed", { hasText: "The key points changed." }).waitFor();
  if ((await points.locator("li.got").count()) !== 2) throw new Error("a reorder lost a mark");
  if (await suggested.count()) throw new Error("the AI's marks still suggest a rating after the points changed");
  // A changed point loses its mark; one left as it was keeps it.
  await save(`Says when rereading does help\n${kept}`, "Says when rereading does help");
  const got = await points.locator("li.got").allInnerTexts();
  if (got.length !== 1 || got[0] !== kept) throw new Error(`marked got: ${got.join(" | ")}`);
  if (await points.locator("li.missed").count()) throw new Error("a changed point kept a mark");
  if (await suggested.count()) throw new Error("a rating is suggested before he marks");
  // Marking the new point gives a suggestion again, from his marks.
  await points.locator("li", { hasText: "Says when rereading does help" }).locator(".quiz-mark").click();
  await suggested.waitFor();
  // ⌘Z lands while the editor is open and untouched: it shows the points as they are now.
  await page.getByRole("button", { name: "Edit exercise" }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await until("the open editor has the points back", async () => (await field.inputValue()) === `${changed}\n${kept}`);
  // ⇧⌘Z lands after he typed in the editor: his typing stays.
  await field.fill("His own wording");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const id = ((await ore("due")) as { id: string; question: string }[]).find((e) => e.question.startsWith("Explain why rereading"))!.id;
  await page.keyboard.press("Shift+Meta+z");
  await until("⇧⌘Z saved the new points again", async () => ((await ore("card", "show", id)) as { rubric: string[] }).rubric[0] === "Says when rereading does help");
  await page.waitForTimeout(200);
  if ((await field.inputValue()) !== "His own wording") throw new Error("an undo threw away what he typed in the editor");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: hovering or focusing a key point he got underlines the words of his answer that earned it; a missed one, or one he marks missed, underlines nothing (D141)", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"grade",')) return route.fallback();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ rating: 2, gaps: [], feedback: "", covered: [true, false], evidence: ["feels like knowing", ""] }) });
  });
  await startReview(page, /Teaching/);
  await hold(page, "show");
  await page.getByRole("textbox", { name: "Your answer" }).fill("Fluency feels like knowing, so you overrate yourself");
  await page.getByRole("radio", { name: "Think so" }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const points = page.locator(".quiz-points li");
  const mark = page.locator(".quiz-yours .quiz-evidence");
  await until("the AI marked the first point", async () => (await page.locator(".quiz-points li.got").count()) === 1);
  await page.unroute(/\/ore$/);
  if (await mark.count()) throw new Error("words are underlined before he points at a key point");
  // The grade can land before the passage. The point must stay under his pointer when the passage arrives.
  await until("the source is held", () => isHeld(page, "show"));
  await points.nth(0).hover();
  await until("the first point's words are underlined", async () => (await mark.count()) === 1 && (await mark.innerText()) === "feels like knowing");
  const top = (await points.first().boundingBox())!.y;
  await release(page, "show");
  await passageIn(page);
  const moved = (await points.first().boundingBox())!.y - top;
  if (Math.abs(moved) > 1) throw new Error(`the passage moved the key point by ${moved}px under the pointer`);
  if (await mark.count() !== 1) throw new Error("the underline disappeared when the passage arrived");
  await points.nth(1).hover();
  await until("a missed point underlines nothing", async () => (await mark.count()) === 0);
  // The keyboard reaches it too: focus on the point's mark shows its words, and VoiceOver hears them.
  await page.mouse.move(0, 0);
  await points.nth(0).locator(".quiz-mark").focus();
  await until("focus underlines the words", async () => (await mark.count()) === 1);
  const label = await points.nth(0).locator(".quiz-mark").getAttribute("aria-label");
  if (!label?.includes("from “feels like knowing”")) throw new Error(`the mark's label doesn't say his words: ${label}`);
  // Marked missed, the point no longer claims his words.
  await page.keyboard.press("Enter");
  await until("a point he marks missed underlines nothing", async () => (await mark.count()) === 0);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: while a card edit saves, the editor is read-only and Esc waits, so the saved words are the ones shown", async (page) => {
  await startReview(page, /Teaching/);
  await reveal(page);
  let release = () => {};
  let held = false;
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (!body.includes('"set",') || held) return route.fallback();
    held = true;
    await new Promise<void>((ok) => (release = ok));
    await route.fallback();
  });
  await page.getByRole("button", { name: "Edit exercise" }).click();
  const question = page.locator("#edit-q");
  const was = await question.inputValue();
  // Cancel shows Esc on hover, as Save shows its key; while it saves, Esc waits, so the hint goes too.
  const cancel = page.locator(".review-edit").getByRole("button", { name: "Cancel", exact: true });
  const cancelHint = page.locator(".hint", { hasText: /^Cancel\s*Esc$/ });
  await cancel.hover();
  await cancelHint.waitFor();
  await question.fill(`${was} (edited)`);
  await page.locator(".review-edit").getByRole("button", { name: "Save", exact: true }).click();
  await until("the save is held", async () => held);
  const box = (await cancel.boundingBox())!;
  await page.mouse.move(box.x - 200, box.y - 200, { steps: 8 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.waitForTimeout(800);
  if (await cancelHint.isVisible()) throw new Error("Cancel's hint says Esc while the save holds Esc back");
  await question.focus();
  await page.keyboard.press("End");
  await page.keyboard.type(" and more");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const typed = await question.inputValue();
  const open = await question.isVisible();
  release();
  await page.unroute(/\/ore$/);
  if (typed !== `${was} (edited)`) throw new Error(`typing went in while it saved: “${typed}”`);
  if (!open) throw new Error("Esc closed the editor while it saved");
  await until("the saved question shows", async () => (await page.locator(".review-q").isVisible()) && (await page.locator(".review-q").innerText()) === `${was} (edited)`);
  await page.locator(".review").focus();
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the question back", async () => (await page.locator(".review-q").innerText()) === was);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review end: calibration shows a bar for each tap with enough answers, the counts on hover (D165)", async (page) => {
  const levels = [{ confidence: 1, n: 12, right: 0.5 }, { confidence: 2, n: 4, right: null }, { confidence: 3, n: 30, right: 0.9 }];
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"args":["session","end"')) return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), calibration: { sure_n: 30, sure_right: 0.9, levels } } });
  });
  const app = oreCalls(page);
  try {
    await startReview(page, /^\s*AI\b/);
    await typeFact(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    const cal = page.getByRole("group", { name: "When you say" });
    await cal.waitFor();
    const rows = await cal.locator(".review-calibration-row").evaluateAll((es) => es.map((e) => e.getAttribute("aria-label")));
    if (rows.join("|") !== "Guess: right 50%|Sure: right 90%") throw new Error(`rows: ${rows.join("|")}`);
    if ((await cal.locator(".review-calibration-bar").last().evaluate((e) => e.style.getPropertyValue("--at"))) !== "0.9") throw new Error("Sure's bar isn't 9 of 10");
    await cal.locator(".review-calibration-row").first().hover();
    await page.getByText("Right 6 of 12 Explain answers in the last 12 weeks").waitFor();
  } finally {
    await page.unroute(/\/ore$/);
    await app.undoAll();
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("Review left over a source still opening: focus is in the source at once, before its text, and stays there after (F873)", async (page) => {
  // The source opens again under a closing Review, first as a page with its title only. That page couldn't take
  // focus, so focus stayed on <body> until the text came, and keys pressed meanwhile went nowhere.
  await openSource(page, TESTING);
  await startReview(page, null, true);
  await hold(page, "show", 2);
  try {
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    await until("the source is being read again", () => isHeld(page, "show"));
    const inReader = () => page.evaluate(() => !!document.activeElement?.closest(".reader"));
    await until("focus is in the source while its text is on its way", inReader);
  } finally {
    await release(page, "show");
    await release(page, "show").catch(() => {});
  }
  await page.locator(".reader .doc").waitFor();
  await until("focus is on the source's text once it is there", () => page.evaluate(() => document.activeElement?.matches(".reader-scroll") ?? false));
});

journey("review: under a long answer in a short window the four ratings stay in view in the bottom bar, clear of the radio (D254)", async (page) => {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 720, height: 480 });
  try {
    await startReview(page, null);
    await reveal(page);
    // A long answer, as an Explain exercise's can be: the mock's are a line each.
    await page.locator(".review-answer").evaluate((a) => {
      const p = document.createElement("p");
      p.textContent = "Rereading builds fluency, and fluency is easy to mistake for knowing. ".repeat(24);
      a.append(p);
    });
    const body = page.locator(".review-body");
    if (!(await body.evaluate((b) => b.scrollHeight > b.clientHeight + 100))) throw new Error("the answer is not long enough to scroll");
    const seen = () => page.evaluate(() => {
      const view = document.querySelector(".review")!.getBoundingClientRect();
      const orb = document.querySelector(".radio-orb")!.getBoundingClientRect();
      return [...document.querySelectorAll(".review-rate button")].map((b) => {
        const r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { name: b.textContent, shown: r.top >= 0 && r.bottom <= view.bottom && b.contains(top), underOrb: r.left < orb.right && r.bottom > orb.top };
      });
    });
    for (const at of ["top", "end"] as const) {
      await body.evaluate((b, at) => (b.scrollTop = at === "top" ? 0 : b.scrollHeight), at);
      const bad = (await seen()).filter((b) => !b.shown || b.underOrb);
      if (bad.length) throw new Error(`scrolled to the ${at}, a rating is out of view or under the radio: ${JSON.stringify(bad)}`);
    }
    // Every width on the way to one where the centred column clears the radio by itself, and with the mole's
    // chat open, which leaves the column only the left of the window.
    for (const width of [760, 800, 840, 880]) {
      await page.setViewportSize({ width, height: 480 });
      const bad = (await seen()).filter((b) => b.underOrb);
      if (bad.length) throw new Error(`at ${width}px wide a rating is under the radio: ${JSON.stringify(bad)}`);
    }
    await page.setViewportSize({ width: 1100, height: 720 });
    await page.locator(".tutor-bubble").click();
    await page.locator(".review-chat").waitFor();
    const bad = (await seen()).filter((b) => b.underOrb);
    if (bad.length) throw new Error(`with the mole's chat open a rating is under the radio: ${JSON.stringify(bad)}`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.setViewportSize(size);
  }
});

// F2977
journey("review: while he answers, the radio never sits on how sure he is, at any window width", async (page) => {
  const size = page.viewportSize()!;
  try {
    await startReview(page, null);
    await page.locator(".answer-bar .quiz-label").waitFor();
    for (const width of [720, 840, 860, 940, 1060, 1111, 1112, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      const [bar, orb] = await page.evaluate(() => [".answer-bar .quiz-label", ".radio-orb"].map((s) => document.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect));
      if (bar!.left < orb!.right && bar!.bottom > orb!.top) throw new Error(`at ${width}px the radio (to ${orb!.right}px) covers "How sure are you?" (from ${bar!.left}px)`);
    }
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.setViewportSize(size);
  }
});

journey("What to review: a list longer than its box fades its last row, and not once scrolled to the end (F436)", async (page) => {
  // The box is half the window's height: a short window stands in for a long list of skills.
  await page.setViewportSize({ width: 1280, height: 280 });
  await page.getByRole("button", { name: "Start review" }).click();
  const list = page.getByRole("dialog", { name: "What to review" }).locator(".pick-list");
  await list.waitFor();
  if (!(await list.evaluate((e) => e.scrollHeight > e.clientHeight + 1))) throw new Error("the seed's skills fit the box: nothing to fade");
  const faded = () => list.evaluate((e) => e.hasAttribute("data-more") && getComputedStyle(e, "::after").height === "32px");
  await until("the last row in view fades", faded);
  await list.evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await until("no fade at the end", async () => !(await list.evaluate((e) => e.hasAttribute("data-more"))));
  await page.keyboard.press("Escape");
});

journey("Home and What to review: a skill's ring says what he has shown, and neither shows memory gems or the size of the pile", async (page) => {
  const ring = page.locator(".home-shown").first();
  await ring.waitFor();
  const words = await ring.getAttribute("aria-label") ?? "";
  if (!/^(Explained|Applied) \d+/.test(words) || / 0\b/.test(words)) throw new Error(`the ring says "${words}"`);
  if (await page.locator(".home .gem").count()) throw new Error("Home still shows memory gems");
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await pick.waitFor();
  const seen = await pick.locator(".pick-row").evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll("span:not(.sr-only)")].filter((e) => !e.children.length).map((e) => e.textContent).join(" ")));
  if (seen.some((t) => /\d/.test(t))) throw new Error(`What to review shows the size of the pile: ${seen.join(" | ")}`);
  if (await pick.locator(".gem").count()) throw new Error("review picker still shows memory gems");
  await page.keyboard.press("Escape");
});

journey("e2e harness: undoAll right after a rating is pressed still takes it back (F866)", async (page) => {
  const calls = oreCalls(page);
  const due = async () => ((await ore("due")) as { id: string }[]).map((c) => c.id);
  await startReview(page, null);
  const id = (await page.locator(".review-card").getAttribute("data-id"))!;
  await reveal(page);
  await passageIn(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the rating is sent", async () => calls.calls.some((a) => a[0] === "review"));
  // At once, as a journey's `finally` does: the rating's answer may not be read yet.
  await calls.undoAll();
  await page.keyboard.press("Escape");
  if (!(await due()).includes(id)) throw new Error("undoAll left the rating in the library");
});

journey("Home: a day he reviewed but is under the goal has a half-filled dot, not an empty one (D362, F1287)", async (page) => {
  // On Sunday the seed has reviews today and six days ago, both in this week (F1314).
  // Exercise that case on any day, even over midnight (F1287). Core tests the dates in today.test.ts.
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    const today = await response.json();
    const week = today.week.map(({ date }: { date: string }, i: number) =>
      i === 0 || i === 6 ? { date, status: "short", active_ms: 30_000 } : { date, status: "open", active_ms: 0 });
    await route.fulfill({ response, json: { ...today, week } });
  });
  try {
    await page.reload();
    // Home opens on its last saved numbers, and the ones above replace them a moment later (#918).
    await until("half-filled dots on Monday and Sunday, and no other day", async () =>
      (await page.locator(".home-day").evaluateAll((dots) => dots.flatMap((dot, i) => dot.classList.contains("short") ? [i] : []))).join() === "0,6");
    if (await page.locator(".home-day.met").count()) throw new Error("a day under the goal reads as met");
  } finally {
    await page.unroute(/\/ore$/);
  }
});

journey("Home: back after days away the mole offers two minutes; one tap starts a review with no questions asked (D365)", async (page) => {
  const short = page.getByRole("button", { name: "2 minutes", exact: true });
  await page.getByRole("button", { name: "Start review" }).waitFor();
  // The seed was reviewed today: no gap, no offer.
  if (await short.count()) throw new Error("two minutes is offered on a day he already reviewed");
  await page.route(/\/ore$/, async (route) => {
    const args = (JSON.parse(route.request().postData() ?? "{}") as { args?: string[] }).args ?? [];
    if (args[0] !== "today") return route.fallback();
    const r = await route.fetch().catch(() => null);
    if (!r) return route.abort().catch(() => {});
    await route.fulfill({ response: r, json: { ...(await r.json()), away: true } }).catch(() => {});
  });
  try {
    await page.reload();
    await short.waitFor();
    const line = page.locator(".home-away");
    if ((await line.innerText()).trim() !== "Two minutes is plenty today.") throw new Error(`the mole says: ${await line.innerText()}`);
    // Never how long it has been (D62).
    if (/\d+ days|missed|streak/i.test(await page.locator(".home-today").innerText())) throw new Error("Home counts the days he was away");
    await short.click();
    // Straight into the first exercise: no pick of skills in between.
    await page.locator(".review .review-q").waitFor();
    if (await page.locator(".review-pick").count()) throw new Error("two minutes asked what to review first");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.unroute(/\/ore$/);
    await page.reload();
  }
});

journey("review: an exercise edit whose save failed is still in the editor after Ore reopens", async (page) => {
  await startReview(page, /Teaching/);
  const entry = ((await ore("due")) as { id: string; question: string }[]).find((e) => e.question.startsWith("Explain why rereading"))!;
  const show = async () => (await ore("card", "show", entry.id)) as { question: string; answer: string };
  const original = await show();
  const mine = `${original.question} (my wording)`;
  const fail = (f: Record<string, string>) => page.evaluate((x) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = x), f);
  const field = page.locator(".review textarea").first();
  try {
    await reveal(page);
    await page.getByRole("button", { name: "Edit exercise" }).click();
    await until("the editor has the question", async () => (await field.inputValue()) === original.question);
    await field.fill(mine);
    await fail({ "card set": "Disk temporarily unavailable" });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("Disk temporarily unavailable").first().waitFor();
    await page.reload();
    await startReview(page, /Teaching/);
    await reveal(page);
    await page.getByRole("button", { name: "Edit exercise" }).click();
    await until("the editor has what he typed before the save failed", async () => (await field.inputValue()) === mine);
    // Saved this time, it is kept no longer: the editor opens on the saved exercise.
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await until("the edit saved", async () => (await show()).question === mine);
    await ore("card", "set", entry.id, "--question", original.question, "--answer", original.answer);
    await page.reload();
    await startReview(page, /Teaching/);
    await reveal(page);
    await page.getByRole("button", { name: "Edit exercise" }).click();
    await until("a saved edit is not offered again", async () => (await field.inputValue()) === original.question);
    // Esc throws an edit away (D211): it does not come back either.
    await field.fill(mine);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Edit exercise" }).click();
    await until("an edit thrown away with Esc stays gone", async () => (await field.inputValue()) === original.question);
  } finally {
    await fail({});
    await ore("card", "set", entry.id, "--question", original.question, "--answer", original.answer);
    await page.reload();
  }
});

journey("review: ⌘Z then ⇧⌘Z while an exercise edit saves end on the edit", async (page) => {
  await startReview(page, /Teaching/);
  const entry = ((await ore("due")) as { id: string; question: string }[]).find((e) => e.question.startsWith("Explain why rereading"))!;
  const show = async () => (await ore("card", "show", entry.id)) as { question: string; answer: string };
  const original = await show();
  const mine = `${original.question} In my own words.`;
  try {
    await reveal(page);
    await page.getByRole("button", { name: "Edit exercise" }).click();
    const field = page.locator(".review textarea").first();
    await until("the editor has the question", async () => (await field.inputValue()) === original.question);
    await field.fill(mine);
    await hold(page, "card set");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await until("the save is out", () => isHeld(page, "card set"));
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await page.keyboard.press("Shift+Meta+z");
    await release(page, "card set");
    await page.locator(".toast", { hasText: "Exercise edit" }).getByRole("button", { name: "Undo" }).waitFor();
    await until("the edit is what is saved", async () => (await show()).question === mine);
    await page.locator(".quiz-q, .review").getByText("In my own words.").first().waitFor();
  } finally {
    await ore("card", "set", entry.id, "--question", original.question, "--answer", original.answer);
    await page.reload();
  }
});

journey("review: optional plan check-ins and becoming part of how I work", async (page) => {
  const mine = await ore("try", "--skill", "habits", "--plan", "Pause before answering") as { id: string };
  const settings = await ore("settings") as { review: { ask_plans: boolean } };
  try {
    await ore("goal", "--ask-plans=true");
    for (let n = 0; n < 3; n++) await ore("tried", mine.id, "--again");
    await Bun.sleep(1100);
    for (const t of await ore("tries", "--now") as { id: string }[]) if (t.id !== mine.id) await ore("try", t.id, "--pick");
    await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
    await ownClock(page, new Date(Date.now() + 5 * 86400e3));
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await startReview(page, null, false, "check-in");
    await page.getByText("Is this just how you work now?", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await page.locator(".review-q").waitFor();
    await until("the plan is done with exactly its three uses", async () => {
      const t = (await ore("tries") as { id: string; status: string; uses?: unknown[] }[]).find(t => t.id === mine.id);
      return t?.status === "done" && t.uses?.length === 2;
    });
    await page.keyboard.press("Meta+z");
    await until("Undo reopens the plan", async () => (await ore("tries") as { id: string; status: string }[]).find(t => t.id === mine.id)?.status === "open");
    await page.keyboard.press("Escape");
    await page.evaluate(() => { localStorage.removeItem("ore.try-checkin"); localStorage.removeItem("ore.try-asked"); });
    await startReview(page, null, false, "check-in");
    await page.getByText("Did it come up?", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Don’t ask me these" }).click();
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
    await page.evaluate(() => { localStorage.removeItem("ore.try-checkin"); localStorage.removeItem("ore.try-asked"); });
    await startReview(page, null);
    if (await page.locator(".checkin").count()) throw new Error("a disabled check-in returned");
  } finally {
    await ore("goal", `--ask-plans=${settings.review.ask_plans !== false}`);
    await ore("annotate", mine.id, "--status", "deleted");
  }
});
