import { type Locator } from "playwright";
import { join } from "node:path";
import { AGENTS, BRIDGE, failNext, FIXTURES, foundOnScreen, hasCaret, highlightMenu, inLibrary, isHeld, journey, LIB, loaded, openSource, ore, pickWithKeys, release, searchPick, select, settled, startReview, TESTING, textFile, until, typeFact, toRead, skillTab } from "../harness";
import { MAC_WALK, stepBody } from "../../scripts/nightly-walk";
import { skillReady, visibility } from "../../scripts/bench-ux";

journey("a sheet opened in the same moment as All sources keeps the keys: the list behind never takes them (F64)", async (page) => {
  // F64: the list takes the keys a frame after All sources is chosen. ⌘R inside that frame opened What to review, then
  // the list behind it took focus back, so ↵ never started the review (CI's release check met it now and then).
  // Settings stands for any sheet here: it opens whatever is due.
  await page.getByRole("button", { name: /^Home/ }).first().click();
  const all = page.getByRole("button", { name: /^All sources/ });
  await all.waitFor();
  await all.evaluate((b: HTMLElement) => {
    b.click();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ",", code: "Comma", metaKey: true, bubbles: true, cancelable: true }));
  });
  await page.locator(".settings-sheet").waitFor();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  if (!(await page.evaluate(() => !!document.activeElement?.closest(".settings-sheet")))) throw new Error("the list behind Settings took the keys");
  await page.keyboard.press("Escape");
  await page.locator(".settings-sheet").waitFor({ state: "detached" });
});

journey("Tab shows a focus ring on a control whose hover is a fill (Home's gear)", async (page) => {
  await page.keyboard.press("Tab");
  const gear = page.locator(".home-gear").first();
  await gear.focus();
  const ring = await gear.evaluate((b) => b.matches(":focus-visible") && getComputedStyle(b).outlineStyle);
  if (ring !== "solid") throw new Error(`the focused gear shows outline ${ring}`);
});

journey("the window takes the open skill's colour, and its source's; Home gives it back (D460)", async (page) => {
  const side = () => page.locator("nav.sidebar").evaluate((n) => getComputedStyle(n).backgroundColor);
  await page.getByRole("button", { name: /^Home/ }).first().click();
  await until("Home's window has no colour", async () => !(await page.evaluate(() => document.documentElement.dataset.frame)));
  const plain = await side();
  const seen = new Set([plain]);
  for (const name of ["Learning", "Teaching"]) {
    await page.locator(".sidebar .side-item", { hasText: name }).first().click();
    await until(`the window takes ${name}'s colour`, async () => !seen.has(await side()));
    seen.add(await side());
  }
  await page.getByRole("button", { name: /^All sources/ }).click();
  await until("All sources gives the colour back", async () => (await side()) === plain);
  await openSource(page, "Lecture 4");
  await until("a source open from there takes its skill's colour", async () => (await side()) !== plain);
  // A post or a source with no skill open: the place it came from still shows (the quieter row rule once took its fill).
  await page.getByRole("button", { name: /^Home/ }).first().click();
  const [on, off] = await page.locator("nav.sidebar").evaluate((n) => {
    n.classList.add("within");
    const fill = (s: string) => getComputedStyle(n.querySelector(s)!).backgroundColor;
    const both = [fill(".side-tile.on"), fill(".side-tile:not(.on)")];
    n.classList.remove("within");
    return both;
  });
  if (on === off) throw new Error(`with a source open, its place's tile looks like the others: ${on}`);
});

journey("the first source with no skill adds a row, and never moves the tiles from under the pointer (D460)", async (page) => {
  const at = () => page.getByRole("button", { name: /^All sources/ }).boundingBox();
  const noSkill = page.locator(".sidebar").getByRole("button", { name: "No skill", exact: true });
  await until("All sources has its place", async () => !!(await at()));
  if (await noSkill.count()) throw new Error("the library already has a source with no skill, so this proves nothing");
  const before = await at();
  const made = (await ore("add", join(FIXTURES, "textbook.pdf"), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await noSkill.waitFor();
    if (JSON.stringify(await at()) !== JSON.stringify(before)) throw new Error(`All sources moved from ${JSON.stringify(before)} to ${JSON.stringify(await at())}`);
  } finally {
    await ore("archive", made.id);
  }
});

journey("⌘K groups commands by task before typing and ↵ on Home starts review, never flips a display setting", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-item]").first().waitFor();
  const tasks = await page.locator("[cmdk-group]").evaluateAll((groups) =>
    groups.map((g) => [g.querySelector("[cmdk-group-heading]")?.textContent, ...[...g.querySelectorAll("[cmdk-item]")].map((r) => r.firstChild?.textContent)]),
  );
  for (const [heading, ...commands] of [
    ["Practice", "Start review", "Tutor chat…"],
    ["Capture", "Add source", "Open file", "Add page from browser tab"],
    ["Go to", "All sources", "Feed", "To read", "Done"],
    ["Preferences", "Ambience…", "Settings"],
  ]) {
    const rows = tasks.find(([name]) => name === heading);
    if (!rows || commands.some((c) => !rows.includes(c))) throw new Error(`Expected ${heading} to include ${commands}. Got ${JSON.stringify(tasks)}`);
  }
  await page.keyboard.press("Enter");
  // The picker, or straight into review when he picked "everything" before.
  await page.getByRole("dialog", { name: "What to review" }).or(page.locator(".review")).first().waitFor();
});

journey("⌘K → All sources from Home puts focus on the list, so ↓ and ↵ work at once (as Feed and a skill page do)", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("All sources");
  await page.locator("[cmdk-item]").filter({ hasText: /^All sources/ }).first().waitFor();
  await page.keyboard.press("Enter");
  await page.locator("main [role=grid]").waitFor();
  await until("the list has focus", () => page.evaluate(() => !!document.activeElement?.closest("main .list")));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").waitFor();
});

// ChatGPT's menus (Tyler 2026-11-12): each item has its icon at the left, and its groups are split by thin lines.
journey("menus: every item of a source's right-click and ⋯ menu has an icon, its groups split by lines", async (page) => {
  const check = async (what: string) => {
    const menu = page.getByRole("menu").first();
    await menu.waitFor();
    const items = menu.locator(":scope > [role=menuitem], :scope > [role=menuitemcheckbox]");
    const n = await items.count();
    const drawn = await menu.locator(":scope > [role=menuitem] > .menu-icon > svg, :scope > [role=menuitemcheckbox] > .menu-icon > svg").count();
    if (!n || drawn !== n) throw new Error(`${what}: ${drawn} of ${n} items have an icon`);
    if ((await menu.locator(":scope > [role=separator]").count()) < 2) throw new Error(`${what}: its items are not grouped`);
    await page.keyboard.press("Escape");
  };
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").filter({ hasText: TESTING }).first().click({ button: "right" });
  await check("a row's right-click");
  await openSource(page, TESTING);
  await page.getByRole("button", { name: "Source actions" }).first().click();
  await check("the reader's ⋯");
  // A submenu of things with their own mark draws them: a highlight's Type shows each type's mark.
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.locator(".cp-line[data-menu-row]").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Type" }).hover();
  await page.keyboard.press("ArrowRight");
  const sub = page.locator(".menu-sub");
  await sub.waitFor();
  const types = await sub.locator("[role=menuitemcheckbox]").count();
  const marked = await sub.locator("[role=menuitemcheckbox] > .menu-mark").count();
  if (!types || marked !== types) throw new Error(`a highlight's Type submenu: ${marked} of ${types} types have their mark`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

journey("menus: a letter typed to pick a right-click menu item never types into the note selected behind it (WebKit)", async (page) => {
  // Codex UX sweep 15: Review was guarded (sweep 14), but a right-click menu was not: E, to reach Edit skill…, replaced
  // the selected skill note with "e" and saved it. Typing goes only where the focus is, app-wide.
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const pm = page.locator(".skill-note .ProseMirror");
  await pm.waitFor();
  await pm.click();
  const line = `Kept through a menu (${Date.now() % 100000})`;
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.type(line);
  await until("the line is in the note", async () => ((await pm.textContent()) ?? "").includes(line));
  await page.keyboard.press("Meta+a");
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click({ button: "right" });
  await page.locator(".menu-list").first().waitFor();
  await page.keyboard.press("e");
  await page.keyboard.press("x");
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  const now = (await pm.textContent()) ?? "";
  if (!now.includes(line)) throw new Error(`the note behind the menu changed: ${JSON.stringify(now.slice(0, 80))}`);
}, "webkit");

journey("⋯ menus by keyboard: Edit author… and New skill open their field with the caret in it", async (page) => {
  await openSource(page, AGENTS);
  await page.getByRole("button", { name: "Source actions" }).click();
  await pickWithKeys(page, "Edit author…");
  await until("the author field has the caret", () => hasCaret(page, ".author-edit"));
  await page.waitForTimeout(300);
  if (!(await hasCaret(page, ".author-edit"))) throw new Error("the author field lost the caret");
  await page.keyboard.press("Escape");
  await page.locator(".side-head", { hasText: "Craft" }).hover();
  await page.getByRole("button", { name: "Actions for Craft" }).click();
  await pickWithKeys(page, "New skill");
  const name = '[aria-label="New skill name"]';
  await until("the new skill field has the caret", () => hasCaret(page, name));
  await page.waitForTimeout(300);
  if (!(await hasCaret(page, name))) throw new Error("the new skill field lost the caret");
  await page.keyboard.press("Escape");
});

// Tyler, 2026-11-20: ⌘K's New skill… filed the skill under the collection of the page he was on.
journey("⌘K: New skill… opens the sidebar's name field at the top, in no collection, with the caret in it", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("New skill");
  await page.keyboard.press("Enter");
  const name = '[aria-label="New skill name"]';
  await until("the new skill field has the caret", () => hasCaret(page, name));
  const first = page.locator(".sidebar .side-section").first();
  // Until the skills load the sidebar has one group, "Skills": WebKit reaches here before they have.
  await until("the skills in no collection are at the top", async () => (await first.getAttribute("aria-label")) === "Other");
  await first.locator(name).waitFor();
  if (await page.getByRole("dialog", { name: "Command palette" }).count()) throw new Error("the palette stayed open");
  await page.keyboard.press("Escape");
});

journey("⌘K: New collection… clicked with the pointer puts the caret in its name field (Codex UX sweep)", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("New collection");
  await page.getByRole("option", { name: "New collection…" }).click();
  await until("the name field has the caret", () => page.getByRole("dialog", { name: "Command palette" }).locator("input").evaluate((e) => e === document.activeElement).catch(() => false));
  await page.keyboard.type("Research A");
  const v = await page.getByRole("dialog", { name: "Command palette" }).locator("input").inputValue();
  if (v !== "Research A") throw new Error(`typed into nothing: the field holds "${v}"`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

// F334: at 150% in an 800×600 window (533×400 CSS px) ⌘K ran below the window: its last
// rows and its footer couldn't be reached, and End picked a row out of sight.
journey("a small window: ⌘K, the Add box and the shortcuts sheet fit in it, and End shows the palette's last row", async (page) => {
  // The skills are in before the palette opens: opened a moment after a reload it listed commands only, End took
  // the last of those, and the skills then arrived below it (F456).
  await page.locator(".sidebar div.side-item").first().waitFor({ state: "attached" });
  await page.setViewportSize({ width: 533, height: 400 });
  const inWindow = async (what: string, l: Locator) => {
    const b = (await l.boundingBox())!;
    if (b.y < 0 || b.y + b.height > 400 + 0.5) throw new Error(`${what} runs from y=${Math.round(b.y)} to ${Math.round(b.y + b.height)} in a 400px window`);
  };
  try {
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await page.keyboard.press("Meta+k");
    await palette.waitFor();
    await inWindow("the palette", palette.locator(".panel"));
    await inWindow("the palette's footer", palette.locator(".panel-foot"));
    await page.keyboard.press("End");
    const last = palette.locator("[cmdk-item]").last();
    await until("End selects the last row", async () => (await last.getAttribute("aria-selected")) === "true");
    await until("the last row is in the window", async () => inWindow("the palette's last row", last).then(() => true, () => false));
    // …at the list's end, so it isn't faded as if more waited below it.
    await until("the list is at its end", async () => (await palette.locator("[cmdk-list]").getAttribute("data-more")) === null);
    await page.keyboard.press("Escape");
    await palette.waitFor({ state: "detached" });
    await page.keyboard.press("Meta+Slash");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await sheet.waitFor();
    await inWindow("the shortcuts sheet", sheet);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "+ Add" }).click();
    const add = page.getByRole("dialog", { name: "Add a source", exact: true });
    await add.getByLabel("Link, file path or text").fill(Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`).join("\n"));
    await inWindow("the Add box", add);
    await inWindow("the Add box's footer", add.locator(".panel-foot"));
    await page.keyboard.press("Escape");
    await add.waitFor({ state: "detached" });
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

// F558: typing in ⌘K left its list scrolled down, so the top results (⌘1, ⌘2) were out of
// sight above it: for one paint cmdk still held the row picked before the keystroke and scrolled it into view.
journey("⌘K: typing keeps the list at its top, with the first result selected and in sight (F558)", async (page) => {
  await page.locator(".sidebar div.side-item").first().waitFor({ state: "attached" });
  // A short window, so the rows run past the list's foot and a wrong scroll shows.
  await page.setViewportSize({ width: 800, height: 400 });
  try {
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await page.keyboard.press("Meta+k");
    await palette.waitFor();
    const list = palette.locator("[cmdk-list]");
    for (const key of ["a", "i"]) {
      await page.keyboard.type(key);
      await page.waitForTimeout(400); // past the text search's wait, so its rows have come in too
      const at = await list.evaluate((l) => ({ top: l.scrollTop, first: l.querySelector("[cmdk-item]")?.getAttribute("aria-selected") }));
      if (at.first !== "true") throw new Error(`after typing "${key}" the first row is not selected`);
      if (at.top > 0) throw new Error(`after typing "${key}" the list is scrolled ${at.top}px down, hiding its top rows`);
    }
    await page.keyboard.press("Escape"); // clears what he typed
    await page.keyboard.press("Escape");
    await palette.waitFor({ state: "detached" });
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

journey("⌘K is the same whatever row is selected: it follows what is open, never the selection (D178)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const named = () => page.locator("[cmdk-item]").filter({ hasText: /^(Archive|Rename|Pin to top|Copy|File|Remove|Move) (“|\d+ sources)/ }).count();
  const look = async (query: string) => {
    await page.keyboard.press("Meta+k");
    await page.locator("[cmdk-input]").fill(query);
    await page.waitForTimeout(250);
    const n = await named();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    return n;
  };
  await page.locator(".list").focus();
  await page.keyboard.press("ArrowDown");
  if (await look("archive")) throw new Error("⌘K offers actions named for the row the arrow keys selected");
  const rows = page.locator(".row");
  await rows.nth(0).click({ modifiers: ["Meta"] });
  await rows.nth(1).click({ modifiers: ["Meta"] });
  if (await look("archive")) throw new Error("⌘K offers actions for the selected sources");
  await page.keyboard.press("Escape");
  // An open source still brings its own actions.
  await openSource(page, AGENTS);
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("archive source");
  await page.locator("[cmdk-item]", { hasText: "Archive source" }).first().waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

journey("⌘K on an archived source offers Restore source, found by its name, and it restores it (real-use round 12)", async (page) => {
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  const archived = async () => ((await ore("ls", "--archived")) as { id: string }[]).some((i) => i.id === id);
  await openSource(page, AGENTS);
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("archive source");
  await page.locator("[cmdk-item]", { hasText: "Archive source" }).first().waitFor();
  await page.keyboard.press("Enter");
  await until("the source is archived", archived, 6000);
  try {
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.getByRole("tab", { name: "Archived" }).click();
    await page.locator(".row").filter({ hasText: AGENTS }).first().click();
    await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
    await page.keyboard.press("Meta+k");
    await page.locator("[cmdk-input]").fill("restore");
    await page.locator("[cmdk-item]", { hasText: "Restore source" }).first().waitFor({ timeout: 4000 });
    if (await page.locator("[cmdk-item]", { hasText: "Archive source" }).count()) throw new Error("an archived source is still offered Archive source");
    await page.keyboard.press("Enter");
    await until("Restore source restored it", async () => !(await archived()), 6000);
  } finally {
    if (await archived()) await ore("restore", id).catch(() => {});
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
});

journey("⌘K: Esc clears what was typed first, then closes", async (page) => {
  await page.keyboard.press("Meta+k");
  const input = page.locator("[cmdk-input]");
  await input.fill("review");
  // The footer says what the next Esc does (Codex UX sweep 13: it said Close while a query was there to clear).
  const esc = page.locator("[cmdk-root] .panel-foot span:has(> kbd:text-is('Esc'))");
  await until("the footer says Esc clears", async () => (await esc.innerText()).trim() === "Esc Clear");
  await page.keyboard.press("Escape");
  await until("the query is cleared and ⌘K stays open", async () => (await input.count()) === 1 && (await input.inputValue()) === "");
  await until("the footer says Esc closes", async () => (await esc.innerText()).trim() === "Esc Close");
  await page.keyboard.press("Escape");
  await until("a second Esc closes it", async () => (await input.count()) === 0);
});

journey("⌘K: words that start with a dash are searched for, never read as flags (F1348)", async (page) => {
  // What he typed went to `ore search` as a bare argument: "--illusion…" failed with "unknown option", and "--"
  // alone made --json the query, so the palette showed a SyntaxError. It goes as --query=<words> now.
  const input = page.locator("[cmdk-input]");
  const palette = page.locator("[cmdk-root]");
  for (const q of ["--illusion of competence", "-illusion of competence", "--"]) {
    // A fresh ⌘K for each, so the rows it waits for are this query's own.
    await page.keyboard.press("Meta+k");
    await input.fill(q);
    // The search waits 120 ms after the last key before it asks.
    await page.waitForTimeout(300);
    await settled(page);
    if (await palette.getByText(/Couldn’t search/).count()) throw new Error(`“${q}” failed: ${await palette.getByText(/Couldn’t search/).innerText()}`);
    if (q !== "--") await palette.getByText("In the text").waitFor();
    await input.fill("");
    await page.keyboard.press("Escape");
    await until("⌘K closes", async () => (await input.count()) === 0);
  }
});

journey("⌘K: a source's other matches unfold from its count, and the caret stays in the field for the next word (F1294)", async (page) => {
  await page.keyboard.press("Meta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const input = palette.locator("[cmdk-input]");
  await input.fill("practice");
  const count = palette.getByRole("button", { name: /matches, show all$/ }).first();
  await count.waitFor();
  await count.click();
  await until("its other matches show under it", async () => (await palette.locator(".palette-hit.under").count()) > 0);
  await page.keyboard.type("x");
  if ((await input.inputValue()) !== "practicex") throw new Error("the click on the count took the caret out of the field");
});

journey("⌘K: a match in the text opens the source at that place, the find bar on the words", async (page) => {
  await searchPick(page, "confidence matters", TESTING);
  await foundOnScreen(page, "confidence matters", ".doc");
  await page.keyboard.press("Escape");
});

journey("⌘K: a match in a highlight's note opens that highlight; one in the source note opens the note on it", async (page) => {
  await searchPick(page, "hold for kids", `${TESTING} · question`);
  const note = page.getByRole("dialog", { name: "Highlight" }).getByRole("textbox", { name: "Question", exact: true });
  await until("the highlight's popup is open on its question", async () => (await note.isVisible()) && (await note.inputValue()) === "Does this hold for kids?");
  await page.keyboard.press("Escape");
  await searchPick(page, "just a measurement", `${TESTING} · source note`);
  await foundOnScreen(page, "just a measurement", ".mynotes-text");
  await page.keyboard.press("Escape");
});

journey("⌘K: under a long title each match still says what it is (month rehearsal, science M35)", async (page) => {
  const long = "The role of the practice order: a systematic review about contextual interference in children and adolescents";
  const { id } = (await ore("add", await textFile("long-title.md", `# ${long}\n\nA page about the order of practice.\n`), "--no-enrich")) as { id: string };
  await ore("notes", id, "--set", "Bring up the pendulum swimmers on Friday.");
  try {
    await page.keyboard.press("Meta+k");
    await page.locator("[cmdk-input]").fill("pendulum swimmers");
    const what = page.locator("[cmdk-item] .title", { hasText: long }).locator(".what", { hasText: "source note" });
    const past = await what.evaluate((w) => w.getBoundingClientRect().right - w.parentElement!.getBoundingClientRect().right);
    if (past >= 1) throw new Error(`“source note” runs ${past} px past the row`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", id);
  }
});

journey("⌘K: a match in a skill note opens the skill's note scrolled to the words", async (page) => {
  await searchPick(page, "first coffee", "Habits · skill note");
  await page.locator(".skill-page").waitFor();
  await foundOnScreen(page, "first coffee", ".skill-note");
  if (!(await page.locator(".desk-note").evaluate((el) => el.scrollTop > 0))) throw new Error("the note didn't scroll to its end");
  // The find bar stays in view as the page scrolls to the match: in the page's scroll it went off the top, and WebKit,
  // giving its field the keys, scrolled the page back up to it, away from the match (F2212).
  const bar = (await page.locator(".find-bar").boundingBox())!;
  if (bar.y < 0) throw new Error(`the find bar scrolled off the top with the page (y ${Math.round(bar.y)})`);
  await page.locator(".find-bar input").waitFor();
  await page.keyboard.press("Escape");
  await until("Esc gives focus back to the note it searched", () => page.evaluate(() => !!document.activeElement?.closest(".skill-note")));
});

journey("focus comes back to what opened it: the tutor's ✦ after Esc, and a Continue reading row after Esc from its source", async (page) => {
  const on = (sel: string) => page.evaluate((sel) => !!document.activeElement?.matches(sel), sel);
  await page.locator(".tutor-bubble").focus();
  await page.keyboard.press("Enter");
  await page.locator(".tutor textarea, .tutor [contenteditable=true]").first().waitFor();
  await page.keyboard.press("Escape");
  await until("focus is back on the ✦", () => on(".tutor-bubble"));
  const row = page.locator(".home-read").first();
  await row.locator(".home-open").focus();
  const title = (await row.innerText()).split("\n")[0]!;
  await page.keyboard.press("Enter");
  await page.locator(".doc").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".home-read").first().waitFor();
  await until(`focus is back on “${title}”`, async () => (await on(".home-read .home-open")) && (await page.evaluate(() => (document.activeElement as HTMLElement).innerText.split("\n")[0])) === title);
  // Opened from Home but left another way (All sources, another source, ⌘0): no old row takes focus later.
  await page.keyboard.press("Enter");
  await page.locator(".doc").waitFor();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").filter({ hasText: AGENTS }).first().click();
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+Digit0");
  await page.locator(".home-read").first().waitFor();
  await page.waitForTimeout(200);
  if (await on(".home-read")) throw new Error("a row opened long ago took focus on ⌘0");
});

journey("in-place editors give focus back on Esc: the author, a skill's goal, a new question; the notes have names", async (page) => {
  const on = (name: string) => page.evaluate((name) => document.activeElement?.getAttribute("aria-label") === name || (document.activeElement as HTMLElement | null)?.innerText.trim() === name, name);
  await openSource(page, AGENTS);
  const by = page.locator("button.by");
  const author = (await by.innerText()).trim();
  await by.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Author" }).waitFor();
  await page.keyboard.press("Escape");
  await until("focus is back on the author", () => on(author));
  await page.getByRole("textbox", { name: "Source note" }).waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  await page.locator(".sidebar .side-item:not(.side-main)").first().click();
  const goal = page.locator(".skill-goal[role=button]");
  await goal.focus();
  const was = (await goal.innerText()).trim();
  await page.keyboard.press("Enter");
  await page.locator("textarea.skill-goal").waitFor();
  await page.keyboard.press("Escape");
  await until("focus is back on the goal", () => on(was));
  await page.getByRole("textbox", { name: "Skill note" }).waitFor({ state: "attached" });
  await skillTab(page, "Questions");
  const add = page.getByRole("button", { name: "Ask a question" }).first();
  await add.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "New question" }).waitFor();
  await page.keyboard.press("Escape");
  await until("focus is back on Ask a question", () => on("Ask a question"));
});

journey("ore down at launch: Home's Try again brings back the skills and the sources too", async (page) => {
  const skillRows = page.locator(".side-item:not(.side-main)");
  await skillRows.first().waitFor();
  const skills = await skillRows.count();
  await page.addInitScript(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { ls: "The `ore` command isn’t installed.", skills: "The `ore` command isn’t installed.", today: "The `ore` command isn’t installed." }));
  await page.reload();
  const retry = page.locator(".home-today").getByRole("button", { name: "Try again" });
  await retry.waitFor();
  // Still down: each Try again says so again in the same toast, not one more each press.
  for (let n = 0; n < 3; n++) await retry.click();
  await page.waitForTimeout(300);
  const said = await page.locator(".toast").filter({ hasText: "isn’t installed" }).count();
  if (said > 1) throw new Error(`${said} toasts say the same failure`);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  // A slow answer: the press shows at once that it is trying (real-use round 5: five seconds of the old error).
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW: Record<string, number> }).__ORE_SLOW = { today: 1500 }));
  await retry.click();
  await page.locator(".home-today").getByRole("button", { name: "Trying again…" }).waitFor({ timeout: 1000 });
  await page.evaluate(() => delete (window as unknown as { __ORE_SLOW?: unknown }).__ORE_SLOW);
  await page.locator(".home-goal").waitFor();
  await until("the sidebar lists the skills again", async () => (await skillRows.count()) === skills);
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").filter({ hasText: TESTING }).first().waitFor();
});

journey("undo that fails: the toast says why, and ⌘Z tries the same step again", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row").filter({ hasText: AGENTS }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: /Archive/ }).click();
  await until("the row leaves the list", async () => !(await row.isVisible()));
  const fail = (why: string | null) => page.evaluate((why) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = why ? { archive: why } : {}), why);
  await fail("The library is read-only.");
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await page.locator(".toast").filter({ hasText: "Couldn’t undo “Archived" }).filter({ hasText: "The library is read-only." }).waitFor();
  await until("the row stays archived", async () => !(await row.isVisible()));
  await fail(null);
  await page.locator(".list").click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press("Meta+z");
  await row.waitFor();
  await inLibrary(page, [AGENTS]);
});

// Last: its question highlight would change the lists the question journeys read.
journey("settle: closing a typed highlight lifts the popup away, pops its mark and glows once, then leaves nothing behind", async (page) => {
  await openSource(page, TESTING);
  const popup = page.getByRole("dialog", { name: "Highlight" });
  const left = () => page.evaluate(() => document.querySelectorAll(".popup.leaving, .settle-glow, .mark-icon.settle").length);
  await select(page, "Multiple-choice works too");
  await popup.waitFor();
  await popup.locator(".intent.question").click();
  await page.locator(".mark-icon.question").first().waitFor();
  // Seen in the page as it happens: the popup's ghost goes after 200 ms and the mark's pop after 360, so a look from
  // here after the key came too late on a busy runner (F980).
  type Seen = { __settle: { ghost: boolean; glow: number; pops: number } };
  await page.evaluate(() => {
    const seen: Seen["__settle"] = ((window as unknown as Seen).__settle = { ghost: false, glow: 0, pops: 0 });
    new MutationObserver(() => {
      seen.ghost ||= !!document.querySelector('.popup.leaving[aria-hidden="true"]');
      seen.glow = Math.max(seen.glow, document.querySelectorAll(".settle-glow.question i").length);
      seen.pops = Math.max(seen.pops, document.querySelectorAll(".mark-icon.settle").length);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
  await page.keyboard.press("Escape");
  const at = await page.evaluate(() => ({ gone: !document.querySelector('[role="dialog"][aria-label="Highlight"]'), ...(window as unknown as Seen).__settle }));
  if (!at.gone || !at.ghost || !at.glow) throw new Error(`no settle: ${JSON.stringify(at)}`);
  await until("the mark pops", async () => (await page.evaluate(() => (window as unknown as Seen).__settle.pops)) === 1, 1000);
  await until("nothing is left on the page", async () => (await left()) === 0, 2000);
  // Reduced motion: the popup just goes.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".mark-icon.question").first().click();
  await popup.waitFor();
  await page.keyboard.press("Escape");
  if (await left()) throw new Error("settle ran under reduced motion");
  await page.emulateMedia({ reducedMotion: null });
  await highlightMenu(page, "Multiple-choice works too", "Remove highlight");
  await page.waitForTimeout(500); // the write lands before the next journey reads the library
});

journey("A source opened with the pointer carries its title from the row to the page and home again; the keyboard and Reduce Motion open it still (D467)", async (page) => {
  // Every move a title makes, by the element it is on.
  await page.evaluate(() => {
    const w = window as unknown as { __carried: string[] }, animate = Element.prototype.animate;
    w.__carried = [];
    Element.prototype.animate = function (...a) {
      // The page's head stands before its text is read, and the title may be home there when the text comes slowly.
      if (this.matches(".doc-opening h1, .doc-head h1, .row .title")) w.__carried.push(this.matches("h1") ? "page" : "row");
      return animate.apply(this, a);
    };
  });
  const moves = () => page.evaluate(() => (window as unknown as { __carried: string[] }).__carried.splice(0));
  const title = page.locator(".row .title").filter({ hasText: TESTING });
  const head = page.locator(".doc-head h1");
  const home = async () => (await page.getByRole("button", { name: /^Back/ }).first().click(), title.waitFor());
  await page.getByRole("button", { name: /^All sources/ }).click();
  await title.click();
  await head.waitFor();
  if ((await moves())[0] !== "page") throw new Error("the title didn't travel to the page");
  await until("the title rests at the head", () => head.evaluate((el) => !el.getAnimations().length));
  await home();
  await until("the title travels home to its row", async () => (await moves()).includes("row"));
  await page.waitForTimeout(500); // the list draws its rows again as it settles, and each new one goes on from where the title was
  await moves();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await title.click();
  await head.waitFor();
  await home();
  await page.emulateMedia({ reducedMotion: null });
  await page.keyboard.press("Meta+BracketRight"); // Forward, to the page he just left
  await head.waitFor();
  const still = await moves();
  if (still.length) throw new Error(`the title moved where it should be still: ${still}`);
});

// F136
journey("⌘K opens without the ambience channels; typing one's name finds it (D254)", async (page) => {
  await page.keyboard.press("Meta+KeyK");
  const rows = page.locator("[cmdk-item]");
  await rows.filter({ hasText: "Ambience…" }).waitFor();
  const plays = await rows.filter({ hasText: /^Play / }).allInnerTexts();
  if (plays.length) throw new Error(`⌘K opened on ${plays.join(", ")}`);
  await page.keyboard.type("rain");
  await rows.filter({ hasText: "Play Rain" }).waitFor();
  await page.keyboard.press("Escape"); // clears what he typed
  await page.keyboard.press("Escape");
  await rows.first().waitFor({ state: "detached" });
});

journey("a popover closes on any click outside it, even after a press inside it or on a control that stops the event", async (page) => {
  await page.waitForLoadState("networkidle"); // the source the last journey left open has reopened
  await page.getByRole("button", { name: /^All sources/ }).click();
  // As in WebKit: a click moves no focus, so the popover's close-on-focus-loss can't hide a missed click.
  await page.addScriptTag({ content: `document.addEventListener("mousedown", (e) => e.preventDefault(), true)` });
  // The picker opens on the last row, below the first, so the first row's controls stay uncovered.
  const skills = page.locator(".row").getByRole("button", { name: /^Skills for / });
  const picker = page.locator(".skill-picker");
  const open = async () => {
    await skills.last().click();
    await picker.waitFor();
  };
  const closed = async (where: string) => {
    await picker.waitFor({ state: "detached", timeout: 1500 }).catch(() => {
      throw new Error(`the skill picker stayed open after a click ${where}`);
    });
  };
  // A press inside first: it must not eat the next click outside.
  await open();
  await picker.getByPlaceholder("Find or create a skill…").click();
  await page.mouse.click(1100, 790);
  await closed("on empty space, after a press inside it");
  // A control that keeps its press from dragging the row.
  await open();
  await skills.first().click();
  await until("one skill picker open", async () => (await page.locator(".skill-picker[data-state=open]").count()) === 1);
  await page.keyboard.press("Escape");
  await closed("on another row's skills (it opens that row's)");
  await open();
  const row = page.locator(".row").first();
  await row.hover();
  await row.getByRole("button", { name: /^Actions for / }).click();
  await closed("on another row's ⋯ menu");
  await page.keyboard.press("Escape");
  // A control that stops its click.
  await open();
  await page.locator(".side-head-tools").getByRole("button", { name: /^Actions for / }).first().click({ force: true });
  await closed("on a sidebar ⋯ (it stops its click)");
  await page.keyboard.press("Escape");
});

journey("⌘K: the skill named what he typed is the top row, above a source that starts with it; accents and emoji find titles", async (page) => {
  const add = (text: string) =>
    fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: text }) }).then((r) => r.json()) as Promise<{ id: string }>;
  const made = [await add("# Teaching kids to read\n\nPhonics first, then whole words."), await add("# Résumé café 🔥\n\nA title with accents and an emoji.")];
  try {
    await page.reload();
    // The skills themselves, not Home's row above them: ⌘K can only rank the skill once they have loaded (F967).
    await page.locator(".side-item[data-drop-skill]:not([data-drop-skill=''])").first().waitFor();
    const top = async (query: string) => {
      await page.keyboard.press("Meta+k");
      await page.locator("[cmdk-input]").fill(query);
      await page.waitForTimeout(400);
      const row = (await page.locator("[cmdk-item][data-selected=true]").innerText()).trim();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      return row;
    };
    if ((await top("teaching")) !== "Teaching") throw new Error(`“teaching” selects “${await top("teaching")}”, not the skill`);
    for (const q of ["cafe", "resume", "🔥"]) if (!(await top(q)).includes("Résumé café 🔥")) throw new Error(`“${q}” selects “${await top(q)}”`);
  } finally {
    for (const m of made) await ore("archive", m.id);
  }
});

// Tyler, 2026-12-04: "ai" listed Tutor chat (its keyword), Settings and Play Rain ("ai" inside "Rain") above the skill AI.
journey("⌘K: “ai” lists the skill AI first, then a source that starts with it, then actions found by keyword; never Play Rain", async (page) => {
  // The seeded library has the skill AI; a new one is made only if it is gone.
  const had = ((await ore("skills")) as { id: string; name: string }[]).find((k) => k.name === "AI");
  const skill = had ?? ((await ore("skills", "add", "AI")) as { id: string });
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: "# AI Snake Oil\n\nWhat it can do." }) }).then((r) => r.json())) as { id: string };
  try {
    await page.reload();
    await page.locator(".side-item[data-drop-skill]:not([data-drop-skill=''])").first().waitFor();
    await page.keyboard.press("Meta+k");
    await page.locator("[cmdk-input]").fill("ai");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.locator("[cmdk-item]").filter({ hasText: "AI Snake Oil" }).first().waitFor();
    await page.waitForTimeout(400); // the text search answers too
    const rows = (await palette.locator("[cmdk-item]").allInnerTexts()).map((t) => t.split("\n")[0]!.trim());
    const at = (t: string) => rows.findIndex((r) => r.startsWith(t));
    if (rows[0] !== "AI") throw new Error(`“ai” lists ${rows.slice(0, 4).join(", ")} first, not the skill AI`);
    if (!(at("AI Snake Oil") < at("Tutor chat"))) throw new Error(`Tutor chat (a keyword) is above AI Snake Oil: ${rows.join(", ")}`);
    if (at("Play Rain") >= 0) throw new Error("“ai” found Play Rain by the letters inside “Rain”");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id);
    if (!had) await ore("skills", "rm", skill.id);
  }
});

journey("toast: a long title is clipped to two lines, not a wall of text over the list", async (page) => {
  const title = `The surprisingly long history ${"of a very long title that keeps going ".repeat(12).trim()}`;
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: `# ${title}\n\nA body.` }) }).then((r) => r.json())) as { id: string };
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    const row = page.locator(".list .row").filter({ hasText: "The surprisingly long history" }).first();
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Archive/ }).click();
    const toast = page.locator(".toast").filter({ hasText: "Archived" });
    await toast.waitFor();
    const lines = await toast.locator(".toast-msg").evaluate((m) => Math.round(m.getBoundingClientRect().height / parseFloat(getComputedStyle(m).lineHeight)));
    if (lines > 2) throw new Error(`the toast is ${lines} lines tall`);
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings it back", async () => (await row.count()) === 1);
  } finally {
    // After the ⌘Z's own write: archived alongside it, the two raced and the source could stay out for the next journeys.
    // A call that never answers is named by the check as the journey ends; the archive runs anyway.
    await settled(page).catch(() => {});
    await ore("archive", made.id);
  }
});

journey("resize drags: Esc mid-drag puts the size back and stays on the page; nothing is left stuck after", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ meta: { id: string } }> };
  const made = await createItem({ root: LIB }, { type: "youtube", title: "A talk on spacing", url: "https://www.youtube.com/watch?v=spacingTalk", body: "[00:00] Spacing works.\n\n[00:30] Test yourself after a pause.", source: { ext: "vtt", data: "WEBVTT\n\n00:00:00.000 --> 00:00:30.000\nSpacing works.\n\n00:00:30.000 --> 00:01:00.000\nTest yourself after a pause.\n" } });
  try {
    await page.reload();
    await openSource(page, "A talk on spacing");
    const edge = page.locator(".video-edge.right");
    await edge.waitFor();
    const frame = page.locator(".video-frame");
    const w0 = (await frame.boundingBox())!.width;
    const at = (await edge.boundingBox())!;
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    await page.mouse.move(at.x - 90, at.y + at.height / 2, { steps: 4 });
    await until("the drag resizes the video", async () => Math.abs((await frame.boundingBox())!.width - w0) > 40);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    if (!(await page.locator(".doc-head h1").count())) throw new Error("Esc during the drag left the source");
    await until("Esc puts the width back", async () => Math.abs((await frame.boundingBox())!.width - w0) < 2);
    if (await page.evaluate(() => document.body.classList.contains("resizing"))) throw new Error("the page is still in its resizing state (no text can be selected)");
    // The note's divider, the same way.
    await page.getByRole("tab", { name: "Source note" }).click().catch(() => {});
    const divider = page.getByRole("separator", { name: /Resize/ }).filter({ visible: true }).last();
    const d = (await divider.boundingBox())!;
    const col = () => page.evaluate(() => document.querySelector<HTMLElement>(".doc-head")!.getBoundingClientRect().width);
    const c0 = await col();
    await page.mouse.move(d.x + d.width / 2, d.y + 200);
    await page.mouse.down();
    await page.mouse.move(d.x - 120, d.y + 200, { steps: 4 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    if (!(await page.locator(".doc-head h1").count())) throw new Error("Esc during the divider drag left the source");
    await until("Esc puts the divider back", async () => Math.abs((await col()) - c0) < 2);
  } finally {
    await ore("archive", made.meta.id).catch(() => {});
  }
});

journey("undo that fails, quiet step: a rename's failed ⌘Z stays on the history, so the next ⌘Z takes it back", async (page) => {
  const fail = (why: string | null) => page.evaluate((why) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = why ? { edit: why } : {}), why);
  await openSource(page, AGENTS);
  const title = () => page.locator(".doc-head h1").innerText();
  await page.locator(".doc-head h1").click();
  await page.getByLabel("Title").fill("Agents, retitled");
  await page.keyboard.press("Enter");
  await until("Enter saves it", async () => (await title()) === "Agents, retitled");
  await page.waitForTimeout(300);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await fail("The library is read-only.");
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Couldn’t undo" }).filter({ hasText: "The library is read-only." }).waitFor();
  await until("the failed undo leaves the new title", async () => (await title()) === "Agents, retitled");
  await fail(null);
  await page.keyboard.press("Meta+z");
  await until("⌘Z again takes it back", async () => (await title()) === AGENTS);
});

journey("a side pane sliding shut never holds up the next press or key, and leaves nothing behind (D461)", async (page) => {
  // Long enough that no machine is slow enough to outlast it: only the next press or key ends a slide here.
  await page.addStyleTag({ content: ":root { --t-4: 60s !important; }" });
  const moving = () => page.locator("[data-leaving]:visible").count();
  const hide = page.getByRole("button", { name: "Hide sidebar" });
  await hide.click();
  if (!(await moving())) throw new Error("the sidebar went without sliding, so this checks nothing");
  if (await page.locator(".main[data-morph]").evaluate(el => getComputedStyle(el).overflowX !== "visible"))
    throw new Error("the page clips its contents at its new edge before they reach it (F-new-pane-clip)");
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").waitFor();
  if (!(await moving())) throw new Error("the slide was over before the press landed, so this checks nothing");
  await page.keyboard.press("Escape");
  // Resting on the button floats the sidebar out; the click docks it where it already is, never from off screen again.
  await page.getByRole("button", { name: "Show sidebar" }).hover();
  await page.locator(".sidebar.peek").waitFor();
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await page.locator(".app > .sidebar:not(.peek, [data-leaving], [hidden])").waitFor();
  if ((await page.locator(".app > .sidebar:not([data-leaving])").boundingBox())!.x < 0) throw new Error("the floated sidebar slid in again from off screen");
  // Closed with the pointer, then ⌘J in the same moment: the key opens the tutor again, not a second close.
  await page.locator(".tutor-bubble").click();
  await page.locator(".app > .tutor").waitFor();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.app > .tutor [aria-label="Close the tutor"]')!.click();
    const miner = document.querySelector(".tutor[data-leaving] .mole");
    const id = miner?.querySelector("mask")?.id;
    if (!id || miner?.querySelector("[mask]")?.getAttribute("mask") !== `url(#${id})`) throw new Error("the miner lost his face while Tutor slid away");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "j", code: "KeyJ", metaKey: true, bubbles: true, cancelable: true }));
  });
  await page.locator(".app > .tutor:not([data-leaving])").waitFor();
  await page.keyboard.press("Meta+j");
  await until("the slide's own pieces are gone", async () => (await page.locator("[data-leaving], .morph-sheet, [data-morph]").count()) === 0);
});

journey("the sidebar slides from where it stood however long the page takes to lay out, and floated out it slides back", async (page) => {
  /** Where its right edge is in the first frames painted after a press whose work outlasts the whole slide. */
  const firstSeen = (name: string) => page.evaluate(async (label) => {
    const side = document.querySelector<HTMLElement>(".app > .sidebar")!;
    document.querySelector<HTMLElement>(`.side-toggle[aria-label="${label}"]`)!.click();
    // The first frame is the slow one: the page is laid out again in it.
    await new Promise<void>((done) => requestAnimationFrame(() => { for (const end = performance.now() + 600; performance.now() < end;); done(); }));
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) seen.push(await new Promise<number>((done) => requestAnimationFrame(() => done(side.getBoundingClientRect().right))));
    return seen;
  }, name);
  // Longer than usual, so a frame dropped on a busy machine can't be taken for the bug; shorter than the page's work.
  await page.addStyleTag({ content: ":root { --t-4: 500ms !important; }" });
  await page.mouse.move(800, 500);
  const shut = await firstSeen("Hide sidebar");
  if (shut[0]! < 150) throw new Error(`it was first seen most of the way shut: ${shut}`);
  await page.locator(".app > .sidebar[hidden]").waitFor({ state: "attached" });
  await until("the slide is over", async () => (await page.locator("[data-morph]").count()) === 0);
  await page.addStyleTag({ content: ":root { --t-4: 60s !important; }" });
  await page.locator(".side-edge").hover();
  await page.locator(".sidebar.peek").waitFor();
  await page.mouse.move(800, 500);
  await page.locator('.app > .sidebar[data-leaving="float"]').waitFor();
  await page.keyboard.press("Shift");
  await until("a key ends it", async () => (await page.locator("[data-leaving], [data-morph]").count()) === 0);
});

journey("skill page: the level on the icon holds what he last saw while something covers it, then closes its ring and turns to the new number", async (page) => {
  const kept = () => page.evaluate(() => localStorage.getItem("ore.level-seen.learning"));
  const arc = () => page.locator(".skill-badge .progress-ring .on").getAttribute("stroke-dashoffset");
  const number = () => page.locator(".skill-badge .skill-level").textContent();
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "stats") return route.fallback();
    const response = await route.fetch();
    const json = ((await response.json()) as { strength: object }[]).map((s) => ({ ...s, strength: { ...s.strength, solid: 24, level: 2, next_level_at: 45 } }));
    await route.fulfill({ response, json });
  });
  await page.evaluate(() => {
    localStorage.setItem("ore.level-seen.learning", "1 0.5");
    document.body.insertAdjacentHTML("beforeend", '<div id="cover" style="position:fixed;inset:0 0 0 300px;z-index:999"></div>');
  });
  await page.getByRole("button", { name: "Learning", exact: true }).first().click();
  await page.locator(".skill-badge .skill-level").waitFor();
  const before = await arc();
  if (Number(before) !== 0.5 || (await number()) !== "1") throw new Error(`it opens at ${before}, level ${await number()}, not where he left it`);
  await page.waitForTimeout(1200); // longer than the ring takes to close
  if ((await kept()) !== "1 0.5" || (await arc()) !== before) throw new Error("it filled under the cover, and he never saw it");
  await page.evaluate(() => document.getElementById("cover")!.remove());
  await until("the ring closes under the old number", async () => (await arc()) === "0" && (await number()) === "1", 2000);
  await until("the new level is on it, its ring as far as it is", async () => (await number()) === "2" && Math.abs(Number(await arc()) - 0.84) < 0.01);
  await until("its move is kept as seen", async () => /^2 0\.16/.test((await kept()) ?? ""));
});

journey("a11y: a row is one control with its actions beside it (axe nested-interactive), and the sidebar is one Tab stop", async (page) => {
  // axe-core (MPL-2.0) runs in the page on the rules a row's shape can break: a button inside a button or an
  // option, and a grid's rows and cells. The whole app under every rule is another pass (keyboard-a11y memo).
  const rules = ["nested-interactive", "aria-required-children", "aria-required-parent", "aria-allowed-attr", "aria-allowed-role"];
  await page.addScriptTag({ path: join(import.meta.dir, "../../../../node_modules/axe-core/axe.min.js") });
  const check = async (where: string) => {
    const bad = await page.evaluate(async (rules) => {
      const r = await (window as unknown as { axe: { run: (c: Element, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary: string; any: { relatedNodes: { html: string }[] }[] }[] }[] }> } }).axe.run(document.body, { runOnly: rules });
      return r.violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(" ")} (${n.failureSummary.replace(/\s+/g, " ")}: ${n.any.flatMap((a) => a.relatedNodes.map((r) => r.html.slice(0, 120))).join(" | ")})`));
    }, rules);
    if (bad.length) throw new Error(`${where}: ${bad.length} axe findings: ${bad.slice(0, 4).join("; ")}`);
  };
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-read").first().waitFor();
  await page.locator(".home-skill").first().waitFor();
  await check("Home");
  // The whole row still opens on a click: on its picture, not only its title.
  const read = page.locator(".home-read").first();
  const r = (await read.boundingBox())!;
  await page.mouse.click(r.x + 40, r.y + r.height / 2);
  await page.locator(".reader-scroll").waitFor();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list .row").first().waitFor();
  await check("All sources");
  // An empty grid (nothing matches) is still a grid.
  await page.getByRole("searchbox").or(page.locator(".filter input")).first().fill("zzzz-nothing");
  await page.locator(".list .empty-state").waitFor();
  await check("All sources, empty");
  await page.getByRole("searchbox").or(page.locator(".filter input")).first().fill("");
  // One Tab stop: Tab from inside the sidebar leaves it, ⇧Tab comes back to the item he left, ↑↓ move
  // between its items, → reaches a row's own ⋯ and + tools, ← comes back (VS Code's tree, Finder's sidebar).
  const focused = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return { inSide: !!el?.closest(".sidebar"), label: el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "", skill: !!el?.matches(".side-item > .side-main") };
  });
  await page.locator(".sidebar .side-item").first().focus();
  await page.keyboard.press("Tab");
  if ((await focused()).inSide) throw new Error(`Tab inside the sidebar stopped on another of its items: ${(await focused()).label}`);
  await page.keyboard.press("Shift+Tab");
  await until("⇧Tab comes back to the item he left", async () => (await focused()).label === "Home");
  const search = page.locator(".sidebar").getByRole("button", { name: "Search", exact: true });
  if (!await search.count() || await search.locator("kbd").textContent() !== "⌘K") throw new Error("No Search with its shortcut above Home");
  await page.keyboard.press("ArrowUp");
  await until("↑ from Home reaches Search", () => search.evaluate((b) => document.activeElement === b));
  for (const open of [() => page.keyboard.press("Enter"), () => search.click()]) {
    await open();
    const input = page.getByRole("dialog", { name: "Command palette" }).locator("input");
    await until("Search opens the command field with the caret", () => input.evaluate((i) => document.activeElement === i));
    await page.keyboard.press("Escape");
    await until("Esc gives the keys back to Search", () => search.evaluate((b) => document.activeElement === b));
  }
  await page.keyboard.press("ArrowDown");
  await until("↓ from Search reaches Home", async () => (await focused()).label === "Home");
  // The places are a row of tiles (D460): → and ← move along it, ↓ leaves it for the skills.
  await page.keyboard.press("ArrowRight");
  await until("→ moves to the next tile", async () => (await focused()).label === "Feed");
  await page.keyboard.press("ArrowLeft");
  await until("← comes back along the tiles", async () => (await focused()).label === "Home");
  await page.keyboard.press("ArrowDown");
  await until("↓ leaves the tiles for the skills", async () => !["Home", "Feed", "All sources", "No skill"].includes((await focused()).label));
  // Down to a skill's row, then → to its ⋯.
  for (let n = 0; n < 12 && !(await focused()).skill; n++) await page.keyboard.press("ArrowDown");
  const skill = (await focused()).label;
  await page.keyboard.press("ArrowRight");
  await until("→ reaches the skill's ⋯", async () => (await focused()).label === `Actions for ${skill}`);
  // Nothing else shows the way in, so the ⋯'s own hint names → (F1209, Tyler's pick).
  await page.getByRole("button", { name: `Actions for ${skill}` }).hover();
  await page.getByRole("tooltip").filter({ hasText: "More actions" }).filter({ hasText: "→" }).waitFor({ timeout: 3000 });
  await page.keyboard.press("ArrowLeft");
  await until("← comes back to the skill", async () => (await focused()).label === skill);
  await page.keyboard.press("Tab");
  if ((await focused()).inSide) throw new Error("Tab after the arrows stayed in the sidebar");
});

journey("a11y: reader equations expose mathematical content (F110)", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill("# Accessible equation\n\nThe relation is\n\n$$E = mc^2$$\n\nEnergy and mass.");
  await page.keyboard.press("Enter");
  await page.locator(".doc .katex").waitFor();
  const tree = await page.locator(".doc").ariaSnapshot();
  if (!tree.includes("math") || !(await page.locator(".doc math").count())) throw new Error(`Equation missing from accessibility tree: ${tree}`);
  if (!(await page.locator(".doc math").textContent())?.includes("E")) throw new Error("Equation lost its content");
});

journey("a11y: failed Add announces and describes the retained input (F112)", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  const input = page.getByLabel("Link, file path or text");
  const text = "# Unsaved learning note\n\nKeep these words after a failed save.";
  await input.fill(text);
  await failNext(page, "add", "The disk is full. Free space and try again.");
  await page.keyboard.press("Enter");
  const error = page.locator(".add-box .err");
  await error.waitFor();
  if (!(await page.locator(".add-box").ariaSnapshot()).includes("alert:")) throw new Error("Add error is not announced as an alert");
  if ((await input.getAttribute("aria-describedby")) !== await error.getAttribute("id") || !(await error.getAttribute("id"))) throw new Error("Add error does not describe the input");
  if ((await input.inputValue()) !== text || !(await input.evaluate((e) => e === document.activeElement))) throw new Error("Failure lost input or focus");
  await input.fill(text + " More.");
  if (await input.getAttribute("aria-describedby")) throw new Error("Cleared error still describes the input");
  await failNext(page, "add", null);
  await page.keyboard.press("Escape");
});

journey("a11y: revealing a Fact announces its answer and rating phase (F113)", async (page) => {
  await startReview(page, /Learning/);
  await page.locator(".quiz-sure").waitFor();
  const live = page.locator(".review .sr-only[aria-live]");
  const before = await live.innerText();
  await typeFact(page, undefined, "Sure");
  const answer = page.locator(".review-answer");
  await answer.waitFor();
  const said = await live.innerText();
  if (said === before || !said.includes((await answer.innerText()).trim()) || !said.includes("Rate your recall")) throw new Error(`Answer not announced: ${said}`);
  await page.keyboard.press("Escape");
});

journey("a11y: gem counts say their meaning and reveal hints by keyboard (F114)", async (page) => {
  const home = page.locator('.home-skill[data-id="learning"] .home-level');
  await home.waitFor();
  const homeTree = await home.ariaSnapshot();
  if (!homeTree.includes("cut gems") || !homeTree.includes("recall")) throw new Error(`Home count has no meaning: ${homeTree}`);
  await page.locator('.home-skill[data-id="learning"] .home-open').focus();
  // More is between the name and count; walk the actual Tab order.
  for (let i = 0; i < 4 && !(await home.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  if (!(await home.evaluate((e) => e === document.activeElement))) throw new Error("Home count cannot be reached by Tab");
  await page.getByRole("tooltip").filter({ hasText: "recall" }).waitFor();
  await page.getByRole("button", { name: "Learning", exact: true }).first().click();
  // The Mac's strength is one line beside the goal; what each gem means is written out in its popover.
  const trigger = page.locator(".skill-strength-line");
  if (!/cut gems?/.test((await trigger.getAttribute("aria-label")) ?? "")) throw new Error(`the strength line has no meaning: ${await trigger.getAttribute("aria-label")}`);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const pop = page.getByRole("dialog", { name: "How strong Learning is" });
  await pop.waitFor();
  const states = await pop.locator(".states li").allInnerTexts();
  if (!states.length || states.some((t) => !/Polished|Won back|Cut|Nearly cut|Came loose|Rough|New/.test(t) || t.split("\n").length < 2)) throw new Error(`a gem state has no words: ${JSON.stringify(states)}`);
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "hidden" });
  await until("closing it puts focus back on the line", async () => await trigger.evaluate((e) => e === document.activeElement));
});

journey("skill page: the strength line's panel stays in a short window (month rehearsal, mind M35)", async (page) => {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1280, height: 460 });
  try {
    await page.getByRole("button", { name: "Learning", exact: true }).first().click();
    const line = page.locator(".skill-strength-line");
    await line.click();
    const pop = page.getByRole("dialog", { name: "How strong Learning is" });
    await pop.waitFor();
    await until("the panel is in the window, top and foot", async () => {
      const b = (await pop.boundingBox())!;
      return b.y >= 0 && b.y + b.height <= 460;
    });
    await page.keyboard.press("Escape");
    await pop.waitFor({ state: "hidden" });
  } finally {
    await page.setViewportSize(size);
  }
});

// F2319 (master's CI, run 50974849158): Tab onto Home's gem count when it sat a few pixels past the
// window's edge scrolled Home 3 px to show it, and that scroll closed the hint Tab had just opened (a hint closes when
// its page scrolls), so the count's meaning never showed for him on the keyboard.
journey("a11y: a hint opened by Tab stays when that Tab scrolls its control into view", async (page) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  try {
    const level = page.locator('.home-skill[data-id="learning"] .home-level');
    await level.waitFor();
    // The count's top 6 px into view at the bottom of Home, so Tab has to scroll it in.
    await page.locator(".home").evaluate((home, sel) => {
      const l = document.querySelector(sel)!.getBoundingClientRect();
      home.scrollTop += l.top + 6 - home.getBoundingClientRect().bottom;
    }, '.home-skill[data-id="learning"] .home-level');
    const name = page.locator('.home-skill[data-id="learning"] .home-open');
    await name.evaluate((e: HTMLElement) => e.focus({ preventScroll: true }));
    for (let i = 0; i < 4 && !(await level.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
    if (!(await level.evaluate((e) => e === document.activeElement))) throw new Error("Tab never reached the count");
    const hint = page.getByRole("tooltip").filter({ hasText: "recall" });
    await hint.waitFor({ timeout: 2000 });
    // The scroll that Tab's focus starts can land after the hint is up, a frame later or more: the same few pixels.
    await page.locator(".home").evaluate((home) => (home.scrollTop += 3));
    await page.waitForTimeout(200);
    if (!(await hint.isVisible())) throw new Error("the scroll Tab made closed the hint it had just opened");
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

journey("a11y: the suggested rating has a keyboard focus ring (F115)", async (page) => {
  await startReview(page, /Learning/);
  await page.locator(".quiz-sure").waitFor();
  await typeFact(page, undefined, "Sure");
  const good = page.locator(".review-rate .suggested");
  await good.waitFor();
  // The ring is round its name: the button itself is a stretch of the line.
  const ring = () => good.locator("span").evaluate((e) => ({ shadow: getComputedStyle(e).boxShadow, outline: getComputedStyle(e).outlineStyle }));
  const before = (await ring()).shadow;
  await page.locator(".review-rate .rate-2").focus();
  await page.keyboard.press("Tab");
  if (!(await good.evaluate((e) => e === document.activeElement && e.matches(":focus-visible")))) throw new Error("Tab did not focus suggested rating");
  const after = await ring();
  if (after.shadow === before && after.outline === "none") throw new Error(`Suggested rating has no focus indicator: ${before}`);
  await page.keyboard.press("Escape");
});

journey("a11y: tutor citations and hovered secondary text meet AA contrast (F116)", async (page) => {
  const results: { text: string; ratio: number }[] = [];
  const measure = async (target: Locator) => {
    results.push(await target.evaluate((el) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d")!;
      const rgb = (color: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const layers: number[][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) layers.unshift(rgb(getComputedStyle(e).backgroundColor));
      let bg = [255, 255, 255];
      for (const layer of layers) bg = bg.map((v, i) => layer[i]! * layer[3]! / 255 + v * (1 - layer[3]! / 255));
      const lum = (color: number[]) => color.slice(0, 3).reduce((v, c, i) => {
        const s = c / 255;
        return v + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!;
      }, 0);
      const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
      return { text: el.textContent ?? "", ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    }));
  };
  await page.getByRole("button", { name: "Learning", exact: true }).first().click();
  await toRead(page);
  const row = page.locator(".row").filter({ hasText: TESTING }).first();
  await row.hover();
  await measure(row.locator(".kind-line"));
  await skillTab(page, "Note");
  const strength = page.locator(".skill-strength-line");
  await strength.hover();
  await measure(strength.locator(".lv"));
  await openSource(page, TESTING);
  await page.keyboard.press("Meta+j");
  await page.getByRole("textbox", { name: "Message the tutor" }).fill("Why does this work?");
  await page.keyboard.press("Enter");
  const tutor = page.getByRole("complementary", { name: "Tutor" });
  await tutor.locator(".cite").first().waitFor();
  for (const cite of await tutor.locator(".cite-name").all()) await measure(cite);
  const sources = tutor.getByRole("button", { name: "Sources", exact: true });
  await measure(sources);
  await sources.focus();
  if (!(await sources.ariaSnapshot()).includes('button "Sources"')) throw new Error("Sources lost its accessible name");
  console.log("      contrast", JSON.stringify(results));
  if (results.some((r) => r.ratio < 4.5)) throw new Error(`Text contrast below 4.5:1: ${JSON.stringify(results)}`);
  await page.keyboard.press("Escape");
});

journey("a11y: reader toggle icons stay decorative in both states (F117)", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill("# Accessible table\n\n| Term | Meaning |\n|---|---|\n| Recall | Retrieve from memory |\n\nTry remembering the meaning.");
  await page.keyboard.press("Enter");
  const cover = page.getByRole("button", { name: "Cover this column", exact: true }).first();
  await cover.waitFor();
  const check = async (control: Locator) => {
    const tree = await control.ariaSnapshot();
    if (!tree.includes("button") || tree.includes("img")) throw new Error(`Decorative icon exposed: ${tree}`);
  };
  await check(cover);
  await page.locator(".doc th").first().hover();
  await cover.focus();
  await page.keyboard.press("Enter");
  const show = page.getByRole("button", { name: "Show this column", exact: true });
  await check(show);
  await page.keyboard.press("Enter");
  await check(cover);
  const hide = page.getByRole("button", { name: "Hide the source", exact: true });
  await check(hide);
  await hide.click();
  const source = page.locator('.width-toggle[aria-label="Show the source"]');
  await until("source toggle says Show", async () => (await source.getAttribute("aria-label")) === "Show the source");
  // The hidden reader pane also hides its toolbar from the tree (tracked separately).
  if (await source.locator('svg:not([aria-hidden="true"])').count()) throw new Error("Show source icon is not decorative");
  await source.click();
  await check(hide);
});

journey("⌘K: Tab on a source steps into what can be done with it, typing narrows the actions, ↵ runs one, and Esc steps back out (D302)", async (page) => {
  await page.keyboard.press("Meta+k");
  const input = page.getByPlaceholder("Search sources or run a command…");
  await input.waitFor();
  await page.keyboard.type("The Testing");
  await page.locator("[cmdk-item][data-selected=true]").filter({ hasText: TESTING }).waitFor();
  // Both titles contain “Testing Effect”. Use the article's first words so it leads even on a
  // fresh library where the lecture was touched more recently. ↓ previews it without a second query.
  const preview = page.getByRole("complementary", { name: "Source preview" });
  await preview.getByText("Text · Learning, Teaching").waitFor();
  await preview.getByText(/^Retrieval practice is the act/).waitFor();
  await page.keyboard.press("ArrowDown");
  await page.locator("[cmdk-item][data-selected=true]").filter({ hasText: "Lecture 4" }).waitFor();
  await preview.getByText(/Today we look at why testing yourself/).waitFor();
  if (!await preview.getByText("Audio · Learning · 00:00", { exact: true }).count()) throw new Error("The transcript needs its recording time beside the skill");
  if (await input.inputValue() !== "The Testing") throw new Error("Previewing the lecture lost the query");
  await page.keyboard.press("ArrowUp");
  await preview.getByText(/^Retrieval practice is the act/).waitFor();
  await page.locator(".panel-foot").getByText("Actions").waitFor();
  await page.keyboard.press("Tab");
  await preview.waitFor({ state: "detached" });
  await page.getByPlaceholder(`Do what with “${TESTING}”?`).waitFor();
  const rows = page.locator("[cmdk-item]");
  await rows.filter({ hasText: "Move to Done" }).waitFor();
  if (await rows.filter({ hasText: "Rename" }).count()) throw new Error("Rename is offered where there is no row to rename in place");
  // Esc steps back to the search, which is empty again; Esc once more closes.
  await page.keyboard.press("Escape");
  await input.waitFor();
  await page.keyboard.type("The Testing");
  await page.locator("[cmdk-item][data-selected=true]").filter({ hasText: TESTING }).waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.type("done");
  await until("typing narrows the actions to the one he means", async () => (await rows.count()) === 1 && (await rows.first().innerText()).includes("Move to Done"));
  // The move's answer held back: the library already has it done while the page waits, as on a slow runner, where a
  // ⌘Z in that moment met a history without the move (CI, F393).
  type Slow = { __ORE_SLOW?: Record<string, number> };
  await page.evaluate(() => ((window as Slow).__ORE_SLOW = { status: 60_000 }));
  await page.keyboard.press("Enter");
  await page.getByRole("dialog", { name: "Command palette" }).waitFor({ state: "detached" });
  await until("the source is marked done", async () => ((await ore("ls", "--status=done")) as { title: string }[]).some((i) => i.title === TESTING));
  await until("the move's answer is held", () => isHeld(page, "status"));
  await page.keyboard.press("Meta+z");
  await page.evaluate(() => delete (window as Slow).__ORE_SLOW);
  await release(page, "status");
  await until("⌘Z puts it back in To read", async () => !((await ore("ls", "--status=done")) as { title: string }[]).some((i) => i.title === TESTING));
});

journey("⌘K: a source is found by its author, as the list's search finds it (F337)", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("Barry Zhang");
  await page.locator("[cmdk-item]").filter({ hasText: AGENTS }).first().click();
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
});

journey("narrow window: Home's plan line is whole below Start review, and a source's prequestion head keeps its words together (F383, F382)", async (page) => {
  const made = (await ore("add", await textFile("narrow-head.md", "# Narrow head\n\nA source added with no enrich has no prequestions yet."), "--no-enrich")) as { id: string };
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 720, height: 480 });
  try {
    await page.reload();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    const plan = page.locator(".home-plan").first();
    await plan.waitFor();
    if (await plan.evaluate((p) => p.scrollWidth > p.clientWidth + 1)) throw new Error(`Home's plan line is cut off: "${await plan.innerText()}"`);
    await openSource(page, "Narrow head");
    const head = page.locator(".preq-head");
    await head.waitFor();
    // Its label is one line: before, each word of it had a line of its own.
    const lines = await head.evaluate((h) => {
      const r = document.createRange();
      r.selectNodeContents([...h.childNodes].find((n) => n.nodeType === 3)!);
      return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size;
    });
    if (lines > 1) throw new Error(`"What do you already know?" is on ${lines} lines`);
  } finally {
    await page.setViewportSize(size);
    await ore("archive", made.id).catch(() => {});
    await page.reload();
  }
});

// F445: a crash outside a screen's own boundary (a sheet, the sidebar, the phone outside Review) left
// the window blank for good, with nothing to press. Settings is made to crash by an answer missing its fields.
journey("a crash in a sheet shows what broke and Reload, never a blank window (F445)", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_REPLY: unknown }).__ORE_REPLY = { settings: {} }));
  await page.keyboard.press("Meta+,");
  await page.getByText("Ore hit a snag.").waitFor();
  await page.getByRole("button", { name: "Reload" }).click();
  await page.locator(".side-item").first().waitFor();
  if (await page.getByText("hit a snag").count()) throw new Error("the app did not come back after Reload");
});

// F447: a toast (and the pick bar) landed over the open tutor's field, on what he was typing.
journey("a toast stands left of the open tutor, never over its field (F447)", async (page) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.keyboard.press("Meta+1");
  await page.locator(".list .title").filter({ hasText: TESTING }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  const toast = page.locator(".toast").last();
  await toast.waitFor();
  await page.keyboard.press("Meta+j");
  const tutor = page.locator("aside.tutor");
  await tutor.waitFor();
  const clear = async (how: string) => {
    const [t, u] = [await toast.boundingBox(), await tutor.boundingBox()];
    if (!t || !u) throw new Error(`no toast or no tutor to measure (${how})`);
    if (t.x + t.width > u.x) throw new Error(`the toast (to x ${Math.round(t.x + t.width)}) is over the ${how} tutor (from x ${Math.round(u.x)})`);
  };
  try {
    await clear("floating");
    await tutor.getByRole("button", { name: "Dock to the side" }).click();
    await tutor.getByRole("button", { name: "Float over the page" }).waitFor();
    await clear("docked");
  } finally {
    // The tutor floating again, as every other journey finds it, and the source back in To read.
    await tutor.getByRole("button", { name: "Float over the page" }).click().catch(() => {});
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+z");
    await inLibrary(page, [TESTING]);
  }
});

journey("⌘K: a match in a source's text opens it at the passage the result showed, the words lit, never \"Not found\" (F443)", async (page) => {
  await page.keyboard.press("Meta+k");
  // Three words the source holds apart: under a heading, then in the paragraph after it.
  await page.keyboard.type("why retrieval works");
  await page.locator("[cmdk-item]").filter({ hasText: "Why it works" }).first().click();
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
  const count = page.locator(".find-count");
  await until("Find counts a match", async () => /^\d+\/\d+$/.test((await count.textContent().catch(() => "")) ?? ""));
  if ((await page.getByLabel("Find in source").inputValue()) !== "Why it works") throw new Error(`Find holds "${await page.getByLabel("Find in source").inputValue()}"`);
  // The heading the result showed is on screen.
  await until("the passage is in view", () => page.evaluate(() => {
    const h = [...document.querySelectorAll(".doc h2")].find((e) => e.textContent === "Why it works")?.getBoundingClientRect();
    return !!h && h.top > 0 && h.bottom < innerHeight;
  }));
  await page.keyboard.press("Escape");
  // Two words far apart in one sentence, the first of them also earlier in the source: Find starts in the result's sentence.
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("retrieval");
  await page.locator("[cmdk-item]").filter({ hasText: TESTING }).last().hover();
  await page.locator(".palette-preview .preview-text").waitFor();
  await page.keyboard.type(" gains");
  const match = page.locator("[cmdk-item]").filter({ hasText: "produces larger" }).first();
  await match.hover();
  // The preview under the list is the paragraph the match is in, not the source's opening.
  await page.locator(".palette-preview .preview-text").filter({ hasText: "produces larger" }).waitFor();
  await match.click();
  await until("Find starts past the first match", async () => {
    const m = ((await count.textContent().catch(() => "")) ?? "").match(/^(\d+)\/(\d+)$/);
    return !!m && +m[1]! > 1;
  });
  await page.keyboard.press("Escape");
});

// The nightly pass on his Mac (scripts/nightly.ts) walks these same steps in the built app: a control it presses that
// was renamed fails here, in the PR, not a night later.
journey("nightly walk: every screen the nightly pass pictures is reached", async (page) => {
  for (const s of MAC_WALK) {
    await page.evaluate(`(async () => { ${stepBody(s.go)} })()`).catch((e: Error) => {
      throw new Error(`${s.name}: ${e.message.split("\n")[0]}`);
    });
  }
  await page.keyboard.press("Escape");
  await page.locator(".settings-sheet").waitFor({ state: "detached" });
});

// F2180
journey("speed check: the Mac skill page is ready by the measure app:promote waits for", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await until("the speed check sees the skill page ready", () => page.evaluate(`(() => { ${stepBody(visibility)}; return !!(${skillReady}); })()`) as Promise<boolean>);
});

journey("⌘K pressed the moment the window draws opens the palette (F2443)", async (page) => {
  await page.addInitScript(() => {
    const drawn = new MutationObserver(() => {
      if (!document.querySelector(".side-item")) return;
      drawn.disconnect();
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: true, bubbles: true, cancelable: true }));
    });
    drawn.observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await page.locator("[cmdk-input]").waitFor();
});

journey("⌘K right after launch: a title typed and Enter before the sources are in never asks the tutor; the source opens once they are (F993)", async (page) => {
  // Once, for this reload only: the sources' list and the search of their text wait until the journey lets them in.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("f993")) return;
    sessionStorage.setItem("f993", "1");
    (window as unknown as { __ORE_HOLD: Record<string, string[]> }).__ORE_HOLD = { ls: Array(12).fill("manual"), search: Array(60).fill("manual") }; // every list asked for until the journey lets them in (two at launch, more on a slow machine: F1029); a search a keystroke at the slowest
  });
  await page.reload();
  await page.locator(".home-today").waitFor();
  await page.keyboard.press("Meta+k");
  await page.keyboard.type(TESTING);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const asked = await page.getByRole("complementary", { name: "Tutor" }).filter({ hasText: TESTING }).count();
  await page.evaluate(() => {
    (window as unknown as { __ORE_HOLD: object }).__ORE_HOLD = {};
    ["ls", "search"].forEach((k) => (window as unknown as { __ORE_RELEASE: (k: string) => void }).__ORE_RELEASE(k));
  });
  if (asked) throw new Error("Enter asked the tutor about the title, before the sources were in");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  if (!(await palette.count())) throw new Error("Enter closed the palette with nothing to open");
  await until("the source is the highlighted row", async () => ((await palette.locator('[cmdk-item][data-selected="true"]').textContent()) ?? "").includes(TESTING));
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
});

journey("⌘K: words from a source's text and Enter before the search answers never asks the tutor; the passage opens once it is in (F1007)", async (page) => {
  type W = { __ORE_HOLD: Record<string, string[]>; __ORE_RELEASE: (k: string) => void };
  await page.locator(".home-today").waitFor();
  await loaded(page); // the sources are in: this one is about the text search alone
  await page.evaluate(() => ((window as unknown as W).__ORE_HOLD = { search: Array(60).fill("manual") }));
  await page.keyboard.press("Meta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await page.keyboard.type("strengthens the route back");
  await page.waitForTimeout(250);
  const rows = await palette.locator("[cmdk-item]").allInnerTexts();
  const waiting = await palette.innerText();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const asked = await page.getByRole("complementary", { name: "Tutor" }).filter({ hasText: "strengthens the route back" }).count();
  await page.evaluate(() => {
    (window as unknown as W).__ORE_HOLD = {};
    (window as unknown as W).__ORE_RELEASE("search");
  });
  if (asked) throw new Error("Enter asked the tutor about words the text search had not answered for yet");
  if (rows.some((r) => r.includes("Ask your library"))) throw new Error("Ask your library was the only row while the text search was still out");
  if (!waiting.includes("Searching")) throw new Error(`nothing said the search was still going: “${waiting.replace(/\s+/g, " ").slice(0, 120)}”`);
  await until("the passage is the highlighted row", async () => ((await palette.locator('[cmdk-item][data-selected="true"]').textContent().catch(() => "")) ?? "").includes(TESTING));
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
});

journey("⌘K: All sources is a row wherever it isn't already open, the Feed too, above Ask your library (real-use round 20)", async (page) => {
  // From the Feed, typing All sources found only Ask your library, and Enter sent the words to the tutor.
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await page.getByRole("button", { name: /^Feed/ }).click();
  await page.keyboard.press("Meta+k");
  await palette.locator("input").fill("All sources");
  const first = palette.locator("[cmdk-item]").first();
  await until("All sources leads", async () => (await first.textContent())?.startsWith("All sources") ?? false);
  await page.keyboard.press("Enter");
  await page.locator(".tutor").waitFor({ state: "detached", timeout: 500 }).catch(() => {});
  if (await page.locator(".tutor").count()) throw new Error("All sources asked the tutor");
  await page.locator('.sidebar .side-main[aria-pressed="true"]').filter({ hasText: "All sources" }).waitFor();
  // On a skill page the destination belongs in Go to, not a second time under Skills.
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.keyboard.press("Meta+k");
  await palette.waitFor();
  const all = palette.getByRole("option", { name: "All sources", exact: true });
  if (await all.count() !== 1) throw new Error(`On a skill page the palette lists All sources ${await all.count()} times`);
  await palette.locator("input").fill("All sources");
  if (await all.count() !== 1) throw new Error("Searching on a skill page no longer has one All sources row");
  await page.keyboard.press("Enter");
  await page.locator('.sidebar .side-main[aria-pressed="true"]').filter({ hasText: "All sources" }).waitFor();
});
