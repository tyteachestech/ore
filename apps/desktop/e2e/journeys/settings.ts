import { type Page } from "playwright";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { hold, isHeld, journey, LIB, loaded, ore, oreCalls, release, reveal, settled, startReview, until } from "../harness";

journey("Settings keeps focus inside as Tab and ⌥Tab run past its last control, as WebKit steps them (Codex sweep 3, a11y)", async (page) => {
  await page.keyboard.press("Meta+Comma");
  const sheet = page.locator(".settings-sheet");
  await sheet.waitFor();
  for (const key of ["Tab", "Alt+Tab", "Shift+Tab", "Shift+Alt+Tab"]) {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(key);
      await Bun.sleep(20);
      const where = await page.evaluate(() => (document.activeElement && document.activeElement !== document.body && !!document.activeElement.closest(".settings-sheet") ? "" : document.activeElement?.tagName ?? "nothing"));
      if (where) throw new Error(`${key} number ${i + 1} put focus on ${where}, outside Settings`);
    }
  }
  await page.keyboard.press("Escape");
  // What Settings read as it opened answers before the page closes: cut off, WebKit called it a page error (F749).
  await settled(page);
}, "webkit");

journey("shortcuts: resetting one to a default another command took since asks before replacing it", async (page) => {
  await page.keyboard.press("Meta+Comma");
  await page.getByRole("tab", { name: "Keyboard shortcuts" }).or(page.getByRole("button", { name: "Keyboard shortcuts" })).first().click();
  const edit = (what: string) => page.getByRole("button", { name: new RegExp(`^${what}: .*Press to change$`) });
  const keysOf = async (what: string) => (await edit(what).getAttribute("aria-label")) ?? "";
  const rebindTo = async (what: string, key: string) => {
    await edit(what).click();
    await page.keyboard.press(key);
  };
  await rebindTo("Slower", "Control+Alt+j");
  await until("Slower has its new keys", async () => !(await keysOf("Slower")).includes("["));
  await rebindTo("Faster", "BracketLeft"); // Slower's default, free now
  await until("Faster has [", async () => (await keysOf("Faster")).includes("["));
  await page.getByRole("button", { name: "Reset Slower to [" }).click();
  await page.getByRole("alert").filter({ hasText: "Faster" }).waitFor();
  await until("nothing changed yet", async () => (await keysOf("Faster")).includes("["));
  await page.getByRole("button", { name: "Replace" }).click();
  await until("Slower has [ again and Faster has none", async () => (await keysOf("Slower")).includes("[") && (await keysOf("Faster")).includes("Not assigned"));
  // Put the keys back for the journeys after this one.
  await page.getByRole("button", { name: /^Reset Faster to / }).click();
  await until("Faster has ] again", async () => (await keysOf("Faster")).includes("]"));
  await page.keyboard.press("Escape");
});

// F541: Settings lists General first (D347) but a first open landed on Reading, one section down.
journey("Settings: a first open lands on General, the first section in its list", async (page) => {
  await page.evaluate(() => localStorage.removeItem("ore.settings"));
  await page.keyboard.press("Meta+Comma");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.waitFor();
  const on = await settings.getByRole("tab", { selected: true }).innerText();
  await page.keyboard.press("Escape");
  if (on.trim() !== "General") throw new Error(`a first open of Settings lands on ${on.trim()}, not General`);
});

journey("Settings: General's switches hold their place while the library's settings load, so a click as it opens lands (F2199)", async (page) => {
  const sw = page.getByRole("switch", { name: "Sound effects" });
  await page.evaluate(() => void ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { settings: 1500 }));
  try {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "General" }).click();
    // Measured once it says it is loading: that line came and went too.
    await page.getByText("Loading your settings").waitFor();
    const before = (await sw.boundingBox())!.y;
    await page.locator(".settings-path").waitFor();
    const after = (await sw.boundingBox())!.y;
    if (Math.abs(after - before) > 1) throw new Error(`Sound effects moved ${Math.round(after - before)} px as the settings came in: a click there as Settings opened missed it`);
  } finally {
    await page.evaluate(() => void ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = undefined));
  }
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Settings" }).waitFor({ state: "detached" });
});

// Tyler's ultrawide, 2026-12-11: the sheet grew with the window, 3,100px wide around a 680px page.
journey("Settings: on an ultrawide window the sheet stays the size of its page, in the middle", async (page) => {
  await page.setViewportSize({ width: 3337, height: 1367 });
  try {
    await page.keyboard.press("Meta+Comma");
    const sheet = page.locator(".settings-sheet");
    await sheet.waitFor();
    const at = (await sheet.boundingBox())!;
    if (at.width > 1200 || at.height > 900) throw new Error(`the Settings sheet is ${at.width} by ${at.height}`);
    if (Math.abs(at.x + at.width / 2 - 3337 / 2) > 1 || Math.abs(at.y + at.height / 2 - 1367 / 2) > 1) throw new Error("the Settings sheet is not in the middle of the window");
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

journey("Settings: ⌘K and ⌘/ still work over it, leaving it for the palette or the shortcuts sheet (Linear)", async (page) => {
  const settings = page.getByRole("dialog", { name: "Settings" });
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  await page.keyboard.press("Meta+k");
  await page.getByRole("dialog", { name: "Command palette" }).waitFor();
  await settings.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  await page.keyboard.press("Meta+Slash");
  await page.getByRole("dialog", { name: "Keyboard shortcuts" }).waitFor();
  await settings.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  // While a shortcut is being recorded, ⌘K is the keys he is giving it.
  await page.keyboard.press("Meta+Comma");
  await settings.getByRole("tab", { name: "Keyboard shortcuts" }).click();
  await settings.getByRole("button", { name: /^Rename source: .*Press to change$/ }).click();
  await page.keyboard.press("Meta+k");
  await settings.getByRole("alert").filter({ hasText: "Command palette" }).waitFor();
  if (await page.getByRole("dialog", { name: "Command palette" }).count()) throw new Error("⌘K while recording opened the palette");
  await page.keyboard.press("Escape");
});

journey("Settings: Esc in the review plan field drops the draft and keeps focus in Settings; the next Esc closes it", async (page) => {
  await page.keyboard.press("Meta+Comma");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "Review" }).click();
  const plan = settings.getByLabel("After what do you review?");
  const was = await plan.inputValue();
  await plan.click();
  await plan.fill("my coffee, half typed");
  await page.keyboard.press("Escape");
  await until("the draft is dropped", async () => (await plan.inputValue()) === was);
  if (!(await settings.evaluate((s) => s.contains(document.activeElement)))) throw new Error("focus left Settings");
  await page.keyboard.press("Escape");
  await settings.waitFor({ state: "detached" });
});
/** Settings › Review › Minutes a day (or another of its choices), picked in Settings, which closes after. */
async function pickGoal(page: Page, min: number, row = "Minutes a day") {
  await page.keyboard.press("Meta+Comma");
  await page.getByRole("tab", { name: "Review" }).click();
  const seg = page.getByRole("radiogroup", { name: row });
  await seg.getByRole("radio", { name: String(min), exact: true }).click();
  await until(`${min} is picked`, async () => (await seg.getByRole("radio", { name: String(min), exact: true }).getAttribute("aria-checked")) === "true");
  await loaded(page);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Settings" }).waitFor({ state: "detached" });
}

journey("settings: a new daily goal reaches an open Review, and ⌘Z of it reaches Home (Codex sweep 4)", async (page) => {
  const log = oreCalls(page);
  const was = (await ore("today")) as { goal_minutes: number };
  await ore("goal", "--minutes", "30");
  try {
    await page.reload();
    await page.locator(".home-path h1.home-time").waitFor();
    await startReview(page, null);
    // Paused on a card's source, as he would step out to Settings (⌘, is the app's, not Review's).
    const open = page.getByRole("button", { name: /Open in source/ });
    for (let n = 0; n < 6 && !(await open.isVisible()); n++) {
      const q = await page.locator(".review-q").innerText();
      await reveal(page);
      if (await open.isVisible()) break;
      await page.getByRole("button", { name: "Good", exact: true }).click();
      await until("the next card", async () => (await page.locator(".review-q").innerText()) !== q);
    }
    await open.click();
    await page.locator(".doc-head").waitFor();
    await pickGoal(page, 5);
    await page.getByRole("button", { name: /Back to Review/ }).click();
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    // Six minutes of review, three a card (the cap per card): past the new goal of 5, short of the old 30.
    for (let n = 0; n < 2 && !(await page.locator(".review-goal").isVisible()); n++) {
      await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 181_000; });
      const q = await page.locator(".review-q").innerText();
      if (!(await page.getByRole("button", { name: "Good", exact: true }).isVisible())) await reveal(page);
      await page.getByRole("button", { name: "Good", exact: true }).click();
      await until("the next card or the goal note", async () => (await page.locator(".review-goal").isVisible()) || (await page.locator(".review-q").innerText().catch(() => q)) !== q);
    }
    await page.locator(".review-goal").waitFor({ timeout: 10000 });
    await page.keyboard.press("Escape");
    await page.locator(".review-foot").getByRole("button", { name: "Done", exact: true }).click();
    await page.locator(".review").waitFor({ state: "detached" });
    const of = page.locator(".home-path h1.home-time");
    await until("Home says of 5", async () => (await of.innerText()).includes("of 5 min"));
    await pickGoal(page, 15);
    await until("Home says of 15", async () => (await of.innerText()).includes("of 15 min"));
    await page.keyboard.press("Meta+z");
    await until("⌘Z puts Home back on 5", async () => (await of.innerText()).includes("of 5 min"));
  } finally {
    await log.undoAll();
    await ore("goal", "--minutes", String(was.goal_minutes));
  }
});

journey("settings: New exercises a day set to 0 mid-session holds back the new exercises still ahead (Codex sweep 4)", async (page) => {
  const log = oreCalls(page);
  const was = (await ore("today")) as { new_per_day: number };
  try {
    await startReview(page, null);
    const q = page.locator(".review-q");
    await q.waitFor();
    const open = page.getByRole("button", { name: /Open in source/ });
    await reveal(page);
    if (!(await open.isVisible())) throw new Error("the first exercise offers no Open in source");
    const ahead = (await page.evaluate(() => document.querySelector(".review-new") === null)) as boolean;
    if (!ahead) throw new Error("the first exercise is a new one: this journey wants a due one first");
    await open.click();
    await page.locator(".doc-head").waitFor();
    await pickGoal(page, 0, "New exercises a day");
    await page.getByRole("button", { name: /Back to Review/ }).click();
    await page.getByRole("button", { name: "Good", exact: true }).waitFor();
    // Rate through the rest: none is a new exercise any more (one in five was, D144).
    // The text is read in one step, null once the session has ended: a visibility check and then a read let
    // the last exercise leave between the two, and the read waited 8 s for it (F924).
    const text = () => page.evaluate(() => (document.querySelector(".review-q") as HTMLElement | null)?.innerText ?? null);
    for (let n = 0, was = await text(); n < 8 && was !== null; n++) {
      if (n > 0 && (await page.locator(".review-new").isVisible())) throw new Error(`“${was}” is new, past a limit of 0`);
      if (!(await page.getByRole("button", { name: "Good", exact: true }).isVisible())) await reveal(page);
      await page.getByRole("button", { name: "Good", exact: true }).click();
      const before = was;
      await until("the next card or the end", async () => (was = await text()) !== before);
    }
  } finally {
    await page.keyboard.press("Escape");
    await log.undoAll();
    await ore("goal", `--new-per-day=${was.new_per_day}`);
  }
});

journey("settings: a When you review that fails to save keeps the words he typed (Codex sweep 4)", async (page) => {
  const was = (await ore("today")) as { plan: string };
  try {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "Review" }).click();
    const field = page.getByLabel("After what do you review?");
    await field.fill("before my study block");
    await field.press("Enter");
    await until("the cue saved", async () => ((await ore("today")) as { plan: string }).plan === "before my study block");
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { goal: "The disk is unavailable." }));
    await field.fill("keep these unsaved words");
    await field.press("Enter");
    await page.locator(".toast").filter({ hasText: "The disk is unavailable." }).waitFor();
    await page.waitForTimeout(300);
    if ((await field.inputValue()) !== "keep these unsaved words") throw new Error(`the field went back to “${await field.inputValue()}”: his words are lost`);
  } finally {
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
    await page.keyboard.press("Escape");
    await ore("goal", "--plan", was.plan);
  }
});

journey("settings: a value in skills.yaml Ore can't use is named in Settings, not used silently (Codex sweep 4)", async (page) => {
  const file = join(LIB, "skills.yaml");
  const was = readFileSync(file, "utf8");
  // An earlier journey may have saved a review section: change its goal there, or add one.
  const bad = /^review:$/m.test(was) ? (/^  goal_minutes: .*$/m.test(was) ? was.replace(/^  goal_minutes: .*$/m, "  goal_minutes: -1") : was.replace(/^review:$/m, "review:\n  goal_minutes: -1")) : `${was.trimEnd()}\nreview:\n  goal_minutes: -1\n`;
  writeFileSync(file, bad);
  try {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("dialog", { name: "Settings" }).getByText("review.goal_minutes is -1").waitFor();
    await page.keyboard.press("Escape");
  } finally {
    writeFileSync(file, was);
  }
});

journey("settings: a goal set outside the list (ore goal --minutes 7) shows picked in Minutes a day (Codex sweep 4)", async (page) => {
  const was = (await ore("today")) as { goal_minutes: number };
  await ore("goal", "--minutes", "7");
  try {
    await page.reload();
    // The page takes keys only once it has drawn: ⌘, pressed as the reload returned opened nothing (F750).
    await page.locator(".home-path").waitFor();
    await loaded(page);
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "Review" }).click();
    const seven = page.getByRole("radio", { name: "7", exact: true });
    await seven.waitFor();
    if ((await seven.getAttribute("aria-checked")) !== "true") throw new Error("7 is offered but not picked");
    await page.keyboard.press("Escape");
  } finally {
    await ore("goal", "--minutes", String(was.goal_minutes));
  }
});
journey("settings: ⌘Z after closing and reopening Settings shows the goal it put back", async (page) => {
  const open = async () => {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "Review" }).click();
  };
  const minutes = page.getByRole("group", { name: "Minutes a day" }).or(page.getByRole("radiogroup", { name: "Minutes a day" }));
  const on = async () => (await minutes.locator("[data-state=on]").innerText()).trim();
  await open();
  const was = await on();
  const other = was === "30" ? "5" : "30";
  await minutes.getByText(other, { exact: true }).click();
  await until("the new goal shows", async () => (await on()) === other);
  await page.waitForTimeout(300); // the save lands and goes on the history
  await page.keyboard.press("Escape");
  await open();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await until("⌘Z shows the old goal in the Settings now open", async () => (await on()) === was);
  await page.keyboard.press("Escape");
});

journey("settings: rapid choices save in order across reopening (F145)", async (page) => {
  await ore("goal", "--minutes=10");
  await page.keyboard.press("Meta+,");
  const panel = page.getByRole("dialog", { name: "Settings" });
  await panel.getByRole("tab", { name: "Review", exact: true }).click();
  const goal = panel.getByRole("radiogroup", { name: "Minutes a day", exact: true });
  await goal.getByRole("radio", { name: "10", exact: true }).waitFor();
  await hold(page, "goal");
  await goal.getByRole("radio", { name: "5", exact: true }).click();
  await until("the first goal change is held", () => isHeld(page, "goal"));
  await goal.getByRole("radio", { name: "10", exact: true }).click();
  await page.waitForTimeout(200); // allow an incorrectly concurrent newer write to land first
  await release(page, "goal");
  await until("both changes have settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  if ((await ore("settings") as { review: { goal_minutes: number } }).review.goal_minutes !== 10) throw new Error("the older goal overwrote the last choice of 10");
  await panel.getByRole("button", { name: "Close settings" }).click();
  await page.keyboard.press("Meta+,");
  await until("reopening shows the saved last choice", async () => (await goal.locator('[aria-checked="true"]').innerText()) === "10");
  // Closing Settings must not create a second independent write queue.
  await hold(page, "goal");
  await goal.getByRole("radio", { name: "5", exact: true }).click();
  await until("the old panel's write is held", () => isHeld(page, "goal"));
  await panel.getByRole("button", { name: "Close settings" }).click();
  await page.keyboard.press("Meta+,");
  await release(page, "goal");
  await until("the reopened panel waits for pending writes", async () => (await goal.locator('[aria-checked="true"]').innerText()) === "5");
  await goal.getByRole("radio", { name: "10", exact: true }).click();
  await until("the final choice is saved", async () => (await ore("settings") as { review: { goal_minutes: number } }).review.goal_minutes === 10);
});

journey("settings: a failed older choice does not roll back the latest choice (F145)", async (page) => {
  await ore("goal", "--minutes=10", "--new-per-day=10");
  await page.keyboard.press("Meta+,");
  const panel = page.getByRole("dialog", { name: "Settings" });
  await panel.getByRole("tab", { name: "Review", exact: true }).click();
  const goal = panel.getByRole("radiogroup", { name: "Minutes a day", exact: true });
  await goal.getByRole("radio", { name: "10", exact: true }).waitFor();
  await page.route("**/ore", async (route) => {
    const args = (route.request().postDataJSON() as { args: string[] }).args;
    if (args[0] === "goal" && args.includes("--minutes=5")) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify("The disk refused this change. Try again.") });
    await route.continue();
  });
  await hold(page, "goal");
  await goal.getByRole("radio", { name: "5", exact: true }).click();
  await until("the older write is held", () => isHeld(page, "goal"));
  await goal.getByRole("radio", { name: "15", exact: true }).click();
  await release(page, "goal");
  await page.locator(".toast").filter({ hasText: "The disk refused" }).waitFor();
  await until("the later choice survives the failure", async () => (await ore("settings") as { review: { goal_minutes: number } }).review.goal_minutes === 15 && (await goal.locator('[aria-checked="true"]').innerText()) === "15");
  // A later change to another setting must not carry the failed field into displayed state.
  const fresh = panel.getByRole("radiogroup", { name: "New exercises a day", exact: true });
  await hold(page, "goal");
  await goal.getByRole("radio", { name: "5", exact: true }).click();
  await until("the failing choice waits before a different setting", () => isHeld(page, "goal"));
  await fresh.getByRole("radio", { name: "20", exact: true }).click();
  await release(page, "goal");
  await until("both displayed fields match what saved", async () => (await fresh.locator('[aria-checked="true"]').innerText()) === "20" && (await goal.locator('[aria-checked="true"]').innerText()) === "15");
  // A latest choice that fails rolls back to the actual saved value and can be tried again.
  await goal.getByRole("radio", { name: "5", exact: true }).click();
  await until("a failed latest choice returns to the saved value", async () => (await goal.locator('[aria-checked="true"]').innerText()) === "15");
  await page.unroute("**/ore");
  await fresh.getByRole("radio", { name: "10", exact: true }).click();
  await goal.getByRole("radio", { name: "10", exact: true }).click();
  await until("the queue still accepts changes after failure", async () => (await ore("settings") as { review: { goal_minutes: number } }).review.goal_minutes === 10);
});

journey("Settings: a click outside the sheet saves the review plan he typed (D211, sweep 5)", async (page) => {
  await page.keyboard.press("Meta+Comma");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "Review" }).click();
  const plan = settings.getByLabel("After what do you review?");
  const was = await plan.inputValue();
  await plan.click();
  await plan.fill("my pointer coffee");
  await page.mouse.click(8, 400); // the app's margin around the sheet
  await settings.waitFor({ state: "detached" });
  await page.keyboard.press("Meta+Comma");
  await settings.getByRole("tab", { name: "Review" }).click();
  await until("the plan was saved", async () => (await plan.inputValue()) === "my pointer coffee");
  await plan.fill(was);
  await page.keyboard.press("Enter");
  await settled(page);
  await page.keyboard.press("Escape");
});

journey("Settings: each section opens at its top, however far the last one was scrolled (F296)", async (page) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const settings = page.getByRole("dialog", { name: "Settings" });
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  await settings.getByRole("tab", { name: "Review" }).click();
  const main = settings.locator(".settings-main");
  // Scrolled again on each look: the section's settings come in a moment after the tab opens, and a scroll made
  // before then had nowhere to go (F524).
  await until("Review scrolls", () => main.evaluate((el) => ((el.scrollTop = el.scrollHeight), el.scrollTop > 0)));
  await settings.getByRole("tab", { name: "Keyboard shortcuts" }).click();
  await until("Keyboard shortcuts opens at its top", () => main.evaluate((el) => el.scrollTop === 0));
  await settings.getByRole("tab", { name: "Review" }).click();
  await page.keyboard.press("Escape");
});

journey("Settings: enlarged to 200% the sections run across the top and no choice is cut off (F259)", async (page) => {
  // A 1280 px window at 200% is 640 px to the page.
  await page.setViewportSize({ width: 640, height: 400 });
  const settings = page.getByRole("dialog", { name: "Settings" });
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  const tabs = settings.getByRole("tab");
  const n = await tabs.count();
  // General first and shortcuts last, as a Mac app's settings run; between them the order he works in (D347).
  const names = (await tabs.allInnerTexts()).map((t) => t.trim()).join(", ");
  if (names !== "General, Reading, Review, AI, Keyboard shortcuts") throw new Error(`the sections read: ${names}`);
  const tops = await tabs.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  if (new Set(tops).size !== 1) throw new Error(`the sections are not one row across the top: tops ${tops.join(", ")}`);
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    const name = await tabs.nth(i).innerText();
    const cut = await settings.locator(".settings-main").evaluate((main) => {
      const edge = main.getBoundingClientRect().right;
      return [...main.querySelectorAll(".settings-row-control > *, .settings-row-text")].filter((el) => el.getBoundingClientRect().right > edge + 0.5).map((el) => (el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 40));
    });
    if (cut.length) throw new Error(`${name}: cut off at the sheet's edge: ${cut.join(" | ")}`);
  }
  // In a row, the arrows that move along it change the section.
  await tabs.nth(0).click();
  await page.keyboard.press("ArrowRight");
  await until("→ opens the next section", async () => (await tabs.nth(1).getAttribute("aria-selected")) === "true");
  await tabs.nth(0).click();
  await page.keyboard.press("Escape");
});

journey("Settings: Appearance turns the app light or dark at once, a relaunch keeps it, and Auto goes with the device", async (page) => {
  const settings = page.getByRole("dialog", { name: "Settings" });
  const shown = () => page.evaluate(() => ({ theme: document.documentElement.dataset.theme, ground: getComputedStyle(document.body).backgroundColor }));
  const pick = async (name: string) => {
    await page.keyboard.press("Meta+Comma");
    await settings.waitFor();
    await settings.getByRole("tab", { name: "General" }).click();
    await settings.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio", { name }).click();
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "detached" });
  };
  const device = await page.evaluate(() => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  await pick("Light");
  await until("the window's ground is light", async () => (await shown()).ground === "rgb(241, 241, 243)");
  const light = await shown();
  await pick("Dark");
  if (light.theme !== "light" || (await shown()).theme !== "dark") throw new Error("the app didn't take the look he picked");
  await until("the window's ground crosses to dark", async () => (await shown()).ground !== light.ground);
  await page.reload();
  await loaded(page);
  if ((await shown()).theme !== "dark") throw new Error("a relaunch lost the look he picked");
  await pick("Auto");
  try {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await until(`Auto turns ${colorScheme} with the device`, async () => (await shown()).theme === colorScheme);
    }
  } finally {
    await page.emulateMedia({ colorScheme: device as "light" | "dark" });
  }
});

journey("Settings: the reading sample follows each choice as it is made (D312)", async (page) => {
  const settings = page.getByRole("dialog", { name: "Settings" });
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  await settings.getByRole("tab", { name: "Reading" }).click();
  const sample = settings.locator(".settings-sample .doc");
  const look = () => sample.evaluate((el) => { const c = getComputedStyle(el); return { size: c.fontSize, face: c.fontFamily, lead: c.lineHeight, ink: c.color }; });
  const was = await look();
  await settings.getByRole("button", { name: "Bigger text" }).click();
  await until("the sample's text grows", async () => (await look()).size !== was.size);
  await settings.getByRole("radio", { name: "Geist" }).click();
  await until("the sample changes face", async () => (await look()).face !== was.face);
  await settings.getByRole("radio", { name: "Loose" }).click();
  // The page the app is not, then back to going with the app: the next journey reads on the defaults.
  const app = await page.evaluate(() => document.documentElement.dataset.theme);
  await settings.getByRole("radio", { name: app === "dark" ? "Light" : "Dark" }).click();
  await until("the sample turns to the other page", async () => (await look()).ink !== was.ink);
  await settings.getByRole("radio", { name: "As Ore" }).click();
  await settings.getByRole("radio", { name: "Normal" }).click();
  await settings.getByRole("radio", { name: "Charter" }).click();
  await settings.getByRole("button", { name: "Default" }).click();
  await until("the sample is back", async () => JSON.stringify(await look()) === JSON.stringify(was));
  await page.keyboard.press("Escape");
});

journey("Settings: one job gets its own AI from one menu, saved in skills.yaml; ⌘Z puts it back on the default (D356)", async (page) => {
  const settings = page.getByRole("dialog", { name: "Settings" });
  await page.keyboard.press("Meta+Comma");
  await settings.waitFor();
  await settings.getByRole("tab", { name: "AI" }).click();
  const job = settings.getByRole("button", { name: "Checking answers" });
  const shown = async () => (await job.innerText()).trim();
  const saved = () => /^jobs:\n {2}grade:\n {4}ai: claude\n {4}model: haiku$/m.test(readFileSync(join(LIB, "skills.yaml"), "utf8"));
  await until("the job starts on the default AI", async () => (await shown()) === "Default");
  // By keys: Enter opens the menu on the current pick, and the providers' models are listed under their names.
  await job.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await menu.getByText("Claude", { exact: true }).waitFor();
  await menu.getByText("ChatGPT", { exact: true }).waitFor();
  await page.waitForTimeout(350); // a pick in the menu's first moments is the click that opened it
  await menu.getByRole("menuitemradio", { name: "Haiku" }).click();
  await until("the row shows the job's own model", async () => (await shown()) === "Haiku");
  await until("skills.yaml holds it", async () => saved());
  if ((await settings.getByRole("button", { name: "Tutor" }).innerText()).trim() !== "Default") throw new Error("another job moved off the default");
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the job back on the default", async () => (await shown()) === "Default");
  await until("and takes it out of skills.yaml", async () => !/^jobs:/m.test(readFileSync(join(LIB, "skills.yaml"), "utf8")));
  await page.keyboard.press("Escape");
  await settled(page);
});

journey("Settings: with the AI forced by ORE_AI, Model lists that AI's models, not the saved provider's (F1002)", async (page) => {
  // The library says Claude; the app's environment says Codex, so Codex is what runs and what a model is saved for.
  type W = { __ORE_EDIT: Record<string, (j: unknown) => unknown> };
  await page.evaluate(() => ((window as unknown as W).__ORE_EDIT = { settings: (j) => ({ ...(j as object), ai: "claude", ai_env: "codex", model: "" }) }));
  const settings = page.getByRole("dialog", { name: "Settings" });
  try {
    await page.keyboard.press("Meta+Comma");
    await settings.getByRole("tab", { name: "AI" }).click();
    const model = settings.getByRole("button", { name: "Model", exact: true });
    await model.waitFor();
    await until("the provider shown is the one that runs", async () => (await settings.getByRole("radio", { name: "ChatGPT" }).getAttribute("aria-checked")) === "true", 3000);
    await model.click();
    const menu = page.getByRole("menu");
    await menu.waitFor();
    const names = await menu.getByRole("menuitemradio").allInnerTexts();
    const claudes = names.filter((n) => /Sonnet|Opus|Haiku|Fable/.test(n));
    if (claudes.length) throw new Error(`Model offers ${claudes.join(", ")} while Codex runs: picking one breaks the next AI reply`);
    await page.keyboard.press("Escape");
  } finally {
    await page.evaluate(() => ((window as unknown as W).__ORE_EDIT = {}));
    await page.keyboard.press("Escape");
  }
  // F1253: two Escapes can remove the menu and Settings before the menu
  // has handed focus back to its trigger. The screen underneath must have it.
  await settings.waitFor({ state: "detached" });
  await until("closing Model and Settings gives the keys back", () => page.evaluate(() =>
    !!document.activeElement && document.activeElement !== document.body && !document.activeElement.closest('[role="menu"]')));
  await settled(page);
});

journey("Settings: a Model menu opened before the models have come keeps the keys when they arrive under it (F1112)", async (page) => {
  // CI, 2026-12-01: the saved pick's row was redrawn when the list landed, and focus fell to the page: ↑ ↓ did nothing.
  type W = { __ORE_SLOW?: Record<string, number>; __ORE_RELEASE?: (k: string) => void };
  const settings = page.getByRole("dialog", { name: "Settings" });
  try {
    await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = { models: 60_000 }));
    await page.keyboard.press("Meta+Comma");
    await settings.getByRole("tab", { name: "AI" }).click();
    const model = settings.getByRole("button", { name: "Model", exact: true });
    // Pressed a moment long, as every press is on a busy machine: letting go where he pressed never picks the row that
    // came up under the pointer, which shut the menu at once (F2378).
    await model.click({ delay: 400 });
    const menu = page.getByRole("menu");
    await menu.waitFor();
    await page.waitForTimeout(200);
    if (!(await menu.count())) throw new Error("letting go of the press shut the menu");
    const before = await menu.getByRole("menuitemradio").count();
    await until("the saved pick has the keys", () => page.evaluate(() => document.activeElement?.getAttribute("role") === "menuitemradio"));
    await page.evaluate(() => void ((window as unknown as { __row?: Element | null }).__row = document.activeElement));
    await page.evaluate(() => (((window as unknown as W).__ORE_SLOW = {}), (window as unknown as W).__ORE_RELEASE?.("models")));
    await until("the models arrive under the open menu", async () => (await menu.getByRole("menuitemradio").count()) > before, 6000);
    await page.waitForTimeout(200);
    // F1236: the row he is on stays the same row as its description comes; drawn again, its focus could fall to the
    // page before anything put it back (CI, the F1002 journey, twice on master).
    if (!(await page.evaluate(() => !!(window as unknown as { __row?: Element | null }).__row?.isConnected))) throw new Error("the row he was on was drawn again when the models arrived");
    const on = await page.evaluate(() => document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName);
    if (on !== "menuitemradio") throw new Error(`once the models arrived the keys were on ${on}, not on a row of the menu`);
    // F1295: Esc, and Esc again the moment the menu has left the page, as two quick presses land on a slow runner.
    // The menu's button has the keys by then and holds them until Settings itself is gone, so they are on the
    // page only for the hand-back to the screen behind. They used to sit on the page until a timer put them
    // back, and an Esc in that gap closed Settings with nothing focused for the whole of its closing (CI, once:
    // "focus fell to <body> when the focused … “Sonnet” left the page").
    type Seen = { __after?: string; __bare?: number; __all?: number };
    await page.evaluate(() => {
      const w = window as unknown as Seen;
      const seen = new MutationObserver(() => {
        if (document.querySelector('[role="menu"]')) return;
        seen.disconnect();
        w.__after = document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName;
        // How long the keys are on the page between the second Esc and their landing on the screen behind.
        const t0 = performance.now();
        let bare = 0, since = document.activeElement === document.body ? t0 : 0;
        const out = () => setTimeout(() => void (document.activeElement === document.body && !since && (since = performance.now())), 0);
        const into = (e: Event) => {
          if (since) bare += performance.now() - since;
          since = 0;
          if ((e.target as Element).closest(".settings-sheet")) return;
          removeEventListener("focusin", into, true);
          removeEventListener("focusout", out, true);
          [w.__bare, w.__all] = [bare, performance.now() - t0];
        };
        addEventListener("focusin", into, true);
        addEventListener("focusout", out, true);
        (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      });
      seen.observe(document.body, { childList: true, subtree: true });
    });
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "detached" });
    await until("closing Model and Settings gives the keys back", () => page.evaluate(() => (window as unknown as Seen).__all !== undefined));
    const { after, bare, all } = await page.evaluate(() => { const w = window as unknown as Seen; return { after: w.__after, bare: Math.round(w.__bare ?? 0), all: Math.round(w.__all ?? 0) }; });
    // A share of the closing, not a count of ms: a slow runner stretches both.
    if (bare > all / 2) throw new Error(`two quick Escapes left the keys on the page for ${bare} of the ${all} ms Settings took to close`);
    if (after !== "Model") throw new Error(`as the Model menu left, the keys were on ${after}, not on its button`);
  } finally {
    await page.evaluate(() => (((window as unknown as W).__ORE_SLOW = {}), (window as unknown as W).__ORE_RELEASE?.("models")));
    await page.keyboard.press("Escape");
  }
  await settled(page);
});

journey("Settings: words typed in When you review and never sent are still there after the app restarts (real-use round 9)", async (page) => {
  const was = (await ore("today")) as { plan: string };
  const open = async () => {
    // The page takes keys only once it has drawn: ⌘, pressed as a reload returned opened nothing (F750, and here).
    await loaded(page);
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "Review" }).click();
  };
  try {
    await open();
    const field = page.getByLabel("After what do you review?");
    await field.fill("walking the dog");
    await page.waitForTimeout(600); // kept a moment after the last key
    await page.reload();
    await open();
    if ((await field.inputValue()) !== "walking the dog") throw new Error(`after a restart the field holds “${await field.inputValue()}”`);
    if (((await ore("today")) as { plan: string }).plan !== was.plan) throw new Error("the unsent words were saved by the restart");
    // Esc drops them, for good.
    await field.click();
    await field.press("Escape");
    await page.waitForTimeout(600);
    await page.reload();
    await open();
    if ((await field.inputValue()) !== was.plan) throw new Error(`words dropped with Esc came back: “${await field.inputValue()}”`);
    // Enter saves them, and nothing is left waiting.
    await field.fill("after lunch");
    await field.press("Enter");
    await until("the cue saved", async () => ((await ore("today")) as { plan: string }).plan === "after lunch");
    await page.waitForTimeout(600);
    if (await page.evaluate(() => (localStorage.getItem("ore.plan-draft") ?? "").includes("after lunch"))) throw new Error("a saved cue is still kept as a draft");
  } finally {
    await page.keyboard.press("Escape");
    await ore("goal", "--plan", was.plan);
  }
});

journey("Settings: words typed in When you review while an earlier save is still going stay when that save lands (F1003)", async (page) => {
  const was = (await ore("today")) as { plan: string };
  type W = { __ORE_SLOW: Record<string, number> };
  try {
    await page.keyboard.press("Meta+Comma");
    await page.getByRole("tab", { name: "Review" }).click();
    const field = page.getByLabel("After what do you review?");
    await page.evaluate(() => ((window as unknown as W).__ORE_SLOW = { goal: 1500 }));
    await field.fill("breakfast");
    await field.press("Enter");
    await field.click();
    await field.fill("walking the dog");
    await until("the first save is written", async () => ((await ore("today")) as { plan: string }).plan === "breakfast", 6000);
    await loaded(page); // its answer reaches the page 1.5 s after the write
    if ((await field.inputValue()) !== "walking the dog") throw new Error(`the field went back to “${await field.inputValue()}”: the words he typed since are lost`);
    await page.evaluate(() => ((window as unknown as W).__ORE_SLOW = {}));
    await field.press("Enter");
    await until("his newer words save", async () => ((await ore("today")) as { plan: string }).plan === "walking the dog", 6000);
  } finally {
    await page.evaluate(() => ((window as unknown as W).__ORE_SLOW = {}));
    await page.keyboard.press("Escape");
    await ore("goal", "--plan", was.plan);
  }
});

journey("Settings: while the saved settings are being read it says so, and a read that fails offers Try again in place (real-use round 11)", async (page) => {
  type Hooks = { __ORE_SLOW?: Record<string, number>; __ORE_FAIL?: Record<string, string> };
  try {
    await page.evaluate(() => ((window as unknown as Hooks).__ORE_SLOW = { settings: 2500 }));
    await page.keyboard.press("Meta+Comma");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings.getByRole("tab", { name: "Review" }).click();
    // Half of Review (the device's own switches) shows at once: the rest is said to be on its way.
    await settings.getByText("Loading your settings").waitFor({ timeout: 2000 });
    await settings.getByText("Minutes a day").first().waitFor({ timeout: 12000 });
    if (await settings.getByText("Loading your settings").count()) throw new Error("it still says loading with the settings shown");
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      (window as unknown as Hooks).__ORE_SLOW = {};
      (window as unknown as Hooks).__ORE_FAIL = { settings: "Test: library unavailable" };
    });
    await page.keyboard.press("Meta+Comma");
    await settings.getByText("Test: library unavailable").waitFor({ timeout: 4000 });
    await page.evaluate(() => ((window as unknown as Hooks).__ORE_FAIL = {}));
    const again = settings.getByRole("button", { name: "Try again" });
    await again.focus();
    await page.keyboard.press("Enter");
    await settings.getByText("Minutes a day").first().waitFor({ timeout: 8000 });
    if (await settings.getByText("Test: library unavailable").count()) throw new Error("the error stays after the settings were read");
    if (!(await settings.evaluate((el) => el.contains(document.activeElement)))) throw new Error("focus left Settings when Try again went away");
  } finally {
    await page.evaluate(() => {
      (window as unknown as Hooks).__ORE_SLOW = {};
      (window as unknown as Hooks).__ORE_FAIL = {};
    });
    await page.keyboard.press("Escape");
  }
});

// The shell's account commands, stood in for by cloud.ts in a browser (`window.__ORE_CLOUD`).
journey("Settings: the Ore Cloud account signs in with Apple, says nothing on a cancel and a failure in its own words, signs out, and asks before it deletes", async (page) => {
  type Cloud = { signedIn?: boolean; signIn?: string; remove?: string; wait?: number };
  const cloud = (c: Cloud) => page.evaluate((c) => void Object.assign(((window as unknown as { __ORE_CLOUD?: Cloud }).__ORE_CLOUD ??= {}), c), c);
  const settings = page.getByRole("dialog", { name: "Settings" });
  await cloud({ signedIn: false });
  await page.keyboard.press("Meta+Comma");
  await settings.getByRole("tab", { name: "General" }).click();
  const account = settings.locator(".cloud-account");
  const apple = account.getByRole("button", { name: "Sign in with Apple" });
  const said = account.getByRole("alert");
  try {
    // Apple's button, by its guidelines: no smaller than 140 by 30, white with black words on a dark page, black with white on a light one.
    const look = await apple.evaluate((b) => ({ w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, bg: getComputedStyle(b).backgroundColor, ink: getComputedStyle(b).color, logo: !!b.querySelector("svg"), dark: document.documentElement.dataset.theme === "dark" }));
    const [white, black] = ["rgb(255, 255, 255)", "rgb(0, 0, 0)"];
    if (look.w < 140 || look.h < 30 || look.bg !== (look.dark ? white : black) || look.ink !== (look.dark ? black : white) || !look.logo) throw new Error(`Apple's button is off its guidelines: ${JSON.stringify(look)}`);
    // Apple's page is in his browser: he is told to finish there, and Cancel stops the wait, saying nothing.
    await cloud({ signIn: "browser" });
    await apple.click();
    const wait = account.getByRole("status").filter({ hasText: "Finish signing in with Apple in your browser." });
    await wait.waitFor();
    if (await apple.isEnabled()) throw new Error("Sign in with Apple can be pressed again while the browser is open");
    await wait.getByRole("button", { name: "Cancel" }).click();
    await until("the button is his again", () => apple.isEnabled());
    if ((await said.count()) || (await page.locator(".toast").count()) || (await wait.count())) throw new Error("a cancelled Apple sign-in said something");
    // A failure shows in the command's own words, beside the button.
    await cloud({ signIn: "Ore Cloud didn’t answer. Check your connection, then try again.", wait: 0 });
    await apple.click();
    await said.filter({ hasText: "Ore Cloud didn’t answer. Check your connection, then try again." }).waitFor();
    await cloud({ signIn: "" });
    await apple.click();
    await account.getByText("Signed in with Apple").waitFor();
    if (await said.count()) throw new Error("the last failure still shows once he is signed in");
    const out = account.getByRole("button", { name: "Sign out" });
    await until("focus is on Sign out, where the button he pressed was", () => out.evaluate((b) => b === document.activeElement));
    // Delete asks first: Esc at the question deletes nothing and leaves Settings open.
    const del = account.getByRole("button", { name: "Delete account" });
    const sure = page.getByRole("menuitem", { name: "Delete my Ore Cloud account" });
    await account.getByText("Deletes everything Ore Cloud keeps about you, your synced library too. Your library on this Mac stays.").waitFor();
    // Its red words stay readable under the pointer, on the key's lighter hover fill (CI in WebKit, F2213).
    // WebKit keeps the hover where the pointer landed while the page scrolled Delete into view: point at it again once it is still.
    await del.scrollIntoViewIfNeeded();
    await until("the pointer is over Delete", async () => (await del.hover(), await del.evaluate((b) => b.matches(":hover"))));
    const read = () => del.evaluate((b) => {
      // Painted and read back: WebKit writes a mixed colour as color(srgb …), not rgb().
      const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
      const lum = (css: string) => {
        cx.clearRect(0, 0, 1, 1);
        cx.fillStyle = css;
        cx.fillRect(0, 0, 1, 1);
        const [r, g, bl] = [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
      };
      const css = getComputedStyle(b);
      const [hi, lo] = [lum(css.color), lum(css.backgroundColor)].sort((x, y) => y - x);
      return { ratio: (hi! + 0.05) / (lo! + 0.05), color: css.color, fill: css.backgroundColor };
    });
    let fill = await read();
    for (const end = Date.now() + 2000; fill.ratio < 4.5 && Date.now() < end; fill = await read()) await page.waitForTimeout(100);
    if (fill.ratio < 4.5) throw new Error(`Delete's words don't read on its hover fill: ${JSON.stringify(fill)}`);
    await del.click();
    await sure.waitFor();
    await page.keyboard.press("Escape");
    await sure.waitFor({ state: "detached" });
    if (!(await settings.count()) || !(await out.count())) throw new Error("Esc at Delete's question closed Settings or signed him out");
    // A delete that fails says why, and he is still signed in.
    await cloud({ remove: "Ore Cloud couldn’t delete your account. Try again.", wait: 800 });
    await del.click();
    await sure.click();
    // The keys stay on the row, while it waits and once it has failed (F3234).
    await until("focus is on Deleting…", () => account.getByRole("button", { name: "Deleting…" }).evaluate((b) => b === document.activeElement));
    await said.filter({ hasText: "Ore Cloud couldn’t delete your account. Try again." }).waitFor();
    await until("focus is back on Delete…", () => del.evaluate((b) => b === document.activeElement));
    await cloud({ wait: 0 });
    await out.waitFor();
    await out.click();
    await apple.waitFor();
    if (await said.count()) throw new Error("the failed delete still shows after he signed out");
    await until("focus is on Sign in with Apple", () => apple.evaluate((b) => b === document.activeElement));
    await cloud({ remove: "" });
    await apple.click();
    await del.click();
    await sure.click();
    await apple.waitFor();
    if (await page.evaluate(() => (window as unknown as { __ORE_CLOUD: Cloud }).__ORE_CLOUD.signedIn)) throw new Error("the account is still there after Delete");
  } finally {
    await cloud({ signedIn: false, signIn: "", remove: "", wait: 0 });
    if (await settings.count()) await page.keyboard.press("Escape");
    await settled(page);
  }
});

// The Mac already on Ore Sync must be able to move without signing up again. See mac-sync.test.ts for
// the files and the real commands. Here we check what he sees, cancels, retries, and presses in order.
// F1648, F1714, F1715
// F1738
journey("Settings: moving the iCloud library asks first, keeps the recovery code and leaves a local library when off", async (page) => {
  const settings = page.getByRole("dialog", { name: "Settings" });
  const account = settings.locator(".cloud-account");
  const button = (name: string) => account.getByRole("button", { name, exact: true });
  const move = button("Use local copy…");
  const confirm = page.getByRole("menuitem", { name: "Copy and switch", exact: true });
  const feedback = async (text: string) => {
    // A rendered line can still be underneath the bottom edge of the Settings sheet.
    const line = account.locator(".cloud-error").filter({ hasText: text });
    const seen = await line.evaluate((el) => {
      const panel = el.closest(".settings-main")!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return r.top >= panel.top && r.bottom <= panel.bottom + 1;
    });
    if (!seen) issues.push(text + " is outside the Settings window");
    return line.innerText();
  };
  const calls: string[] = [];
  const example = "0000-1111-2222-3333-4444-5555-6666-7777-8888-9999-AAAA-BBBB-CCCC";
  let on = true, folder = "icloud", fail = true, switched = true;
  const issues: string[] = [];
  await page.evaluate(() => { Object.assign(window, { __ORE_CLOUD: { signedIn: true } }); });
  await page.route("**/ore", async (route) => {
    const args = route.request().postDataJSON()?.args as string[] | undefined;
    if (args?.[0] !== "sync") return route.fallback();
    if (args[1] === "status") return route.fulfill({ json: { on, folder, signedIn: false } });
    if (args[1] === "history") return route.fulfill({ json: { notes: [] } });
    calls.push(args.slice(1).join(" "));
    if (args[1] === "local") {
      if (fail) return route.fulfill({ status: 500, json: "Download your files in Finder, then try again." });
      if (switched) folder = "local";
      return route.fulfill({ json: { local: "/copy", original: "/original" } });
    }
    if (args[1] === "off" || args[1] === "on") on = args[1] === "on";
    return route.fulfill({ json: { on, code: example } });
  });
  const open = async () => {
    await page.keyboard.press("Meta+Comma");
    await settings.getByRole("tab", { name: "General" }).click();
    await account.getByText(/original stays in iCloud Drive/).waitFor();
  };
  try {
    await open();
    await button("Show").click();
    await account.getByText(example).waitFor();
    await move.click();
    await confirm.waitFor();
    await page.keyboard.press("Escape");
    await until("Esc leaves focus on the move button", () => move.evaluate((b) => b === document.activeElement));
    if (calls.join() !== "code") throw new Error("Show or Cancel changed the library: " + calls);
    // Stop scrolling as soon as the switch is reachable, as in a short window.
    await move.evaluate((b) => {
      b.scrollIntoView({ block: "end" });
      b.closest(".settings-main")!.scrollTop += 6;
    });
    await move.click();
    await confirm.click();
    await account.getByRole("alert").filter({ hasText: "Download your files in Finder" }).waitFor();
    await feedback("Download your files in Finder");
    fail = false;
    await hold(page, "sync local");
    await move.click();
    await confirm.click();
    await until("the copy waits", () => isHeld(page, "sync local"));
    await account.getByRole("status").filter({ hasText: "Copying and checking" }).waitFor();
    if (!(await feedback("Copying and checking")).includes("Keep Ore open")) issues.push("the copy never says when it's safe to edit");
    await until("the move keeps focus while a long copy runs", () => move.evaluate((b) => b === document.activeElement));
    await page.keyboard.press("Enter");
    if (await confirm.count()) throw new Error("a second press during the copy could start another move");
    if (await button("Turn off").isEnabled() || await button("Sign out").isEnabled()) throw new Error("a transfer can be interrupted from its own screen");
    // Close the dialog while the command is still held. A new Settings
    // must join the same job and cannot start a second one.
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
    const progress = page.locator(".toast[data-kind=progress]").filter({ hasText: "Copying and checking" });
    if (!(await progress.isVisible())) issues.push("closing Settings hid the running copy");
    await open();
    if (!(await account.getByRole("status").filter({ hasText: "Copying and checking" }).isVisible())) issues.push("Settings forgot the copy");
    if (await button("Sign out").isEnabled() || await button("Turn off").isEnabled() || await move.getAttribute("aria-disabled") !== "true")
      issues.push("another move or a competing action is available after reopening Settings");
    await release(page, "sync local");
    await progress.waitFor({ state: "detached" });
    if (issues.length) throw new Error(issues.join(". "));
    await until("the copy is active", async () => !(await move.count()) && await button("Turn off").isEnabled());
    await button("Turn off").click();
    await account.getByText(/library stays on this Mac/).waitFor();
    if (calls.join() !== "code,local --confirm,local --confirm,off") throw new Error("moving an active library replaced its code: " + calls);
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "hidden" });
    // A new user gets both steps in one confirmation, in this order.
    folder = "icloud";
    switched = false;
    await open();
    await button("Turn on…").click();
    await page.getByRole("menuitem", { name: "Copy, switch and turn on" }).click();
    const lost = account.getByRole("alert").filter({ hasText: "verified local library" });
    await lost.or(account.getByText(example)).first().waitFor();
    if (on || !(await lost.isVisible())) throw new Error("a stale success turned sync on without a verified local library");
    switched = true;
    await button("Turn on…").click();
    await page.getByRole("menuitem", { name: "Copy, switch and turn on" }).click();
    await account.getByText(example).waitFor();
    if (calls.slice(-2).join() !== "local --confirm,on") throw new Error("the library must be verified before turning on: " + calls);
  } finally {
    await release(page, "sync local");
    await page.evaluate(() => { Object.assign(window, { __ORE_CLOUD: { signedIn: false } }); });
    if (await settings.count()) await page.keyboard.press("Escape");
    await settled(page);
    await page.unroute("**/ore");
  }
});

journey("Settings search: ⌘F finds a setting in another section, Enter jumps there with the row's control focused; Esc clears before it closes (T3 Code)", async (page) => {
  await page.evaluate(() => localStorage.removeItem("ore.settings"));
  // The reminder's row waits on the saved settings: held past the jump's own patience, it must still land (CI read them in 2.4 s).
  await hold(page, "settings");
  await page.keyboard.press("Meta+Comma");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.waitFor();
  await page.keyboard.press("Meta+f");
  await page.keyboard.type("notification");
  await settings.getByRole("option", { name: /Reminder/ }).waitFor();
  await page.keyboard.press("Enter");
  await until("the read is held", () => isHeld(page, "settings"));
  await Bun.sleep(2500);
  await release(page, "settings");
  await until("Review is open with the reminder's menu focused", async () =>
    (await settings.getByRole("tab", { selected: true }).innerText()).trim() === "Review" &&
    (await page.evaluate(() => !!document.activeElement?.closest('[data-setting="reminder"]'))));
  // A shortcut is found too, in the shortcut list.
  await page.keyboard.press("Meta+f");
  await page.keyboard.type("zzzz");
  await settings.getByText("No settings found").waitFor();
  await page.keyboard.press("Escape");
  await until("Esc cleared the search, leaving Settings open", async () => (await page.getByRole("combobox", { name: "Search settings" }).inputValue()) === "" && (await settings.isVisible()));
  await page.getByRole("combobox", { name: "Search settings" }).fill("Command palette");
  await settings.getByRole("option").first().click();
  await until("the palette's shortcut has focus", async () => (await page.evaluate(() => document.activeElement?.getAttribute("data-key"))) === "palette");
  await page.keyboard.press("Escape");
  await settled(page);
});

journey("Settings: wrapping to the last match keeps search, Close and the active option in sight", async (page) => {
  await page.keyboard.press("Meta+Comma");
  const input = page.getByRole("combobox", { name: "Search settings" });
  for (const width of [780, 779]) {
    await page.setViewportSize({ width, height: 480 });
    await input.fill("shortcut");
    await until("the matches under the list's foot are said by its fade", () => page.locator(".settings-results").evaluate((el) =>
      el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el, "::after").position === "sticky" && getComputedStyle(el, "::after").opacity === "1"));
    const list = page.locator(".settings-results"), top = () => list.evaluate((el) => el.scrollTop);
    // Pointing at the match by the foot lights it and moves nothing under the pointer.
    const box = (await list.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + box.height - 20);
    await page.mouse.move(box.x + 24, box.y + box.height - 18);
    await until("the match under the pointer is lit", () => list.evaluate((el) => !!el.querySelector('.settings-result:hover[aria-selected="true"]')));
    if (await top()) throw new Error("the list moved under the pointer");
    const lit = await list.locator('[aria-selected="true"]').evaluate((el) => [...el.parentElement!.children].indexOf(el));
    // The arrows bring the next one clear of the fade.
    await input.press("ArrowDown");
    await until("the match the arrows chose is clear of the fade", () => list.evaluate((el) =>
      el.scrollTop > 0 && el.querySelector('[aria-selected="true"]')!.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom - 31));
    // The pointer still rests on the list: what scrolls under it never takes the match back (WebKit sends a mousemove then).
    for (let i = 0; i < 4; i++) { await input.press("ArrowDown"); await page.waitForTimeout(120); }
    const on = await list.locator('[aria-selected="true"]').evaluate((el) => [...el.parentElement!.children].indexOf(el));
    if (on !== lit + 5) throw new Error(`five presses down from match ${lit + 1} light match ${on + 1}`);
    // His own scroll under a resting pointer does choose: the match that comes under it is lit.
    await page.mouse.wheel(0, 200);
    await until("the match scrolled under the pointer is lit", () => list.evaluate((el, was) => el.scrollTop > 0 && [...el.children].findIndex((c) => c.matches(':hover[aria-selected="true"]')) !== -1 && el.querySelector('[aria-selected="true"]') !== el.children[was], on));
    await input.fill("shortcut key");
    await input.fill("shortcut");
    await input.press("ArrowUp");
    await until("the last match is visible with the focused query", () => input.evaluate((field) => {
      const pane = field.closest(".settings-side")!;
      const { top, bottom } = pane.getBoundingClientRect();
      const last = pane.querySelector('.settings-result:last-child[aria-selected="true"]')?.getBoundingClientRect();
      return document.activeElement === field && pane.querySelector(".settings-back")!.getBoundingClientRect().top >= top
        && field.getBoundingClientRect().top >= top && !!last && last.top >= field.getBoundingClientRect().bottom && last.bottom <= bottom;
    }));
    await input.press("Escape");
  }
  await input.press("Escape");
});
