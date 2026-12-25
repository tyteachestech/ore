import type { Locator, Page } from "playwright";
import { withReviewExercise, armGood, failNext, hold, isHeld, loaded, release, unhold, isFact, showAnswer, typeFact, journey, openSource, ore, oreCalls, reveal, settled, startReview, TESTING, until } from "../harness";

journey("Add, Settings and What to review: Tab and ⇧Tab stay inside the panel, as a Mac sheet's do", async (page) => {
  const inside = (sel: string) => page.evaluate((sel) => !!document.activeElement?.closest(sel), sel);
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").waitFor();
  for (let n = 0; n < 8; n++) {
    await page.keyboard.press("Shift+Tab");
    if (!(await inside(".add-box"))) throw new Error(`⇧Tab ${n + 1} left the Add box`);
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+Comma");
  await page.locator(".settings-sheet").waitFor();
  for (let n = 0; n < 40; n++) {
    await page.keyboard.press("Tab");
    if (!(await inside(".settings-sheet"))) throw new Error(`Tab ${n + 1} left Settings`);
  }
  // One Esc closes the sheet, even with the hint Tab opened on a control showing.
  await page.keyboard.press("Escape");
  await page.locator(".settings-sheet").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await pick.waitFor();
  // F-new-review-pick-background. Focus could stay trapped on the same row or land on Home.
  const first = pick.getByRole("checkbox").first();
  const all = pick.locator(".pick-all");
  const start = pick.locator(".review-pick-foot button");
  const keys = page.context().browser()?.browserType().name() === "webkit" ? ["Tab", "Alt+Tab"] : ["Tab"];
  for (const key of keys) {
    await all.focus();
    await page.keyboard.press(key);
    if (!await first.evaluate(b => b === document.activeElement)) throw new Error(`${key} from Select all missed the first skill`);
    await page.keyboard.press("Shift+" + key);
    if (!await all.evaluate(b => b === document.activeElement)) throw new Error(`Shift+${key} from the first skill missed Select all`);
    await page.keyboard.press("Shift+" + key);
    if (!await start.evaluate(b => b === document.activeElement)) throw new Error(`Shift+${key} did not wrap to Start review`);
    await page.keyboard.press(key);
    if (!await all.evaluate(b => b === document.activeElement)) throw new Error(`${key} from Start review did not loop to Select all`);
    await page.keyboard.press("Space");
    await until("Start is disabled with nothing picked", () => start.isDisabled());
    await page.keyboard.press("Shift+" + key);
    if (!await pick.getByRole("checkbox").last().evaluate(b => b === document.activeElement)) throw new Error(`Shift+${key} did not skip the disabled Start button`);
    await page.keyboard.press(key);
    if (!await all.evaluate(b => b === document.activeElement)) throw new Error(`${key} did not wrap from the last skill`);
    await page.keyboard.press("Space");
    await until("Start is enabled again", () => start.isEnabled());
  }
  await first.focus();
  for (let n = 0; n < 12; n++) {
    await page.keyboard.press(n % 2 ? "Tab" : "Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    if (!(await inside(".review-pick"))) throw new Error(`Tab left What to review`);
  }
  await page.keyboard.press("Escape");
});

// D359: a Fact exercise asked only how sure he was, then showed the answer, so recognising it could
// pass for recalling it (the Learning Science guidebook, ch. 5: "Every review prompt should require generation").
journey("review: a Fact exercise is typed: keys go in the box, ↵ skips confidence, and a match alone suggests Good", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  // Later until a Fact one is on screen; nothing is rated.
  for (let n = 0; n < 12 && !(await isFact(page)); n++) {
    const was = await page.locator(".review-card").getAttribute("data-id");
    await page.keyboard.press("Meta+KeyL");
    await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
  }
  if (!(await isFact(page))) throw new Error("no Fact exercise came up");
  const box = page.getByRole("textbox", { name: "Your answer", exact: true });
  await until("the answer box has focus", () => box.evaluate((b) => b === document.activeElement));
  // A digit is part of the answer, never a confidence that shows it.
  await page.keyboard.type("2 wrong guess");
  if ((await box.inputValue()) !== "2 wrong guess") throw new Error(`typed: ${await box.inputValue()}`);
  if (await page.locator(".review-answer").count()) throw new Error("a key showed the answer before he checked");
  await page.keyboard.press("Enter");
  await until("↵ checks directly without choosing a confidence", async () => (await page.locator(".review-answer").count()) > 0);
  if (!(await page.locator(".quiz-yours").innerText()).includes("2 wrong guess")) throw new Error("his answer isn't shown beside the answer");
  if (await page.locator(".review-rate .suggested").count()) throw new Error("a wrong answer suggested a rating");
  // The next Fact one, with its own answer typed: ↵ suggests Good.
  const first = await page.locator(".review-card").getAttribute("data-id");
  for (let n = 0; n < 12; n++) {
    const was = await page.locator(".review-card").getAttribute("data-id");
    await page.keyboard.press("Meta+KeyL");
    await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
    if ((await isFact(page)) && (await page.locator(".review-card").getAttribute("data-id")) !== first && (await page.getByRole("textbox", { name: "Your answer", exact: true }).count())) break;
  }
  await typeFact(page);
  await until("Good is suggested", async () => ((await page.getByRole("button", { name: "Good", exact: true }).getAttribute("class")) ?? "").includes("suggested"));
  await page.keyboard.press("Escape");
});

journey("review: Tab and ⇧Tab stay on the card, never in the sidebar or sources hidden behind it", async (page) => {
  const inside = () => page.evaluate(() => !!document.activeElement?.closest(".review"));
  await page.getByRole("button", { name: "Start review" }).click();
  await page.getByRole("dialog", { name: "What to review" }).waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".review-q").waitFor();
  for (let n = 0; n < 12; n++) {
    await page.keyboard.press(n < 6 ? "Tab" : "Shift+Tab");
    if (!(await inside())) throw new Error(`${n < 6 ? "Tab" : "⇧Tab"} ${n + 1} left the review for ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))}`);
  }
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("What to review by keyboard: it opens on its first row, Space unticks it, ↵ starts with the rest", async (page) => {
  await page.getByRole("button", { name: "Start review" }).focus();
  await page.keyboard.press("Enter");
  const pick = page.getByRole("dialog", { name: "What to review" });
  await pick.waitFor();
  await until("the first row has focus", () => page.evaluate(() => !!document.activeElement?.classList.contains("pick-row") && document.activeElement === document.querySelector(".pick-row")));
  await page.keyboard.press("Space");
  await until("Space unticked it", async () => (await pick.locator(".pick-row").first().getAttribute("aria-checked")) === "false");
  await page.keyboard.press("Enter");
  await page.locator(".review-card").waitFor();
});

journey("What to review: Deselect all and Select all flip every row in one click, ⌥-click solos one", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await pick.waitFor();
  const ticks = () => pick.locator(".pick-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("aria-checked")));
  await pick.getByRole("button", { name: "Deselect all" }).click();
  await until("every row unticked", async () => (await ticks()).every((t) => t === "false"));
  await pick.getByRole("button", { name: "Select all" }).click();
  await until("every row ticked", async () => (await ticks()).every((t) => t === "true"));
  const second = pick.locator(".pick-row").nth(1);
  const soloHint = async (what: string) => {
    await pick.getByRole("heading").hover();
    await second.locator(".name").hover();
    await page.getByRole("tooltip").filter({ hasText: what }).waitFor();
    const catches = await page.locator(".hint.through").evaluate((el) => {
      const b = el.getBoundingClientRect();
      return el.parentElement!.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    });
    if (catches) throw new Error("the hint catches a click on the row behind it");
  };
  await soloHint("Option-click to select only this skill");
  await pick.locator(".pick-row").nth(1).click({ modifiers: ["Alt"] });
  await until("only the second row ticked", async () => (await ticks()).every((t, i) => t === String(i === 1)));
  await soloHint("Option-click to select all");
  await pick.locator(".pick-row").nth(1).click({ modifiers: ["Alt"] });
  await until("⌥-click again ticks every row", async () => (await ticks()).every((t) => t === "true"));
  await pick.locator(".pick-gems .near").first().hover();
  await page.getByRole("tooltip").filter({ hasText: "one good answer from cut" }).waitFor();
  if (await page.getByRole("tooltip").filter({ hasText: "Option-click" }).count()) throw new Error("the skill hint covers the gem hint");
  await page.keyboard.press("Escape");
});

journey("mole says: a reply that lands while the tutor is closed comes out of the mole; a click opens the tutor at it, × waves it off, and one that lands while it is open says nothing (D159)", async (page) => {
  const release: (() => void)[] = [];
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"tutor",')) return route.fallback();
    const message = JSON.parse(body).args[1] as string;
    await new Promise<void>((ok) => release.push(ok));
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ reply: `**${message}** comes back [1].`, citations: [], general: false, hint: false, exercise: null, card: null, ai: { vendor: "claude", model: "mock", prompt_version: "tutor@4" } }) });
  });
  try {
    const tutor = page.getByRole("complementary", { name: "Tutor" });
    const field = page.getByRole("textbox", { name: "Message the tutor" });
    const says = page.locator(".mole-says");
    const ask = async (message: string) => {
      if (!(await tutor.count())) await page.keyboard.press("Meta+j");
      await field.fill(message);
      await page.keyboard.press("Enter");
      await tutor.getByText("Reading your sources…").waitFor();
    };
    // Asked, then closed while it thinks: the reply comes out of the mole, as plain text.
    await ask("Spacing");
    await page.keyboard.press("Escape");
    await until("Esc closes it", async () => (await tutor.count()) === 0);
    if (await says.count()) throw new Error("the mole spoke before the reply came");
    release.shift()!();
    await says.getByRole("button", { name: "Spacing comes back." }).waitFor();
    await page.getByRole("status").filter({ hasText: "The tutor answered: Spacing comes back." }).waitFor({ state: "attached" });
    // A click opens the tutor at it, and the bubble goes.
    await says.getByRole("button", { name: "Spacing comes back." }).focus();
    await page.keyboard.press("Enter");
    await tutor.getByText("Spacing comes back").waitFor();
    if (await says.count()) throw new Error("the bubble stayed with the tutor open");
    const moleFocused = async () => page.evaluate(() => document.activeElement?.matches(".tutor-bubble") ?? false);
    // × waves it off, from the keys too, and focus goes to the mole; the reply is still in the tutor.
    await ask("Interleaving");
    await page.keyboard.press("Escape");
    await until("closing the tutor opened from the bubble puts focus on the mole", moleFocused);
    release.shift()!();
    await says.getByRole("button", { name: "Interleaving comes back." }).waitFor();
    await says.getByRole("button", { name: "Dismiss the reply" }).focus();
    await page.keyboard.press("Enter");
    await until("× waves it off", async () => (await says.count()) === 0);
    await until("focus goes to the mole beside it", moleFocused);
    // One that lands while the tutor is open was heard there, even after closing and reopening it while it
    // thought: closing it again says nothing.
    await ask("Retrieval");
    await page.keyboard.press("Escape");
    await until("Esc closes it", async () => (await tutor.count()) === 0);
    await page.keyboard.press("Meta+j");
    await tutor.getByText("Reading your sources…").waitFor();
    release.shift()!();
    await tutor.getByText("Retrieval comes back").waitFor();
    await page.keyboard.press("Escape");
    await until("Esc closes it", async () => (await tutor.count()) === 0);
    await page.waitForTimeout(200);
    if (await says.count()) throw new Error("the mole repeated a reply he saw land");
  } finally {
    release.forEach((ok) => ok());
    await page.unroute(/\/ore$/);
  }
});

journey("review: a key pressed in Review never types into the skill note selected behind it (WebKit)", async (page) => {
  // Codex UX sweep 13: with the skill note's text selected, ⌘R and then E (Edit, not yet offered) replaced the whole
  // note with "e" and saved it. Review had the focus; WebKit typed into the selection the page behind still held.
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const pm = page.locator(".skill-note .ProseMirror");
  await pm.waitFor();
  await pm.click();
  const line = `Kept through review (${Date.now() % 100000})`;
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.type(line);
  await until("the line is in the note", async () => ((await pm.textContent()) ?? "").includes(line));
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Meta+r");
  const pick = page.getByRole("dialog", { name: "What to review" });
  const review = page.getByRole("dialog", { name: "Review" });
  await until("Review or What to review opens", async () => (await pick.count()) > 0 || (await review.count()) > 0);
  if (await pick.count()) await pick.getByRole("button", { name: "Start review" }).click();
  await review.waitFor();
  await page.waitForTimeout(300);
  await page.keyboard.press("e");
  await page.keyboard.press("x");
  await page.waitForTimeout(300);
  const now = (await pm.textContent()) ?? "";
  if (!now.includes(line) || /^[ex]+$/.test(now.trim())) throw new Error(`the note behind Review changed: ${JSON.stringify(now.slice(0, 80))}`);
}, "webkit");

journey("retiring an exercise in Review updates the strength of the skill page left open under it (Codex sweep 3, numbers)", async (page) => {
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  const gems = page.locator(".skill-strength-line");
  await gems.waitFor();
  const before = await gems.getAttribute("aria-label");
  await startReview(page, /Learning/, true);
  await page.keyboard.press("Shift+Meta+Backspace");
  await page.locator(".toast", { hasText: "Exercise retired" }).waitFor();
  await until("the open skill page counts the retired exercise out", async () => (await gems.getAttribute("aria-label")) !== before);
  await page.keyboard.press("Meta+z");
  await page.locator(".toast", { hasText: "Exercise restored" }).waitFor();
  await until("Undo counts it back in", async () => (await gems.getAttribute("aria-label")) === before);
  await page.keyboard.press("Escape");
});

journey("a rating in Review updates the strength of the skill page left open under it once he leaves Review (real-use round 7)", async (page) => {
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  await page.locator(".skill-strength-line").waitFor();
  const app = oreCalls(page);
  try {
    await startReview(page, /Learning/, true);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is saved", async () => app.rated.length === 1);
    const from = app.calls.length;
    await page.keyboard.press("Escape");
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).click({ timeout: 3000 }).catch(() => {});
    await page.locator(".review").waitFor({ state: "detached" });
    await until("the skill page reads its strength again", async () => app.calls.slice(from).some((c) => c[0] === "stats" && c.includes("--skill=learning")));
  } finally {
    await app.undoAll();
  }
});

journey("Review: Esc gives focus back to Start review when it started there, and from ⌘R with nothing focused to Home's own place", async (page) => {
  const go = page.getByRole("button", { name: "Start review" });
  const pick = page.getByRole("dialog", { name: "What to review" });
  const leave = async () => {
    await pick.waitFor({ timeout: 2000 }).then(() => page.keyboard.press("Enter"), () => {});
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  };
  await go.focus();
  await page.keyboard.press("Enter");
  await leave();
  await until("focus is back on Start review", () => go.evaluate((el) => el === document.activeElement));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+r");
  await leave();
  await page.waitForTimeout(400);
  await until("focus is on one of Home's controls", () => page.evaluate(() => !!document.activeElement?.closest(".home, .main-tools")));
});

journey("Review: Done after the last due exercise leaves focus on a control Home still has, and ↓ moves on from it", async (page) => {
  const app = oreCalls(page);
  try {
    await startReview(page, null);
    for (let n = 0; n < 40 && (await page.locator(".review-q").count()); n++) {
      await reveal(page);
      await page.getByRole("button", { name: "Good", exact: true }).click();
      await until("the next exercise or the end", async () => app.rated.length === n + 1);
      await page.waitForTimeout(150);
      // On a slow run neither is drawn yet 150 ms after a rating, and the loop took that gap for the end (F401).
      await until("the next exercise or the end screen is drawn", async () => (await page.locator(".review-q, .review-end").count()) > 0);
    }
    const done = page.locator(".review-foot").getByRole("button", { name: "Done" });
    await done.waitFor();
    await done.focus();
    await page.keyboard.press("Enter");
    await page.locator(".review").waitFor({ state: "detached" });
    await loaded(page); // Home reads today again: nothing is due, so Start review goes
    const on = () => page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a && a !== document.body ? (a.textContent ?? "").trim() : null; });
    const first = await on();
    if (!first) throw new Error("focus fell to <body> after the session cleared what was due");
    await page.keyboard.press("ArrowDown");
    await until("↓ moves on from it", async () => !!(await on()) && (await on()) !== first);
  } finally {
    await app.undoAll();
  }
});

journey("review: a session under a minute ends on a lit ring and <1 min, as Home says it, never an empty ring and 0 (real-use round 7)", async (page) => {
  const before = (await ore("today")) as { active_ms: number };
  if (before.active_ms >= 30_000) throw new Error(`this journey needs a day with under half a minute reviewed: ${before.active_ms} ms`);
  const app = oreCalls(page);
  try {
    await startReview(page, null);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating is saved", async () => app.rated.length === 1);
    await page.keyboard.press("Escape");
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).waitFor();
    const n = page.locator(".end-lap-n");
    await n.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500); // the count has nothing to count up: the ring settles
    if (process.env.ORE_E2E_SHOT) await page.locator(".review-end").screenshot({ path: process.env.ORE_E2E_SHOT });
    const said = await n.getAttribute("aria-label");
    if (said !== "Under a minute today") throw new Error(`the end screen's minutes read ${JSON.stringify(said)}`);
    const lit = await page.locator(".review-end .dot-ring circle.on").count();
    if (!lit) throw new Error("the end ring has no dot lit after a review that counted");
  } finally {
    await page.keyboard.press("Escape").catch(() => {});
    await app.undoAll();
  }
});

// F539: with three skills kept the end screen ran past a 1280×800 window and Done sat under its foot.
// A shorter window shows the same with one skill row.
journey("review: the end screen's Done stays in sight when the screen runs longer than the window", async (page) => {
  const app = oreCalls(page);
  await page.setViewportSize({ width: 1280, height: 640 });
  await startReview(page, null);
  try {
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    const done = page.locator(".review-foot").getByRole("button", { name: "Done" });
    await done.waitFor();
    await page.waitForTimeout(3000); // the end screen's moment settles
    const box = (await done.boundingBox())!;
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
    if (box.y + box.height > 640) throw new Error(`Done's foot is at ${Math.round(box.y + box.height)}px in a 640px window`);
  } finally {
    await app.undoAll();
  }
});

function buttonColors(button: Locator) {
  return button.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.color].join(" / ");
  });
}

// D373: the end screen said what he kept and never what he missed (Babbel's "Correct my mistakes",
// Codecademy's "Review your answers").
journey("review: the end screen's quiet count of misses opens each missed question with its answer; Esc is its Back, not the screen's", async (page) => {
  const app = oreCalls(page);
  await startReview(page, null);
  try {
    const question = (await page.locator(".review-q").innerText()).trim();
    await page.getByRole("button", { name: "No idea" }).click();
    // F-new-review-rating-hover. Easy replaces No idea under a still pointer. Even after the
    // double-click guard expires, only an actual move within Easy should preview its interval.
    const easy = page.locator(".review-rate .rate-4");
    await until("Easy came up under the pointer", () => easy.evaluate((el) => el.matches(":hover")));
    await page.waitForTimeout(400);
    const next = await page.locator(".timeline i.next").getAttribute("aria-label");
    const inherited = await buttonColors(easy);
    const rect = (await easy.boundingBox())!;
    await page.mouse.move(rect.x + 16, rect.y + 16);
    await page.locator(".timeline i.next.rate-4").waitFor();
    const moved = await buttonColors(easy);
    await page.mouse.move(4, 4);
    await page.locator(".timeline i.next.rate-1").waitFor();
    const rest = await buttonColors(easy);
    if (!next?.includes("if Again") || inherited !== rest || moved === rest) {
      throw new Error(`After No idea: ${next}. Easy before movement: ${inherited}, after: ${moved}, away: ${rest}`);
    }
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await until("the miss is saved", async () => app.calls.some((a) => a[0] === "review" && a.includes("--rating=1")));
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    const open = page.locator(".review-foot").getByRole("button", { name: "1 missed" });
    await open.waitFor();
    await open.click();
    const row = page.locator(".end-missed li");
    await row.waitFor();
    if (!(await row.locator(".end-missed-q").innerText()).includes(question.slice(0, 30))) throw new Error(`the row's question: ${await row.innerText()}`);
    if (!(await row.locator(".end-missed-a").innerText()).trim()) throw new Error("the row has no answer");
    if (await page.locator(".end-emblem:visible").count()) throw new Error("the day's emblem shows under the list");
    await page.keyboard.press("Escape");
    await page.locator(".end-missed").waitFor({ state: "detached" });
    if (!(await page.locator(".review-end").count())) throw new Error("Esc on the list left the end screen");
    await until("the keys are back on the count", () => open.evaluate((b) => b === document.activeElement));
  } finally {
    await app.undoAll();
    if (await page.locator(".review").count()) await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" }).catch(() => {});
  }
});

journey("Review: ⌘K and ⌘/ open over it, Esc goes back to the card, and a palette action leaves Review as Esc does (controls-08)", async (page) => {
  await startReview(page, /Teaching/); // its one due card is an Explain card, answered by typing
  const question = await page.locator(".review-q").innerText();
  const field = page.getByRole("textbox", { name: "Your answer", exact: true });
  await field.fill("half an answ");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await page.keyboard.press("Meta+k");
  await palette.waitFor();
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });
  if ((await page.locator(".review-q").innerText()) !== question) throw new Error("Esc in the palette left the card");
  if (!(await field.evaluate((el) => el === document.activeElement))) throw new Error("focus didn't go back to the answer");
  await page.keyboard.press("Meta+Slash");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await sheet.waitFor();
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  if ((await page.locator(".review-q").innerText()) !== question) throw new Error("Esc in the shortcuts sheet left the card");
  await page.keyboard.press("Meta+k");
  await palette.waitFor();
  await page.keyboard.type("Go to Feed");
  await page.keyboard.press("Enter");
  await page.locator(".review").waitFor({ state: "detached" });
  await page.locator(".home-goal").waitFor({ state: "detached" });
});

journey("review: Esc keeps a half-typed answer and how sure he was, for when the card comes back", async (page) => {
  const pick = page.getByRole("dialog", { name: "What to review" });
  /** Starts a review of only the skills `only` names (null: every skill). */
  const start = async (only: RegExp | null) => {
    await page.getByRole("button", { name: "Start review" }).click();
    await pick.waitFor();
    for (const row of await pick.getByRole("checkbox").all()) {
      const want = !only || only.test(await row.innerText());
      if ((await row.getAttribute("aria-checked") === "true") !== want) await row.click();
    }
    await page.keyboard.press("Enter");
  };
  // Teaching's one card is a question he answers in his own words.
  await start(/Teaching/);
  const field = page.getByRole("textbox", { name: "Your answer" });
  await field.fill("half an answer");
  // F-new-review-confidence-hover. A click must look selected before the pointer leaves.
  const sure = page.getByRole("radio", { name: "Think so" });
  await sure.hover();
  const unpicked = await buttonColors(sure);
  await sure.click();
  const picked = await buttonColors(sure);
  await page.mouse.move(4, 4);
  const away = await buttonColors(sure);
  if (picked === unpicked || picked !== away) throw new Error(`Think so before click: ${unpicked}, after: ${picked}, away: ${away}`);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await start(/Teaching/);
  await until("the answer is still there", async () => (await field.inputValue()) === "half an answer");
  await until("so is how sure he was", async () => (await page.getByRole("radio", { name: "Think so" }).getAttribute("aria-checked")) === "true");
  await field.fill("");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // Every skill again, for the journeys after this one.
  await start(null);
  await page.locator(".review-q").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: a half-typed answer survives quitting the app, for a day", async (page) => {
  // On the Mac it lived in memory only: quitting Ore lost it (daily-session.md: nothing is lost when a session is cut short).
  await page.clock.install();
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  const field = page.getByRole("textbox", { name: "Your answer" });
  await startReview(page, /Teaching/);
  await field.fill("an answer cut short");
  await page.getByRole("radio", { name: "Think so" }).click();
  // ⌘Q: the shell says "quitting" (the page gets no pagehide), and what was typed a moment ago is written at once.
  const written = await page.evaluate(() => {
    (window as unknown as { __emit: (e: string) => void }).__emit("quitting");
    return localStorage.getItem("ore.review-drafts") ?? "";
  });
  if (!written.includes("an answer cut short")) throw new Error("the answer wasn't written when the app said it was quitting");
  await page.reload();
  await startReview(page, /Teaching/);
  await until("the answer is back after the relaunch", async () => (await field.inputValue()) === "an answer cut short");
  await until("so is how sure he was", async () => (await page.getByRole("radio", { name: "Think so" }).getAttribute("aria-checked")) === "true");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  // A day on, it is asked anew.
  await page.clock.fastForward("25:00:00");
  await page.reload();
  await startReview(page, /Teaching/);
  await until("a day on the answer starts empty", async () => (await field.inputValue()) === "");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F909
journey("review: after two days an unfinished answer starts blank and can be restored", async (page) => {
  const app = oreCalls(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const words = "fluency feels like knowing, so they overrate it";
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.reload();
  try {
    await startReview(page, /Teaching/);
    await field.fill(words);
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.clock.fastForward(70_000);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });

    await page.clock.setSystemTime(start + 2 * 864e5);
    await page.reload();
    await startReview(page, /Teaching/);
    if (await field.inputValue()) throw new Error("the earlier answer filled the box");
    const restore = page.getByRole("button", { name: "Restore earlier answer" });
    await page.getByText("Your earlier answer was set aside.").waitFor({ timeout: 5000 });
    await field.fill("a fresh start");
    await field.fill("");
    await restore.click();
    await until("the earlier words are back", async () => (await field.inputValue()) === words);
    await until("the earlier confidence is back", async () => (await page.getByRole("radio", { name: "Think so" }).getAttribute("aria-checked")) === "true");
    await restore.waitFor({ state: "detached" });
    await page.keyboard.press("Meta+z");
    await until("undo leaves the answer blank", async () => (await field.inputValue()) === "");
    await restore.waitFor();
    await page.keyboard.press("Meta+Shift+z");
    await until("redo restores the earlier answer again", async () => (await field.inputValue()) === words);
    await restore.waitFor({ state: "detached" });
    await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 3, gaps: [], feedback: "", covered: [true, true] } }));
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.setViewportSize({ width: 720, height: 480 });
    // F-new-review-undo-checked-restore. Check shows a comparison. It hasn't
    // rated the answer or taken Restore off the history.
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    await page.keyboard.press("Meta+z");
    await until("Undo closes the example and focuses the empty field", () => field.evaluate(el =>
      document.activeElement === el && !(el as HTMLTextAreaElement).value && !document.querySelector(".review-rate")));
    await restore.waitFor();
    // F-new-review-restore-covered. At minimum height the Undo confirmation
    // must leave Restore visible immediately, before the toast disappears.
    await page.locator(".toasts .toast").filter({ hasText: "Undone: Restore earlier answer" }).last().waitFor();
    await restore.evaluate(async button => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const b = button.getBoundingClientRect();
      const frame = button.closest(".review-body")!.getBoundingClientRect();
      const covers = [...document.querySelectorAll(".toasts .toast")].some(t => {
        const r = t.getBoundingClientRect();
        return r.top < b.bottom && b.top < r.bottom && r.left < b.right && b.left < r.right;
      });
      if (b.bottom > frame.bottom + 1 || covers || !button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
        throw new Error("Restore was off screen or covered by the Undo confirmation");
    });
    await page.keyboard.press("Meta+Shift+z");
    await until("Redo brings the words back without opening the example", async () => await field.inputValue() === words);
    if (app.rated.length || await page.getByRole("radio", { name: "Think so" }).getAttribute("aria-checked") !== "true")
      throw new Error("Undo and Redo changed the rating or confidence");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating was saved", async () => app.rated.length === 1);
    const ms = Number(app.calls.find((args) => args[0] === "review")?.find((arg) => arg.startsWith("--elapsed-ms="))?.split("=")[1]);
    if (!(ms > 0 && ms < 70_000)) throw new Error(`recorded ${ms} ms including the earlier attempt's 70 seconds`);
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).click();
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await app.undoAll();
  }
});

journey("review: a resumed answer keeps its active time through Esc and quitting", async (page) => {
  const app = oreCalls(page);
  const field = page.getByRole("textbox", { name: "Your answer" });
  const draft = "fluency feels like knowing, so they overrate it";
  await page.clock.install();
  await page.reload();
  try {
    await startReview(page, /Teaching/);
    await field.fill(draft);
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.clock.fastForward(70_000);
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });

    await page.clock.fastForward("01:00:00");
    await startReview(page, /Teaching/);
    await until("the answer is back after Esc", async () => (await field.inputValue()) === draft);
    await page.clock.fastForward(20_000);
    await page.evaluate(() => (window as unknown as { __emit: (e: string) => void }).__emit("quitting"));
    await page.reload();
    await page.clock.fastForward("01:00:00");

    await startReview(page, /Teaching/);
    await until("the answer is back after the relaunch", async () => (await field.inputValue()) === draft);
    await page.clock.fastForward(31_000);
    await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 3, gaps: [], feedback: "", covered: [true, true] } }));
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the rating was saved", async () => app.rated.length === 1);
    const rating = app.calls.find((args) => args[0] === "review");
    const ms = Number(rating?.find((arg) => arg.startsWith("--elapsed-ms="))?.split("=")[1]);
    // 121 seconds of answering plus the real time taken by the interactions above.
    if (!(ms >= 121_000 && ms < 126_000)) throw new Error(`expected 121000–125999 ms of active time, recorded ${ms} ms`);
    await page.locator(".review-foot").getByRole("button", { name: "Done" }).click();
    await page.locator(".review").waitFor({ state: "detached" });
  } finally {
    await app.undoAll();
  }
});

// F910
journey("review: Practise anyway reviews a source early and counts the time", async (page) => {
  const app = oreCalls(page);
  const { id } = (await ore("ls") as { id: string; title: string }[]).find((item) => item.title === TESTING)!;
  const due = await ore("due", `--source=${id}`) as { id: string }[];
  const setup: { card: string; ts: string }[] = [];
  try {
    for (const exercise of due) {
      setup.push(await ore("review", exercise.id, "--rating=4", "--confidence=3") as { card: string; ts: string });
    }
    if (!setup.length || (await ore("due", `--source=${id}`) as unknown[]).length) throw new Error("the source needs exercises scheduled in the future");
    const before = await ore("today") as { active_ms: number };

    await page.clock.install();
    await openSource(page, TESTING);
    await page.getByRole("button", { name: "Source actions" }).click();
    await page.getByRole("menuitem", { name: "Review this source" }).click();
    await page.getByText("Nothing from this source is due right now.").waitFor();
    const practise = page.getByRole("button", { name: "Practise anyway" });
    await practise.waitFor({ timeout: 5000 });
    await page.locator(".review").focus();
    await page.keyboard.press("Shift+Enter");
    if (!(await practise.isVisible())) throw new Error("Shift+Enter started practice");
    await page.keyboard.press("Enter");
    await page.locator(".review-q").waitFor();
    await page.clock.fastForward(65_000);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the early rating is saved", async () => app.rated.length === 1);
    if (!due.some((exercise) => exercise.id === app.rated[0]?.card)) throw new Error("another source's exercise came up");
    const after = await ore("today") as { active_ms: number; due: number };
    if (after.active_ms - before.active_ms < 65_000) throw new Error("the early review's time didn't count");
    // Keep going reopens this source. Work in the rest of the library can't fill it.
    const end = page.locator(".review-end");
    await until("a fresh question or the receipt", async () => await end.isVisible() || await page.locator("#review-check").isVisible());
    if (!(await end.isVisible())) await page.keyboard.press("Escape");
    await end.getByRole("button", { name: "Done" }).waitFor();
    if (!after.due) throw new Error("the rest of the library needs work due");
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
    if (await end.getByRole("button", { name: "Keep going" }).count()) throw new Error("Keep going would reopen an empty source");
  } finally {
    await app.undoAll();
    for (const record of setup.reverse()) await ore("review", record.card, `--undo=${record.ts}`);
  }
});

journey("review: the screen reader's summary counts the key points as he has marked them, not as the AI did", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 3, gaps: [], feedback: "", covered: [true, true] } }));
  await startReview(page, /Teaching/);
  await page.getByRole("textbox", { name: "Your answer" }).fill("fluency feels like knowing, so they overrate it");
  await page.getByRole("radio", { name: "Think so" }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const live = page.locator(".review .sr-only[aria-live]");
  await until("the AI's marks are read out", async () => (await live.innerText()).includes("Marked 2 of 2 key points"));
  await page.getByRole("button", { name: /^Got: .*Mark as missed$/ }).first().click();
  await until("his correction is read out", async () => (await live.innerText()).includes("Marked 1 of 2 key points"));
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: the keyboard reads each past rating and date, and leaving a hovered rating previews the focused one", async (page) => {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  await page.clock.install({ time: now });
  const at = (days: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    return date.toISOString();
  };
  const reviews = [{ ts: at(-10), rating: 2 }, { ts: at(-7), rating: 3 }, { ts: at(-4), rating: 1 }] as const;
  await withReviewExercise(page, ({ history }) => {
    history.reviews = [...reviews];
    history.next = { 1: at(0), 2: at(4), 3: at(12), 4: at(27) };
  });
  const log = oreCalls(page);
  await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 3, gaps: [], feedback: "", covered: [true, true] } }));
  await startReview(page, /Teaching/);
  await page.getByRole("textbox", { name: "Your answer" }).fill("Familiarity is misleading.");
  await page.getByRole("radio", { name: "Think so" }).click();
  await hold(page, "grade");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await until("the grade is in flight", () => isHeld(page, "grade"));
  const line = page.locator(".timeline");
  await line.waitFor();
  // F-new-review-history-keys. One Tab reaches the latest review. Arrows visit every dot.
  const dates = await page.evaluate((rs) => Object.fromEntries(rs.map(([offset, ts]) =>
    [offset, new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" })])), [-10, -7, -4, 4, 12, 27].map((days) => [days, at(days)] as const));
  const gem = page.locator(".review-gem");
  const point = async (label: string) => {
    const dot = line.locator("i:focus-visible");
    if (await line.locator('i[tabindex="0"]').count() !== 1 || await dot.count() !== 1 || await dot.getAttribute("aria-label") !== label) throw new Error(`no focused point named ${label}`);
    if (await dot.evaluate((el) => getComputedStyle(el).outlineStyle === "none")) throw new Error("no ring on the focused dot");
    await page.getByRole("tooltip", { name: label, exact: true }).waitFor();
  };
  // Crossing several dots can close a hint while its entrance is still running.
  const slowHint = await page.addStyleTag({ content: ".hint { animation-duration: 4s !important }" });
  await gem.focus();
  await page.keyboard.press("Tab");
  await point(`Again · ${dates[-4]}`);
  await page.keyboard.press("Shift+ArrowLeft");
  await point(`Again · ${dates[-4]}`);
  await page.keyboard.press("ArrowLeft");
  await point(`Good · ${dates[-7]}`);
  if (await page.getByRole("tooltip", { name: `Again · ${dates[-4]}`, exact: true }).isVisible()) throw new Error("the previous dot’s hint stayed over the next one");
  await slowHint.evaluate((style) => (style as HTMLStyleElement).remove());
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await point(`Hard · ${dates[-10]}`);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await point(`Next in 12 days if Good · ${dates[12]}`);
  await page.keyboard.press("Tab");
  if (await line.locator("i:focus").count()) throw new Error("Tab stopped twice on one timeline");
  await line.locator("i").nth(1).hover();
  await page.getByRole("tooltip", { name: `Good · ${dates[-7]}`, exact: true }).waitFor();
  await page.mouse.move(4, 4);
  // F-new-review-preview-focus. While the check is pending, the preview starts at Good.
  // Moving from one rating to another never records one, and leaving the bar restores keyboard focus.
  const preview = async (rating: number, name: string, days: number) => {
    const words = `in ${days} days if ${name}`;
    const label = await line.getAttribute("aria-label");
    const when = await line.locator(`.next.rate-${rating}`).getAttribute("aria-label");
    const caption = await page.locator(".review-memory").innerText();
    if (caption || label !== `3 reviews; next ${words}` || when !== `Next ${words} · ${dates[days]}`) {
      throw new Error(`expected ${name} on the dot alone, saw “${caption}” with ${when} and ${label}`);
    }
  };
  const hard = page.locator(".review-rate .rate-2");
  const easy = page.locator(".review-rate .rate-4");
  await preview(3, "Good", 12);
  await hard.focus();
  await preview(2, "Hard", 4);
  await easy.hover();
  await preview(4, "Easy", 27);
  await page.mouse.move(4, 4);
  await preview(2, "Hard", 4);
  await line.locator("i.next").hover();
  await page.getByRole("tooltip", { name: `Next in 4 days if Hard · ${dates[4]}`, exact: true }).waitFor();
  await page.mouse.move(4, 4);
  if (log.calls.some(([cmd]) => cmd === "review")) throw new Error("previewing a rating recorded a review");
  await release(page, "grade");
  await page.locator(".review-rate .rate-3.suggested").waitFor();
  await preview(2, "Hard", 4);
  await gem.focus();
  await preview(3, "Good", 12);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F2084. A cut gem last seen 38 days ago.
async function cutGem(page: Page, good: number, easy: number) {
  await withReviewExercise(page, ({ history }) => {
    history.reviews = [{ ts: new Date(Date.now() - 38 * 86_400_000).toISOString(), rating: 3 }];
    history.gem = { kind: "cut", after: { 1: { kind: "dull", days: 0 }, 2: { kind: "cut", days: 2 }, 3: { kind: "cut", days: good }, 4: { kind: "cut", days: easy } } };
  });
}

journey("review: Good over a miss takes a second press, and a cut gem he misses comes loose with the mole's line; ⌘Z takes both back (D237)", async (page) => {
  await cutGem(page, 9, 14);
  await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 1, gaps: [], feedback: "", covered: [false, false] } }));
  await startReview(page, /Teaching/);
  const q = page.locator(".review-q");
  await page.getByRole("textbox", { name: "Your answer" }).fill("because it is boring");
  await page.getByRole("radio", { name: "Sure", exact: true }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.locator(".review-rate .rate-1.suggested").waitFor();
  await page.locator('.review-gem .gem[data-kind="cut"]').waitFor();
  const was = await q.innerText();
  await page.waitForTimeout(400); // a rating key right after the answer shows is ignored
  // Good, two steps over the marks: it waits, says why, and nothing is recorded.
  const goodAt = () => page.locator(".review-rate .rate-3").evaluate((b) => Math.round(b.getBoundingClientRect().top));
  const goodWas = await goodAt();
  await page.keyboard.press("3");
  const guard = page.locator(".review-guard");
  await guard.waitFor();
  // The warning is the bar's top line (F865): the bar grows up and the buttons stay under his pointer.
  if ((await goodAt()) !== goodWas) throw new Error(`the warning moved Good from y ${goodWas} to ${await goodAt()}`);
  if (!(await guard.innerText()).includes("2 of 2 key points are marked missed. Press Good again to keep it.")) throw new Error(`the guard says: ${await guard.innerText()}`);
  if ((await q.innerText()) !== was) throw new Error("one press of Good over a miss moved on");
  if (await page.locator(".review-moment").count()) throw new Error("a rating that only waits showed a moment");
  // A double click is one decision, not two: Good pressed again at once still waits.
  await page.getByRole("button", { name: "Easy", exact: true }).dblclick();
  await page.waitForTimeout(300);
  if ((await q.innerText()) !== was || !(await guard.innerText()).includes("Press Easy again")) throw new Error("a double click on Easy over a miss recorded it");
  // F-new-review-held-rating: the browser clicks a focused button again on Return's repeats.
  await page.getByRole("button", { name: "Good", exact: true }).focus();
  await page.keyboard.down("Enter");
  const armed = page.locator(".review-rate .rate-3[data-armed]");
  await armed.waitFor();
  await page.waitForTimeout(550); // past the half-second guard against double clicks
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await settled(page);
  if (!(await armed.isVisible())) throw new Error("holding Return confirmed Good over a miss");
  // Marking both points as got means Good no longer goes over the marks: the wait and its reason go.
  const got = page.getByRole("button", { name: /Mark as got$/ });
  const missed = page.getByRole("button", { name: /Mark as missed$/ });
  while (await got.count()) await got.first().click();
  await guard.waitFor({ state: "detached" });
  while (await missed.count()) await missed.first().click();
  await page.locator(".review-rate .rate-1.suggested").waitFor();
  // Again, what the marks say, goes in at one press: the gem comes loose and the line is true to his Sure.
  await page.keyboard.press("1");
  const moment = page.locator('.review-moment[data-tone="miss"]');
  await moment.waitFor();
  await moment.locator('.gem[data-kind="dull"]').waitFor();
  if (!(await moment.innerText()).includes("Came loose")) throw new Error(`the moment says: ${await moment.innerText()}`);
  if ((await moment.innerText()).includes("days")) throw new Error("a miss showed days added");
  const mole = moment.locator(".mole");
  if ((await mole.getAttribute("width")) !== "48") throw new Error("a rating's mole is not 48px");
  if ((await mole.getAttribute("data-mood")) !== "nod") throw new Error("a missed cut gem did not get the gentle nod (D278)");
  // ⌘Z: the rating and its moment are both taken back.
  await page.keyboard.press("Meta+z");
  await moment.waitFor({ state: "detached" });
  // A miss comes back in the session, so the same exercise shows either way: the rating is gone once Undo is.
  await page.getByRole("button", { name: "Undo last rating" }).waitFor({ state: "detached" });
  if ((await q.innerText()) !== was) throw new Error("⌘Z did not leave the exercise showing");
  await until("Esc leaves", async () => (await page.keyboard.press("Escape"), (await page.locator(".review").count()) === 0));
});

journey("what a rating won shows as a chip in the head bar, its days in dots (F140)", async (page) => {
  await cutGem(page, 61, 80);
  try {
    await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { grade: { rating: 3, gaps: [], feedback: "", covered: [true, true] } }));
    await startReview(page, /Teaching/);
    await page.getByRole("textbox", { name: "Your answer" }).fill("Fluency feels like knowing, so you overrate yourself");
    await page.getByRole("radio", { name: "Think so" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.locator(".review-rate .suggested").waitFor();
    await page.waitForTimeout(400); // a rating key right after the answer shows is ignored
    await page.keyboard.press("3");
    const moment = page.locator(".review-moment");
    await moment.waitFor();
    // Its words with the spaces out: the number and "days" are two boxes with a gap, which WebKit's innerText runs together.
    if ((await moment.innerText()).replace(/\s+/g, "") !== "+61daysLastseen38daysago") throw new Error(`the chip says: ${await moment.innerText()}`);
    // The days are a dot number, and the chip sits in the head bar: over no part of the exercise, on one line.
    const m = await moment.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const dots = el.querySelector(".moment-days .dot-number")!;
      return { dots: Math.round(dots.getBoundingClientRect().height), circles: dots.querySelectorAll("circle").length, over: Math.round(r.bottom - document.querySelector(".review-body")!.getBoundingClientRect().top), height: Math.round(r.height) };
    });
    if (m.dots < 18 || !m.circles) throw new Error(`the days are not a dot number: ${JSON.stringify(m)}`);
    if (m.over > 0 || m.height > 44) throw new Error(`the chip is not in the head bar: ${JSON.stringify(m)}`);
    await page.keyboard.press("Meta+z");
    await moment.waitFor({ state: "detached" });
  } finally {
    // Waits for a reply still being rewritten: ⌘Z reads the exercise again, and a plain unroute left that reply to fail as "Route is already handled" (F957).
    await page.unrouteAll({ behavior: "wait" });
    await until("Esc leaves", async () => (await page.keyboard.press("Escape"), (await page.locator(".review").count()) === 0));
  }
});

journey("review: with no AI marks (the check failed), the screen reader counts the ones he sets", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { grade: "AI is signed out." }));
  await startReview(page, /Teaching/);
  await page.getByRole("textbox", { name: "Your answer" }).fill("fluency feels like knowing");
  await page.getByRole("radio", { name: "Think so" }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const live = page.locator(".review .sr-only[aria-live]");
  await page.getByRole("button", { name: /Mark as got$/ }).first().click();
  await until("his mark is read out", async () => (await live.innerText()).includes("Marked 1 of 2 key points"));
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Start review clicked before the skills have loaded still asks what to review", async (page) => {
  // Home's numbers can land before the skill list (CI, 2026-11-07): the click must not start every skill unasked.
  await page.addInitScript("window.__ORE_SLOW = { skills: 1500 }");
  await page.reload();
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await pick.or(page.locator(".review")).first().waitFor();
  if (!(await pick.isVisible())) throw new Error("a review started without asking what to review");
  await until("every skill with cards due is listed", async () => (await pick.getByRole("checkbox").count()) > 1);
  // The rows that came in late are ticked like any others, so ↵ starts so ↵ starts.
  const unticked = await pick.locator('[role=checkbox][aria-checked="false"]').count();
  if (unticked) throw new Error(`${unticked} rows that loaded after the sheet opened came in unticked`);
  await page.keyboard.press("Enter");
  await page.locator(".review-q").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Open in source pauses on the card; Back to Review picks it up where he was", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  const open = page.getByRole("button", { name: /Open in source/ });
  // Show answers until a card offers its passage (a card he typed has none).
  for (let n = 0; n < 6 && !(await open.isVisible()); n++) {
    await q.waitFor();
    await showAnswer(page);
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    await page.waitForTimeout(300); // the passage loads after the answer
    if (await open.isVisible()) break;
    const was = await q.innerText();
    await armGood(page, await page.getByText("No idea", { exact: true }).isVisible());
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await until("the next card", async () => (await q.innerText()) !== was);
  }
  const card = await q.innerText();
  await open.click();
  await page.locator(".doc-head").waitFor();
  await page.getByRole("button", { name: /Back to Review/ }).click();
  await until("the same card, answer still shown", async () => (await q.isVisible()) && (await q.innerText()) === card && (await page.getByRole("button", { name: "Good", exact: true }).isVisible()));
  // Esc in the reader goes back to Review too.
  await open.click();
  await page.locator(".doc-head").waitFor();
  await page.keyboard.press("Escape");
  await until("Esc returns to the card", async () => (await q.isVisible()) && (await q.innerText()) === card);
  // The session stayed open the whole time: rating this card and leaving ends it normally, on the end screen.
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the card moves on", async () => !(await q.isVisible()) || (await q.innerText()) !== card);
  await page.keyboard.press("Escape");
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  await doneButton.waitFor();
  if (await page.locator(".toast", { hasText: /session/i }).count()) throw new Error("ending the session failed");
  // Put back every rating made on the way, for the journeys after this one.
  await page.keyboard.press("Meta+z");
  await until("⌘Z leaves the end screen", async () => !(await doneButton.isVisible()));
  const undo = page.getByRole("button", { name: "Undo last rating" });
  for (let n = 0; n < 6 && (await undo.isVisible()); n++) await undo.click(), await page.waitForTimeout(250);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Enter activates the focused button (Again, Edit exercise, Open in source); on the card it gives the suggested Good", async (page) => {
  const ratings: string[] = [];
  page.on("request", (r) => {
    const m = /"--rating=(\d)"/.exec(r.postData() ?? "");
    if (r.url().endsWith("/ore") && m) ratings.push(m[1]!);
  });
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  const open = page.getByRole("button", { name: /Open in source/ });
  const good = page.getByRole("button", { name: "Good", exact: true });
  // A card with its passage (a Fact card, where ↵ suggests Good).
  for (let n = 0; n < 6; n++) {
    await q.waitFor();
    await showAnswer(page);
    await good.waitFor();
    await page.waitForTimeout(300);
    if (await open.isVisible() && (await good.getAttribute("class"))?.includes("suggested")) break;
    const was = await q.innerText();
    await armGood(page, await page.getByText("No idea", { exact: true }).isVisible());
    await good.click();
    await until("the next card", async () => (await q.innerText()) !== was);
  }
  const card = await q.innerText();
  const before = ratings.length;
  /** Tabs from the Review surface until `name` has focus, then presses Enter. */
  const enterOn = async (name: string) => {
    await page.locator(".review").focus();
    for (let n = 0; n < 40; n++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((name) => (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "").trim().startsWith(name), name)) {
        return page.keyboard.press("Enter");
      }
    }
    throw new Error("Tab never reached " + name);
  };
  await enterOn("Edit exercise");
  await until("Enter on Edit exercise opens the editor", async () => !(await q.isVisible()));
  await page.keyboard.press("Escape");
  await q.waitFor();
  await enterOn("Open in source");
  await page.locator(".doc-head").waitFor();
  await page.keyboard.press("Escape");
  await until("back on the card", async () => (await q.isVisible()) && (await q.innerText()) === card);
  if (ratings.length !== before) throw new Error(`Enter on a button recorded ${ratings.slice(before)}`);
  await page.waitForTimeout(300);
  await enterOn("Again");
  await until("Enter on Again records Again", async () => ratings.length === before + 1);
  if (ratings[before] !== "1") throw new Error(`Enter on Again recorded ${ratings[before]}`);
  // Enter on the Review surface itself still gives the suggestion.
  const undo = page.getByRole("button", { name: "Undo last rating" });
  await undo.click();
  await until("the card is back", async () => (await q.isVisible()) && (await q.innerText()) === card);
  // As he answered it, to rate again: never a blank field to type and check a second time (F1020).
  await good.waitFor();
  if (await page.getByRole("textbox", { name: "Your answer", exact: true }).isVisible()) throw new Error("Undo brought the exercise back unanswered");
  await page.waitForTimeout(350);
  await page.locator(".review").focus();
  await page.keyboard.press("Enter");
  await until("Enter on the card records Good", async () => ratings.length === before + 2);
  if (ratings[before + 1] !== "3") throw new Error(`Enter on the card recorded ${ratings[before + 1]}`);
  await undo.waitFor(); // the rating is sent; Undo shows once it is in
  for (let n = 0; n < 8 && (await undo.isVisible()); n++) await undo.click(), await page.waitForTimeout(250);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

/** Each journey leaves the seeded exercise available to the next journey with a fresh Ask chat. */

journey("review: after an answer the mole is in his corner, waves at the session's first miss only, and opens his chat beside the exercise (D363)", async (page) => {
  await startReview(page, null);
  const q = page.locator(".review-q");
  const mole = page.locator(".review").getByRole("button", { name: "Ask about this" });
  const ask = page.getByRole("region", { name: "Ask about this" });
  if (await mole.count()) throw new Error("the mole is out before the answer");
  const first = await q.innerText();
  await page.getByRole("button", { name: "No idea" }).click();
  await mole.locator('svg[data-mood="wave"]').waitFor();
  if (await page.locator(".review-tools").getByRole("button", { name: "Ask about this" }).count()) throw new Error("the chat icon is still under the ratings");
  await mole.click();
  for (const s of ["Why did I miss it?", "Explain it another way", "Try a similar one"]) await ask.getByRole("button", { name: s }).waitFor();
  await until("the exercise is clear of the chat", async () => {
    const [card, chat] = await Promise.all([page.locator(".review-card").first(), ask].map((l) => l.evaluate((el) => el.getBoundingClientRect())));
    return card!.right <= chat!.left || (await page.evaluate(() => innerWidth)) < 880;
  });
  // Moving on closes his chat; the next miss gets the mole, quiet.
  await page.keyboard.press("Meta+l");
  await until("Later moves on", async () => (await q.innerText()) !== first);
  await ask.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "No idea" }).click();
  await mole.waitFor();
  await page.waitForTimeout(1200);
  if (await mole.locator('svg[data-mood="wave"]').count()) throw new Error("he waved at a second miss");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: rate a card, the session moves on, and Undo brings the card back", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  // The "What to review" sheet comes first once Home knows his skills; Enter takes them all.
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  const first = await q.innerText();
  const session = page.locator(".review");
  const done = async () => Number(await session.getAttribute("data-done"));
  const before = await done();
  // F1904: keep the real rating receipt. Only preparing a new version failed.
  const { calls, rated } = oreCalls(page);
  await page.evaluate(() => {
    let first = true;
    (window as unknown as { __ORE_EDIT: object }).__ORE_EDIT = {
      review(r: { card: string }) {
        if (!first) return r;
        first = false;
        return { ...r, background_failures: [{ job: "remix", card: r.card, message: "Couldn’t prepare new exercise versions. Check the logs folder." }] };
      },
      remix: () => ({ started: true }),
    };
  });
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the session counts the rating", async () => (await done()) === before + 1);
  const retry = (why: string) => page.locator(".toast[role=alert]", { hasText: why }).getByRole("button", { name: "Try again" });
  await failNext(page, "remix", "The folder is still read-only.");
  await retry("Check the logs folder").click();
  await failNext(page, "remix", null);
  await hold(page, "remix");
  await retry("The folder is still read-only").click();
  await page.locator('.toast[data-kind="progress"]', { hasText: "Preparing new exercise versions" }).waitFor();
  await unhold(page, "remix");
  await page.locator(".toast", { hasText: "Started preparing new exercise versions" }).waitFor();
  const retried = calls.filter(([cmd]) => cmd === "remix");
  if (rated.length !== 1 || retried.length !== 1 || retried[0]!.join(" ") !== `remix ${rated[0]!.card} --background`)
    throw new Error("Try again should prepare a version of just that exercise, once, without repeating its rating");
  await page.getByRole("button", { name: "Undo last rating" }).click();
  await until("Undo puts the first card back", async () => (await done()) === before && (await q.innerText()) === first);
  // The button is the same step as ⌘Z: ⇧⌘Z gives the rating again, and ⌘Z takes it back once more.
  await page.keyboard.press("Shift+Meta+z");
  await until("⇧⌘Z after the button's Undo rates it again", async () => (await done()) === before + 1);
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it back", async () => (await done()) === before);
  // Leave Review as he would, so its session ends: one left open carries into the journeys after this one.
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: the next card is loaded while he answers, so a rating moves straight on", async (page) => {
  await startReview(page, null);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  // The one after is loaded by now. From here no exercise can load at all, so only one loaded ahead can show:
  // counted in real seconds (a 1.2 s load against a 0.9 s line), a busy runner could go either way.
  await loaded(page);
  await hold(page, "card show", 9);
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the next card shows with every load held: it was loaded ahead", () => page.evaluate((first) => { const el = document.querySelector<HTMLElement>(".review-q"); return !!el && el.innerText !== first; }, first));
  await unhold(page, "card show");
  await page.getByRole("button", { name: "Undo last rating" }).click();
  await until("Undo puts the first card back", async () => (await q.innerText()) === first);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("review: Again pressed right after No idea rates it; only the key that showed the answer, pressed twice, is let go (F1005)", async (page) => {
  await startReview(page, null);
  for (let n = 0; n < 12 && !(await isFact(page)); n++) {
    await page.getByRole("button", { name: "Later", exact: true }).click();
    await page.waitForTimeout(300);
  }
  if (!(await isFact(page))) throw new Error("no Fact exercise in this session");
  const id = () => page.locator(".review-card").first().getAttribute("data-id");
  const was = await id();
  await page.getByRole("textbox", { name: "Your answer", exact: true }).waitFor();
  await page.keyboard.press("Meta+Backspace");
  await page.keyboard.press("1");
  await until("the rating he pressed is recorded and the next exercise shows", async () => (await id()) !== was, 3000);
  await page.keyboard.press("Escape");
});

journey("review: a toast still up when the session ends stands above the ending's foot, so a press on Done lands (real-use round 17)", async (page) => {
  await page.getByRole("button", { name: "Start review" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  const first = await q.innerText();
  await reveal(page);
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await until("the next exercise", async () => (await q.innerText()) !== first);
  // A rating that fails to save says so in a toast; rated again it saves, and he leaves with the toast still up.
  await reveal(page);
  await failNext(page, "review", "Test disk temporarily unavailable");
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await page.locator(".toast", { hasText: "Test disk temporarily unavailable" }).waitFor();
  await failNext(page, "review", null);
  // A window shorter than the ending: its foot stays at the window's foot, where the toasts stand.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 480 });
  await page.keyboard.press("Escape");
  const doneButton = page.locator(".review-foot").getByRole("button", { name: "Done" });
  try {
  await doneButton.waitFor();
  await page.waitForTimeout(300);
  const hit = await page.evaluate(() => {
    const toast = document.querySelector(".toast");
    const done = [...document.querySelectorAll<HTMLElement>(".review-foot button")].find((b) => b.textContent!.trim() === "Done")!;
    const foot = done.closest(".review-foot")!.getBoundingClientRect();
    const r = done.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const t = toast?.getBoundingClientRect();
    return { toast: !!toast, over: t && t.top < foot.bottom && t.bottom > foot.top ? Math.round(Math.min(t.bottom, foot.bottom) - Math.max(t.top, foot.top)) : 0, lands: !!at && done.contains(at) };
  });
  if (!hit.toast) throw new Error("the toast had gone before the ending showed: the journey proves nothing");
  if (hit.over > 0 || !hit.lands) throw new Error(`the toast reaches ${hit.over}px into the ending's foot${hit.lands ? "" : ", over Done"}`);
  } finally {
    await page.setViewportSize(size);
  }
  // Put the rating back and leave, for the journeys after this one.
  await page.keyboard.press("Meta+z");
  await until("⌘Z leaves the end screen", async () => !(await doneButton.isVisible()));
  const undo = page.getByRole("button", { name: "Undo last rating" });
  for (let n = 0; n < 3 && (await undo.isVisible()); n++) await undo.click(), await page.waitForTimeout(250);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

// F802, F950: a CI run that crossed midnight UTC met the once-a-day check-in (D324) where a journey waited for
// its exercise: the harness marked it asked for the day the page loaded, and the day turned under the journey.
// The app is right to ask on the new day; the journeys count it asked whatever the day (`open` in harness.ts).
journey("review: a session started after the day turns under the page opens on an exercise, not the check-in (F802, F950)", async (page) => {
  // Date only, as the check-in's own journeys move it: the seed's try was last touched before this "today".
  await page.clock.setFixedTime(new Date(Date.now() + 26 * 3600e3));
  await startReview(page, null);
  if (await page.locator(".checkin").count()) throw new Error("the day turned and the review opened on the check-in");
});
