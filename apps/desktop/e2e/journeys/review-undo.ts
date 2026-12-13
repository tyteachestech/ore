// Review's ratings, the end screen, and ⌘Z of a rating, also while it saves and from Home.
import { join } from "node:path";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { AGENTS, showAnswer, typeFact, hold, isHeld, journey, LIB, ore, oreCalls, release, reveal, startReview, until, openQuiz, emit } from "../harness";

journey("review: ⌘Z on the end screen takes the last rating back and returns to that card; ⇧⌘Z gives it again", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  let last = "";
  for (let n = 0; n < 12 && !(await doneButton.isVisible()); n++) {
    await q.or(doneButton).first().waitFor();
    if (await doneButton.isVisible()) break;
    // The last card can go while the session wraps up, between that wait and this read: look again.
    const text = await q.first().textContent({ timeout: 1000 }).catch(() => null);
    if (!text) continue;
    last = text;
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the card moves on", async () => (await doneButton.isVisible()) || ((await q.count()) > 0 && ((await q.first().textContent({ timeout: 500 }).catch(() => last)) !== last)));
  }
  await doneButton.waitFor();
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  // The card can be swapped between the count and the read: read with a short wait, and look again.
  await until("⌘Z leaves the end screen for the last card", async () => !(await doneButton.isVisible()) && (await q.first().textContent({ timeout: 500 }).catch(() => null)) === last);
  await page.keyboard.press("Shift+Meta+z");
  await until("⇧⌘Z rates it again and the session ends again", () => doneButton.isVisible());
  // Put every rating back for the journeys after this one.
  const undo = page.getByRole("button", { name: "Undo last rating" });
  for (let n = 0; n < 12 && (await undo.isVisible()); n++) {
    await undo.click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  await page.keyboard.press("Escape");
});

journey("review sounds: showing the answer ticks and a rating shines, ⌘Z is silent, and Settings turns them off (D277)", async (page) => {
  const heard = () => page.evaluate(() => (window as { __ORE_SFX?: string[] }).__ORE_SFX!.join(" "));
  const q = page.locator(".review-q");
  const sounds = async (on: boolean) => {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "General" }).click();
    const sw = page.getByRole("switch", { name: "Sound effects" });
    if (((await sw.getAttribute("aria-checked")) === "true") !== on) await sw.click();
    await until(`Sound effects is ${on ? "on" : "off"}`, async () => ((await sw.getAttribute("aria-checked")) === "true") === on);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Settings" }).waitFor({ state: "detached" });
  };
  await page.evaluate(() => ((window as { __ORE_SFX?: string[] }).__ORE_SFX = []));
  await startReview(page, null);
  const first = await q.first().innerText();
  await reveal(page);
  if ((await heard()) !== "tap") throw new Error(`showing the answer played “${await heard()}”, not the tick`);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the rating plays the shine", async () => (await heard()) === "tap right");
  await until("the card moves on", async () => (await q.count()) === 0 || (await q.first().innerText().catch(() => first)) !== first);
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings the card back", async () => (await q.first().innerText().catch(() => "")) === first);
  await page.waitForTimeout(300);
  if ((await heard()) !== "tap right") throw new Error(`⌘Z played a sound: “${await heard()}”`);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // Off in Settings: the same moments are silent.
  await sounds(false);
  try {
    await startReview(page, null);
    await reveal(page);
    await page.waitForTimeout(200);
    if ((await heard()) !== "tap right") throw new Error(`with Sound effects off, showing the answer played: “${await heard()}”`);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await sounds(true);
  }
  // The mole has a switch of his own (D330): off, his pop is silent and the sound effects still play.
  const play = (id: string) => page.evaluate(async (id) => ((await import("/src/sfx.ts" as string)) as { sfx: (id: string) => void }).sfx(id), id);
  const voice = async (on: boolean) => {
    await page.keyboard.press("Meta+Comma");
    const sw = page.getByRole("switch", { name: "Mole’s voice" });
    if (((await sw.getAttribute("aria-checked")) === "true") !== on) await sw.click();
    await until(`Mole’s voice is ${on ? "on" : "off"}`, async () => ((await sw.getAttribute("aria-checked")) === "true") === on);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Settings" }).waitFor({ state: "detached" });
  };
  await voice(false);
  try {
    await play("pop");
    await play("cheer");
    await play("done");
    if ((await heard()) !== "tap right done") throw new Error(`with Mole’s voice off: “${await heard()}”`);
  } finally {
    await voice(true);
  }
  await play("cheer");
  if ((await heard()) !== "tap right done cheer") throw new Error(`with Mole’s voice on: “${await heard()}”`);
});

journey("review: at a session's end the cart tips its ore into the ring and leaves, the mole comes up after, and Reduce Motion skips it (D190)", async (page) => {
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  const q = page.locator(".review-q");
  const finish = async () => {
    await page.getByRole("button", { name: "Start review" }).click();
    const pick = page.getByRole("dialog", { name: "What to review" });
    await pick.or(q).first().waitFor();
    if (await pick.isVisible()) await page.keyboard.press("Enter");
    for (let n = 0; n < 12 && !(await doneButton.isVisible()); n++) {
      await q.or(doneButton).first().waitFor();
      if (await doneButton.isVisible()) break;
      await showAnswer(page).catch(() => {});
      await page.getByRole("button", { name: "Good", exact: true }).click({ timeout: 2000 }).catch(() => {});
      // Good over No idea waits for a second press (D237).
      if (await page.locator(".review-guard").isVisible()) {
        await page.waitForTimeout(550);
        await page.getByRole("button", { name: "Good", exact: true }).click({ timeout: 2000 }).catch(() => {});
      }
      await page.waitForTimeout(300);
    }
    await doneButton.waitFor();
  };
  const back = async () => {
    const undo = page.getByRole("button", { name: "Undo last rating" });
    for (let n = 0; n < 12 && (await undo.isVisible()); n++) {
      await undo.click({ timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(250);
    }
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  };
  await page.evaluate(() => ((window as { __ORE_SFX?: string[] }).__ORE_SFX = []));
  const endSounds = () => page.evaluate(() => (window as { __ORE_SFX?: string[] }).__ORE_SFX!.filter((x) => ["cart", "done", "pop"].includes(x)).join(" "));
  // Watched from before the end screen: on a busy CI moment the cart could come and go before a first look,
  // which then expected no cart and heard one.
  await page.evaluate(() => {
    const w = window as { __CART?: { seen: boolean; moleWith: boolean; stop?: () => void } };
    w.__CART = { seen: false, moleWith: false };
    const look = () => {
      if (!document.querySelector(".cart-tip .cart")) return;
      w.__CART!.seen = true;
      if (document.querySelector(".review-mole .mole")) w.__CART!.moleWith = true;
    };
    const watch = new MutationObserver(look);
    watch.observe(document.body, { childList: true, subtree: true });
    w.__CART.stop = () => watch.disconnect();
  });
  await finish();
  // The cart plays only with something to tip (a ring dot this session lit, or a gem it cut).
  // Whether this library has that depends on the journeys before it, so that the cart mounts at all is
  // checked in test/end-screen.test.tsx; here it is checked in a real browser when it does play.
  const first = await page.evaluate(() => {
    const c = (window as { __CART?: { seen: boolean; moleWith: boolean; stop?: () => void } }).__CART!;
    c.stop?.();
    return { cart: c.seen, mole: c.moleWith, on: document.querySelectorAll(".review-end .end-ring > .ring .dot-ring .on").length };
  });
  if (first.mole) throw new Error("the mole was up while the cart was still on the rail");
  if (first.cart && (await page.locator(".cart-tip").count())) {
    // Its layer never widens the page or takes a click: Done is still his.
    const layer = await page.evaluate(() => ({ events: getComputedStyle(document.querySelector(".cart-tip")!).pointerEvents, scroll: document.querySelector(".review-body")!.scrollWidth - document.querySelector(".review-body")!.clientWidth }));
    if (layer.events !== "none" || layer.scroll > 0) throw new Error(`the cart's layer is in the way: ${JSON.stringify(layer)}`);
    await until("the cart has gone", async () => (await page.locator(".cart-tip").count()) === 0, 8000);
  }
  const after = await page.evaluate(() => ({ mole: !!document.querySelector(".review-mole .mole"), on: document.querySelectorAll(".review-end .end-ring > .ring .dot-ring .on").length, waiting: document.querySelectorAll(".review-cut > span[data-wait]").length, ore: document.querySelectorAll(".cart-ore").length }));
  if (!after.mole || after.waiting || after.ore || after.on < first.on) throw new Error(`the end screen didn't settle: ${JSON.stringify({ first, after })}`);
  // Its sounds (D277): the cart's roll if it came, the jingle as the ring fills, the mole's pop as he comes up.
  // A timeout says what was heard: without it a red run could not say which sound was missing (F958).
  // The cart can come and go before the first look above on a slow machine (F958: heard "cart done pop" with the mole
  // already up and no cart left): when its roll was heard, it came.
  const order = async () => {
    const heard = await endSounds();
    return heard === "cart done pop" || (!first.cart && heard === "done pop");
  };
  await until("the end screen's sounds played in order", order).catch(async (e: Error) => {
    throw new Error(`${e.message}: heard “${await endSounds()}”, ${JSON.stringify({ first, after })}`);
  });
  await back();
  // Reduce Motion: the same screen, at once, with no cart.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Set back whatever happens, or every journey after a failure here would run with Reduce Motion on.
  const still = await (async () => {
    await finish();
    return page.evaluate(() => ({ cart: !!document.querySelector(".cart-tip"), mole: !!document.querySelector(".review-mole .mole"), on: document.querySelectorAll(".review-end .end-ring > .ring .dot-ring .on").length }));
  })().finally(() => page.emulateMedia({ reducedMotion: null }));
  // A second session only adds minutes, so the ring is at least as full.
  if (still.cart || !still.mole || still.on < after.on) throw new Error(`Reduce Motion: ${JSON.stringify({ still, after })}`);
  // He is just there, so nothing pops: only the jingle.
  if (!(await endSounds()).endsWith("pop done")) throw new Error(`Reduce Motion's end screen played: ${await endSounds()}`);
  await back();
});

journey("review: a rating always moves the session one step on, and a miss adds its retry as one more step (D59)", async (page) => {
  const log = oreCalls(page);
  try {
    await startReview(page, null);
    const root = page.locator(".review");
    const at = async () => `${Number(await root.getAttribute("data-done")) + 1} of ${await root.getAttribute("data-steps")}`;
    const n = Number((await at()).split(" of ")[1]);
    const rate = async (name: "Again" | "Good", want: string) => {
      await reveal(page);
      await page.getByRole("button", { name, exact: true }).click();
      await until(`the label reads ${want}`, async () => (await at().catch(() => "")) === want).catch(async () => {
        throw new Error(`after ${name} the label reads "${await at()}", not "${want}"`);
      });
    };
    if ((await at()) !== `1 of ${n}`) throw new Error(`the first exercise reads ${await at()}`);
    // The miss comes back a few exercises later (D59): one more step, so the next exercise is 2 of n + 1.
    await rate("Again", `2 of ${n + 1}`);
    for (let i = 3; i <= n + 1; i++) await rate("Good", `${i} of ${n + 1}`);
    // The last step ends the session; among the steps was the retry, the missed exercise under a number of its own.
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("every step is rated", async () => log.rated.length === n + 1);
    if (log.rated.filter((r) => r.card === log.rated[0]!.card).length !== 2) throw new Error(`the miss never came back: ${JSON.stringify(log.rated.map((r) => r.card))}`);
  } finally {
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
    await log.undoAll();
  }
});

journey("review: when the day's goal closes the mole says so and the session goes on; Esc ends it on the end screen (D246)", async (page) => {
  const log = oreCalls(page);
  const was = (await ore("today")) as { goal_minutes: number; met: boolean; due: number };
  if (was.met || was.due < 3) throw new Error(`needs an unmet goal and three exercises due: ${JSON.stringify({ met: was.met, due: was.due })}`);
  const q = page.locator(".review-q");
  const note = page.locator('.review-goal');
  await page.addInitScript(() => {
    const moods: string[] = [];
    (window as unknown as { __goalMoods: string[] }).__goalMoods = moods;
    new MutationObserver(() => {
      const mood = document.querySelector(".review-goal .mole")?.getAttribute("data-mood");
      if (mood && moods.at(-1) !== mood) moods.push(mood);
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-mood"] });
  });
  const good = page.getByRole("button", { name: "Good", exact: true });
  try {
    await ore("goal", "--minutes", "1");
    await page.reload();
    await startReview(page, null);
    // A minute and a bit on the first exercise: the one-minute goal closes on its rating.
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 61_000;
    });
    const first = await q.innerText();
    await reveal(page);
    await good.click();
    await note.waitFor();
    // The line is typed out; its letters to come are in the page, unseen (D245).
    if (!/Goal met\. The rest is extra\./.test((await note.textContent()) ?? "")) throw new Error(`the note says ${JSON.stringify(await note.textContent())}`);
    await until("the next exercise", async () => (await q.innerText()) !== first);
    if (await page.locator(".review-end").count()) throw new Error("the session ended at the goal");
    const moods = await page.evaluate(() => (window as unknown as { __goalMoods: string[] }).__goalMoods);
    if (moods[0] !== "wave") throw new Error(`the goal note starts with ${JSON.stringify(moods)}, not its wave`);
    if ((await note.locator(".mole").getAttribute("width")) !== "48") throw new Error("the goal note's mole is not 48px");
    // ⌘Z takes back the rating that closed the goal: the note goes with it, and closing it again tells it again.
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings the first exercise back", async () => (await q.innerText()) === first);
    if (await note.count()) throw new Error("the goal's note outlived the undo of the rating that closed it");
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 61_000;
    });
    await reveal(page);
    await good.click();
    await note.waitFor();
    await until("the next exercise again", async () => (await q.innerText()) !== first);
    // The note leaves with the next rating, and the session is still going.
    const second = await q.innerText();
    await reveal(page);
    await good.click();
    await until("the exercise after", async () => (await q.innerText()) !== second);
    if (await note.count()) throw new Error("the goal's note outlived the next rating");
    if (await page.locator(".review-end").count()) throw new Error("the session ended after the goal");
    await page.keyboard.press("Escape");
    await page.locator(".review-end").waitFor();
    await page.locator(".review-end .ring.glint").waitFor();
    const moving = await page.locator(".review-end .ring.glint circle").first().evaluate(el => {
      const s = getComputedStyle(el); return { name: s.animationName, repeats: s.animationIterationCount };
    });
    if (moving.name !== "glint" || moving.repeats !== "1") throw new Error(`D257: the earned ring must glint once: ${JSON.stringify(moving)}`);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const movingStill = await page.locator(".review-end .glint circle").evaluateAll(els => els.filter(el => getComputedStyle(el).animationName !== "none").length);
    if (movingStill) throw new Error(`D257: ${movingStill} dots animate under Reduce Motion`);
    if ((await page.locator(".end-emblem").evaluate(el => getComputedStyle(el, "::after").animationName)) !== "none") throw new Error("D257: the field glints under Reduce Motion");
  } finally {
    await page.keyboard.press("Enter").catch(() => {});
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
    await log.undoAll();
    await ore("goal", "--minutes", String(was.goal_minutes));
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
  const home = page.locator(".home-goal .ring");
  await home.waitFor();
  if ((await home.getAttribute("class"))?.includes("glint")) throw new Error("D257: Home replayed the earned glint");
  if ((await home.locator("circle").first().evaluate(el => getComputedStyle(el).animationName)) === "glint") throw new Error("D257: Home's dots replay the glint");
});

journey("review: a session whose receipt carries then and now shows the question with his answer then over his answer today (D248)", async (page) => {
  const log = oreCalls(page);
  // The receipt's then and now needs a typed miss three weeks old, which no journey can make: the rule is
  // core's (today.test.ts). Here the receipt is given one, to see it on the end screen.
  const then_now = { card: "x", question: "Why does retrieval practice beat rereading?", then_ts: new Date(Date.now() - 29 * 864e5).toISOString(), then: "not sure", now: "Pulling it out of memory strengthens it" };
  await page.route(/\/ore$/, async (route) => {
    const args = ((JSON.parse(route.request().postData() ?? "{}") as { args?: string[] }).args ?? []);
    if (!(args[0] === "session" && args[1] === "end")) return route.fallback();
    const r = await route.fetch().catch(() => null);
    if (r) await route.fulfill({ response: r, json: { ...(await r.json()), then_now } }).catch(() => {});
  });
  try {
    await startReview(page, null);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is logged", async () => log.rated.length === 1);
    await page.keyboard.press("Escape");
    const box = page.locator(".review-end .then-now");
    await box.waitFor();
    if (await box.locator("dd").count()) throw new Error("Answers appeared before comparison");
    const compare = box.getByRole("button", { name: "Compare answers" });
    await compare.focus();
    await page.keyboard.press("Enter");
    await box.getByRole("button", { name: "Hide answers" }).waitFor();
    const text = await box.innerText();
    for (const want of [then_now.question, "4 weeks ago", then_now.then, "Today", then_now.now]) if (!text.includes(want)) throw new Error(`then and now lacks ${JSON.stringify(want)}: ${JSON.stringify(text)}`);
    await page.keyboard.press("Enter");
    await compare.waitFor();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await page.unroute(/\/ore$/);
    await log.undoAll();
  }
});

journey("review: nothing counts the session up top (D246), and a miss still adds its retry to the session", async (page) => {
  const log = oreCalls(page);
  const { new_per_day } = (await ore("today")) as { new_per_day: number };
  const made: string[] = [];
  try {
    await ore("goal", "--new-per-day", "100");
    const due = ((await ore("today")) as { due: number }).due;
    // Drafts written as files (no `ore` command makes a plain one), so the session is exactly 30 steps.
    const cards = join(LIB, "cards");
    const model = readdirSync(cards).find((f) => /^\w{26}\.md$/.test(f) && /^state: draft$/m.test(readFileSync(join(cards, f), "utf8")))!;
    const text = readFileSync(join(cards, model), "utf8");
    for (let i = 0; i < 30 - due; i++) {
      const id = `01M7HEAD000000000000${String(i).padStart(6, "0")}`;
      writeFileSync(join(cards, `${id}.md`), text.replace(/^id: .*$/m, `id: ${id}`).replace(/^created: .*$/m, "created: 2026-01-01T00:00:00.000Z").replace(/\n---\n(.)/, `\n---\n(${i}) $1`));
      made.push(join(cards, `${id}.md`));
    }
    await startReview(page, null);
    const dots = page.locator(".review");
    if ((await dots.getAttribute("data-steps")) !== "30") throw new Error(`the session has ${await page.locator(".review").getAttribute("data-steps")} steps, not 30`);
    await reveal(page);
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await until("the miss adds its retry", async () => (await page.locator(".review").getAttribute("data-steps")) === "31");
    if (await page.locator(".review-head [role=progressbar], .review-head .dot-bar, .review-head .quiz-steps").count()) throw new Error("Review's header still counts the session");
  } finally {
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
    await log.undoAll();
    for (const f of made) rmSync(f, { force: true });
    await ore("goal", "--new-per-day", String(new_per_day));
  }
});

journey("review: What to review has a No skill row for exercises filed under no skill, and every row ticked is the whole session (D204)", async (page) => {
  const items = (await ore("ls")) as { id: string; title: string; skills: string[] }[];
  const agents = items.find((i) => i.title === AGENTS)!;
  await ore("edit", agents.id, "--skills", "");
  try {
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    const { due } = (await ore("today")) as { due: number };
    const pick = page.getByRole("dialog", { name: "What to review" });
    await page.getByRole("button", { name: "Start review" }).click();
    await pick.waitFor();
    const rows = await pick.getByRole("checkbox").allInnerTexts();
    if (!rows.some((r) => /No skill/.test(r) && /1 exercise ready/.test(r))) throw new Error(`no "No skill · 1 exercise ready" row: ${JSON.stringify(rows)}`);
    await page.keyboard.press("Escape");
    const total = () => page.locator(".review").getAttribute("data-steps").then(Number);
    await startReview(page, null);
    if ((await total()) !== due) throw new Error(`every row ticked gave a session of ${await total()}, Home said ${due}`);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    // Only the No skill row: just that exercise, so unticking his skills never strands it either.
    await startReview(page, /No skill/);
    if ((await total()) !== 1) throw new Error(`the No skill row alone gave a session of ${await total()}`);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    // Rows that share no exercise add up to their session (the seed's Teaching exercise is also under Learning).
    const ready = (row = "") => Number(/(\d+) exercises? ready/.exec(row)?.[1] ?? NaN);
    const count = (name: RegExp) => ready(rows.find((r) => name.test(r)));
    const apart = /^(Learning|Storytelling & Writing|No skill)\n/;
    const sum = rows.filter((r) => apart.test(r)).reduce((n, r) => n + ready(r), 0);
    await startReview(page, apart);
    if ((await total()) !== sum) throw new Error(`Learning, Storytelling & Writing and No skill read ${sum} together, their session has ${await total()}`);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    // No skill unticked: its exercise stays out of the session and still due, for a later one.
    await startReview(page, /^(?!No skill)/);
    if ((await total()) !== due - count(/^No skill\n/)) throw new Error(`without No skill the session has ${await total()}, not ${due - count(/^No skill\n/)}`);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    if (((await ore("due", "--skill", "-")) as unknown[]).length !== 1) throw new Error("unticking No skill took its exercise out of what is due");
  } finally {
    await ore("edit", agents.id, "--skills", agents.skills.join(","));
  }
});

journey("review: ⌘Z on Home after leaving takes the rating back, leaves the session ended, and Home reads its numbers again", async (page) => {
  const app = oreCalls(page);
  await startReview(page, null);
  for (let n = 0; n < 2; n++) {
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is logged", async () => app.rated.length === n + 1);
  }
  await page.keyboard.press("Escape");
  const done = page.locator(".review-foot").getByRole("button", { name: "Done" });
  await done.waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".review").waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  const from = app.calls.length;
  await page.keyboard.press("Meta+z");
  const after = () => app.calls.slice(from);
  await until("⌘Z takes the rating back", async () => after().some((a) => a[0] === "review" && a.some((x) => x.startsWith("--undo"))));
  await until("Home reads today again", async () => after().some((a) => a[0] === "today"));
  await page.waitForTimeout(300);
  if (after().some((a) => a[0] === "session")) throw new Error(`⌘Z on Home touched the ended session: ${JSON.stringify(after().filter((a) => a[0] === "session"))}`);
  app.rated.pop();
  // ⇧⌘Z gives it again, in no session: the one it was given in has ended.
  const redoFrom = app.calls.length;
  await page.keyboard.press("Shift+Meta+z");
  await until("⇧⌘Z rates it again", async () => app.rated.length === 2);
  const redo = app.calls.slice(redoFrom).find((a) => a[0] === "review")!;
  await app.undoAll();
  if (redo.some((x) => x.startsWith("--session="))) throw new Error(`the rating given again went into the ended session: ${redo.join(" ")}`);
});

journey("review: ⌘Z pressed twice while a rating saves takes back both newest ratings, and one pressed as the quick quiz closes still lands", async (page) => {
  const app = oreCalls(page);
  await page.addInitScript("window.__ORE_SLOW = { review: 700 }");
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  await startReview(page, null);
  const q = page.locator(".review-q");
  const undone = () => app.calls.filter((a) => a[0] === "review" && a.some((x) => x.startsWith("--undo"))).map((a) => a.find((x) => x.startsWith("--undo"))!.slice(7));
  const first = await q.innerText();
  try {
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the first rating is logged", async () => app.rated.length === 1);
    await until("the next card shows", async () => (await q.count()) > 0 && !(await page.getByRole("button", { name: "Good", exact: true }).isVisible()));
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.waitForTimeout(100);
    await page.keyboard.press("Meta+z");
    await page.keyboard.press("Meta+z");
    await until("both ratings are taken back, newest first", async () => undone().length === 2, 8000);
    if (undone().join() !== [app.rated[1]!.ts, app.rated[0]!.ts].join()) throw new Error(`took back ${undone().join()}, not ${app.rated.map((r) => r.ts).reverse().join()}`);
    await until("back on the first card", async () => (await q.count()) > 0 && (await q.innerText()) === first);
    app.rated.splice(0);
  } finally {
    await app.undoAll();
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // The quick quiz put away while its rating saves, with ⌘Z pressed: the rating is still taken back.
  const quiz = await openQuiz();
  await quiz.addInitScript("window.__ORE_SLOW = { review: 700 }");
  await quiz.reload();
  await quiz.locator(".quick").waitFor({ state: "attached" });
  await quiz.waitForTimeout(300);
  const inQuiz = oreCalls(quiz);
  try {
    await emit(quiz, "quiz-open");
    await quiz.locator(".review-q").waitFor();
    await reveal(quiz);
    await quiz.getByRole("button", { name: "Good", exact: true }).click();
    await quiz.waitForTimeout(100);
    await quiz.keyboard.press("Meta+z");
    await emit(quiz, "quiz-away");
    await until("the quiz's rating is logged", async () => inQuiz.rated.length === 1);
    await until("and taken back", async () => inQuiz.calls.some((a) => a[0] === "review" && a.includes(`--undo=${inQuiz.rated[0]!.ts}`)), 6000);
    inQuiz.rated.splice(0);
  } finally {
    await inQuiz.undoAll();
    await quiz.close();
  }
});

journey("review: a held ↵ rates the last card once and the end screen stays", async (page) => {
  const app = oreCalls(page);
  await startReview(page, /^\s*AI\b/);
  await typeFact(page);
  await page.getByRole("button", { name: "Good", exact: true }).waitFor();
  await page.waitForTimeout(350);
  const from = app.calls.length;
  await page.keyboard.down("Enter");
  for (let n = 0; n < 30; n++) {
    await page.waitForTimeout(40);
    await page.keyboard.down("Enter"); // held: each repeat comes with repeat: true
  }
  await page.keyboard.up("Enter");
  const done = page.locator(".review-foot").getByRole("button", { name: "Done" });
  await done.waitFor();
  await page.waitForTimeout(300);
  const later = app.calls.slice(from);
  try {
    if (!(await done.isVisible())) throw new Error("the end screen closed under the held ↵");
    if (app.rated.length !== 1) throw new Error(`${app.rated.length} ratings`);
    if (later.filter((a) => a[0] === "session" && a[1] === "start").length) throw new Error("the held ↵ started another session");
  } finally {
    await app.undoAll();
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: ⌘Z while a rating saves, or while the session wraps up, takes back that rating, never an older one", async (page) => {
  const app = oreCalls(page);
  await page.addInitScript("window.__ORE_SLOW = { review: 600, session: 600 }");
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  await startReview(page, null);
  const q = page.locator(".review-q");
  const undone = () => app.calls.filter((a) => a[0] === "review" && a.some((x) => x.startsWith("--undo"))).map((a) => a.find((x) => x.startsWith("--undo"))!.slice(7));
  try {
    // Mid-session: the second rating is still saving.
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the first rating is logged", async () => app.rated.length === 1);
    await until("the next card shows", async () => (await q.count()) > 0 && !(await page.getByRole("button", { name: "Good", exact: true }).isVisible()));
    const second = await q.innerText();
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.waitForTimeout(100);
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes back the rating that was saving", async () => app.rated.length === 2 && undone().length === 1);
    if (undone()[0] !== app.rated[1]!.ts) throw new Error(`⌘Z took back ${undone()[0]}, not the newest rating ${app.rated[1]!.ts}`);
    await until("that card is back", async () => (await q.count()) > 0 && (await q.innerText()) === second);
    app.rated.pop();
  } finally {
    await app.undoAll();
  }
  await page.keyboard.press("Escape"); // the first card's rating stood until now: the end screen, then away
  await page.locator(".review-foot").getByRole("button", { name: "Done" }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // Wrapping up: the last card's rating is saved and the session is ending.
  await startReview(page, /^\s*AI\b/);
  try {
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is logged", async () => app.rated.length === 1);
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes back that rating and returns to the card", async () => undone().includes(app.rated[0]!.ts) && (await q.count()) > 0);
    app.rated.pop();
  } finally {
    await app.undoAll();
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: two rating keys in one task log one rating", async (page) => {
  const app = oreCalls(page);
  await startReview(page, null);
  await reveal(page);
  await page.evaluate(() => {
    const at = document.querySelector(".review")!;
    for (const code of ["Digit3", "Digit4"]) at.dispatchEvent(new KeyboardEvent("keydown", { code, key: code.slice(5), bubbles: true }));
  });
  await page.waitForTimeout(600);
  try {
    if (app.calls.filter((a) => a[0] === "review").length !== 1) throw new Error(`${app.calls.filter((a) => a[0] === "review").length} ratings logged`);
  } finally {
    await app.undoAll();
  }
  await page.keyboard.press("Escape");
  await page.locator(".review-foot").getByRole("button", { name: "Done" }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: a card whose source was deleted says so where the passage would be", async (page) => {
  await startReview(page, null);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: object }).__ORE_FAIL = { show: 'ore: no item matches "01M6Y78"' }));
  await reveal(page);
  await page.locator(".review-passage").getByText("Its source is no longer in the library.").waitFor();
  if (await page.getByRole("button", { name: /Open in source/ }).count()) throw new Error("Open in source shows for a source that is gone");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review picker: fresh numbers that drop the only ticked skill leave nothing to start", async (page) => {
  await page.getByRole("button", { name: "Start review" }).waitFor(); // Home has read today's numbers
  // The picker's fresh read waits, in the page, until the test lets it go with one skill taken out. (A Playwright
  // route once missed this read, sent the instant after ⌘R, and the numbers came back unchanged: 1 run in 30.)
  await hold(page, "today");
  await page.keyboard.press("Meta+r");
  const pick = page.getByRole("dialog", { name: "What to review" });
  const rows = pick.getByRole("checkbox");
  await until("two skills or more are due", async () => (await rows.count()) > 1);
  await until("the fresh numbers are being read", () => isHeld(page, "today"));
  const first = await rows.first().locator(".name").innerText();
  const drop = ((await ore("skills")) as { id: string; name: string }[]).find((k) => k.name === first)!.id;
  await page.evaluate((id) => {
    type T = { skills: { skill: string }[] };
    (window as unknown as { __ORE_EDIT: Record<string, (t: T) => T> }).__ORE_EDIT = { today: (t) => ({ ...t, skills: t.skills.filter((x) => x.skill !== id) }) };
  }, drop);
  for (const row of (await rows.all()).slice(1)) if ((await row.getAttribute("aria-checked")) === "true") await row.click();
  await release(page, "today");
  await until("the fresh numbers land", async () => !(await pick.getByRole("checkbox", { name: new RegExp(first) }).count()));
  await pick.getByRole("button", { name: "Pick a skill" }).waitFor();
  if (await pick.getByRole("button", { name: "Pick a skill" }).isEnabled()) throw new Error("Start is on with no shown skill ticked");
  await page.keyboard.press("Escape");
});

journey("review: a rating undone and given again leaves no Redo to press", async (page) => {
  // Undo offers Redo; a new rating ends what can be redone, so the toast that is still up stops offering it.
  await startReview(page, null);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  const good = page.getByRole("button", { name: "Good", exact: true });
  const undo = page.getByRole("button", { name: "Undo last rating" });
  const redo = page.locator(".toast").getByRole("button", { name: "Redo" });
  await reveal(page);
  await good.click();
  await undo.click();
  await until("Undo puts the card back", async () => (await q.isVisible()) && (await q.innerText()) === first);
  await redo.waitFor();
  await reveal(page);
  await good.click();
  await until("the rating given again moves on", async () => !(await q.isVisible()) || (await q.innerText()) !== first);
  if (await redo.count()) throw new Error("the toast still offers Redo, which no longer does anything");
  // Leaves the card due for the journeys after this one.
  await undo.click();
  await until("Undo puts the card back", async () => (await q.isVisible()) && (await q.innerText()) === first);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: a card's passage reads as the page shows it, without its Markdown", async (page) => {
  // A highlight keeps the source's Markdown (bold, a link, emphasis); the passage under the answer shows the words.
  // The first card is given such a highlight in what `ore` answers, so the journey leans on no other's state.
  const exact = "Retrieval prompts should produce **consistent** answers, as [Matuschak](https://example.test/prompts) puts it,\nlighting the *same bulbs* each time.";
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    const card = body.includes('"args":["card","show",');
    if (!card && !body.includes('"args":["show",')) return route.fallback();
    const res = await route.fetch();
    const json = await res.json();
    if (card) Object.assign(json, { annotation: "md-passage", evidence: [] });
    else json.annotations = [...(json.annotations ?? []), { id: "md-passage", exact, intent: "card", status: "open" }];
    await route.fulfill({ response: res, json });
  });
  await startReview(page, null);
  await reveal(page);
  const quote = page.locator(".review-passage blockquote");
  await quote.waitFor();
  const shown = (await quote.innerText()).replace(/\s+/g, " ").trim();
  const want = "Retrieval prompts should produce consistent answers, as Matuschak puts it, lighting the same bulbs each time.";
  if (shown !== want) throw new Error(`the passage shows “${shown}”, not “${want}”`);
  await page.unroute(/\/ore$/);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});
