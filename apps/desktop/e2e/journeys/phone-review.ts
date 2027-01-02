import { join } from "node:path";
import { ownClock, atRest, fits44, doubleTap, readerStill, journey, keyboardUp, PHONE_LIB, phoneReaderReady, phoneSource, phoneWith, pointAt, press, settled, slid, swipe, tap, TESTING, until, tapFact, phoneTab, phoneTries, phoneNote } from "../harness";

// F2059. The phone's commands share a runtime. Confirm
// that a pending answer leaves the actual queue usable and the buttons reachable.
journey("phone: a slow check-in does not block starting the exercises", async (page) => {
  await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
  await settled(page);
  await page.evaluate(() => { Object.assign(window, { __ORE_SLOW: { tries: 60000 } }); });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  await page.locator(".review").getByRole("status").filter({ hasText: "Checking your plans…" }).waitFor();
  const skip = page.getByRole("button", { name: "Skip check-in" });
  await skip.waitFor();
  // F2061. Read the real tap target at the phone's text size.
  const target = await skip.boundingBox();
  const status = await page.locator(".review").getByRole("status").boundingBox();
  if (!target || !status || target.height < 44 || target.y - status.y - status.height < 8 || Math.abs(target.x - status.x) > 1)
    throw new Error(`Review's wait and Skip overlap or drift apart: ${JSON.stringify({ status, target })}`);
  await tap(page, skip);
  await page.locator(".review-q").waitFor();
  if (await page.evaluate(() => localStorage.getItem("ore.try-checkin"))) throw new Error("the phone counted an unseen check-in");
  await page.reload(); // drop the deliberately held answer
}, "phone");

journey("phone: the check-in before a session asks about what he is trying, its buttons are 44 pt taps, and Not yet goes on to the first exercise (D324)", async (page) => {
  // The seed's library has something he is trying, last touched before today.
  await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
  const { planTry, tryingNow } = await import("../../../../packages/core/src/tries");
  for (const t of tryingNow({ root: PHONE_LIB })) await planTry({ root: PHONE_LIB }, t.id, { when: "When I finish explaining" });
  // A day on for Date only: an installed clock also fakes requestAnimationFrame and timers, so the window checks
  // (HYGIENE) ran two "frames" a moment apart while a screen still slid in, and saw it cut (F468).
  await page.clock.setFixedTime(new Date(Date.now() + 26 * 3600e3));
  await page.reload();
  await page.locator(".phone-app").waitFor();
  // F1438: WebKit journeys stay silent after a reload, even with review sounds enabled.
  await page.evaluate(async () => {
    const ctx = new AudioContext();
    const output = ctx.destination;
    await ctx.close();
    const clip = new Audio();
    void clip.play().catch(() => {});
    if (!(output instanceof GainNode && output.gain.value === 0) || !clip.muted) {
      throw new Error(`Test audio reaches the speakers: Web Audio output is ${output.constructor.name}, media muted=${clip.muted}`);
    }
  });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const ask = page.locator(".checkin");
  await ask.waitFor();
  const cue = await page.locator(".checkin-when").first().innerText();
  if (cue !== "When I finish explaining") throw new Error(`the check-in's cue reads "${cue}"`); // month rehearsal, mind M12
  const small = await page.locator(".review").evaluate((root) => [...root.querySelectorAll<HTMLElement>("button")].map((b) => ({ r: b.getBoundingClientRect(), name: b.getAttribute("aria-label") ?? b.textContent })).filter(({ r }) => r.width < 44 || r.height < 44).map(({ r, name }) => `${name} ${Math.round(r.width)}×${Math.round(r.height)}`));
  if (small.length) throw new Error(`taps under 44 pt at the check-in: ${small.join(", ")}`);
  await ask.getByRole("button", { name: "Yes, I used it" }).waitFor();
  await ask.getByRole("button", { name: "Don’t ask me these" }).waitFor();
  await tap(page, page.getByRole("button", { name: "Not yet" }));
  await ask.waitFor({ state: "detached" });
  await page.getByRole("radio", { name: "Think so" }).or(page.locator(".review-q")).first().waitFor();
  // The first exercise's screen settles where it belongs (F468: on CI it was once seen 17 px in).
  await atRest(page.locator(".review"));
  const x = await page.locator(".review").first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  if (x !== 0) throw new Error(`the first exercise's screen settled ${x} px in from the left`);
}, "phone");

journey("phone: in Review the buttons he taps on every exercise sit at the foot of the screen, and what the last answer won stands above them (F137)", async (page) => {
  // How sure he is, then the ratings, sat mid-screen with the bottom 40% empty: a reach for one thumb.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const foot = (sel: string) => page.locator(sel).evaluate((el) => Math.round(innerHeight - el.getBoundingClientRect().bottom));
  let seen = 0;
  for (let i = 0; i < 12 && seen < 2; i++) {
    const sure = page.getByRole("radio", { name: "Think so" });
    await sure.or(page.locator(".phone-full .review-end")).first().waitFor();
    if (!(await sure.count())) break;
    // A Fact exercise (D359): its short box, how sure he is and its buttons, at the foot.
    const fact = (await page.locator(".phone-full .review-card").first().getAttribute("data-kind")) === "card";
    if (fact) {
      const gap = await foot(".phone-full .review-foot");
      if (gap > 60) throw new Error(`a Fact's No idea and Check end ${gap}px above the foot of the screen`);
      const moment = page.locator(".review-moment");
      if (await moment.count()) {
        const over = await moment.evaluate((m) => Math.round(m.getBoundingClientRect().bottom - document.querySelector("#review-sure")!.getBoundingClientRect().top));
        if (over > 0) throw new Error(`what the last answer won covers the confidence buttons by ${over}px`);
      }
    }
    await tap(page, page.getByRole("button", { name: "No idea" }));
    const good = page.getByRole("button", { name: "Good", exact: true });
    await good.waitFor();
    const gap = await foot(".review-rate");
    // The ratings are the bar at the foot, under a short answer or a long one (F887).
    if (gap > 60) throw new Error(`the ratings end ${gap}px above the foot of the screen`);
    if (fact) seen++;
    // After No idea, Good on an Explain one wants a second press (D237): Again moves on at one.
    await tap(page, page.getByRole("button", { name: "Again", exact: true }));
  }
  if (!seen) throw new Error("no Fact exercise came up");
}, "phone");

journey("phone: proof counts wrap at every text size without optional-use gaps", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  const line = page.locator(".phone-skill .skill-shown");
  await line.waitFor();
  await slid(page);
  await tap(page, line.getByRole("button", { name: /^Explained/ }));
  await page.getByRole("dialog", { name: "Explained", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  for (const size of [1, 19 / 17, 23 / 17, 28 / 17]) {
    await page.evaluate((size) => document.documentElement.style.setProperty("--type", String(size)), size);
    const clipped = await line.evaluate((el) => [...el.querySelectorAll(".shown-counts > button")].some((e) => e.getBoundingClientRect().right > innerWidth));
    if (clipped) throw new Error(`proof counts overflow at ${size}`);
  }
  await page.evaluate(() => document.documentElement.style.removeProperty("--type"));
}, "phone");

journey("phone: Review's confidence labels stay in their buttons at the largest text, and Open in source is a 44 pt tap (F100, F101)", async (page) => {
  // At iOS's largest text "Think so" wrapped and its "so" hung below the button, which kept the Mac's 40px height;
  // Open in source stayed the Mac's 24px link, and a tap just off it did nothing.
  await page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const reach = (e: HTMLElement): [number, number] => {
    const r = e.getBoundingClientRect();
    let [w, h] = [r.width, r.height];
    for (const at of ["::before", "::after"]) {
      const cs = getComputedStyle(e, at);
      if (cs.content === "none" || cs.position !== "absolute") continue;
      const out = (v: string) => Math.max(0, -parseFloat(v) || 0);
      w = Math.max(w, r.width + out(cs.left) + out(cs.right));
      h = Math.max(h, r.height + out(cs.top) + out(cs.bottom));
    }
    return [w, h];
  };
  for (let i = 0; ; i++) {
    if (i > 12) throw new Error("no exercise in the review showed its source");
    const sure = page.getByRole("radio", { name: "Think so" });
    await sure.or(page.locator(".phone-full .review-end")).first().waitFor();
    if (!(await sure.count())) throw new Error("the review ended before any exercise showed its source");
    const spill = await page.locator(".quiz-sure button").evaluateAll((els) => els.flatMap((b) => {
      const box = b.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(b);
      const text = range.getBoundingClientRect();
      return text.bottom > box.bottom + 1 || text.top < box.top - 1 ? [`${b.textContent}: text ${Math.round(text.top)}–${Math.round(text.bottom)}, button ${Math.round(box.top)}–${Math.round(box.bottom)}`] : [];
    }));
    if (spill.length) throw new Error(`a confidence label spills out of its button: ${spill.join("; ")}`);
    const field = page.locator(".phone-full .quiz-answer:visible");
    if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
    await tap(page, sure);
    const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
    if (await check.count()) await tap(page, check);
    // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
    if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
    const good = page.getByRole("button", { name: "Good", exact: true });
    await good.waitFor();
    const open = page.getByRole("button", { name: /Open in source/ });
    if (await open.count()) {
      const [w, h] = await open.evaluate(reach);
      if (w < 44 || h < 44) throw new Error(`Open in source is ${Math.round(w)}×${Math.round(h)} pt to a finger: want 44`);
      // And a finger 20 pt above or below its middle lands on it: nothing clips or covers the margin.
      const off = await open.evaluate((b) => {
        // In view first: under a long answer the source sits below the fold or behind the ratings, where no point finds it.
        b.scrollIntoView({ block: "center" });
        const r = b.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        return [y - 20, y + 20].filter((at) => !b.contains(document.elementFromPoint(x, at))).map((at) => Math.round(at - y));
      });
      if (off.length) throw new Error(`a tap ${off.join(" and ")} pt off Open in source's middle misses it`);
      break;
    }
    const q = await page.locator(".review-q").innerText();
    await tap(page, good);
    await until("the next exercise comes up", async () => (await page.locator(".phone-full .review-end").count()) > 0 || (await page.locator(".review-q").innerText().catch(() => "")) !== q);
  }
}, "phone");

journey("phone: every screen's text follows the iPhone's text size, and Start review still holds its label at the largest (F70)", async (page) => {
  // Ore drew every size in fixed pixels, so a phone set to larger text read Ore at the default size.
  const size = (sel: string) => page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const type = (t: number) => page.evaluate((t) => document.documentElement.style.setProperty("--type", String(t)), t);
  await type(1);
  const start = page.getByRole("button", { name: "Start review" });
  const before = await start.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await type(28 / 17); // the largest Ore follows: the first accessibility size
  const after = await start.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  if (Math.abs(after / before - 28 / 17) > 0.02) throw new Error(`Start review's text went from ${before}px to ${after}px at 28/17`);
  const clipped = await start.evaluate((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
  if (clipped) throw new Error("Start review clips its label at the largest text size");
  await type(1);
  await phoneSource(page, "The Story Spine");
  const body = await size(".phone-reader .doc p");
  await type(1.353);
  const larger = await size(".phone-reader .doc p");
  // A source reads at 20px and takes three quarters of the change (F325): 25.3px, above iOS's 23pt body.
  if (Math.abs(body - 20) > 0.1 || Math.abs(larger - 20 * (1 + 0.353 * 0.75)) > 0.2) throw new Error(`the reader's text went from ${body}px to ${larger}px at 1.353`);
}, "phone");

journey("phone: a long press on a skill opens the skill's menu, and Review this skill reviews it", async (page) => {
  // Tyler 2026-11-12: skills had no menu on the phone at all. The Mac's right-click, less Delete.
  await phoneTab(page, "Skills");
  await press(page, page.locator(".phone-skills section button").first());
  for (const name of ["Open", "Review this skill", "Edit skill…", "Importance", "Archive skill"]) await page.getByRole("menuitem", { name }).waitFor();
  if (await page.getByRole("menuitem", { name: /Delete/ }).count()) throw new Error("Delete skill is on the phone's menu");
  await tap(page, page.getByRole("menuitem", { name: "Review this skill" }));
  await page.locator(".phone-full .review, .phone-full .empty-state, .phone-full .loading").first().waitFor();
}, "phone");

journey("phone: Undo of Archive course brings back the lessons it archived, not one archived before (F573)", async (page) => {
  // Codex deep scan 2026-11-24 (intake 6): Undo ran the whole course's restore, so a lesson archived before came back too.
  type Core = { run: <T>(args: string[], input: string | null) => Promise<T> };
  const ids = await page.evaluate(async (root) => {
    const core = (await import("/src/phone/core.ts" as string)) as Core;
    await core.run(["ls", "--json"], null);
    const items = (await import(`/@fs${root}/packages/core/src/items.ts`)) as { createItem: (lib: { root: string }, input: object) => Promise<{ meta: { id: string } }> };
    const made = [];
    for (const part of [1, 2]) made.push((await items.createItem({ root: "/lib" }, { type: "markdown", title: `Undo course lesson ${part}`, body: `Lesson ${part} of the undo course.`, course: { id: "undo-course", title: "Undo course", part } })).meta.id);
    await core.run(["archive", made[1]!, "--json"], null);
    return made;
  }, join(import.meta.dir, "../../../.."));
  const archivedOf = () => page.evaluate(async (ids) => {
    const core = (await import("/src/phone/core.ts" as string)) as Core;
    return (await Promise.all(ids.map(async (id) => !!(await core.run<{ archived_at?: string }>(["show", id, "--json"], null)).archived_at))).join("/");
  }, ids);
  await Bun.sleep(1000); // the page's writes reach IndexedDB in the background
  await page.reload();
  await phoneTab(page, "Sources");
  const course = page.locator(".phone-course").filter({ hasText: "Undo course" });
  await press(page, course);
  await tap(page, page.getByRole("menuitem", { name: "Archive course" }));
  await until("the course is archived", async () => (await archivedOf()) === "true/true");
  if (await page.locator(".toast").count()) throw new Error("an archive that worked raised a toast on the iPhone");
  await page.keyboard.press("Meta+z");
  await until("Undo brings back only the lesson it archived", async () => (await archivedOf()) === "false/true");
  await Bun.sleep(400);
  if ((await archivedOf()) !== "false/true") throw new Error("Undo of Archive course also brought back a lesson archived before it");
  // Undo tapped before the Archive's answer is back: it waits for it, and still brings back the lesson it put away.
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { course: 1500 }));
  await press(page, course);
  await tap(page, page.getByRole("menuitem", { name: "Archive course" }));
  await course.waitFor({ state: "detached" }); // shown at once, its write still on the way
  await page.keyboard.press("Meta+z");
  await page.evaluate(() => delete (window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW);
  await until("a quick Undo brings back the lesson it archived", async () => (await archivedOf()) === "false/true");
}, "phone");

journey("phone: Settings on Today changes the daily goal and the reminder, and they stay (D228)", async (page) => {
  const settings = async () => {
    await phoneTab(page, "Today");
    await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
    await page.locator(".phone-settings h1").waitFor();
  };
  await settings();
  // Nothing on screen offers Undo on the iPhone, so the two gestures are said here once (D398).
  await page.locator(".phone-settings").getByText("Shake the iPhone, or swipe left with three fingers").waitFor();
  await tap(page, page.getByRole("radiogroup", { name: "Minutes a day" }).getByRole("radio", { name: "20" }));
  await tap(page, page.getByRole("switch", { name: "Reminder" }));
  await page.locator(".phone-time").waitFor();
  await settled(page); // the reload drops a save still on its way to the mock, which a real relaunch does not (F477)
  await page.reload();
  await page.locator(".phone-settings h1").waitFor();
  await until("the goal stayed 20", async () => (await page.getByRole("radiogroup", { name: "Minutes a day" }).getByRole("radio", { name: "20" }).getAttribute("aria-checked")) === "true");
  if ((await page.locator(".phone-time").inputValue()) !== "09:00") throw new Error("the reminder didn't stay on at 9:00");
  await tap(page, page.locator(".phone-back"));
  await page.locator(".phone-settings").waitFor({ state: "detached" });
}, "phone");

journey("phone: a goal changed in Settings shows on Today on the way back, without a relaunch (Codex sweep 4)", async (page) => {
  const of = page.locator(".home-path h1.home-time");
  await of.waitFor();
  const was = await of.innerText();
  const want = was.includes("of 5 min") ? "15" : "5";
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await page.locator(".phone-settings h1").waitFor();
  const radio = page.getByRole("radiogroup", { name: "Minutes a day" }).getByRole("radio", { name: want, exact: true });
  await tap(page, radio);
  await until(`${want} is picked`, async () => (await radio.getAttribute("aria-checked")) === "true");
  await tap(page, page.locator(".phone-back"));
  await page.locator(".phone-settings").waitFor({ state: "detached" });
  await until(`Today says of ${want} min`, async () => (await of.innerText()).includes(`of ${want} min`));
}, "phone");

journey("phone: ⌘Z on a rating after leaving Review puts Today's minutes back (F159)", async (page) => {
  const ring = page.locator(".home-path [aria-label$='minutes today']").first();
  await ring.waitFor();
  const before = await ring.getAttribute("aria-label");
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
  await sure.waitFor();
  // Three minutes on this exercise, so the rating shows in Today's minutes.
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 180_000; });
  const field = page.locator(".phone-full .quiz-answer:visible");
  if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
  await tap(page, sure);
  const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
  if (await check.count()) await tap(page, check);
  // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
  if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
  for (let i = 0; i < 3 && (await page.locator(".phone-full .review").count()); i++) {
    await tap(page, page.getByRole("button", { name: "Leave review" }));
    await page.waitForTimeout(400);
  }
  await until("Review is closed", async () => !(await page.locator(".phone-full .review").count()));
  await until("Today counts the rating", async () => (await ring.getAttribute("aria-label")) !== before);
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: /^Undone/ }).first().waitFor();
  await until("Today takes the undone rating back", async () => (await ring.getAttribute("aria-label")) === before, 5000);
}, "phone");

// F411
journey("phone: the mole's note that the goal is met never covers the buttons he answers with", async (page) => {
  // A goal of five minutes, so it is met with exercises still to come (the seed has few due).
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await tap(page, page.getByRole("radiogroup", { name: "Minutes a day" }).getByRole("radio", { name: "5", exact: true }));
  await tap(page, page.locator(".phone-back"));
  await page.locator(".phone-settings").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const note = page.locator(".phone-full .review-goal");
  const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
  const good = page.locator(".phone-full button:visible").filter({ hasText: /^Good/ });
  /** How far the note reaches into the row of buttons, in px; 0 or less is clear of it. */
  const over = (row: string) => page.evaluate((sel) => {
    const n = document.querySelector(".phone-full .review-goal")?.getBoundingClientRect(), r = document.querySelector(`.phone-full ${sel}`)?.getBoundingClientRect();
    return n && r ? Math.round(Math.min(n.bottom, r.bottom) - Math.max(n.top, r.top)) : 0;
  }, row);
  const end = page.locator(".phone-full .review-end");
  let checked = 0;
  for (let n = 0; n < 24 && checked < 2; n++) {
    await sure.or(good).or(end).first().waitFor();
    if (await end.count()) break;
    // The note waits behind the last rating's words (up to 5 s) and goes with the next rating. On a slow runner those
    // words left between this look and the tap below, so the note came and went unseen.
    await page.locator(".phone-full .review-moment").waitFor({ state: "detached" });
    if (await note.isVisible()) {
      for (const row of [".review-q", "#review-sure", ".review-rate"]) if ((await over(row)) > 0) throw new Error(`the goal note covers ${row} by ${await over(row)}px`);
      checked++;
    }
    if (await good.count()) {
      // After No idea a Good wants a second press (D237), so a miss is rated as one.
      const again = page.locator(".phone-full button:visible").filter({ hasText: /^Again/ });
      await tap(page, (await page.getByText("No idea", { exact: true }).count()) ? again : good);
    } else {
      // Three minutes an exercise (the cap), so the day's five are met in two.
      await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 181_000; });
      await tap(page, (await page.locator(".phone-full .quiz-answer:visible").count()) ? page.getByRole("button", { name: "No idea" }) : sure);
    }
    await page.waitForTimeout(700);
  }
  if (!checked) throw new Error("the goal was never met mid-session, so the note never showed");
}, "phone");

journey("phone: a rating still saves after the clock is set back (F183)", async (page) => {
  // The time on an exercise came out negative, core refused it ("elapsed_ms: Too small"), and nothing saved.
  await ownClock(page, new Date("2027-03-12T20:00:00Z"));
  await page.reload();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  const rate = async () => {
    const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
    await sure.waitFor();
    const field = page.locator(".phone-full .quiz-answer:visible");
    if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
    await tap(page, sure);
    const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
    if (await check.count()) await tap(page, check);
    // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
    if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
    await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
  };
  await rate();
  await page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }).waitFor();
  await page.clock.setSystemTime(new Date("2027-03-11T20:01:00Z"));
  await rate();
  await page.waitForTimeout(800);
  const failed = await page.locator(".toast").filter({ hasText: /elapsed|Couldn/ }).count();
  if (failed) throw new Error(`the rating after the clock went back failed: ${await page.locator(".toast").first().innerText()}`);
}, "phone");

// A session across midnight is tested on a set clock (review-session.test.ts: F184, F365, F373). This keeps the one
// state those journeys alone reached, for the every-control sweep (F951 was found in it): a review going on while
// today can't be read.
journey("phone: a review goes on, and ends on its end screen, while today can't be read", async (page) => {
  const fail = (on: boolean) => page.evaluate((on) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = on ? { today: "The library is busy." } : {}), on);
  const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  await sure.waitFor();
  await fail(true);
  const field = page.locator(".phone-full .quiz-answer:visible");
  if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
  await tap(page, sure);
  const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
  if (await check.count()) await tap(page, check);
  // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
  if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
  await sure.waitFor();
  await fail(false);
  // Home's next question is held: its unseen button takes the focus from Done all the same (VoiceOver's place).
  await page.evaluate("window.__ORE_SLOW = { due: new Promise((ok) => (window.__DUE = ok)) }");
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  await page.locator(".review-end").waitFor();
  await tap(page, page.locator(".review-foot").getByRole("button", { name: "Done" }));
  await until("Review is closed", async () => !(await page.locator(".phone-full .review").count()));
  await page.locator(".home-title.waits").waitFor({ state: "attached" });
  await until("Start review has the focus", () => page.locator(".home-go").evaluate((e) => e === document.activeElement));
  await page.evaluate("window.__DUE()");
  await page.locator(".home-ask").waitFor();
}, "phone");

journey("phone: the last rating of a review shows the end screen, not Wrapping up", async (page) => {
  // The phone's `ore` runs in the page, so a rating saves inside the tap's own event: the queue emptied while
  // Review was still busy, and the end screen waited for a tap on Close.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last()); // the picker's, every skill ticked
  const rates = ["Again", "Hard"];
  for (let i = 0; ; i++) {
    if (i > 20) throw new Error("the review never ended");
    const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
    await sure.or(page.locator(".phone-full .review-end")).or(page.getByText("Wrapping up")).first().waitFor();
    if (!(await sure.count())) break;
    const field = page.locator(".phone-full .quiz-answer:visible");
    if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
    await tap(page, sure);
    const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
    if (await check.count()) await tap(page, check);
    // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
    if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
    const rating = page.locator(".phone-full button:visible").filter({ hasText: new RegExp(`^${rates[i] ?? "Good"}`) });
    await rating.waitFor();
    await tap(page, rating);
    await rating.waitFor({ state: "detached" }).catch(() => {});
  }
  await until("the end screen comes up by itself", async () => !(await page.getByText("Wrapping up").count()) && (await page.locator(".phone-full .review-end").count()) > 0);
  if (await page.locator(".phone-full .cart-tip, .phone-full .cart-mole").count()) throw new Error("D255: a cart ride appeared on the phone");
  // Hints are for a Mac's pointer and keys: the engine's own mouse move after a tap put a "Done" chip over the Done
  // button (month rehearsal).
  await page.locator(".phone-full .review-end").getByRole("button", { name: "Done" }).dispatchEvent("pointermove", { pointerType: "mouse", bubbles: true });
  await page.waitForTimeout(700);
  if (await page.locator(".hint").count()) throw new Error("a hover hint stands on the iPhone's end screen");
}, "phone");

// D373 on the phone: the count is a 44 pt tap above Done, and the list has its own Back.
journey("phone: the end screen's count of misses is a 44 pt tap that lists each missed question with its answer, and Back returns", async (page) => {
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const full = page.locator(".phone-full");
  const noIdea = full.locator("button:visible").filter({ hasText: /^No idea/ });
  await noIdea.waitFor();
  await tap(page, noIdea);
  const again = full.locator("button:visible").filter({ hasText: /^Again/ });
  await again.waitFor();
  await tap(page, again);
  await again.waitFor({ state: "detached" }).catch(() => {});
  await page.waitForTimeout(400);
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  const open = full.locator(".end-missed-open");
  await open.waitFor();
  if ((await open.innerText()) !== "1 missed") throw new Error(`the count reads: ${await open.innerText()}`);
  await open.scrollIntoViewIfNeeded();
  const box = (await open.boundingBox())!;
  if (box.height < 44) throw new Error(`the count is a ${Math.round(box.height)} pt tap`);
  await tap(page, open);
  const row = full.locator(".end-missed li");
  await row.waitFor();
  if (!(await row.locator(".end-missed-a").innerText()).trim()) throw new Error("the row has no answer");
  // Its source's title is the link, and a long one is cut inside the row, never pushing it off the screen.
  const link = (await row.locator(".end-missed-from").boundingBox())!, list = (await full.locator(".end-missed").boundingBox())!;
  if (link.x + link.width > list.x + list.width) throw new Error("the source's title runs off the screen");
  const back = full.locator(".review-foot button:visible").filter({ hasText: /^Back$/ });
  if (((await back.boundingBox())!).height < 44) throw new Error("Back is under 44 pt");
  await tap(page, back);
  await full.locator(".end-missed").waitFor({ state: "detached" });
  await open.waitFor();
  // iOS drops the app overnight on this screen: that review is over, so it opens on Today, not in a new one.
  await page.reload();
  await page.getByRole("button", { name: "Start review" }).first().waitFor();
  await page.waitForTimeout(400);
  if (await full.count()) throw new Error("the app opened inside a new review after the last one had ended");
}, "phone");

journey("phone: finishing a source says its exercises are drafted on the Mac, not that they start tomorrow (Codex sweep 4)", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  await tap(page, page.getByRole("button", { name: "Just mark done" }));
  const card = page.locator(".quiz-made");
  await card.waitFor();
  const said = await card.innerText();
  if (!said.includes("Mac") || said.includes("tomorrow")) throw new Error(`the closing card says “${said}” on a phone that drafts nothing`);
}, "phone");

journey("phone: Review's ⋯ on an Explain being typed opens over the keyboard's place, and the draft stays (F53)", async (page) => {
  // Its sheet opened behind the keyboard: the field kept focus, so the keyboard stayed up over it (Mail and Notes put it away).
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await page.locator(".review-pick").waitFor();
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  await page.locator(".review-q").waitFor();
  const more = page.getByRole("button", { name: "Exercise actions" });
  const field = page.getByLabel("Your answer");
  for (let i = 0; i < 10 && !(await field.count()); i++) {
    const was = await page.locator(".review-q").innerText();
    await tap(page, more);
    await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Later", exact: true }));
    await until("Later moves on", async () => (await page.locator(".review-q").innerText()) !== was);
  }
  if (!(await field.count())) throw new Error("no Explain exercise came up in 10 Laters");
  await field.focus();
  await field.fill("Fluency feels like knowing");
  const focused = () => field.evaluate((el) => el === document.activeElement);
  await tap(page, more);
  await page.locator(".action-sheet").getByRole("button", { name: "Later", exact: true }).waitFor();
  if (await focused()) throw new Error("the answer field kept focus, so the keyboard stays up over the sheet");
  // Dismissed, the sheet gives the field its focus (and keyboard) back, with the draft. Esc lands with focus
  // nowhere, as it does in the frame before the sheet has taken it: it is still the sheet's key (F61).
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Escape");
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await page.waitForTimeout(100);
  if (!(await field.count())) throw new Error("Esc on the sheet also left Review");
  if ((await field.inputValue()) !== "Fluency feels like knowing") throw new Error("closing the sheet lost the draft");
  await until("dismissing the sheet gives the answer field its focus back", focused);
  // An action picked moves on: the keyboard doesn't come back up over the next exercise.
  const was = await page.locator(".review-q").innerText();
  await tap(page, more);
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Later", exact: true }));
  await until("Later moves on", async () => (await page.locator(".review-q").innerText()) !== was);
  await page.waitForTimeout(100);
  if (await field.count() && (await focused())) throw new Error("picking Later gave the answer field its focus back, so the keyboard comes up again");
}, "phone");

journey("phone: Review's ⋯ puts an exercise off with Later before its answer, and edits it after (D235)", async (page) => {
  // The phone's Review had no Later (D192 kept it on the Mac) and Edit only in a toolbar beside Ask, which needs the Mac.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await page.locator(".review-pick").waitFor();
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const q = page.locator(".review-q");
  await q.waitFor();
  const first = await q.innerText();
  const more = page.getByRole("button", { name: "Exercise actions" });
  await tap(page, more);
  if (await page.locator(".action-sheet").getByRole("button", { name: "Edit exercise", exact: true }).count()) throw new Error("Edit shows before the answer, which would give it away");
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Later", exact: true }));
  await until("Later moves on", async () => (await q.innerText()) !== first);
  if (await page.getByRole("button", { name: "Ask about this" }).count()) throw new Error("Ask is on the phone, which can't run the AI");
  await tapFact(page);
  await page.getByRole("button", { name: "Good", exact: true }).waitFor();
  await tap(page, more);
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Edit exercise", exact: true }));
  await page.getByRole("button", { name: "Save" }).waitFor();
}, "phone");

journey("phone: Review's ⋯ is as strong as ×, and Edit exercise's question stays under the head with the keyboard up", async (page) => {
  // the ⋯ beside × was three specks; its ink now weighs what ×'s does.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await page.locator(".review-pick").waitFor();
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  await page.locator(".review-q").waitFor();
  const ink = (name: string) =>
    page.getByRole("button", { name, exact: true }).evaluate((b) => {
      const d = b.querySelector("svg path")?.getAttribute("d") ?? "";
      return (d.match(/[aA]/g) ?? []).length; // one arc per dot
    });
  const [dots, x] = [await ink("Exercise actions"), await ink("Leave review")];
  if (dots < x * 0.6) throw new Error(`⋯ has ${dots} dots of ink to ×'s ${x}`);
  // Edit exercise's question went up under the head when the keyboard came up (the answer's buttons were pulled into sight).
  await tapFact(page);
  await page.getByRole("button", { name: "Good", exact: true }).waitFor();
  await tap(page, page.getByRole("button", { name: "Exercise actions" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Edit exercise", exact: true }));
  const question = page.locator(".review-body textarea").first();
  await tap(page, question);
  await keyboardUp(page, 420); // with iOS's own bar and the notch, as on a 402pt iPhone
  const reviewHead = await page.locator(".review-head").boundingBox();
  await until("the question stays below the head", async () => ((await question.boundingBox())?.y ?? -1) >= reviewHead!.y + reviewHead!.height - 1);
}, "phone");

journey("phone: a Finish recall typed a day ago starts empty, as Review's answers do", async (page) => {
  await ownClock(page);
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  const recall = page.getByPlaceholder("In your own words…");
  await tap(page, recall);
  await page.keyboard.type("Typed yesterday");
  await Bun.sleep(500);
  await page.reload();
  await until("the same day it comes back", async () => (await recall.inputValue().catch(() => "")) === "Typed yesterday");
  await page.clock.fastForward("25:00:00");
  await page.reload();
  await recall.waitFor();
  await until("a day on it is gone", async () => (await recall.inputValue()) === "");
}, "phone");

journey("phone: the reader's bars go as he scrolls down, stay away as he scrolls back up, and a single tap on the text brings them back and sends them away (D156)", async (page) => {
  // Tyler 2026-11-18: the bars came back on every scroll up, over the text he was rereading. Books shows them on a tap.
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const body = Array.from({ length: 30 }, (_, i) => `## Part ${i + 1} of the tapped book\n\nRetrieval practice ${i + 1} is the act of pulling information out of memory. It works.\n`).join("\n");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A book of tapped parts", body })).dir, async () => {
    await phoneSource(page, "A book of tapped parts");
    const hidden = () => page.locator(".phone-reader .reader").first().evaluate((r) => r.classList.contains("bars-hidden"));
    // His finger's scroll: a touchmove on the text, then the text moves (Playwright's touchscreen only taps).
    const scroll = (by: number) => page.evaluate(async (by) => {
      const el = document.querySelector(".phone-reader .reader-scroll")!;
      for (let i = 0; i < 4; i++) {
        el.dispatchEvent(Object.assign(new Event("touchmove", { bubbles: true }), { touches: [], changedTouches: [] }));
        el.scrollTop += by / 4;
        await new Promise((r) => setTimeout(r, 40));
      }
    }, by);
    await Bun.sleep(400);
    const bar = page.locator(".phone-tools");
    const remaining = () => bar.locator(".read-sections circle[stroke-dashoffset]").getAttribute("stroke-dashoffset");
    const start = Number(await remaining());
    await scroll(600);
    await until("a scroll down hides the bars", hidden);
    await until("the whole bar clears the bottom edge and the progress ring advances", async () =>
      await bar.evaluate((el) => el.getBoundingClientRect().top >= innerHeight) && Number(await remaining()) < start);
    await scroll(-200);
    await readerStill(page);
    if (!(await hidden())) throw new Error("a scroll back up brought the bars over the text");
    // Tap a line already in view. pointAt scrolled a distant paragraph here immediately before the
    // tap, so the reader correctly treated it as a tap that stops scrolling (F748).
    const p = await page.locator(".phone-reader .doc p").evaluateAll((paragraphs) => {
      const range = document.createRange();
      for (const paragraph of paragraphs) {
        range.selectNodeContents(paragraph);
        const r = range.getClientRects()[0];
        if (r && r.top > 96 && r.bottom < innerHeight - 96) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      throw new Error("No line of text visible between the reader's bars");
    });
    await page.touchscreen.tap(p.x, p.y);
    await until("a single tap brings the bars back", async () => !(await hidden()));
    await Bun.sleep(400);
    await page.touchscreen.tap(p.x, p.y);
    await until("a second single tap sends them away", hidden);
    await Bun.sleep(400);
    // A double tap highlights its paragraph and leaves the bars as they were.
    await doubleTap(page, p.x, p.y);
    await page.getByRole("dialog", { name: "Highlight" }).waitFor();
    await Bun.sleep(500);
    if (!(await hidden())) throw new Error("a double tap toggled the bars");
  });
}, "phone");

journey("phone: Sections opens low with the text above it, pulls up to the top of the screen when the outline is long, and a pull down brings it back, then closes (D316)", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const body = Array.from({ length: 30 }, (_, i) => `## Part ${i + 1} of the long book\n\nRetrieval practice is the act of pulling information out of memory. `.repeat(1) + "It works.\n").join("\n");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A book of thirty parts", body })).dir, async () => {
    await phoneSource(page, "A book of thirty parts");
    await tap(page, page.locator(".read-sections"));
    const sheet = page.locator(".sections-sheet");
    await sheet.waitFor();
    await atRest(sheet);
    const box = async () => (await sheet.boundingBox())!;
    const low = await box();
    // Low: at least half the screen's text still shows above it.
    if (low.y < 844 * 0.45) throw new Error(`Sections opens ${Math.round(844 - low.y)}pt tall: the text above it is covered`);
    // A pull up on the list: the sheet grows to the top of the screen, and all thirty parts can be reached.
    const mid = low.y + low.height / 2;
    await swipe(page, [195, mid], [195, mid - 200]);
    await until("the sheet is pulled up under the status bar", async () => { const b = await box(); return b.y < 120 && b.y >= 40; });
    await atRest(sheet);
    if (Math.abs((await box()).y + (await box()).height - 844) > 1) throw new Error("the pulled-up sheet left the foot of the screen");
    await sheet.locator(".pick-list").evaluate((l) => l.scrollTo(0, l.scrollHeight));
    const last = (await sheet.locator(".pick-row").last().boundingBox())!;
    if (last.y + last.height > 844) throw new Error("the last section is below the screen");
    // Scrolled down, a pull down scrolls the list back first: the sheet stays.
    await sheet.locator(".pick-list").evaluate((l) => l.scrollTo(0, 200));
    await swipe(page, [195, 400], [195, 520], 200, true);
    if ((await box()).y > 120) throw new Error("a pull on a scrolled list moved the sheet");
    // At its top, a short pull down brings it back to where it opened; another, long, closes it.
    await sheet.locator(".pick-list").evaluate((l) => l.scrollTo(0, 0));
    await swipe(page, [195, 300], [195, 380], 400);
    await until("the sheet is back at its low height", async () => Math.abs((await box()).y - low.y) < 2);
    await swipe(page, [195, low.y + 40], [195, low.y + 300]);
    await sheet.waitFor({ state: "detached" });
    // A short outline has nothing to pull up to: the sheet keeps its height.
    await tap(page, page.getByRole("button", { name: "Back" }));
  });
  await phoneSource(page, TESTING);
  // Opened from a keyboard, or with the reader in focus: closing gives focus back.
  await page.locator("button.read-sections").focus();
  await page.keyboard.press("Enter");
  const sheet = page.locator(".sections-sheet");
  await sheet.waitFor();
  await atRest(sheet);
  const was = (await sheet.boundingBox())!;
  await swipe(page, [195, was.y + was.height / 2], [195, was.y + was.height / 2 - 200]);
  await atRest(sheet);
  if (Math.abs((await sheet.boundingBox())!.y - was.y) > 1) throw new Error("a short outline's sheet grew with nothing more to show");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await until("Sections has focus again", () => page.locator("button.read-sections").evaluate((b) => b === document.activeElement));
}, "phone");

journey("phone: the phone ticks under his finger on four moments and no others: a long-press menu opening, a row's swipe passing its mark, a rating, a highlight made (D332)", async (page) => {
  // The page asks the shell (Tauri's haptics plugin) for each tick; here the asks are written down instead.
  await page.addInitScript(`window.__ticks = []; window.__TAURI_INTERNALS__ = { ...window.__TAURI_INTERNALS__, invoke: (cmd, args) => (String(cmd).startsWith("plugin:haptics|") ? (window.__ticks.push(String(cmd).split("|")[1] + (args?.style ? ":" + args.style : "")), Promise.resolve(null)) : Promise.reject(new Error("no Tauri here"))) };`);
  await page.reload();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  const ticks = () => page.evaluate(() => (window as unknown as { __ticks: string[] }).__ticks.join(" "));
  const expectTicks = (when: string, want: string) => until(`${when}: the ticks are "${want}"`, async () => (await ticks()) === want).catch(async (e) => { throw new Error(`${(e as Error).message}, not "${await ticks()}"`); });
  // Opening a screen, a tab and a sheet are silent, as they are in Apple's apps.
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li button").first().waitFor();
  await expectTicks("after opening a tab", "");
  // A long press: one firm tick as the menu opens.
  await press(page, page.locator(".phone-sources li button").first());
  await page.getByRole("menu").waitFor();
  await expectTicks("a long press", "impact_feedback:medium");
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  // A rating: one selection tick when it is recorded.
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const sure = page.getByRole("radio", { name: "Think so" });
  await sure.waitFor();
  await slid(page);
  await tap(page, (await page.locator(".phone-full .quiz-answer:visible").count()) ? page.getByRole("button", { name: "No idea" }) : sure);
  const hard = page.getByRole("button", { name: "Hard", exact: true });
  await hard.waitFor();
  await tap(page, hard);
  await expectTicks("a rating", "impact_feedback:medium selection_feedback");
  // Out of Review and back to the list.
  // Leave review ends the session (its end screen), and again closes it.
  for (let i = 0; i < 2 && (await page.locator(".phone-full").count()); i++) (await tap(page, page.locator(".phone-full").getByRole("button", { name: "Leave review" })), await page.waitForTimeout(800));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li button").nth(1).waitFor();
  // A highlight: one light tick as it is made (a double tap on a paragraph, D224).
  await tap(page, page.locator(".phone-sources button").filter({ hasText: TESTING }));
  await phoneReaderReady(page);
  await slid(page);
  const para = await pointAt(page, "familiarity is easily", ".phone-reader .doc");
  await doubleTap(page, para.x, para.y);
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await expectTicks("a highlight", "impact_feedback:medium selection_feedback impact_feedback:light");
  await page.keyboard.press("Escape");
  await tap(page, page.locator(".phone-full .phone-back"));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  // A row's swipe: one light tick as it passes the point where letting go acts, none for a short one.
  const row = (await page.locator(".phone-sources li button").nth(1).boundingBox())!;
  const y = row.y + row.height / 2;
  await swipe(page, [300, y], [240, y], 200);
  await page.waitForTimeout(300);
  await expectTicks("a short swipe that springs back", "impact_feedback:medium selection_feedback impact_feedback:light");
  await swipe(page, [330, y], [100, y], 300);
  await expectTicks("a swipe past its mark", "impact_feedback:medium selection_feedback impact_feedback:light impact_feedback:light");
}, "phone");

journey("phone: a try typed and left with Back is there when Tries' + opens again, in 44 pt fields (Codex UX sweep 5)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await phoneTries(page);
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  const plan = page.getByLabel("I’ll…");
  const h = await plan.evaluate((e) => e.getBoundingClientRect().height);
  if (h < 44) throw new Error(`the new try's field is ${h} pt tall`);
  await plan.fill("Explain one idea before opening my notes");
  await page.getByLabel("When…").fill("On the bus home");
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill .sh-ask").waitFor();
  await phoneTries(page);
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  if ((await page.getByLabel("I’ll…").inputValue()) !== "Explain one idea before opening my notes") throw new Error("the try he typed is gone");
  if ((await page.getByLabel("When…").inputValue()) !== "On the bus home") throw new Error("its When is gone");
}, "phone");

journey("phone: an answer typed on a skill's page stands clear of the keyboard, is checked in Review, and is kept when he closes Review unrated", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  const field = page.locator(".phone-skill .sh-answer");
  await field.waitFor();
  const asked = (await page.locator(".phone-skill .sh-ask").innerText()).trim();
  const [h, size] = await field.evaluate((e) => [e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).fontSize)]);
  if (h! < 44 || size! < 16) throw new Error(`the field is ${h} pt tall with ${size} px text`);
  await tap(page, field);
  await keyboardUp(page, 336);
  await field.fill("Pulling it out is the practice");
  const go = page.getByRole("button", { name: "Check answer" });
  await atRest(field);
  const top = await page.evaluate(() => window.visualViewport!.height);
  const b = (await field.boundingBox())!;
  if (b.y < 0 || b.y + b.height > top) throw new Error(`the field ends at ${b.y + b.height}, under the keyboard at ${top}`);
  await tap(page, go);
  const review = page.locator(".review");
  await review.locator(".quiz-yours, .quiz-answer-line[data-tried]").first().waitFor();
  if (!(await review.innerText()).includes(asked.slice(0, 40))) throw new Error("Review checked another question");
  await tap(page, review.getByRole("button", { name: "Leave review" }));
  await until("the page has what he typed", async () => (await field.inputValue().catch(() => "")) === "Pulling it out is the practice");
}, "phone");

journey("phone: with the keyboard up, one tap on Save keeps how a try went", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Storytelling" }));
  await phoneTries(page);
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  await page.getByLabel("I’ll…").fill("Explain one idea before opening my notes");
  // The press itself must leave the field its focus: the keyboard goes with it, and the button moves from under the finger.
  const press = async (button: ReturnType<typeof page.locator>) => {
    await atRest(button); // the page still scrolls to the field he just filled
    const b = (await button.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const typing = await page.evaluate(() => document.activeElement?.tagName);
    await page.mouse.up();
    if (typing !== "TEXTAREA") throw new Error(`pressing ${await button.textContent().catch(() => "it")} put the keyboard away (focus on ${typing})`);
  };
  await press(page.locator(".forge-add").getByRole("button", { name: "Add" }));
  const row = page.locator(".phone-full button").filter({ hasText: "Explain one idea" }).first();
  await row.waitFor();
  await tap(page, page.locator(".phone-full button").filter({ hasText: "Outline Thursday" }).first());
  await page.getByLabel("What happened").fill("It held together");
  // The keyboard may be in a plan line instead: that line is saved first, and the use is kept under it.
  await page.locator(".plan-line textarea").first().fill("Thursday at nine");
  await press(page.locator(".desk-write").getByRole("button", { name: "Save" }));
  await page.getByRole("button", { name: "I did it again" }).waitFor();
  const used = await page.locator(".desk-log > div").filter({ hasText: "It held together" }).locator("small").innerText();
  if (!used.includes("Thursday at nine")) throw new Error(`the use was kept as "${used}", without the When he had just written`);
  await tap(page, page.getByRole("button", { name: "I did it again" }));
  await page.getByRole("textbox", { name: "What happened" }).fill("It held again");
  // Both plans at once, the line and the next one: his own edit is not "changed elsewhere".
  await page.getByLabel("Next time I’ll").fill("Outline it on paper");
  await page.locator(".plan-line textarea").nth(1).fill("Outline the next video");
  await press(page.locator(".desk-write").getByRole("button", { name: "Save" }));
  await page.getByText("It held again").first().waitFor();
  await page.getByRole("button", { name: "I did it again" }).waitFor();
}, "phone");

journey("phone: a skill's note opens again where he was in it, and the Dig's buttons are 44 pt taps (Codex UX sweep 8)", async (page) => {
  await phoneTab(page, "Skills");
  const learning = page.locator(".phone-skills button").filter({ hasText: "Learning" });
  await tap(page, learning);
  await phoneNote(page);
  // The note is a page of its own: the page's place is the note's.
  const editor = page.getByRole("textbox", { name: "Skill note" });
  await editor.click();
  await page.keyboard.insertText(Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long note about spacing and recall.`).join("\n"));
  const note = page.locator(".phone-full .phone-page:has(.phone-skill-note)").first();
  await until("the note is long enough to scroll", () => note.evaluate((e) => e.scrollHeight > e.clientHeight + 600));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await note.evaluate((e) => { e.scrollTop = 600; e.dispatchEvent(new Event("scroll")); });
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill .sh-ask").waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first());
  await note.waitFor({ state: "detached" });
  await tap(page, learning);
  await phoneNote(page);
  await until("it opens where he was", () => note.evaluate((e) => e.scrollTop > 500));
  await tap(page, page.locator(".phone-full .phone-back").first());
  // The Dig, from the skill's goal (the seed sets none: he writes one first).
  await tap(page, page.getByRole("button", { name: /What could you show you can do\?/ }).first());
  await page.keyboard.insertText("Explain retrieval practice to a beginner");
  await page.keyboard.press("Enter");
  await tap(page, page.locator(".sh-note .sh-head").getByRole("button", { name: "Recall", exact: true }));
  await tap(page, page.getByRole("button", { name: /^Dig/ }));
  await page.getByLabel("What you remember").fill("Testing beats rereading.");
  const small = await page.locator(".skill-recall").evaluate((root) => [...root.querySelectorAll<HTMLElement>(".skill-recall-close, .skill-recall-foot button")].map((b) => b.getBoundingClientRect()).filter((r) => r.width && r.height < 44).length);
  if (small) throw new Error(`${small} of the Dig's buttons are under 44 pt`);
}, "phone");

journey("phone: ⌘Z pressed as he leaves a skill's note undoes the note, not the step before it (real-use round 9)", async (page) => {
  // The note's step once went on the history only when its screen was taken away: a ⌘Z just after Back (a keyboard on
  // the iPhone) reached the history first and took back the rename before it.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  const h1 = page.locator(".phone-skill h1").first();
  await tap(page, h1.getByRole("button").first());
  await page.getByLabel("Rename Learning").fill("Learning two");
  await page.keyboard.press("Enter");
  await until("the rename shows", async () => (await h1.innerText()).trim() === "Learning two");
  await settled(page);
  await phoneNote(page);
  const editor = page.getByRole("textbox", { name: "Skill note" });
  await editor.click();
  await page.keyboard.insertText("Typed just before Back.");
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.keyboard.press("Meta+z");
  await page.waitForTimeout(800);
  await settled(page);
  if ((await h1.innerText()).trim() !== "Learning two") throw new Error("⌘Z after Back took back the rename");
  await phoneNote(page);
  await until("the note's words are taken back out", async () => !(await editor.innerText()).includes("Typed just before Back."));
  // The rename is the next step back, which leaves the skill as the journeys below expect it.
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.waitForTimeout(600);
  await page.keyboard.press("Meta+z");
  await until("the rename is undone", async () => (await h1.innerText()).trim() === "Learning");
}, "phone");

journey("phone: a toggle's arrow in a note answers a tap anywhere in 44 pt, not only on its glyph (real-use round 9)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await phoneNote(page);
  const editor = page.getByRole("textbox", { name: "Skill note" });
  await editor.click();
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText("> ");
  await page.keyboard.insertText("A summary line");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("The hidden body.");
  const toggle = page.locator(".phone-skill-note .toggle").first();
  await toggle.waitFor();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const caret = toggle.locator(".toggle-caret");
  const closed = () => toggle.evaluate((e) => e.classList.contains("closed"));
  for (const [dx, dy] of [[0, 20], [-20, 0], [0, 0]] as const) {
    const was = await closed();
    const b = (await caret.boundingBox())!;
    await page.touchscreen.tap(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy);
    await until(`a tap ${dx}, ${dy} pt off the arrow's centre folds or unfolds it`, async () => (await closed()) !== was, 2000);
  }
  // Beside it, a tap on the summary still places the caret there.
  const sum = (await toggle.locator(".toggle-body > :first-child").boundingBox())!;
  const was = await closed();
  await page.touchscreen.tap(sum.x + 60, sum.y + sum.height / 2);
  await page.waitForTimeout(300);
  if ((await closed()) !== was) throw new Error("a tap on the summary's words folded the toggle");
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await tap(page, page.locator(".phone-full .phone-back").first());
}, "phone");

journey("phone: the app reopens in Tries or on the try he was on, not back on the skill's page (real-use round 9)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await phoneTries(page);
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await page.locator(".phone-skill nav[aria-label=Tries]").waitFor({ timeout: 5000 }).catch(() => { throw new Error("a reload in Tries came back to the skill's page"); });
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  await page.getByLabel("I’ll…").fill("Sketch the idea from memory before rereading");
  await page.getByLabel("When…").fill("After the morning standup");
  await tap(page, page.locator(".forge-add").getByRole("button", { name: "Add" }));
  const open = page.locator(".phone-skill .desk-row[data-kind=try]").filter({ hasText: "Sketch the idea" }).first();
  await open.waitFor();
  // Keep the actions clear of the scrollbar on both the list and the try it opens.
  await page.locator(".phone-skill").evaluate((el) => el.scrollTop = 1);
  await fits44(page, ".phone-skill .forge-head .icon-btn", "Add something to try beside the scrollbar");
  await tap(page, open);
  await page.locator(".phone-skill .desk-one[data-kind=try]").waitFor();
  const title = (await page.locator(".phone-skill .desk-one[data-kind=try] h1").innerText()).trim();
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await page.locator(".phone-skill .desk-one[data-kind=try]").waitFor({ timeout: 5000 }).catch(() => { throw new Error("a reload on a try came back to the skill's page"); });
  if ((await page.locator(".phone-skill .desk-one[data-kind=try] h1").innerText()).trim() !== title) throw new Error("it reopened on another try");
  await page.locator(".phone-skill").evaluate((el) => el.scrollTop = 1);
  await fits44(page, ".phone-skill .desk-one header button", "Try actions beside the scrollbar");
  // The plan disappears while he practises. His words survive the web view closing at large text.
  const rehearse = async (name: string) => (await tap(page, page.getByRole("button", { name: "Try actions" })), await tap(page, page.locator(".action-sheet").getByRole("button", { name })));
  await rehearse("Rehearse");
  const attempt = page.locator(".phone-skill .rehearsal");
  await attempt.locator("textarea").fill("Sketch a diagram");
  await attempt.locator("textarea").press("End");
  await attempt.locator("textarea").press("Enter");
  if (await attempt.locator("textarea").inputValue() !== "Sketch a diagram\n") throw new Error("Return advanced a multiline phone answer");
  await tap(page, attempt.getByRole("button", { name: "Next" }));
  await page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
  await attempt.locator("textarea").fill("Spot what I left out");
  await settled(page);
  if (await attempt.evaluate((el) => el.scrollWidth > el.clientWidth + 1)) throw new Error("rehearsal scrolls sideways");
  await page.reload();
  await rehearse("Resume rehearsal");
  if (await attempt.locator("textarea").inputValue() !== "Spot what I left out") throw new Error("lost a rehearsal on reload");
  await tap(page, attempt.getByRole("button", { name: "Pause" }));
  await page.locator(".phone-skill .desk-one[data-kind=try]").waitFor();
  // Back still goes up one at a time: Tries, then the skill's page.
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill nav[aria-label=Tries]").waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill .sh-ask").waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first());
}, "phone");

journey("phone: a tap on an exercise's history line lists each review's rating and date (Codex UX sweep 9)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const sure = page.getByRole("radio", { name: "Sure" });
  await sure.or(page.locator(".phone-full .review-end")).first().waitFor();
  for (let i = 0; i < 8 && !(await page.locator(".timeline-tap").count()); i++) {
    if (!(await sure.count())) break;
    const field = page.locator(".phone-full .quiz-answer:visible");
    if (await field.count()) (await tap(page, field), await page.keyboard.type("Spacing beats cramming."));
    await tap(page, sure);
    const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
    if (await check.count()) await tap(page, check);
    // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
    if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
    if (await page.locator(".timeline-tap").count()) break;
    const good = page.locator(".phone-full button:visible").filter({ hasText: /^Good/ });
    await good.waitFor();
    await tap(page, good);
  }
  const line = page.locator(".timeline-tap").first();
  await line.waitFor({ timeout: 3000 });
  await tap(page, line);
  await page.locator(".timeline-list").filter({ hasText: /(Again|Hard|Good|Easy) · / }).waitFor();
  // What the rating showed fits the head bar whole, its longest words too: they were cut off beside a long line.
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
  const chip = page.locator(".review-moment");
  await chip.waitFor();
  for (const words of [null, "Solved a new case", "Strong for about 11 months"]) {
    const cut = await chip.evaluate((el, words) => {
      const why = el.querySelector<HTMLElement>(".moment-why")!;
      if (words) why.textContent = words;
      return why.scrollHeight > why.clientHeight || why.getBoundingClientRect().height > el.clientHeight || why.scrollWidth > why.clientWidth;
    }, words);
    if (cut) throw new Error(`the chip cuts off "${words ?? (await chip.innerText())}"`);
  }
  // A tap says how long it should stay strong, in place of the number (D479).
  // The tap's area is the chip's own, with no animation to hold it there (Reduce Motion): it once covered the whole review.
  const wider = await chip.evaluate((el) => {
    el.style.animation = "none";
    return el.querySelector(".moment-more")!.getBoundingClientRect().height - el.getBoundingClientRect().height;
  });
  if (wider > 1) throw new Error(`the chip's tap area is ${wider}px taller than the chip`);
  await tap(page, chip.locator(".moment-more"));
  await chip.locator(".moment-why").filter({ hasText: /^Strong for about / }).waitFor();
}, "phone");

journey("phone: after a rating scrolled down a long answer, the next exercise opens at the top of its question (F740)", async (page) => {
  // A long answer scrolls (the largest text); the scroller kept its place for the next exercise, which opened
  // mid-question. Every exercise here is made tall enough to scroll, so a kept place can't hide in a short one.
  await page.addStyleTag({ content: ".phone-full .review-body::after { content: ''; display: block; height: 2000px; }" });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const body = page.locator(".phone-full .review-body");
  const question = () => page.locator(".phone-full .review-q").first().textContent();
  const sure = page.getByRole("radio", { name: "Think so" });
  for (let i = 0; i < 2; i++) {
    await sure.waitFor();
    const was = await question();
    // No idea, then Again: Good after No idea asks him to confirm.
    const typed = (await page.locator(".phone-full .quiz-answer:visible").count()) > 0;
    await tap(page, typed ? page.getByRole("button", { name: "No idea" }) : sure);
    const rate = page.getByRole("button", { name: typed ? "Again" : "Good", exact: true });
    await rate.waitFor();
    await body.evaluate((b) => (b.scrollTop = 600));
    if (i === 0) await tap(page, rate);
    else {
      // A finger sliding to its rating sees the dot land (120 ms, DayLine), even on a fast save.
      const start = await rate.evaluate((b) => {
        const { left, width, top, height } = b.getBoundingClientRect();
        const x = left + width / 2, y = top + height / 2;
        const send = (type: string, clientX: number) => b.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX, clientY: y }));
        send("pointerdown", x + 18);
        send("pointermove", x);
        const t = performance.now();
        send("pointerup", x);
        return t;
      });
      await rate.waitFor({ state: "detached" });
      const ms = await page.evaluate((t) => performance.now() - t, start);
      if (ms < 120) throw new Error(`a finger's rating vanished after ${Math.round(ms)}ms, before the dot landed`);
    }
    await until("the next exercise is up", async () => (await sure.count()) > 0 && (await question()) !== was);
    const top = await body.evaluate((b) => b.scrollTop);
    if (top > 1) throw new Error(`the next exercise opened ${top}px down its screen, below the start of its question`);
  }
}, "phone");

journey("phone: back after days away it offers two minutes on Today, a 44 pt tap that starts a review with no pick (D365)", async (page) => {
  const short = page.getByRole("button", { name: "2 minutes", exact: true });
  // With something he is trying, which a full session asks about first (D324).
  await page.evaluate(() => localStorage.setItem("e2e.check-in", "1"));
  // Four days on, for Date only (F468): the seed's last review is days behind.
  await page.clock.setFixedTime(new Date(Date.now() + 4 * 24 * 3600e3));
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await short.waitFor();
  if (process.env.ORE_SHOT) await page.screenshot({ path: process.env.ORE_SHOT });
  const box = (await short.boundingBox())!;
  if (box.height < 44) throw new Error(`the 2 minutes button is ${box.height} pt tall`);
  const start = (await page.getByRole("button", { name: "Start review" }).first().boundingBox())!;
  if (box.y < start.y) throw new Error("2 minutes stands above Start review, which is the main way in");
  await tap(page, short);
  await page.getByRole("radio", { name: "Think so" }).or(page.locator(".review-q")).first().waitFor();
  if (await page.locator(".review-pick").count()) throw new Error("two minutes asked what to review first");
  if (await page.locator(".checkin").count()) throw new Error("two minutes opened on the check-in, not an exercise");
}, "phone");

journey("phone: under an answer longer than the screen the four ratings stay at the foot, and nothing in the page moves them (F887)", async (page) => {
  // The ratings sat in the page after the answer and passage: a long one put them a scroll away, and anything
  // landing above them (the passage, a picture) moved them under his thumb. Every exercise here is made tall.
  await page.addStyleTag({ content: ".phone-full .review-card::before { content: ''; display: block; flex: none; height: 1400px; order: 1; }" });
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const sure = page.getByRole("radio", { name: "Think so" });
  await sure.waitFor();
  const typed = (await page.locator(".phone-full .quiz-answer:visible").count()) > 0;
  await tap(page, typed ? page.getByRole("button", { name: "No idea" }) : sure);
  const rate = page.locator(".phone-full .review-rate");
  await rate.waitFor();
  const at = () => rate.evaluate((el) => { const r = el.getBoundingClientRect(); return { gap: Math.round(innerHeight - r.bottom), top: Math.round(r.top) }; });
  const before = await at();
  if (before.gap < 0 || before.gap > 60) throw new Error(`under a long answer the ratings end ${before.gap}px from the foot of the screen`);
  const body = page.locator(".phone-full .review-body");
  await body.evaluate((b) => (b.scrollTop = 500));
  const after = await at();
  if (after.top !== before.top) throw new Error(`scrolling the answer moved the ratings from y ${before.top} to ${after.top}`);
  for (const b of await rate.locator("button").all()) {
    const h = (await b.boundingBox())!.height;
    if (h < 44) throw new Error(`a rating is ${h} pt tall`);
  }
}, "phone");

// Real-use round 7: the keyboard's height is the tallest screen seen less what shows now, so a window turned on
// its side (a browser; the app itself is portrait only) read as a keyboard 454 pt tall and Review collapsed to nothing.
journey("phone: a window turned on its side is not read as a keyboard, so Review keeps its height (real-use round 7)", async (page) => {
  const keyboard = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--keyboard").trim());
  try {
    await page.setViewportSize({ width: 844, height: 390 });
    await until("no keyboard is counted after the turn", async () => ["", "0px"].includes(await keyboard()));
    // Home's question may fit on one line here, 34 pt tall.
    await page.locator(".home-ask").waitFor();
    await atRest(page.locator(".home-ask"));
    await fits44(page, ".home-ask", "Home's question");
    await page.waitForTimeout(300);
    if (!["", "0px"].includes(await keyboard())) throw new Error(`turned on its side, the keyboard reads ${await keyboard()}`);
  } finally {
    await page.setViewportSize({ width: 390, height: 844 });
  }
}, "phone");

journey("phone: a toast never covers No idea or Check on the next exercise (real-use round 13)", async (page) => {
  // After Redo the next exercise is unanswered and the "Rating / Undo" toast stood on its No idea: a tap there
  // took the rating back instead of showing the answer.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await page.locator(".review-pick").waitFor();
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  const q = page.locator(".review-q");
  await q.waitFor();
  const first = await q.innerText();
  const typed = await page.locator(".phone-full .quiz-answer-line").count();
  if (typed) await tapFact(page);
  else await tap(page, page.getByRole("button", { name: "No idea" }));
  await tap(page, page.getByRole("button", { name: typed ? "Good" : "Again", exact: true }));
  await until("the next exercise", async () => (await q.innerText()) !== first);
  await tap(page, page.getByRole("button", { name: "Undo last rating" }));
  // Redo is the three-finger swipe right: no toast on the iPhone has a button for it (D398).
  await page.keyboard.press("Meta+Shift+z");
  await until("the next exercise again", async () => (await q.innerText()) !== first);
  // Done again, it is as quiet as it was the first time (real-use round 20); the Undo's own toast may still be up.
  if (await page.locator(".toast").filter({ hasText: /^Rating/ }).count()) throw new Error("a redo raised a toast on the iPhone");
  const hit = await page.evaluate(() => {
    const out: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>(".phone-full .review-card .review-foot button, .phone-full #review-check, .phone-full #review-sure button")) {
      const r = b.getBoundingClientRect();
      if (!r.width) continue;
      const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (at && !b.contains(at) && at.closest(".toast")) out.push(b.innerText.trim());
    }
    return out;
  });
  if (hit.length) throw new Error(`the toast covers ${hit.join(", ")}`);
}, "phone");

// The shell's four account commands, stood in for by cloud.ts in a browser (`window.__ORE_CLOUD`).
journey("phone: Settings' Ore Cloud account signs in with Apple, says nothing on a cancel and a failure in its own words, signs out, and asks before it deletes (D398)", async (page) => {
  type Cloud = { signedIn?: boolean; signIn?: string; remove?: string; wait?: number };
  const cloud = (c: Cloud) => page.evaluate((c) => void Object.assign(((window as unknown as { __ORE_CLOUD?: Cloud }).__ORE_CLOUD ??= {}), c), c);
  await cloud({ signedIn: false });
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  const account = page.locator(".phone-settings .cloud-account");
  const apple = account.getByRole("button", { name: "Sign in with Apple" });
  const said = account.getByRole("alert");
  try {
    // Apple's button, by its guidelines: a 44 pt tap, white with black words on the dark page, inside the screen.
    await apple.scrollIntoViewIfNeeded();
    if ((await account.innerText()).includes("this Mac")) throw new Error("The iPhone sign-in row calls the phone this Mac (F1316)");
    const look = () => apple.evaluate((b) => ({ x: b.getBoundingClientRect().left, r: b.getBoundingClientRect().right, h: b.getBoundingClientRect().height, bg: getComputedStyle(b).backgroundColor, ink: getComputedStyle(b).color, logo: !!b.querySelector("svg") }));
    // Once Settings has slid in.
    await until("Apple's button is by its guidelines", async () => {
      const l = await look();
      return l.x >= 0 && l.r <= 390 && l.r - l.x >= 140 && l.h >= 44 && l.bg === "rgb(255, 255, 255)" && l.ink === "rgb(0, 0, 0)" && l.logo;
    });
    // He closes Apple's sheet: nothing is said.
    await cloud({ signIn: "cancel", wait: 300 });
    await tap(page, apple);
    await account.getByRole("status").filter({ hasText: "Waiting for Apple" }).waitFor();
    await until("the button is his again", () => apple.isEnabled());
    if ((await said.count()) || (await page.locator(".toast").count())) throw new Error("a closed Apple sheet said something");
    // A failure shows in the command's own words, under the button.
    await cloud({ signIn: "Ore Cloud didn’t answer. Check your connection, then try again.", wait: 0 });
    await tap(page, apple);
    await said.filter({ hasText: "Ore Cloud didn’t answer. Check your connection, then try again." }).waitFor();
    await cloud({ signIn: "" });
    await tap(page, apple);
    await account.getByText("Signed in with Apple").waitFor();
    if (await said.count()) throw new Error("the last failure still shows once he is signed in");
    const out = account.getByRole("button", { name: "Sign out" });
    const del = account.getByRole("button", { name: "Delete account" });
    await account.getByText("Deletes everything Ore Cloud keeps about you, your synced library too. Your library on this iPhone stays.").waitFor();
    // Delete asks first, as a sheet with the one red row that does it: a tap outside deletes nothing.
    const sheet = page.locator(".action-sheet");
    const sure = sheet.locator(".pick-row.danger").filter({ hasText: "Delete my Ore Cloud account" });
    await tap(page, del);
    await sure.waitFor();
    await page.touchscreen.tap(195, 120);
    await sheet.waitFor({ state: "detached" });
    await out.waitFor();
    // A delete that fails says why, and he is still signed in.
    await cloud({ remove: "Ore Cloud couldn’t delete your account. Try again." });
    await tap(page, del);
    await tap(page, sure);
    await said.filter({ hasText: "Ore Cloud couldn’t delete your account. Try again." }).waitFor();
    await tap(page, out);
    await apple.waitFor();
    if (await said.count()) throw new Error("the failed delete still shows after he signed out");
    await cloud({ remove: "" });
    await tap(page, apple);
    await tap(page, del);
    await tap(page, sure);
    await apple.waitFor();
    if (await page.evaluate(() => (window as unknown as { __ORE_CLOUD: Cloud }).__ORE_CLOUD.signedIn)) throw new Error("the account is still there after Delete");
  } finally {
    await cloud({ signedIn: false, signIn: "", remove: "", wait: 0 });
    await tap(page, page.locator(".phone-back"));
    await page.locator(".phone-settings").waitFor({ state: "detached" });
  }
}, "phone");

journey("phone: Ore Sync's recovery code field sits under its name, a 44 pt field, and with Ore Sync on no iCloud heading stands over nothing (F1372, F1373)", async (page) => {
  type Shell = { __ORE_CLOUD?: { signedIn?: boolean }; __TAURI_INTERNALS__: { invoke: (cmd: string) => Promise<unknown> } };
  const settings = async () => {
    await phoneTab(page, "Today");
    await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
    await page.locator(".phone-settings .cloud-account").waitFor();
  };
  const back = async () => {
    await tap(page, page.locator(".phone-back"));
    await page.locator(".phone-settings").waitFor({ state: "detached" });
  };
  const was = await page.evaluate(() => {
    const w = window as unknown as Shell;
    (w.__ORE_CLOUD ??= {}).signedIn = true;
    return true;
  });
  try {
    await settings();
    const S = page.locator(".phone-settings");
    await tap(page, S.getByRole("button", { name: "Turn on" }));
    const field = S.locator("#sync-code");
    await field.waitFor();
    // The field took the row and its name stood one letter wide, a letter a line.
    await until("the row's name is on one line and the field is a 44 pt field under it", () =>
      page.evaluate(() => {
        const field = document.querySelector<HTMLElement>("#sync-code")!;
        const name = field.closest(".settings-row")!.querySelector<HTMLElement>(".settings-row-text label, .settings-row-text span")!;
        const [n, f] = [name.getBoundingClientRect(), field.getBoundingClientRect()];
        return n.height < 30 && n.width > 100 && f.top >= n.bottom && f.height >= 44 && f.right <= innerWidth;
      }));
    await back();
    // Ore Sync on: the library isn't the iCloud folder, so the iCloud group has nothing to say and is gone, heading too.
    await page.evaluate(() => {
      const t = (window as unknown as Shell).__TAURI_INTERNALS__;
      const real = t.invoke;
      (t as unknown as { real: typeof real }).real = real;
      t.invoke = (cmd) => (cmd === "sync_key" ? Promise.resolve("0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000") : real(cmd));
    });
    await settings();
    await S.getByRole("button", { name: "Turn off" }).waitFor();
    const empty = await S.locator(".settings-group").evaluateAll((gs) => gs.filter((g) => !g.querySelector(".settings-row")).map((g) => g.querySelector("h2")?.textContent ?? ""));
    if (empty.length) throw new Error(`Settings shows a heading over nothing: ${empty.join(", ")}`);
    await back();
  } finally {
    void was;
    await page.evaluate(() => {
      const w = window as unknown as Shell;
      const t = w.__TAURI_INTERNALS__ as unknown as { invoke: unknown; real?: unknown };
      if (t.real) t.invoke = t.real;
      (w.__ORE_CLOUD ??= {}).signedIn = false;
    });
  }
}, "phone");

journey("phone: a double tap in Review acts once: the second tap never presses what the next exercise or the answer puts there", async (page) => {
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const full = page.locator(".phone-full");
  const button = (name: string) => full.locator("button:visible").filter({ hasText: new RegExp(`^${name}`) });
  // The second tap comes once the next buttons are up, on a held clock: a quick double tap on any machine.
  const twice = async (name: string) => {
    await page.waitForTimeout(500);
    const b = (await button(name).boundingBox())!;
    const at = [b.x + b.width / 2, b.y + b.height / 2] as const;
    await page.evaluate(() => {
      let t = performance.now();
      performance.now = () => (t += 1e-6);
    });
    await page.touchscreen.tap(...at);
    await until(`${name} gives way to the next buttons`, async () => (await button(name).count()) === 0 && (await full.locator(".review-foot button:visible, .review-rate button:visible").count()) > 0);
    await page.touchscreen.tap(...at);
    await page.evaluate(() => void delete (performance as { now?: unknown }).now);
  };
  const card = () => full.locator(".review-card").getAttribute("data-id");
  // One tap the moment an exercise shows, with none before it, counts.
  await page.evaluate(() => new Promise<void>((done) => {
    const look = () => {
      const b = [...document.querySelectorAll<HTMLButtonElement>(".phone-full button")].find((x) => x.textContent?.startsWith("No idea") && !x.disabled);
      return b ? (b.click(), done()) : requestAnimationFrame(look);
    };
    look();
  }));
  await button("Good").waitFor();
  // No idea sits where Good comes: the answer shows, unrated.
  await twice("Good");
  await button("No idea").waitFor();
  const first = await card();
  await twice("No idea");
  await page.waitForTimeout(400);
  if ((await card()) !== first || !(await button("Good").count())) throw new Error("a double tap on No idea rated the exercise");
  // Good sits where No idea comes on the next Fact: its answer stays hidden.
  await twice("Good");
  await until("the next exercise", async () => (await card()) !== first);
  await page.waitForTimeout(400);
  if (!(await button("No idea").count())) throw new Error("a double tap on Good showed the next exercise's answer");
  // iOS leaves :hover where the last tap was: the button that comes there looks as it does at rest, not pressed.
  await button("No idea").hover();
  await page.waitForTimeout(300);
  const fill = await button("No idea").evaluate((b) => getComputedStyle(b).backgroundColor);
  if (fill !== "rgba(0, 0, 0, 0)") throw new Error(`No idea is lit ${fill} under a finger already lifted`);
  // The last rating's second tap lands on Done, which comes where Hard was: the end screen stays.
  const end = full.locator(".review-end");
  for (let i = 0; !(await end.count()); i++) {
    if (i > 20) throw new Error("the review never ended");
    const on = await full.locator(".review-card").getAttribute("data-id");
    await twice("No idea");
    await twice("Hard");
    await until("the next exercise or the end screen", async () => (await full.locator(`.review-card[data-id="${on}"]`).count()) === 0 && (await end.or(full.locator(".review-card")).count()) > 0);
  }
  await page.waitForTimeout(400);
  if (!(await end.count())) throw new Error("a double tap on the last rating closed the end screen");
}, "phone");

journey("phone: a tap on the next exercise counts while it is still sliding in", async (page) => {
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const full = page.locator(".phone-full");
  const button = (name: string) => full.locator("button:visible").filter({ hasText: new RegExp(`^${name}`) });
  const card = full.locator(".review-card");
  const rateIt = async () => {
    const was = await card.getAttribute("data-id");
    await tap(page, button("Hard"));
    await full.locator(`.review-card:not([data-id="${was}"])`).waitFor();
  };
  await tap(page, button("No idea"));
  // Each exercise from here is held just into its slide, so a tap meets it moving on any machine. By a style, not a
  // pause from a frame: where frames are slow, the slide was over before the next one came.
  await page.evaluate(() => {
    const held = document.createElement("style");
    held.textContent = ".review-card { animation-play-state: paused !important; animation-delay: -20ms !important; }";
    document.head.append(held);
    (window as any).__letGo = () => held.remove();
  });
  const sliding = () => card.evaluate((el) => el.getAnimations().some((a) => (a as CSSAnimation).animationName === "card-in" && a.playState === "paused"));
  // A real touch where the button is now. `counted`: what it asked for shows by the second frame after it.
  const early = async (what: string, target: ReturnType<typeof button>, counted: string) => {
    await until(`${what}: the exercise is held as it slides in`, sliding);
    const b = (await target.boundingBox())!;
    await page.evaluate((selector) => {
      (window as any).__early = new Promise<boolean>((done) => addEventListener("click", () => requestAnimationFrame(() => requestAnimationFrame(() => done(!!document.querySelector(selector)))), { once: true, capture: true }));
    }, counted);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    if (!(await page.evaluate(() => (window as any).__early as Promise<boolean>))) throw new Error(`${what} did nothing as the exercise slid in`);
  };
  await rateIt();
  await early("Guess", page.getByRole("radio", { name: "Guess", exact: true }), '.phone-full [role="radio"][aria-checked="true"]');
  // Within 44 pt of the rating he tapped, a tap in its first 350 ms is a double tap and does nothing (the journey above).
  await page.waitForTimeout(400);
  await early("No idea", button("No idea"), ".phone-full .review-rate");
  await page.evaluate(() => (window as any).__letGo());
}, "phone");
