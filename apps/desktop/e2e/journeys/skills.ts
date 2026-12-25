import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { type Locator, type Page } from "playwright";
import { AGENTS, answered, awayAndBack, BRIDGE, duringReply, failNext, hold, isHeld, journey, loaded, openSource, ore, oreCalls, release, type Rigged, settled, TESTING, toRead, unhold, until } from "../harness";

// F-new-mac-shelf-read. A list that could not be read is different from an empty list.
for (const skill of [false, true]) {
  journey(`${skill ? "Read next" : "Home"}: source read failures can be retried where the missing articles belong`, async (page) => {
    await page.addInitScript('window.__ORE_FAIL = { ls: "Library unavailable" }');
    await page.reload();
    if (skill) await page.getByRole("button", { name: /^Learning/ }).first().click();
    const pane = page.locator(skill ? ".skill-col.side" : ".home");
    const missing = pane.getByText(/Nothing to read yet/);
    const error = pane.getByRole("alert").filter({ hasText: "Library unavailable" });
    const retry = error.getByRole("button", { name: "Try again" });
    const rows = pane.locator(skill ? ".read-next-row" : ".home-read");
    await (skill ? pane.locator(".question-quote") : pane.locator(".home-go")).first().waitFor();
    await settled(page);
    if (await missing.isVisible()) throw new Error("an unread library was called empty");
    if (!await retry.isVisible()) throw new Error("no Try again beside the missing articles");
    // A second failure still gives him a way out.
    await failNext(page, "ls", "Still unavailable");
    await retry.press("Enter");
    const second = pane.getByRole("alert").filter({ hasText: "Still unavailable" });
    await second.waitFor();
    await failNext(page, "ls", null);
    await hold(page, "ls", 8);
    try {
      await second.getByRole("button", { name: "Try again" }).press("Enter");
      await pane.getByRole("status").filter({ hasText: /sources|Trying again/i }).waitFor();
      if (await missing.isVisible()) throw new Error("a pending retry was called empty");
    } finally {
      await unhold(page, "ls");
    }
    await rows.first().waitFor();
    await until("the first recovered article gets the keyboard", () => rows.first().evaluate(el => el.contains(document.activeElement)));
    if (await pane.getByRole("alert").count() || await missing.isVisible()) throw new Error("a successful read left its warning behind");
    // A failure after an earlier good read must leave those articles usable.
    await failNext(page, "ls", "Library unavailable");
    await awayAndBack(page);
    await retry.waitFor();
    const row = rows.first();
    const before = await row.innerText();
    await failNext(page, "ls", null);
    await hold(page, "ls", 8);
    try {
      await retry.click();
      await until("a visible retry above the last known articles", () =>
        pane.getByRole("status").filter({ hasText: /sources|Trying again/i }).isVisible());
      // F-new-sources-retry-name. Nested status text alone does not name a button in WebKit.
      if (!await error.getByRole("button", { name: "Trying again…" }).isVisible()) throw new Error("the pending source retry lost its name");
      if (before !== await row.innerText()) throw new Error("the last known article disappeared during Try again");
      await row.click();
      await page.locator(".reader .doc").waitFor();
    } finally {
      await unhold(page, "ls");
    }
  });
}

// F1621, F1734, F1927
journey("All sources and a skill: a slow first read shows which lists are still loading (F1615)", async (page) => {
  await page.addInitScript('window.__ORE_HOLD = { ls: Array(8).fill("manual"), questions: Array(8).fill("manual"), "tries --skill=learning": Array(8).fill("manual") }');
  const sources = page.locator(".list").getByRole("status");
  const side = page.locator(".skill-col.side");
  const questions = side.getByRole("status").filter({ hasText: "questions" });
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await sources.waitFor();

    await page.getByRole("button", { name: /^Learning/ }).first().click();
    await toRead(page);
    await side.locator(".list").getByRole("status").waitFor();
    await questions.waitFor();
    // F1926: an unread skill cannot say the learner has no plans.
    const count = await page.evaluate(() => (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD.filter(k => k === "tries --skill=learning").length);
    if (count !== 1) throw new Error(`One skill started ${count} reads of the same techniques`);
    const empty = page.getByText(/Mark a technique with Try it|Nothing in the works/);
    if (await empty.isVisible()) throw new Error("Trying now claimed to be empty before the read finished");
    await page.getByRole("status").filter({ hasText: "Loading techniques" }).waitFor({ timeout: 2000 });
    await unhold(page, "tries --skill=learning");
    await empty.waitFor();
    const waiting = await page.evaluate(() => (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD.filter((k) => k === "questions").length);
    if (waiting !== 1) throw new Error(`One skill opened ${waiting} question reads for the list and its source hints`);
    await page.getByRole("button", { name: "Search questions" }).click();
    await page.getByLabel("Search questions").fill("zzzz");
    if (await side.getByText(/No questions match/).isVisible()) throw new Error("Reported a missing question before reading it");
    await unhold(page, "ls");
    await side.locator(".list .row").first().waitFor();
    if (await sources.isVisible() || !(await questions.isVisible())) throw new Error("Only Questions should still be loading");
  } finally {
    await unhold(page, "tries --skill=learning");
    await unhold(page, "ls");
    await unhold(page, "questions");
  }
  await questions.waitFor({ state: "detached" });
  await side.getByText("No questions match “zzzz”.").waitFor();

  await page.getByRole("button", { name: /^All sources/ }).click();
  await failNext(page, "tries --skill=learning", "The techniques are downloading.");
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  const issue = page.getByRole("alert").filter({ hasText: "The techniques are downloading." });
  await issue.waitFor({ timeout: 3500 });
  if (await page.getByText(/Mark a technique with Try it/).isVisible()) throw new Error("An error cleared Trying now");
  await page.locator(".forge-door").click();
  await failNext(page, "tries --skill=learning", null);
  await page.locator(".forge").getByRole("button", { name: "Try again" }).click();
  await page.locator(".forge").getByText("Nothing here yet.", { exact: false }).waitFor();
  await failNext(page, "questions", "Could not read the questions.");
  await page.locator(".forge").getByRole("button", { name: "Learning", exact: true }).click();
  const retry = side.getByRole("button", { name: "Try again" });
  await retry.waitFor();
  await failNext(page, "questions", null);
  await retry.click();
  const question = side.locator(".question-quote").first();
  await question.waitFor();
  await failNext(page, "questions", "Could not refresh the questions.");
  await awayAndBack(page);
  await retry.waitFor();
  await failNext(page, "questions", null);
  await hold(page, "questions");
  try {
    await retry.click();
    await questions.waitFor({ timeout: 1800 });
    if (!(await question.isVisible())) throw new Error("Retry hid the questions already read");
    await page.getByRole("button", { name: "Search questions" }).click();
    await page.getByLabel("Search questions").fill("zzzz");
    if (await side.getByText(/No questions match/).isVisible()) throw new Error("Retry showed a stale empty search");
  } finally {
    await unhold(page, "questions");
  }
  await questions.waitFor({ state: "detached" });
  await side.getByText("No questions match “zzzz”.").waitFor();
});

journey("All sources: a slow first read after Try again keeps the wait visible through search (F1617)", async (page) => {
  await page.addInitScript('window.__ORE_FAIL = { ls: "Library unavailable" }');
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  const list = page.locator(".list");
  const sources = list.getByRole("status");
  await list.getByRole("alert").waitFor();
  await hold(page, "ls", 8);
  await failNext(page, "ls", null);
  await hold(page, "search");
  try {
    await list.getByRole("button", { name: "Try again" }).click();
    await sources.waitFor();
    await page.getByRole("textbox", { name: "Search sources" }).fill("zzzz");
    await unhold(page, "ls");
    await sources.filter({ hasText: "Searching" }).waitFor();
  } finally {
    await unhold(page, "ls");
    await unhold(page, "search");
  }
  await list.getByText(/Nothing in To read matches/).waitFor();
  // A failed refresh can leave a real keyboard-selected source behind the retry button.
  await page.getByRole("textbox", { name: "Search sources" }).fill("");
  await list.locator(".row").first().waitFor();
  await list.focus();
  await page.keyboard.press("ArrowDown");
  await failNext(page, "ls", "Library unavailable");
  await awayAndBack(page);
  await list.getByRole("alert").waitFor();
  await failNext(page, "ls", null);
  await hold(page, "ls");
  try {
    await list.getByRole("button", { name: "Try again" }).press("Enter");
    await until("Enter on Try again refreshes the list without opening the selected article", () => isHeld(page, "ls"));
    if (await page.locator(".reader").count()) throw new Error("Enter on Try again opened an article");
  } finally {
    await unhold(page, "ls");
  }
  await list.getByRole("alert").waitFor({ state: "detached" });
  await until("the refreshed list keeps the keyboard", () => list.evaluate(el => el === document.activeElement));
});

journey("skill page: To read's and Questions' heads line up, caret over caret and icon over icon", async (page) => {
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  await page.locator(".skill-col.side .card-head .card-icon").nth(1).waitFor();
  const xs = await page.evaluate(() =>
    [...document.querySelectorAll(".skill-col.side .card-head")].map((h) => [".caret", ".card-icon"].map((s) => Math.round(h.querySelector(s)!.getBoundingClientRect().left))),
  );
  if (new Set(xs.map((x) => x.join())).size !== 1) throw new Error(`heads don't line up: ${JSON.stringify(xs)}`);
  // The fold caret is the head's last control, at the far right: beside the tabs it read as one more view (D226).
  const last = await page.evaluate(() => [...document.querySelectorAll(".skill-col.side .card-head")].every((h) => [...h.querySelectorAll("button")].at(-1)?.classList.contains("fold-head")));
  if (!last) throw new Error("the fold caret is not the last control of its section's head");
});

journey("skill page search: the magnifying glass in To read and Questions opens a field; a typo still finds the row, ↓ moves into it, Esc clears then closes (D203)", async (page) => {
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  await toRead(page);
  const side = page.locator(".skill-col.side");
  const titles = () => side.locator(".list .row").allInnerTexts();
  await until("the sources are listed", async () => (await titles()).length > 1);
  const all = (await titles()).length;
  await page.getByRole("button", { name: "Search sources" }).click();
  await page.keyboard.type("retreival");
  await until("a typo finds the source by its title", async () => {
    const t = await titles();
    return t.length > 0 && t.length < all && t[0]!.includes("Retrieval Beats Rereading");
  });
  await page.keyboard.press("Escape");
  await until("Esc clears the search and the list is whole again", async () => (await titles()).length === all);
  await page.keyboard.press("Escape");
  await until("a second Esc closes the field, focus back on its button", async () => (await page.evaluate(() => document.activeElement?.tagName + ":" + document.activeElement?.getAttribute("aria-label"))) === "BUTTON:Search sources");

  const asked = "Does interleaving beat blocking for motor skills?";
  await page.getByRole("button", { name: "Add a question" }).first().click();
  await page.getByLabel("New question").fill(asked);
  await page.keyboard.press("Enter");
  const rows = side.locator(".question-quote");
  await rows.filter({ hasText: asked }).waitFor();
  await page.getByRole("button", { name: "Search questions" }).click();
  await page.keyboard.type("interleving");
  await until("a typo finds the question alone", async () => (await rows.count()) === 1 && (await rows.first().innerText()).includes(asked));
  await page.keyboard.press("ArrowDown");
  if (!(await rows.first().evaluate((b) => b === document.activeElement))) throw new Error("↓ from the search didn't move to the question it found");
  await page.getByLabel("Search questions").fill("zzzz");
  await side.getByText("No questions match “zzzz”.").waitFor();
});

journey("skill picker: a filing that fails takes its tick back, on Home and in the reader, and clicking the skill again files it", async (page) => {
  type W = { __ORE_FAIL?: Record<string, string> };
  const check = async (button: ReturnType<Page["locator"]>) => {
    await button.click();
    const picker = page.locator(".skill-picker");
    const name = (await picker.getByRole("option").filter({ hasNot: page.locator("svg") }).first().locator(".menu-label").innerText()).trim();
    const target = picker.getByRole("option").filter({ has: page.locator(".menu-label", { hasText: name }) });
    const ticked = async () => (await target.locator("svg").count()) > 0; // the check
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { edit: "The disk is full." }));
    await target.click();
    await page.locator(".toast", { hasText: "The disk is full." }).waitFor();
    await until(`the failed tick on ${name} goes back`, async () => !(await ticked()));
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
    await target.click();
    // The newest toast: one source's filings share a toast, so Home's for another source may still be up in the reader.
    await page.locator(".toast", { hasText: `under ${name}` }).last().waitFor();
    if (!(await ticked())) throw new Error("clicking again did not file it");
    await target.click(); // as it was, for the journeys after this one
    await page.locator(".toast", { hasText: `from ${name}` }).last().waitFor();
    await page.keyboard.press("Escape");
    await picker.waitFor({ state: "detached" });
  };
  await check(page.locator(".home").getByRole("button", { name: /^Skills for / }).first());
  await openSource(page, TESTING);
  await check(page.getByRole("button", { name: `Skills for ${TESTING}` }));
});

journey("the skill picker is named, and says which skills are ticked apart from the row the arrows are on (Codex sweep 3, a11y)", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("button", { name: `Skills for ${TESTING}` }).click();
  const picker = page.locator(".skill-picker");
  await picker.waitFor();
  if ((await picker.getAttribute("aria-label")) !== "Skills") throw new Error("the picker has no name");
  const filed = ((await ore("ls")) as { title: string; skills: string[] }[]).find((i) => i.title === TESTING)!.skills;
  const rows = await picker.locator("[cmdk-item]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-value"), e.getAttribute("aria-checked")]));
  for (const [id, checked] of rows) if (id && !id.startsWith("create") && (checked === "true") !== filed.includes(id)) throw new Error(`${id} says checked=${checked}, filed: ${filed.join(", ")}`);
  await page.keyboard.press("Escape");
});

journey("archiving a skill's last source takes its questions off the open skill page at once (Codex sweep 3, lifecycle)", async (page) => {
  const k = (await ore("skills", "add", "Ropework")) as { id: string };
  const title = "Knots for a ridge line";
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", `--skill=${k.id}`], stdin: `# ${title}\n\nA taut-line hitch slides to tension and holds under load.` }) }).then((r) => r.json())) as { id: string };
  await ore("highlight", made.id, "--exact", "A taut-line hitch slides to tension", "--intent", "question");
  try {
    await page.reload();
    await page.getByRole("button", { name: /^Ropework/ }).first().click();
    await toRead(page);
    const question = page.locator(".skill-col .question-quote", { hasText: "A taut-line hitch" });
    await question.waitFor();
    await page.locator(".skill-col .row", { hasText: title }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Archive/ }).click();
    await until("the archived source's question leaves the page", async () => (await question.count()) === 0);
  } finally {
    await ore("archive", made.id).catch(() => {});
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("skill editor: a rename whose save fails keeps the name he typed and the dialog open; Enter again saves it", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Habits" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit skill Habits" });
  const field = dialog.getByLabel("Rename Habits");
  await field.fill("Habit loops");
  await failNext(page, "skills set", "The library is read-only.");
  await field.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await settled(page);
  if (!(await dialog.isVisible())) throw new Error("the failed rename closed the dialog");
  if ((await field.inputValue()) !== "Habit loops") throw new Error("the failed rename lost the name he typed");
  await failNext(page, "skills set", null);
  // The write returns the saved name. The sidebar and Undo must use it even
  // while the list is still being read. Only hold the reads, never the writes.
  await hold(page, "skills set", 0);
  await hold(page, "skills", 4);
  const name = async () => ((await ore("skills")) as { id: string; name: string }[]).find((s) => s.id === "habits")?.name;
  try {
    await field.press("Enter");
    await dialog.waitFor({ state: "detached" });
    await page.locator(".sidebar .side-item", { hasText: "Habit loops" }).first().waitFor();
    if ((await name()) !== "Habit loops") throw new Error("the retry did not save the name");
    await page.keyboard.press("Meta+z");
    await page.locator(".sidebar .side-item", { hasText: /^Habits$/ }).first().waitFor();
    if ((await name()) !== "Habits") throw new Error("Undo did not save the original name");
  } catch (error) {
    // The following journeys need Habits even if the retry assertion fails.
    await ore("skills", "set", "habits", "--name=Habits");
    throw error;
  } finally {
    await unhold(page, "skills");
    await unhold(page, "skills set");
  }
});

journey("icon picker: it opens with the caret in Filter, so typing searches at once (Notion), from Edit skill and the skill page", async (page) => {
  const typed = async () => {
    await page.locator(".picker-search").first().waitFor();
    await page.keyboard.type("star");
    await until("Filter has what he typed", async () => (await page.locator(".picker-search").first().inputValue()) === "star");
    await page.keyboard.press("Escape");
    await page.locator(".picker").waitFor({ state: "detached" });
  };
  await page.locator(".sidebar .side-item", { hasText: "Habits" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  await page.getByRole("dialog", { name: "Edit skill Habits" }).getByRole("button", { name: "Change icon" }).click();
  await typed();
  await page.keyboard.press("Escape");
  await page.locator(".sidebar .side-item", { hasText: "Storytelling" }).first().click();
  await page.locator(".skill-badge").click();
  await typed();
});

journey("Edit skill: the colours are one Tab stop, and ← → move and pick, as a radio group's do", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Creativity" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit skill Creativity" });
  const picked = () => dialog.locator(".swatch[aria-checked=true]").getAttribute("aria-label");
  await dialog.getByRole("radio", { name: "No color" }).focus();
  // Held as a finger holds it: Radix picks on the focus its roving focus moves a tick later, while the key is down.
  await page.keyboard.press("ArrowRight", { delay: 50 });
  await until("→ picks the next colour", async () => (await picked()) !== "No color");
  const second = await picked();
  if (!(await page.evaluate(() => document.activeElement?.getAttribute("aria-checked") === "true"))) throw new Error("focus did not move with the pick");
  await page.keyboard.press("ArrowLeft", { delay: 50 });
  await until("← goes back to No color", async () => (await picked()) === "No color");
  await page.keyboard.press("Tab");
  if (await page.evaluate(() => document.activeElement?.classList.contains("swatch"))) throw new Error(`Tab went to another swatch, not past the row (${second})`);
  await page.keyboard.press("Escape");
});

journey("icon picker: ↓ past the visible rows scrolls and keeps the picked icon in view", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Habits" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  await page.getByRole("dialog", { name: "Edit skill Habits" }).getByRole("button", { name: "Change icon" }).click();
  await page.locator(".picker-cell").nth(100).waitFor();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowDown"); // past the rows the box shows
  await until("the picked icon is in view", () =>
    page.evaluate(() => {
      const cell = document.querySelector(".picker-cell[data-active]")?.getBoundingClientRect();
      const box = document.querySelector(".picker-scroll")!.getBoundingClientRect();
      return !!cell && cell.top >= box.top - 1 && cell.bottom <= box.bottom + 1;
    }),
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

// F-new-list-tab-targets: the selected tab and the panel containing what it shows must point to one another.
async function checkPanel(tabs: Locator, content: Locator) {
  const tab = await tabs.getByRole("tab", { selected: true }).evaluate((el) => ({ id: el.id, target: el.getAttribute("aria-controls"), name: el.textContent }));
  const panel = await content.evaluate((el) => {
    const body = el.closest('[role="tabpanel"]');
    return { id: body?.id, label: body?.getAttribute("aria-labelledby") };
  });
  if (!tab.id || !tab.target || tab.target !== panel.id || panel.label !== tab.id) throw new Error(`the ${tab.name} tab and its content do not point to each other`);
}

journey("skill page: Mark answered on a question, ⌘Z reopens it", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const question = page.getByText("Does this hold for kids?", { exact: true }).filter({ visible: true });
  const open = () => question.count();
  await until("the question is listed", async () => (await open()) > 0);
  await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mark answered" }).click();
  await until("it leaves the open questions", async () => (await open()) === 0);
  // The header's Answered tab (D226) shows it; the Questions tab goes back to the open ones.
  const tabs = page.getByRole("tablist", { name: "Questions shown" });
  await tabs.getByRole("tab", { name: "Answered" }).click();
  await until("the Answered tab lists it", async () => (await open()) > 0);
  if ((await tabs.getByRole("tab", { name: "Answered" }).getAttribute("aria-selected")) !== "true") throw new Error("the Answered tab is not the open one");
  await checkPanel(tabs, question.first());
  await page.keyboard.press("ArrowLeft");
  await until("← moves back to the open questions", async () => (await tabs.getByRole("tab", { name: "Questions" }).getAttribute("aria-selected")) === "true" && (await open()) === 0);
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("⌘Z reopens it", async () => (await open()) > 0);
  await checkPanel(tabs, question.first());

  // Check all the questions directly. The search journey may have added another one.
  // The last row hands the arrow keys to the tabs, just as a menu pick does.
  const section = page.locator(".skill-card").filter({ has: tabs });
  const rows = section.locator(".question");
  const check = (name: string) => rows.first().getByRole("checkbox", { name });
  const neighbour = async () => (await rows.locator('.question-quote:focus, .q-check[tabindex="0"]:focus').count()) === 1;
  const total = await rows.count();
  for (let left = total; left > 0; left--) {
    await check("Mark answered").click();
    if (left > 1) await until("the next question takes focus after a check", neighbour);
  }
  await until("the Questions tab takes focus after the final check", () => tabs.getByRole("tab", { selected: true }).evaluate((el) => el === document.activeElement));
  await page.keyboard.press("ArrowRight");
  await until("→ reaches the answered questions", async () => (await rows.locator(".q-check[aria-checked=true]").count()) === total);
  await checkPanel(tabs, rows.first());
  for (let left = total; left > 0; left--) {
    await check("Reopen").click();
    await until("the list keeps focus after Reopen", neighbour);
  }
  await until("all the open questions return", async () => (await rows.locator(".q-check[aria-checked=false]").count()) === total);
  await checkPanel(tabs, rows.first());
});

journey("skill page: the sources' folder tabs show To read, Done and the row details menu", async (page) => {
  let tabs = page.getByRole("tablist", { name: "Sources shown" });
  await page.getByRole("button", { name: /^All sources/ }).click();
  const both = async () => {
    for (const name of ["To read", "Done"]) {
      const tab = tabs.getByRole("tab", { name });
      await tab.waitFor();
      const visible = await tab.evaluate((el) => {
        const text = el.querySelector(".head-tab-name > *")!;
        return !!el.querySelector("svg") && text.clientWidth >= text.scrollWidth && text.clientWidth > 0 && getComputedStyle(text).opacity === "1";
      });
      if (!visible) throw new Error(`the ${name} tab needs its icon and visible name`);
    }
    await checkPanel(tabs, page.locator(".list"));
  };
  await both();
  await tabs.getByRole("tab", { name: "Done" }).click();
  await both();
  await page.getByRole("button", { name: "Row details" }).click();
  await page.getByRole("menuitemcheckbox").first().waitFor();
  await page.keyboard.press("Escape");
  await tabs.getByRole("tab", { name: "To read" }).click();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  // A skill opens on its note (D440); the lists of sources take its place, with their tabs.
  tabs = page.getByRole("tablist", { name: "Learning views" });
  const on = (name: string) => tabs.getByRole("tab", { name }).getAttribute("aria-selected");
  await page.locator(".skill-grid .skill-note").waitFor();
  if (await tabs.count()) throw new Error("the sources' tabs show over the note");
  await page.keyboard.press("Meta+1");
  await until("⌘1 opens To read", async () => (await on("To read")) === "true");
  await checkPanel(tabs, page.locator(".list"));
  // F36: the gems load after the page; the tabs stay where they were when they land.
  const tabY = async () => (await tabs.getByRole("tab", { name: "To read" }).boundingBox())!.y;
  const y0 = await tabY();
  await page.locator(".skill-strength-line").waitFor();
  if (await page.locator(".skill-hero .hero-strength").count()) throw new Error("the iPhone's gems in the header show on the Mac's skill page");
  if ((await tabY()) !== y0) throw new Error(`the tabs moved from ${y0} to ${await tabY()} when the gems loaded`);
  await tabs.getByRole("tab", { name: "Done" }).hover();
  await page.getByRole("tooltip").filter({ hasText: "Sources you finished" }).waitFor();
  await tabs.getByRole("tab", { name: "Done" }).click();
  await until("a click opens Done", async () => (await on("Done")) === "true" && (await on("To read")) === "false");
  await checkPanel(tabs, page.locator(".list"));
  await page.getByRole("button", { name: "Row details" }).click();
  await page.getByRole("menuitemcheckbox").first().waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+1");
  await until("⌘1 goes back to To read", async () => (await on("To read")) === "true");
  // Arrows walk the tabs as in any tab list: the open tab keeps focus, so a second arrow goes on (F44).
  await tabs.getByRole("tab", { name: "To read" }).click();
  await page.keyboard.press("ArrowRight");
  await until("→ opens Done", async () => (await on("Done")) === "true");
  // A frame later is when the list used to take focus from the tab.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.keyboard.press("ArrowLeft");
  await until("a second arrow goes back to To read", async () => (await on("To read")) === "true");
  // Also on a skill page opened from Home, whose tab used to remount the page under the focused tab (F55).
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await toRead(page);
  await tabs.getByRole("tab", { name: "To read" }).click();
  await page.keyboard.press("ArrowRight");
  await until("→ from Home's skill page opens Done", async () => (await on("Done")) === "true");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (!(await page.evaluate(() => !!document.activeElement?.closest("[role=tablist]")))) throw new Error("the tab lost focus on a skill page opened from Home");
  await page.keyboard.press("ArrowLeft");
  await until("a second arrow on Home's skill page goes back to To read", async () => (await on("To read")) === "true");
  // ⌘2, even from a focused tab, hands the keys to the list (Linear).
  await page.keyboard.press("Meta+2");
  await until("⌘2 focuses the list", () => page.evaluate(() => document.activeElement?.matches(".list") ?? false));
});

journey("skill page: ⌘Z while a goal or colour change is still being written takes back that change (Codex UX sweep 2)", async (page) => {
  type S = { id: string; name: string; goal?: string; color?: string };
  const id = ((await ore("skills")) as S[]).find((k) => k.name === "Habits")!.id;
  const get = async () => ((await ore("skills")) as S[]).find((k) => k.id === id)!;
  const was = await get();
  const settle = async () => {
    const landed = answered(page, "skills");
    await release(page, "skills set");
    await landed;
    await Bun.sleep(600); // an Undo that waited for the write runs now
  };
  try {
    await page.locator(".sidebar .side-item", { hasText: /^Habits$/ }).first().click();
    await page.locator(".skill-goal[role=button]").click();
    await page.locator("textarea.skill-goal").fill("First goal");
    // On a slow library the goal he saved shows at once, not the old one until the library is read again (F2218).
    await page.evaluate(() => Object.assign(window, { __ORE_SLOW: { skills: 3000 } }));
    await page.keyboard.press("Enter");
    await until("the saved goal shows while the library is read again", async () => (await page.locator(".skill-goal[role=button]").innerText()).trim() === "First goal", 1500);
    await page.evaluate(() => Object.assign(window, { __ORE_SLOW: {} }));
    await until("the first goal is saved", async () => (await get()).goal === "First goal");
    await page.locator(".skill-goal[role=button]").click();
    await page.locator("textarea.skill-goal").fill("Second goal");
    await hold(page, "skills set");
    await page.keyboard.press("Enter");
    await until("the second goal's write is out", () => isHeld(page, "skills set"));
    await page.keyboard.press("Meta+z");
    await settle();
    await until("⌘Z took back the second goal, to the first", async () => (await get()).goal === "First goal");
    await page.locator(".skill-badge").click();
    await page.getByRole("radio", { name: "red" }).click();
    await until("red is saved", async () => (await get()).color === "red");
    await hold(page, "skills set");
    await page.getByRole("radio", { name: "blue" }).click();
    await until("blue's write is out", () => isHeld(page, "skills set"));
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+z");
    await settle();
    await until("⌘Z took back blue, to red", async () => (await get()).color === "red");
  } finally {
    await ore("skills", "set", id, `--goal=${was.goal ?? ""}`, `--color=${was.color ?? ""}`);
  }
});

journey("skill picker: a skill picked while a new one is being made stays picked when it lands (Codex UX sweep 5)", async (page) => {
  const item = () => ore("ls").then((ls) => (ls as { id: string; title: string; skills: string[] }[]).find((i) => i.title === AGENTS)!);
  const start = (await item()).skills;
  const name = `Made meanwhile ${Date.now() % 100000}`;
  const learning = ((await ore("skills")) as { id: string; name: string }[]).find((k) => k.name === "Learning")!;
  await openSource(page, AGENTS);
  try {
    await page.locator(".doc-head").getByRole("button", { name: `Skills for ${AGENTS}` }).click();
    const picker = page.locator(".skill-picker");
    await picker.locator("input").fill(name);
    await hold(page, "skills add");
    await picker.getByRole("option", { name: new RegExp(`Create`) }).click();
    await until("the new skill's write is out", () => isHeld(page, "skills add"));
    await picker.locator("input").fill("Learning");
    await picker.getByRole("option").filter({ has: page.locator(".menu-label", { hasText: "Learning" }) }).click();
    await release(page, "skills add");
    await until("both are filed", async () => { const s = (await item()).skills; return s.includes(learning.id) && s.some((id) => !start.includes(id) && id !== learning.id); });
    await Bun.sleep(800);
    if (!(await item()).skills.includes(learning.id)) throw new Error("the skill made meanwhile took Learning off");
  } finally {
    await page.keyboard.press("Escape").catch(() => {});
    await ore("edit", (await item()).id, "--skills", start.join(","));
    const made = ((await ore("skills")) as { id: string; name: string }[]).find((k) => k.name === name);
    if (made) await ore("skills", "rm", made.id);
  }
});

journey("bulk filing under an archived skill brings it back in the sidebar, and ⌘Z archives it again (D173)", async (page) => {
  const k = (await ore("skills", "add", "Lathe work")) as { id: string };
  await ore("skills", "archive", k.id);
  const archived = async () => !!((await ore("skills")) as { id: string; archived?: boolean }[]).find((s) => s.id === k.id)?.archived;
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    const rows = page.locator(".row");
    await rows.nth(0).click({ modifiers: ["Meta"] });
    await rows.nth(1).click({ modifiers: ["Meta"] });
    await rows.nth(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Skills" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("menuitemcheckbox", { name: "Lathe work" }).or(page.getByRole("menuitem", { name: "Lathe work" })).first().click();
    await until("filing brings the skill back", async () => !(await archived()));
    await until("the sidebar lists it among the skills", async () => (await page.locator(".sidebar .side-item[data-drop-skill]", { hasText: "Lathe work" }).count()) === 1);
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z archives it again", archived);
  } finally {
    const all = (await ore("ls")) as { id: string; skills: string[] }[];
    for (const i of all.filter((x) => x.skills.includes(k.id))) await ore("edit", i.id, "--skills", i.skills.filter((s) => s !== k.id).join(","));
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("skill page Find: a question's words are found, though the question is a button", async (page) => {
  const text = "Does watercolour practice transfer to other media when the artist alternates between flat washes, drawing fine lines and stippling?";
  const q = (await ore("snippet", "--text=" + text, "--intent=question", "--skill=learning")) as { annotation: { id: string } };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    const label = page.locator("button.question-quote .note", { hasText: text });
    await label.waitFor();
    await toRead(page);
    const height = () => label.evaluate(el => el.clientHeight);
    const folded = await height();
    await page.keyboard.press("Meta+f");
    const find = page.locator(".find-bar input");
    // WebKit counted the right word but painted no orange, even on the first line.
    for (const word of ["watercolour", "stippling"]) {
      await find.fill(word);
      await page.locator(".find-count", { hasText: "1/1" }).waitFor();
      await until("Find points at " + word, () => page.evaluate(w => [...(CSS.highlights.get("find-on") ?? [])].some(r => r.toString() === w), word));
      const { data } = PNG.sync.read(await label.screenshot({ scale: "css" }));
      let orange = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! > 220 && data[i + 2]! < 100) orange++;
      if (orange < 100) throw new Error(`Find painted only ${orange} orange pixels for ${word}`);
      if (word === "watercolour") {
        await find.fill("zzzz");
        await until("a question that no longer matches folds back", async () => await height() === folded);
      }
    }
    if (await height() <= folded) throw new Error("The last word was still clipped");
    await page.keyboard.press("Escape");
    await until("Esc gives focus to the sources list", () => page.evaluate(() => !!document.activeElement?.matches(".skill-page .list")));
    if (await height() !== folded) throw new Error("Closing Find left the question expanded");
  } finally {
    await ore("annotate", q.annotation.id, "--status", "deleted").catch(() => {});
  }
});

journey("skill recall: a warm-up saved to the skill note is a step, so ⌘Z takes it out and ⇧⌘Z puts it back", async (page) => {
  const k = (await ore("skills", "add", "Whittling")) as { id: string };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Whittling" }).first().click();
    await page.locator(".warm-up").getByRole("button").first().click();
    const dialog = page.getByRole("dialog").filter({ hasText: "Warm up from memory" });
    await dialog.getByRole("textbox").fill("Cut away from yourself, with the grain.");
    await dialog.getByRole("button", { name: /Save as first draft/ }).click();
    await dialog.waitFor({ state: "detached" });
    const note = async () => ((await ore("notes", `--skill=${k.id}`)) as { text: string }).text;
    await until("the recall is in the note", async () => (await note()).includes("with the grain"));
    // Out of the note, onto the page: a click on the name opens it for a rename, and Esc puts focus back on the name.
    await page.locator(".skill-page h1.skill-name button").click();
    await page.getByLabel("Rename Whittling").waitFor();
    await page.keyboard.press("Escape");
    await until("Esc gives the name its focus back", () => page.evaluate(() => !!document.activeElement?.matches(".skill-page h1.skill-name button")));
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes the recall out of the note", async () => !(await note()).includes("with the grain"));
    await page.keyboard.press("Shift+Meta+z");
    await until("⇧⌘Z puts it back", async () => (await note()).includes("with the grain"));
  } finally {
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("skill recall: a warm-up he typed and closed is still there after the app restarts (real-use round 9)", async (page) => {
  const k = (await ore("skills", "add", "Knot tying")) as { id: string };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Knot tying" }).first().click();
    await page.locator(".warm-up").getByRole("button").first().click();
    const dialog = page.getByRole("dialog").filter({ hasText: "Warm up from memory" });
    await dialog.getByRole("textbox").fill("A bowline makes a loop that will not slip.");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await page.waitForTimeout(600);
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Knot tying" }).first().click();
    await page.locator(".warm-up").getByRole("button").first().click();
    const said = await dialog.getByRole("textbox").inputValue();
    if (said !== "A bowline makes a loop that will not slip.") throw new Error(`after a restart the warm-up box holds ${JSON.stringify(said)}`);
    // Emptied, it is forgotten.
    await dialog.getByRole("textbox").fill("");
    await page.keyboard.press("Escape");
  } finally {
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("skill picker: two skills added in a source, then ⌘Z twice takes both off, picker open or closed", async (page) => {
  const item = () => ore("ls").then((ls) => (ls as { id: string; title: string; skills: string[] }[]).find((i) => i.title === TESTING)!);
  const start = (await item()).skills;
  const others = ((await ore("skills")) as { id: string; name: string }[]).filter((k) => !start.includes(k.id)).slice(0, 2);
  await openSource(page, TESTING);
  for (const closeFirst of [true, false]) {
    await page.locator(".doc-head").getByRole("button", { name: `Skills for ${TESTING}` }).click();
    const picker = page.locator(".skill-picker");
    for (const k of others) {
      await picker.getByRole("option").filter({ has: page.locator(".menu-label", { hasText: k.name }) }).click();
      await until(`filed under ${k.name}`, async () => (await item()).skills.includes(k.id));
      await page.getByText(`Filed under ${k.name}`, { exact: true }).last().waitFor(); // the tick is on the history
    }
    if (closeFirst) {
      await page.keyboard.press("Escape");
      await picker.waitFor({ state: "detached" });
    }
    await page.keyboard.press("Meta+z");
    await until("the first ⌘Z takes the second skill off", async () => !(await item()).skills.includes(others[1]!.id));
    await page.keyboard.press("Meta+z");
    await until("the second ⌘Z takes the first off", async () => (await item()).skills.join() === start.join());
    if (!closeFirst) await page.keyboard.press("Escape");
  }
  // The source's own read after the last ⌘Z has landed: until then the header (and the picker it opens) can still
  // show a skill that read began with, and ↵ on it would untick it (F500).
  await until("the header shows only the skills he started with", async () => {
    const head = await page.locator(".doc-head").innerText();
    return others.every((k) => !head.includes(k.name));
  });
  // By keys: he types to filter and ticks with ↵, so focus stays in the filter field, which has
  // nothing typed since the tick: ⌘Z is the app's (macOS keeps one undo run per window).
  await page.locator(".doc-head").getByRole("button", { name: `Skills for ${TESTING}` }).click();
  // The keys go to the filter field, so it must have focus first: sent as the picker was still opening, "AI"
  // was typed at the page and nothing was filed (F479, CI twice on #497).
  await until("the picker's filter field has focus", () => page.evaluate(() => !!document.activeElement?.closest(".skill-picker") && document.activeElement.matches("input")));
  for (const k of others) {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(k.name);
    await page.keyboard.press("Enter");
    // F631: when the tick never lands, say what the picker did with the keys instead (seen three times on CI).
    await until(`filed under ${k.name} by keys`, async () => (await item()).skills.includes(k.id)).catch(async (e: Error) => {
      const seen = await page.evaluate(() => ({ toasts: [...document.querySelectorAll(".toast")].map((t) => t.textContent), typed: (document.querySelector(".skill-picker .menu-input") as HTMLInputElement | null)?.value, focus: document.activeElement?.className, on: document.querySelector(".skill-picker [aria-selected=true]")?.textContent }));
      throw new Error(`${e.message}: ${JSON.stringify(seen)}`);
    });
    await page.getByText(`Filed under ${k.name}`, { exact: true }).last().waitFor();
  }
  // Typing after the tick is the field's to undo first; once it is undone, ⌘Z goes back to the app.
  await page.getByText(`Filed under ${others[1]!.name}`, { exact: true }).last().waitFor(); // the tick is on the history
  await page.keyboard.type("x");
  await page.keyboard.press("Meta+z"); // the field's: the app leaves it alone
  if (!(await item()).skills.includes(others[1]!.id)) throw new Error("⌘Z with fresh typing in the filter took a skill off");
  // Chromium on Linux undoes typing on ⌃Z only, so the x is still there: the Mac's ⌘Z runs this (menubar.ts).
  // On a Mac the ⌘Z above already took it back, and another undo would eat the typed skill name.
  if ((await page.locator(".skill-picker .menu-input").inputValue()).endsWith("x")) await page.evaluate(() => document.execCommand("undo"));
  // F1484: one WebKit undo also restored the deleted first filter after the second one.
  const filter = await page.locator(".skill-picker .menu-input").inputValue();
  if (filter !== others[1]!.name) throw new Error(`undoing x left ${JSON.stringify(filter)} instead of ${others[1]!.name}`);
  await page.keyboard.press("Meta+z");
  await until("the typing undone, then the second skill off", async () => !(await item()).skills.includes(others[1]!.id));
  await page.keyboard.press("Meta+z");
  await until("⌘Z in the filter takes both off", async () => (await item()).skills.join() === start.join());
  await page.keyboard.press("Escape");
}, "webkit"); // WebKit undoes a field's typing a whole run at a time, which is what hid the tick from ⌘Z (F942)

journey("skill picker: a read of the source that started before a skill came off never puts it back in the picker (F474)", async (page) => {
  const item = () => ore("ls").then((ls) => (ls as { id: string; title: string; skills: string[] }[]).find((i) => i.title === TESTING)!);
  const start = (await item()).skills;
  const other = ((await ore("skills")) as { id: string; name: string }[]).find((k) => !start.includes(k.id))!;
  await openSource(page, TESTING);
  const pills = page.locator(".doc-head").getByRole("button", { name: `Skills for ${TESTING}` });
  await pills.click();
  const row = page.locator(".skill-picker").getByRole("option").filter({ has: page.locator(".menu-label", { hasText: other.name }) });
  await row.click();
  await until("filed", async () => (await item()).skills.includes(other.id));
  await page.getByText(`Filed under ${other.name}`, { exact: true }).last().waitFor();
  // A read of the source is still out when he takes the skill off (back from time away here; on a slow
  // machine the read after one ⌘Z, landing during the next): it must not tick the skill again.
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { show: 600, edit: 1500 }));
  await awayAndBack(page);
  await Bun.sleep(100); // the read has started, with the skill still on
  await row.click();
  await Bun.sleep(900); // the old read has landed; the save has not
  const ticked = await row.getAttribute("aria-checked");
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = undefined));
  if (ticked === "true") throw new Error("the picker ticks a skill he just took off, so the next pick would do the opposite");
  await until("taken off", async () => !(await item()).skills.includes(other.id));
  await page.keyboard.press("Escape");
});

journey("skill picker: a skill with a long name still shows its tick", async (page) => {
  const long = "Quantum error correction for people who never took physics and want to read the papers anyway, slowly";
  const k = (await ore("skills", "add", long)) as { id: string };
  const item = ((await ore("ls")) as { id: string; title: string; skills: string[] }[]).find((i) => i.title === TESTING)!;
  await ore("edit", item.id, "--skills", [...item.skills, k.id].join(","));
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.getByRole("button", { name: `Skills for ${TESTING}` }).click();
    const tick = page.locator(".skill-picker").getByRole("option").filter({ has: page.locator(".menu-label", { hasText: long }) }).locator("svg.check");
    const w = (await tick.boundingBox())?.width ?? 0;
    if (w < 10) throw new Error(`the long skill's tick is ${w}px wide`);
    await page.keyboard.press("Escape");
  } finally {
    await ore("skills", "rm", k.id);
  }
});

journey("long skill names: a row's chips each end in an ellipsis inside the row, and the reader's wrap, so nothing scrolls sideways", async (page) => {
  const names = ["Quantum chromodynamics and the strong force, from first principles", "Storytelling for engineers who write design docs nobody reads"];
  const made = [] as { id: string }[];
  for (const n of names) made.push((await ore("skills", "add", n)) as { id: string });
  const item = ((await ore("ls")) as { id: string; title: string; skills: string[] }[]).find((i) => i.title === TESTING)!;
  await ore("edit", item.id, "--skills", [...made.map((k) => k.id), ...item.skills].join(","));
  try {
    await page.setViewportSize({ width: 720, height: 700 });
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    const row = page.locator(".list .row").filter({ hasText: TESTING }).first();
    await row.locator(".chip").first().waitFor();
    const cut = await row.evaluate((r) => {
      const box = r.querySelector(".chips-button")!.getBoundingClientRect();
      return [...r.querySelectorAll(".chips-button .chip")].filter((c) => c.getBoundingClientRect().right > box.right + 0.5).length;
    });
    if (cut) throw new Error(`${cut} chip(s) sliced at the row's edge`);
    await row.locator(".title").click();
    await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
    await page.waitForTimeout(300);
    const wide = await page.locator(".reader-scroll").evaluate((s) => s.scrollWidth - s.clientWidth);
    if (wide > 0) throw new Error(`the reader scrolls ${wide}px sideways`);
  } finally {
    for (const k of made) await ore("skills", "rm", k.id);
  }
});

journey("delete skill: with nothing to decide it deletes at once, and ⌘Z puts it back (no Are you sure)", async (page) => {
  const k = (await ore("skills", "add", "Knot tying")) as { id: string };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Knot tying" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Delete skill/ }).click();
    await page.locator(".toast-msg", { hasText: "Deleted Knot tying" }).waitFor();
    if (await page.getByRole("alertdialog").count()) throw new Error("a dialog asked first, though Undo can take it back");
    await until("the skill leaves the sidebar", async () => (await page.locator(".sidebar .side-item", { hasText: "Knot tying" }).count()) === 0);
    await page.keyboard.press("Meta+z");
    await page.locator(".sidebar .side-item", { hasText: "Knot tying" }).first().waitFor();
  } finally {
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("delete skill: the dialog counts its archived sources too, since the delete takes the skill off them", async (page) => {
  const k = (await ore("skills", "add", "Woodworking")) as { id: string };
  const add = (text: string) =>
    fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--skill", k.id], stdin: text }) }).then((r) => r.json()) as Promise<{ id: string }>;
  const live = await add("# Dovetails by hand\n\nSaw to the line.");
  const gone = await add("# Old plane notes\n\nSharpen first.");
  await ore("archive", gone.id);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Woodworking" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete skill…" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete Woodworking" });
    await dialog.getByText("Its 1 source (and 1 archived)").waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("skills", "rm", k.id);
    for (const s of [live, gone]) await ore("archive", s.id);
  }
});

journey("suggested skill: ⌘Z takes back Accept (the new skill goes, the suggestion returns) and Dismiss", async (page) => {
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# Why sleep consolidates memory\n\nSleep replays the day." }) }).then((r) => r.json())) as { id: string };
  // Undo of a dismiss puts a suggestion on it, as enrich would.
  await ore("suggested-skill", made.id, "undo", JSON.stringify({ suggestion: { name: "Sleep Science", hook: "Rest that helps you learn" } }));
  try {
    await page.reload();
    await openSource(page, "Why sleep consolidates memory");
    const chip = page.locator(".chip.suggested");
    const skill = page.locator(".sidebar .side-item", { hasText: "Sleep Science" });
    await chip.getByRole("button", { name: "+ Sleep Science" }).click();
    await skill.waitFor();
    await until("the chip goes", async () => (await chip.count()) === 0);
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes the new skill away and brings the suggestion back", async () => (await skill.count()) === 0 && (await chip.count()) === 1);
    await page.keyboard.press("Meta+Shift+z");
    await until("⇧⌘Z accepts it again", async () => (await skill.count()) === 1 && (await chip.count()) === 0);
    await page.keyboard.press("Meta+z");
    await until("back to the suggestion", async () => (await chip.count()) === 1);
    await chip.getByRole("button", { name: "Dismiss suggested skill Sleep Science" }).click();
    await until("Dismiss takes the chip away", async () => (await chip.count()) === 0);
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings the dismissed suggestion back", async () => (await chip.count()) === 1);
  } finally {
    await ore("skills", "rm", "sleep-science").catch(() => {});
    await ore("archive", made.id);
  }
});

journey("skill importance (D173): Importance ▸ Focus with ⌘Z, Archive folds it under Archived and out of review, Bring back puts it in its place", async (page) => {
  type S = { id: string; priority: string; archived?: boolean };
  const habits = async () => ((await ore("skills")) as S[]).find((s) => s.id === "habits")!;
  const row = page.locator("nav .side-main", { hasText: "Habits" });
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Importance" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Focus" }).click();
  await until("Habits is Focus", async () => (await habits()).priority === "P1");
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts it back to Light", async () => (await habits()).priority === "P3");
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive skill" }).click();
  await until("Habits is archived", async () => !!(await habits()).archived);
  const fold = page.getByRole("group", { name: "Archived" });
  await fold.getByRole("button", { name: "Archived" }).click();
  await fold.locator(".side-main", { hasText: "Habits" }).click();
  // Its own cards wait: Start review on Home never offers it.
  const due = (await ore("due")) as { skills: string[] }[];
  if (due.some((e) => e.skills.length === 1 && e.skills[0] === "habits")) throw new Error("an archived skill's card is still due");
  await page.getByRole("button", { name: "Bring back" }).click();
  await until("Habits is back", async () => !(await habits()).archived);
  await page.locator(".skill-importance").waitFor();
  if (await fold.count()) throw new Error("the Archived group stayed with nothing in it");
});

journey("delete skill dialog: ⇧Tab stays in it, Esc closes it, nothing behind it is reachable", async (page) => {
  const k = (await ore("skills", "add", "Joinery")) as { id: string };
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--skill", k.id], stdin: "# Mortise and tenon\n\nCut the mortise first." }) }).then((r) => r.json())) as { id: string };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Joinery" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete skill…" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete Joinery" });
    await dialog.waitFor();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Shift+Tab");
      if (!(await dialog.evaluate((d) => d.contains(document.activeElement)))) throw new Error("⇧Tab left the dialog for the page behind it");
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached", timeout: 1500 });
  } finally {
    await ore("skills", "rm", k.id);
    await ore("archive", made.id);
  }
});

journey("delete skill: picked before the sources have been read, it waits for them and still asks Keep or Archive", async (page) => {
  // CI, a slow run (F963): with no sources read yet it counted none, and deleted at once.
  const k = (await ore("skills", "add", "Unread yet")) as { id: string };
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--skill", k.id], stdin: "# Dovetails\n\nMark the tails first." }) }).then((r) => r.json())) as { id: string };
  const slowLs = async (route: import("playwright").Route) => {
    const args = (route.request().postDataJSON() as { args?: string[] } | null)?.args ?? [];
    if (args[0] === "ls" && args.length === 1) await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  };
  try {
    await page.route("**/ore", slowLs);
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Unread yet" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete skill…" }).click();
    await page.getByRole("alertdialog", { name: "Delete Unread yet" }).waitFor({ timeout: 8000 });
    if (!((await ore("skills")) as { id: string }[]).some((s) => s.id === k.id)) throw new Error("the skill was deleted before he was asked");
    await page.keyboard.press("Escape");
  } finally {
    await page.unroute("**/ore", slowLs);
    await ore("skills", "rm", k.id).catch(() => {});
    await ore("archive", made.id);
  }
});
journey("delete skill: on a slow save the skill goes at once with its Undo, never a menu pick that seems to do nothing (F455)", async (page) => {
  // His real Mac: the CLI took long enough that four picks of Delete skill… showed nothing at all.
  const k = (await ore("skills", "add", "Slow to go")) as { id: string };
  try {
    await page.reload();
    const row = page.locator(".sidebar .side-item", { hasText: "Slow to go" });
    await row.first().waitFor();
    await page.evaluate(() => void ((window as unknown as Rigged).__ORE_SLOW = { skills: 4000 }));
    await row.first().click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Delete skill/ }).click();
    await page.locator(".toast-msg", { hasText: "Deleted Slow to go" }).waitFor({ timeout: 1500 });
    await until("the skill leaves the sidebar before the save lands", async () => (await row.count()) === 0, 1500);
    await page.evaluate(() => void ((window as unknown as Rigged).__ORE_SLOW = {}));
    await until("the save lands", async () => !((await ore("skills")) as { id: string }[]).some((s) => s.id === k.id), 8000);
    await page.keyboard.press("Meta+z");
    await row.first().waitFor({ timeout: 8000 });
  } finally {
    await page.evaluate(() => void ((window as unknown as Rigged).__ORE_SLOW = {}));
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("delete skill: a delete whose save fails can be tried again from the same menu", async (page) => {
  const k = (await ore("skills", "add", "Empty for now")) as { id: string };
  try {
    await page.reload();
    const item = page.locator(".sidebar .side-item", { hasText: "Empty for now" }).first();
    // The app reads its skills as it starts: a failure planted before that read failed the read, not the delete (F2215).
    await item.waitFor();
    await loaded(page);
    await failNext(page, "skills", "The library is read-only.");
    await item.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete skill…" }).click();
    await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
    await failNext(page, "skills", null);
    await item.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete skill…" }).click();
    await until("the second try deletes it", async () => (await page.locator(".sidebar .side-item", { hasText: "Empty for now" }).count()) === 0);
  } finally {
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("skill rename: pending Undo preserves the preceding source (F146)", async (page) => {
  const name = `Rename trial ${Date.now()}`;
  const skill = await ore("skills", "add", name) as { id: string };
  const title = `Source before rename ${Date.now()}`;
  try {
    await page.reload();
    await page.locator(".side-item").first().waitFor(); // ⌘N before the app is up after a reload goes nowhere (F499, F827)
    await page.keyboard.press("Meta+n");
    await page.getByRole("textbox", { name: "Link, file path or text" }).fill(`# ${title}\n\nThis source must survive undoing the next rename.`);
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    await until("the import has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
    const source = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === title)!;
    await page.getByRole("navigation", { name: "Skills" }).getByRole("button", { name, exact: true }).click();
    await page.getByRole("heading", { name, exact: true }).getByRole("button").click();
    await page.getByRole("textbox", { name: `Rename ${name}` }).fill(`${name} renamed`);
    await hold(page, "skills set");
    await page.getByRole("heading", { name: "Trying now", exact: true }).click();
    await until("the rename is held", () => isHeld(page, "skills set"));
    await page.keyboard.press("Meta+z");
    await release(page, "skills set");
    await until("the rename and Undo have settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
    const archived = await ore("ls", "--archived") as { id: string }[];
    if (archived.some((i) => i.id === source.id)) throw new Error("Undo archived the preceding source instead of the pending rename");
    await page.getByRole("heading", { name, exact: true }).waitFor();
    await page.keyboard.press("Meta+Shift+z");
    await page.getByRole("heading", { name: `${name} renamed`, exact: true }).waitFor();
    await page.keyboard.press("Meta+z");
    await page.getByRole("heading", { name, exact: true }).waitFor();
  } finally {
    await release(page, "skills set");
    await ore("skills", "rm", skill.id);
  }
});

journey("Edit skill: a click outside saves the typed name, as Enter does (D211, sweep 5, F307)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Creativity" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit skill Creativity" });
  await dialog.getByLabel("Rename Creativity").fill("Creative pointer"); // the name opens in edit
  await page.mouse.click(1200, 760); // the dimmed page around the editor
  await dialog.waitFor({ state: "detached" });
  await until("the sidebar shows the new name", async () => (await page.locator(".sidebar .side-item", { hasText: "Creative pointer" }).count()) === 1);
  await settled(page);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old name back", async () => (await page.locator(".sidebar .side-item", { hasText: "Creativity" }).count()) === 1);
});

journey("Edit skill: a click outside with a name already taken stays open and says why (sweep 5 review)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Creativity" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit skill Creativity" });
  const name = dialog.getByLabel("Rename Creativity");
  await name.fill("Habits");
  await page.mouse.click(1200, 760);
  await page.locator(".toast[data-kind=error]").filter({ hasText: "already exists" }).waitFor();
  await page.waitForTimeout(300);
  if (!(await dialog.isVisible())) throw new Error("the editor closed on a name that failed to save");
  if ((await name.inputValue()) !== "Habits") throw new Error("the draft was lost");
  await page.keyboard.press("Escape"); // drops the draft
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await settled(page);
});

journey("no skill: a pasted source opens with no picker, the sidebar's No skill row lists it, and its Importance is set from its menu, undone, and handed back to its skills", async (page) => {
  const side = page.locator(".sidebar");
  const noSkill = side.getByRole("button", { name: "No skill", exact: true });
  for (const i of (await ore("ls")) as { id: string; skills: string[] }[]) if (!i.skills.length) await ore("archive", i.id);
  await page.reload();
  await side.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list .row").first().waitFor();
  // The first rows can be the last-seen list (`ls --cached`, drawn before the library answers, D299), which still
  // has the sources archived above; the sidebar is judged on the fresh one (F2230).
  await settled(page);
  if (await noSkill.count()) throw new Error("the sidebar has a No skill row with every source under a skill");
  // Pasted outside a field, it is added under no skill and opens; nothing asks for a skill.
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "# A values guide\n\nWrite down the five things you would defend when it costs you something.");
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.locator(".doc").getByText("Write down the five things").waitFor();
  const made = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "A values guide")!;
  try {
    await page.waitForTimeout(400);
    if (await page.getByRole("dialog", { name: "Skills" }).count()) throw new Error("the skill picker opened by itself on a source added with no skill");
    // Open, it sits under No skill in the sidebar, as a source sits under its skill.
    await until("the No skill row is lit while its source is open", async () => (await noSkill.getAttribute("aria-pressed")) === "true");
    // The row lists the sources with no skill, by the filter's own tag in the search.
    await side.getByRole("button", { name: /^All sources/ }).click();
    await noSkill.click();
    const rows = page.locator(".list .row");
    await until("only the source with no skill is listed", async () => (await rows.count()) === 1 && (await rows.first().innerText()).includes("A values guide"));
    await page.locator(".filter").getByText("No skill").waitFor();
    if ((await side.getByRole("button", { name: /^All sources/ }).getAttribute("aria-pressed")) !== "false") throw new Error("All sources is lit too");
    // Importance ▸ on its menu: Normal is ticked with no skill; Focus is written to the source.
    const level = async (name: string) => {
      await rows.first().click({ button: "right" });
      await page.getByRole("menuitem", { name: "Importance" }).hover();
      await page.getByRole("menuitemcheckbox", { name }).click();
    };
    const ticked = async () => {
      await rows.first().click({ button: "right" });
      await page.getByRole("menuitem", { name: "Importance" }).hover();
      await page.getByRole("menuitemcheckbox").first().waitFor();
      const names = await page.getByRole("menuitemcheckbox").evaluateAll((els) => els.map((e) => `${e.textContent}${e.getAttribute("aria-checked") === "true" ? "✓" : ""}`));
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      return names.join(" ");
    };
    const stored = async () => ((await ore("show", made.id)) as { priority?: string }).priority;
    if ((await ticked()) !== "Focus Normal✓ Light") throw new Error(`with no skill and nothing set: ${await ticked()}`);
    await level("Focus");
    await until("Focus is written to the source", async () => (await stored()) === "P1");
    if ((await ticked()) !== "Focus✓ Normal Light") throw new Error(`after Focus: ${await ticked()}`);
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes it back", async () => (await stored()) === undefined);
    // Open, ⌘K names the levels as levels (never "File under Focus"), and the reader's own menu ticks what is stored.
    await rows.first().click();
    await page.locator(".doc").getByText("Write down the five things").waitFor();
    await page.keyboard.press("Meta+k");
    await page.keyboard.type("importance");
    await page.locator("[cmdk-item]").filter({ hasText: "Importance: Focus" }).waitFor();
    if (await page.locator("[cmdk-item]").filter({ hasText: /File under (Focus|Light)/ }).count()) throw new Error("⌘K offers to file the source under an importance level");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    // All sources from the No skill list lets its tag go: the whole list, and All sources lit.
    await noSkill.click();
    await until("the No skill list is back", async () => (await rows.count()) === 1);
    await side.getByRole("button", { name: /^All sources/ }).click();
    await until("All sources shows every source again", async () => (await rows.count()) > 1 && (await side.getByRole("button", { name: /^All sources/ }).getAttribute("aria-pressed")) === "true");
    // Filed under a Light skill it reads Light; set to Focus, a last row hands it back to its skills.
    await ore("edit", made.id, "--skills=habits");
    await page.reload();
    await side.getByRole("button", { name: /^All sources/ }).click();
    await page.getByPlaceholder("Search").fill("A values guide");
    await until("it is found in All sources", async () => (await rows.count()) === 1);
    if ((await ticked()) !== "Focus Normal Light✓") throw new Error(`under a Light skill: ${await ticked()}`);
    if (await noSkill.count()) throw new Error("the No skill row stayed after its last source was filed");
    await level("Focus");
    await until("Focus is written over its skill's", async () => (await stored()) === "P1");
    if ((await ticked()) !== "Focus✓ Normal Light Same as its skills") throw new Error(`set over its skill: ${await ticked()}`);
    await level("Same as its skills");
    await until("handed back to its skills", async () => (await stored()) === undefined);
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.reload();
  }
});

journey("skill goal: a long goal wraps in its field, the letters left show near 140, and Enter saves it on one line (F437)", async (page) => {
  await page.locator(".sidebar .side-main", { hasText: "Teaching" }).click();
  await page.locator(".skill-goal[role=button]").click();
  const goal = page.locator("textarea.skill-goal");
  const left = page.locator(".skill-goal-left");
  await goal.fill("Explain spacing");
  const one = (await goal.boundingBox())!.height;
  if (await left.count()) throw new Error("the letters left show on a short goal");
  const long = "Explain spacing, retrieval and interleaving to a new teacher from memory in five minutes, then answer their questions with one worked example each, without notes";
  await goal.fill("");
  await page.keyboard.type(long);
  await until("it stops at 140 and says none are left", async () => (await goal.inputValue()).length === 140 && (await left.textContent())?.trim() === "0");
  if (!((await goal.boundingBox())!.height > one + 10)) throw new Error("the long goal stayed on one line");
  if ((await goal.evaluate((e) => e.scrollWidth - e.clientWidth)) > 1) throw new Error("the long goal scrolls sideways");
  await page.keyboard.press("Enter");
  await page.locator(".skill-goal[role=button]").filter({ hasText: long.slice(0, 140).trim() }).waitFor();
  await page.keyboard.press("Meta+z");
});

journey("delete skill: with its note open and just edited, ⌘Z still puts the skill back, and the next ⌘Z takes the note's edit (F1024)", async (page) => {
  const k = (await ore("skills", "add", "Tended lately")) as { id: string };
  try {
    await page.reload();
    const row = page.locator(".sidebar .side-item", { hasText: "Tended lately" }).first();
    await row.click();
    const note = page.locator(".note-editor [contenteditable=true]").first();
    await until("the skill's note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
    await page.keyboard.type("Use exit tickets to decide what to teach next.");
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Delete skill/ }).click();
    await until("the skill goes", async () => (await page.locator(".sidebar .side-item", { hasText: "Tended lately" }).count()) === 0);
    await page.waitForTimeout(600);
    await page.keyboard.press("Meta+z");
    await until("⌘Z puts the skill back", async () => (await page.locator(".sidebar .side-item", { hasText: "Tended lately" }).count()) > 0, 6000);
    if (await page.locator(".toast").filter({ hasText: "Couldn’t undo" }).count()) throw new Error("⌘Z tried the note's edit first, on a skill that was gone");
    if (!((await ore("skills")) as { id: string }[]).some((s) => s.id === k.id)) throw new Error("the skill is not back in the library");
  } finally {
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

journey("a skill's menu in the sidebar has Review this skill, which starts a review of that skill alone, and ⌘K offers it on the skill's page (real-use round 7)", async (page) => {
  const app = oreCalls(page);
  const row = page.locator(".sidebar .side-item", { hasText: /^Learning$/ }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Review this skill" }).click();
  await page.locator(".review-q").waitFor();
  if (await page.getByRole("dialog", { name: "What to review" }).count()) throw new Error("Review this skill asked what to review");
  const due = app.calls.filter((c) => c[0] === "due");
  if (!due.length || due.some((c) => !c.includes("--skill=learning"))) throw new Error(`the review asked for ${JSON.stringify(due)}, not the one skill`);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await row.click();
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("Review Learning");
  await page.getByRole("option", { name: "Review Learning" }).waitFor();
  // The menu's own words find it too (real-use round 19: they found only Ask your library, and Enter asked the AI).
  await page.keyboard.press("Meta+a");
  await page.keyboard.type("Review this skill");
  await page.getByRole("option", { name: "Review Learning" }).waitFor();
  await page.keyboard.press("Escape");
});

// F1632, F1739
journey("All sources: an unavailable document keeps its name, the rest open during refresh and a download can be retried", async (page) => {
  const { items } = await ore("ls", "--all") as { items: { id: string; title: string }[] };
  const { dir } = await ore("show", items.find((i) => i.title === TESTING)!.id) as { dir: string };
  const path = join(dir, "doc.md"), placeholder = join(dir, ".doc.md.icloud");
  renameSync(path, placeholder);
  try {
    await page.addInitScript('window.__ORE_HOLD = { "ls --all": Array(8).fill("manual") }');
    await page.reload();
    await until("fresh list still checking the folder", () => isHeld(page, "ls --all"));
    await openSource(page, AGENTS);
    if (!(await isHeld(page, "ls --all"))) throw new Error("the Reader waited for the whole library");
    await page.keyboard.press("Escape");
    await unhold(page, "ls --all");
    const row = page.locator(".list .row").filter({ hasText: TESTING }).first();
    await row.getByText("Unavailable", { exact: true }).waitFor({ timeout: 4000 });
    await row.click();
    const alert = page.locator(".reader [role=alert]");
    await alert.filter({ hasText: "in iCloud" }).waitFor();
    const extra = await alert.evaluate((el) =>
      el.getBoundingClientRect().bottom - el.querySelector(".empty-out")!.getBoundingClientRect().bottom);
    if (extra > 30) throw new Error(`The focused download alert includes ${Math.round(extra)}px of empty space below the controls`);
    renameSync(placeholder, path);
    await alert.getByRole("button", { name: "Try again" }).click();
    await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
    await page.keyboard.press("Escape");
    await row.waitFor();
    await row.getByText("Unavailable", { exact: true }).waitFor({ state: "detached" });
  } finally {
    if (existsSync(placeholder)) renameSync(placeholder, path);
    await unhold(page, "ls --all");
  }
});

journey("Trying now and Forge keep a readable plan beside a download warning and retry", async (page) => {
  const plan = "Practice my outline before recording";
  const { id } = await ore("try", "--skill=learning", "--plan", plan) as { id: string };
  await ore("try", id, "--pick");
  const { items } = await ore("ls", "--all") as { items: { title: string; dir: string }[] };
  const dir = items.find(i => i.title === TESTING)!.dir;
  const path = join(dir, "doc.md"), placeholder = join(dir, ".doc.md.icloud");
  renameSync(path, placeholder);
  try {
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    const warning = page.getByRole("alert").filter({ hasText: /techniques.*iCloud/ });
    await page.locator(".try-now .try-do").filter({ hasText: plan }).waitFor();
    await warning.waitFor({ timeout: 2000 });
    await page.locator(".forge-door").click();
    const row = page.locator(".forge .try-do").filter({ hasText: plan });
    await row.waitFor();
    renameSync(placeholder, path);
    await warning.getByRole("button", { name: "Try again" }).click();
    await warning.waitFor({ state: "detached" });
    await row.waitFor();
  } finally {
    if (existsSync(placeholder)) renameSync(placeholder, path);
    await ore("annotate", id, "--status=deleted");
  }
});

/** Pick two techniques in order. While the second downloads the first is the best available choice. */
async function withPickedPlan(run: (first: string, picked: string, path: string, placeholder: string) => Promise<void>) {
  const add = async (plan: string) => await ore("try", "--skill=learning", "--plan", plan) as { id: string; item: string };
  const a = await add("Sketch the outline");
  const b = await add("Read the draft aloud");
  const { dir } = await ore("show", b.item) as { dir: string };
  const path = join(dir, "doc.md"), placeholder = join(dir, ".doc.md.icloud");
  try {
    await ore("try", a.id, "--pick");
    await ore("try", b.id, "--pick");
    await run(a.id, b.id, path, placeholder);
  } finally {
    if (existsSync(placeholder)) renameSync(placeholder, path);
    await ore("annotate", a.id, "--status=deleted");
    await ore("annotate", b.id, "--status=deleted");
  }
}

// F1950
journey("Trying now keeps a reflection with its plan when another choice arrives", async (page) => {
  await withPickedPlan(async (first, picked, path, placeholder) => {
    renameSync(path, placeholder);
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    const warning = page.getByRole("alert").filter({ hasText: /techniques.*iCloud/ });
    const now = (id: string) => page.locator(`.try-now[data-try="${id}"]`);
    const field = page.getByLabel("How did it go?");
    const words = "One sketch made the structure clearer.";
    await now(first).getByRole("checkbox").click();
    await field.fill(words);
    renameSync(placeholder, path);
    await warning.getByRole("button", { name: "Try again" }).click();
    await now(picked).waitFor();
    if (await field.isVisible()) throw new Error("The reflection stayed open under a different plan");
    await now(picked).getByRole("checkbox").click();
    if (await field.inputValue()) throw new Error("The other plan inherited the reflection");
    await field.press("Escape");
    await page.getByRole("button", { name: "Waiting: Sketch the outline" }).click();
    await page.getByRole("button", { name: "Try this now" }).click();
    if (!(await field.isVisible())) await page.getByRole("button", { name: "I did it" }).click();
    if ((await field.inputValue()) !== words) throw new Error("The outline lost its reflection");
    await field.press("Enter");
    await page.locator(".try-use").filter({ hasText: words }).waitFor();
    const plans = await ore("tries", "--skill=learning") as { id: string; uses?: { reflection?: string }[] }[];
    if (plans.find(t => t.id === first)?.uses?.[0]?.reflection !== words || plans.find(t => t.id === picked)?.uses?.length)
      throw new Error("The reflection was saved against the wrong plan");
  });
});

// F1951, F2010, F2011
journey("Forge keeps an unsubmitted plan through a partial refresh", async (page) => {
  await withPickedPlan(async (first, picked, path, placeholder) => {
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    await page.locator(`.try-now[data-try="${picked}"] .try-line`).click();
    const field = page.locator(".plan-line").filter({ hasText: "I’ll" }).locator("textarea");
    const words = "Read the first paragraph to a friend";
    await field.fill(words);
    await field.evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(4, 4));
    renameSync(path, placeholder);
    await awayAndBack(page);
    const warning = page.getByRole("alert").filter({ hasText: /techniques.*iCloud/ });
    await warning.waitFor();
    if (!(await field.evaluate(el => document.activeElement === el))) throw new Error("The partial refresh dropped keyboard focus");
    renameSync(placeholder, path);
    await warning.getByRole("button", { name: "Try again" }).click();
    await warning.waitFor({ state: "detached" });
    if ((await field.inputValue()) !== words) throw new Error("The refresh discarded an unsubmitted plan");
    const plan = async (id: string) => (await ore("tries", "--skill=learning") as { id: string; note: string }[]).find(t => t.id === id)?.note;
    if ((await plan(picked)) !== "Read the draft aloud") throw new Error("The refresh submitted the draft");
    // Typing at the old insertion point must still reach this field.
    await page.keyboard.type(" back");
    const edited = "Read back the first paragraph to a friend";
    if ((await field.inputValue()) !== edited) throw new Error("Retry lost the plan’s caret");
    await page.keyboard.press("Enter");
    await until("the restored plan saves under its original ID", async () => (await plan(picked)) === edited);
    if ((await plan(first)) !== "Sketch the outline") throw new Error("The draft changed the wrong plan");
    // Finder has finished downloading the file, but the partial list still
    // omits this plan. Enter and the next keystroke can beat the refresh.
    await settled(page);
    renameSync(path, placeholder);
    await awayAndBack(page);
    await warning.waitFor();
    renameSync(placeholder, path);
    const read = "tries --skill=learning";
    await hold(page, read);
    try {
      await field.fill("Read the last paragraph");
      await field.press("Enter");
      await until("the refreshed list is waiting", () => isHeld(page, read));
      await field.fill("Read both paragraphs");
    } finally {
      await unhold(page, read);
    }
    await warning.waitFor({ state: "detached" });
    if ((await field.inputValue()) !== "Read both paragraphs") throw new Error("The returning plan erased the next draft");
    if ((await plan(picked)) !== "Read the last paragraph") throw new Error("The save while the plan was missing did not land");
    await field.press("Escape");
  });
});

// F2024
journey("Forge keeps another window’s edit when a plan returns during typing", async (page) => {
  await withPickedPlan(async (_, picked, path, placeholder) => {
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    await page.locator(`.try-now[data-try="${picked}"] .try-line`).click();
    const field = page.locator(".plan-line").filter({ hasText: "I’ll" }).locator("textarea");
    const draft = "Read both paragraphs";
    const remote = "Record a practice take";
    await field.fill(draft);
    renameSync(path, placeholder);
    await awayAndBack(page);
    const warning = page.getByRole("alert").filter({ hasText: /techniques.*iCloud/ });
    await warning.waitFor();
    renameSync(placeholder, path);
    await ore("try", picked, "--plan", remote);
    await field.press("Enter");
    await settled(page);
    const plans = await ore("tries", "--skill=learning") as { id: string; note: string }[];
    if (plans.find(t => t.id === picked)?.note !== remote) throw new Error("Saving a stale draft replaced the other window's plan");
    await page.getByRole("alert").filter({ hasText: "This plan changed" }).waitFor();
    if (await field.inputValue() !== draft) throw new Error("The refused save discarded the draft");
    await warning.getByRole("button", { name: "Try again" }).click();
    await until("the latest plan is available to edit", async () => await field.inputValue() === remote);
  });
});

// F1952
journey("Forge Undo restores a choice that was still downloading when another plan was picked", async (page) => {
  await withPickedPlan(async (first, picked, path, placeholder) => {
    const plan = "Try the outline on paper";
    const { id } = await ore("try", "--skill=learning", "--plan", plan) as { id: string };
    try {
      renameSync(path, placeholder);
      await page.getByRole("button", { name: /^Learning/ }).first().click();
      await page.locator(".forge-door").click();
      const warning = page.getByRole("alert").filter({ hasText: /techniques.*iCloud/ });
      await warning.waitFor();
      const current = page.locator('.forge-row[data-state="now"]');
      await current.filter({ hasText: "Sketch the outline" }).waitFor();
      const row = page.locator(".forge-row").filter({ hasText: plan });
      await row.hover();
      await row.getByRole("button", { name: "Try this now" }).click();
      await current.filter({ hasText: plan }).waitFor();
      await page.keyboard.press("Meta+z");
      await current.filter({ hasText: "Sketch the outline" }).waitFor();
      renameSync(placeholder, path);
      await warning.getByRole("button", { name: "Try again" }).click();
      await warning.waitFor({ state: "detached" });
      const plans = await ore("tries", "--skill=learning") as { id: string; active?: boolean; picked?: string }[];
      if (plans.find(t => t.active)?.id !== picked || plans.find(t => t.id === id)?.picked)
        throw new Error(`Undo left the ${plans.find(t => t.active)?.id === first ? "temporary" : "wrong"} plan picked`);
      await current.filter({ hasText: "Read the draft aloud" }).waitFor();
      await page.keyboard.press("Meta+Shift+z");
      await current.filter({ hasText: plan }).waitFor();
      await page.keyboard.press("Meta+z");
      await current.filter({ hasText: "Read the draft aloud" }).waitFor();
    } finally {
      await ore("annotate", id, "--status=deleted");
    }
  });
});

// F1958, F1963, F1965
journey("Questions stay readable on the skill and in Collected beside a download warning", async (page) => {
  const text = "When should I check recall?";
  const q = await ore("snippet", "--no-enrich", "--text", text, "--intent=question", "--skill=learning") as { id: string; annotation: { id: string } };
  const { dir } = await ore("show", q.id) as { dir: string };
  const path = join(dir, "doc.md"), placeholder = join(dir, ".doc.md.icloud");
  const warning = page.getByRole("alert").filter({ hasText: /questions.*iCloud/ });
  try {
    renameSync(path, placeholder);
    await page.getByRole("button", { name: /^Learning/ }).first().click();
    const side = page.locator(".skill-col.side");
    const local = side.locator(".question-quote").filter({ hasText: "Does this hold for kids?" });
    await local.waitFor();
    await warning.waitFor({ timeout: 2000 });
    renameSync(placeholder, path);
    await warning.getByRole("button", { name: "Try again" }).click();
    await side.locator(".question-quote").filter({ hasText: text }).waitFor();
    await warning.waitFor({ state: "detached" });

    renameSync(path, placeholder);
    await page.setViewportSize({ width: 1280, height: 600 });
    await openSource(page, TESTING);
    await page.getByRole("tab", { name: "Collected" }).click();
    const row = page.locator(".qp-row").filter({ hasText: "Does this hold for kids?" });
    await row.waitFor();
    await warning.waitFor({ timeout: 2000 });
    const gap = await warning.evaluate(el => el.getBoundingClientRect().top - el.closest(".qp")!.getBoundingClientRect().top);
    if (gap > 32) throw new Error(`${Math.ceil(gap)} px of empty space above the warning pushed down the readable questions`);
    renameSync(placeholder, path);
    await hold(page, "questions");
    try {
      await warning.getByRole("button", { name: "Try again" }).click();
      await page.getByRole("status").filter({ hasText: "Loading questions" }).waitFor({ timeout: 2000 });
      if (!await row.isVisible()) throw new Error("Retry hid the source's question");
    } finally {
      await unhold(page, "questions");
    }
    await warning.waitFor({ state: "detached" });
    await row.waitFor();
  } finally {
    if (existsSync(placeholder)) renameSync(placeholder, path);
    await ore("annotate", q.annotation.id, "--status=deleted");
  }
});

// Try again has already read the old list when a local edit lands.
for (const [skill, name] of [
  // F1988
  [true, "Questions: a delayed retry keeps the answered status on the skill"],
  // F1989
  [false, "Questions: a delayed retry keeps the saved answer in Collected"],
] as const) journey(name, async (page) => {
  const title = "Does this hold for kids?";
  const answer = "Yes, for younger readers too.";
  const warning = page.getByRole("alert").filter({ hasText: "Waiting for questions" });
  await page.evaluate(() => { Object.assign(window, {
    __ORE_EDIT: { questions: (q: object) => ({ ...q, warning: "Waiting for questions" }) },
  }); });
  if (skill) await page.getByRole("button", { name: /^Learning/ }).first().click();
  else {
    await openSource(page, TESTING);
    await page.getByRole("tab", { name: "Collected" }).click();
  }
  await warning.waitFor();
  await page.evaluate(() => { Object.assign(window, { __ORE_EDIT: {} }); });
  const row = page.locator(skill ? ".skill-col.side .question-quote" : ".qp-row").filter({ hasText: title });
  const piece = page.getByRole("button", { name: "Edit: " + answer });
  await duringReply(page, "questions", () => warning.getByRole("button", { name: "Try again" }).click(), async () => {
    if (skill) {
      await row.click({ button: "right" });
      const changed = answered(page, "annotate");
      await page.getByRole("menuitem", { name: "Mark answered" }).click();
      await changed;
      await row.waitFor({ state: "hidden" });
    } else {
      await row.click();
      const field = page.getByLabel("Your answer to " + title);
      await field.fill(answer);
      await field.press("Enter");
      await piece.waitFor();
    }
  });
  await settled(page);
  await warning.waitFor({ state: "detached" });
  await page.getByRole("status").filter({ hasText: "Loading questions" }).waitFor({ state: "hidden" });
  const stale = skill ? await row.isVisible() : !await piece.isVisible();
  if (skill && !stale) {
    const tabs = page.getByRole("tablist", { name: "Questions shown" });
    await tabs.getByRole("tab", { name: "Answered" }).click();
    await row.waitFor();
    await tabs.getByRole("tab", { name: "Questions" }).click();
  }
  if (!skill) await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await settled(page);
  if (stale) throw new Error("The reply replaced a saved edit with the older question");
  if (skill) await row.waitFor();
  else {
    await row.click();
    await page.getByLabel("Your answer to " + title).waitFor();
    await piece.waitFor({ state: "hidden" });
  }
});
