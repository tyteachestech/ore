import { join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { type Page } from "playwright";
import { AGENTS, awayAndBack, hold, inLibrary, isHeld, journey, LIB, ore, oreCalls, readToday, reveal, settled, startReview, TESTING, textFile, unhold, until } from "../harness";

journey("Home: a slow first read shows progress until today is ready (F1320)", async (page) => {
  // A first launch: later ones open on the last numbers Home read, and the launch before this one may have read them.
  await page.addInitScript('window.__ORE_HOLD = { today: Array(8).fill("manual") }; localStorage.removeItem("ore.today")');
  const home = page.locator(".home");
  const status = home.getByRole("status");
  try {
    await page.reload();
    await home.waitFor();
    await status.waitFor();
    if (await home.locator(".home-step").count()) throw new Error("Home offered a row or Start review before today was ready");
  } finally {
    await page.evaluate('window.__ORE_HOLD = {}; window.__ORE_RELEASE("today")');
  }
  await home.locator(".home-path").waitFor();
  if (await status.isVisible()) throw new Error("Home still says it is opening after today arrived");
});

// F1934
journey("Home: a failed Skills read keeps Today's choices for Choose skills and ⌘R", async (page) => {
  await page.addInitScript(`
    localStorage.removeItem("ore.skills.last");
    window.__ORE_FAIL = { skills: "Skills are downloading." };
  `);
  await page.reload();
  await page.locator(".toast").filter({ hasText: "Skills are downloading." }).waitFor();
  await page.locator(".home-path").waitFor();
  const start = page.getByRole("button", { name: "Choose skills" });
  const available = await start.isVisible();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await page.keyboard.press("Meta+r");
  await until("⌘R offered a choice or began Review", async () => await pick.isVisible() || await page.locator(".review").isVisible());
  if (!available || !await pick.isVisible()) throw new Error(`Choose skills visible: ${available}. ⌘R showed the picker: ${await pick.isVisible()}.`);
  const choices = pick.locator(".pick-row");
  await choices.nth(1).waitFor();
  const names = await choices.allInnerTexts();
  await page.keyboard.press("Escape");
  await pick.waitFor({ state: "detached" });
  await start.click();
  await choices.nth(1).waitFor();
  if ((await choices.allInnerTexts()).join() !== names.join()) throw new Error("Choose skills and ⌘R offered different skills");
});

// F901
journey("Home: focus starts at Start review, returns there from a palette-opened source, and has a fallback (run 7)", async (page) => {
  const home = page.locator(".home");
  const start = home.getByRole("button", { name: "Start review" });
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return el?.matches("button") ? el.textContent?.trim() : el?.tagName;
  });
  await readToday(page, AGENTS); // open: a source the seed finished today would close the step
  await start.waitFor();
  const launch = await focused();
  await page.keyboard.press("Meta+k");
  await page.getByPlaceholder("Search sources or run a command…").fill(TESTING);
  await page.getByRole("option", { name: new RegExp(TESTING) }).first().press("Enter");
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
  await until("the reader has the keys", () => page.locator(".reader-scroll").evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Escape");
  await start.waitFor();
  const returned = await focused();

  const path = /\/ore$/;
  await page.route(path, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), due: 0 } });
  });
  let fallback: string | undefined;
  try {
    await page.reload();
    // This launch opens on the last numbers it read, with Start review, until these land; the next one on these.
    await start.waitFor({ state: "detached" });
    await page.reload();
    await until("focus lands on the reading, which leads now", async () => (fallback = await focused()) === (await home.locator(".home-read .home-go").innerText()).trim());
  } finally {
    await page.unroute(path);
    await page.reload();
  }
  if (launch !== "Start review" || returned !== "Start review") {
    throw new Error(`Home focus at launch, after the reader, and without review: ${launch}, ${returned}, ${fallback}`);
  }
  await start.waitFor();
}, "webkit");

journey("Home: missing due skills leave focus on the first thing to read", async (page) => {
  const path = /\/ore$/;
  await page.route(path, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), due: 1, skills: [{ skill: "missing-skill", due: 1 }] } });
  });
  try {
    // Without the numbers saved last time (#918), which open Home on Start review: when that goes, focus lands on the
    // first row (F401). Cleared as the page loads: cleared before it, a read still on its way saved them again (CI on #928).
    // Nor with this morning's path kept: his questions, plans or sources read late, the sources beside the path are there first, and don't take it.
    await page.addInitScript('localStorage.removeItem("ore.today"); localStorage.removeItem("ore.path"); if (sessionStorage.late) window.__ORE_SLOW = { [sessionStorage.late]: 1500 }');
    for (const late of ["", "questions", "tries", "ls"]) {
      await page.evaluate((l) => (sessionStorage.late = l), late);
      await page.reload();
      await until("something on Home has focus", () => page.evaluate(() => !!document.activeElement?.closest(".home")));
      const on = await page.evaluate(() => (document.activeElement!.matches(".home-read .home-open") ? "" : document.activeElement!.closest("section")?.className ?? "no section"));
      if (on) throw new Error(`with ${late || "nothing"} read late, focus is not on today's reading but in ${on}`);
    }
    // One that can't be read at all: the focus goes to a source he can open, not nowhere.
    await page.evaluate(() => (sessionStorage.late = ""));
    await page.addInitScript('window.__ORE_FAIL = { "ls --all": "The library is busy." }');
    await page.reload();
    await until("with the sources unread, a source from last time has focus", () => page.evaluate(() => !!document.activeElement?.closest(".home-source, .home-thing")));
  } finally {
    await page.unroute(path);
  }
}, "webkit");

journey("Home: a question read while he holds a button down waits for the press, which still does what he pressed", async (page) => {
  await page.locator(".home-ask").waitFor();
  const before = await page.locator(".home-ask").innerText();
  const long = "What would you say to someone who has only ever read about this and wants to try it this week, with little time, no teacher, and a boss who doubts it?";
  await page.evaluate((q) => {
    const w = window as unknown as { __ORE_EDIT?: object };
    w.__ORE_EDIT = { due: (a: { first?: { question: string } }) => (a.first ? { ...a, first: { ...a.first, question: q } } : a) };
  }, long);
  await hold(page, "due");
  await awayAndBack(page);
  await until("the question is being read again", () => isHeld(page, "due"));
  const button = (await page.getByRole("button", { name: "Choose skills" }).boundingBox())!;
  await page.mouse.move(button.x + button.width / 2, button.y + 6);
  await page.mouse.down();
  await unhold(page, "due");
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.getByRole("dialog", { name: "What to review" }).waitFor();
  await page.keyboard.press("Escape");
  await until("the question read meanwhile is there now", async () => (await page.locator(".home-ask").innerText()) !== before);
  // Read with nothing pressed it is drawn at once: drawn a moment later, it moved the buttons under a press begun in between.
  await settled(page);
  await hold(page, "due", 4);
  await awayAndBack(page);
  const out = () => page.evaluate(() => (window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT);
  await until("only the question is still being read", async () => (await out()).length > 0 && (await out()).every((c) => c.startsWith("due")));
  await page.evaluate(() => {
    const w = window as unknown as { __ORE_EDIT?: object; __ORE_AFTER?: object; drawn?: boolean };
    w.__ORE_EDIT = { due: (a: { first?: { question: string } }) => (a.first ? { ...a, first: { ...a.first, question: "Short now?" } } : a) };
    w.__ORE_AFTER = { due: () => (w.drawn = !!document.querySelector(".home-ask")?.textContent?.includes("Short now?")) };
  });
  await unhold(page, "due");
  const drawn = () => page.evaluate(() => (window as unknown as { drawn?: boolean }).drawn);
  await until("the question is read again", async () => (await drawn()) !== undefined);
  if (!(await drawn())) throw new Error("the question was in, and not yet drawn: a press begun now is moved");
});

journey("Home: at launch the buttons stand where they will before the sources are read", async (page) => {
  const choose = page.getByRole("button", { name: "Choose skills" });
  const jump = page.locator(".jump-row");
  // With sources beside today's path, and with none: every source put away.
  await page.addInitScript('window.__ORE_HOLD = { ls: Array(8).fill("manual") }');
  const launch = async (alone: boolean) => {
    await page.reload();
    await page.locator(".home-ask").waitFor();
    if (await jump.count()) throw new Error("the sources were there already, so this proves nothing");
    const before = (await choose.boundingBox())!;
    await page.evaluate('window.__ORE_HOLD = {}; window.__ORE_RELEASE("ls")');
    if (!alone) await jump.first().waitFor();
    else await until("the sources are read", () => page.evaluate(() => (window as unknown as { __ORE_LOG: string[] }).__ORE_LOG.some((l) => l.startsWith("ls --all"))));
    await page.waitForTimeout(100);
    const after = (await choose.boundingBox())!;
    return { before, after, moved: Math.abs(before.x - after.x) > 1 || Math.abs(before.y - after.y) > 1 };
  };
  const beside = await launch(false);
  if (beside.moved) throw new Error(`Choose skills moved as the sources came: ${JSON.stringify(beside)}`);
  // Its list, whether the bare one or the one with what couldn't be read, or null for none kept yet.
  await page.addInitScript(() => {
    type List = { status: string }[];
    const put = (l: List) => l.map((i) => ({ ...i, status: "archived" }));
    (window as unknown as { __ORE_EDIT: object }).__ORE_EDIT = { ls: (a: List | { items: List } | null) => (Array.isArray(a) ? put(a) : a && { ...a, items: put(a.items) }) };
  });
  // None that could be read: the path doesn't wait at the side of an empty column.
  await page.evaluate(() => localStorage.setItem("ore.today-beside", "1"));
  await page.addInitScript('if (sessionStorage.unread) window.__ORE_FAIL = { "ls --all": "The library is busy." }, window.__ORE_HOLD = {}');
  await page.evaluate(() => (sessionStorage.unread = "1"));
  await page.reload();
  await page.locator(".home-ask").waitFor();
  await until("with no source read the path stands alone", async () => !(await page.locator(".home-cols[data-beside]").count()));
  await page.evaluate(() => (sessionStorage.unread = ""));
  await launch(true); // the first launch without any learns it
  const alone = await launch(true);
  if (await jump.count()) throw new Error("a source stands beside the path, so this proves nothing");
  if (alone.moved) throw new Error(`Choose skills moved with no source beside it: ${JSON.stringify(alone)}`);
});

journey("Home: the path starts with the question his session opens with, and one button, and a press on it opens Review on that very question", async (page) => {
  const ask = page.locator(".home-ask");
  await ask.waitFor();
  const look = await page.evaluate(() => {
    const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const path = rect(".home-path"), q = rect(".home-ask"), go = rect(".home-path .home-go"), time = rect(".home-path .home-time");
    return {
      above: q.bottom <= go.top, order: time.bottom <= q.top, one: document.querySelectorAll(".home .home-go").length === 1,
      inside: [q, go, time].every((r) => r.left >= path.left && r.right <= path.right && r.bottom <= path.bottom),
    };
  });
  if (!look.above || !look.order || !look.one || !look.inside) throw new Error(`Today's path: ${JSON.stringify(look)}`);
  const words = (s: string) => s.replace(/\s+/g, " ").trim();
  const asked = words(await ask.innerText());
  await ask.click();
  const q = page.locator(".review-q");
  await q.waitFor();
  if (await page.getByRole("dialog", { name: "What to review" }).count()) throw new Error("the question asked what to review first");
  if (words(await q.innerText()) !== asked) throw new Error(`Home asked “${asked}”, Review opened on “${await q.innerText()}”`);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("Home: the first question comes with its skill's name, also while the skills are still being read", async (page) => {
  // The name came a moment after the question and pushed Start review down, under a pointer on its way to it.
  await page.addInitScript('window.__ORE_HOLD = { skills: Array(8).fill("manual") }; localStorage.removeItem("ore.skills.last")');
  try {
    await page.reload();
    await page.locator(".home-ask").waitFor();
    if (!await page.locator('.home-step[data-step="review"] .home-sub').count()) throw new Error("the question stands without its skill");
  } finally {
    await page.evaluate('window.__ORE_HOLD = {}; window.__ORE_RELEASE("skills")');
  }
});

journey("Home: its two columns stand in the middle of the window, clear of the mole (D445)", async (page) => {
  await page.locator(".home-read").first().waitFor();
  const look = await page.evaluate(() => {
    const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const main = rect(".home"), column = rect(".home-cols"), mole = document.querySelector(".tutor-bubble")?.getBoundingClientRect();
    return { left: column.left - main.left, right: main.right - column.right, width: column.width, mole: mole ? mole.left - column.right : null };
  });
  if (Math.abs(look.left - look.right) > 2 || look.width > 1040) throw new Error(`Home's columns are not centred: ${JSON.stringify(look)}`);
  if (look.mole !== null && look.mole < 0) throw new Error(`the mole sits on Home's column: ${JSON.stringify(look)}`);
});

journey("Home: 9 minutes 33 seconds shows 9 of 10 min (F877) in one accessible heading (F1322)", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        active_ms: 573_084, goal_minutes: 10, goal_ms: 600_000, counts: true, met: false, caught_up: false,
      },
    });
  });
  await page.reload();
  const goal = page.locator(".home-path");
  const heading = goal.locator("h1");
  // Home opens on its last saved numbers, and the ones above replace them a moment later (#918).
  await until('Home says "9 of 10 min"', async () => (await heading.innerText()).replace(/\s+/g, " ").trim() === "9 of 10 min");
  if (await goal.getByRole("img", { name: /minutes today$/ }).count()) throw new Error("The ring repeats the goal as a second accessible item");
  // iOS also repeated the heading label on both pieces of visible text.
  const accessible = await heading.ariaSnapshot();
  // The minutes open the day's goal, a button of its own in the heading.
  if (!/^- heading "9 of 10 minutes today" \[level=1\]:\n\s+- button "Change minutes a day"(?::[^\n]*)?$/.test(accessible)) throw new Error(`Expected one spoken goal, got ${accessible}`);
});

journey("Home: a source whose doc.md can't be read gets one quiet line that shows it in Finder; gone, the line goes (files-10)", async (page) => {
  const items = (await ore("ls")) as { dir: string }[];
  // A folder of its own, so no other journey's source is touched; cut-off frontmatter, as a crash mid-write leaves.
  const dir = join(items[0]!.dir, "..", "broken-01JZZZZZZZZZZZZZZZZZZZZZZZ");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "doc.md"), "---\nid: [cut off\n");
  try {
    // A day not begun: the path is chosen with this file in the library, and the line stands under all of it.
    await page.evaluate(() => addEventListener("pagehide", () => localStorage.removeItem("ore.path")));
    // The question can take four lines, so the line waits for it: it left the pointer before its hint opened.
    await page.addInitScript('window.__ORE_SLOW = { due: 60_000 }');
    await page.reload();
    const line = page.getByRole("button", { name: "1 source couldn’t be read" });
    await page.locator(".home-title.waits").waitFor({ state: "attached" });
    await page.locator(".home-read").waitFor();
    if (await line.count()) throw new Error("the line stands before the question that will push it down");
    await page.evaluate('window.__ORE_SLOW = {}; window.__ORE_RELEASE("due")');
    await line.waitFor();
    await page.locator(".home-read").waitFor({ timeout: 2000 });
    await line.hover();
    await page.locator(".hint", { hasText: "Show it in Finder" }).waitFor();
    await line.click();
    await until("the folder shown in Finder", () => page.evaluate((d) => JSON.stringify((window as unknown as { __ORE_REVEALED?: string[] }).__ORE_REVEALED) === JSON.stringify([`${d}/doc.md`]), dir));
    rmSync(dir, { recursive: true, force: true });
    await page.addInitScript("window.__ORE_SLOW = {}");
    await page.reload();
    await page.locator(".home-path h1").waitFor();
    await until("the line gone with the folder", async () => !(await line.isVisible()));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("Home: today's reading renames from its menu, in place; Esc keeps the title, ⌘Z takes it back", async (page) => {
  await readToday(page, TESTING);
  const row = page.locator(".home-read").filter({ hasText: "The Testing Effect" }).first();
  await row.waitFor();
  const title = () => row.locator(".home-title").innerText();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".home-read").getByRole("textbox", { name: "Title" }).fill("Testing, renamed");
  await page.keyboard.press("Escape");
  await until("Esc keeps the old title", async () => (await title()) === TESTING);
  await until("and gives the row its focus back", () => row.locator(".home-open").evaluate((el) => el === document.activeElement));
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".home-read").getByRole("textbox", { name: "Title" }).fill("Testing, renamed");
  await page.keyboard.press("Enter");
  const renamed = page.locator(".home-read").filter({ hasText: "Testing, renamed" });
  await until("Enter saves it", async () => (await renamed.count()) === 1);
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old title back", async () => (await row.locator(".home-title").count()) === 1 && (await title()) === TESTING);
});

/** The text of the focused control, or null with focus on <body>. */
const focusedOn = (page: Page) => page.evaluate(() => (document.activeElement === document.body ? null : (document.activeElement?.textContent ?? "").trim()));

// In WebKit, where a click focuses no button: after Edit skill… only the row's own memory of it can bring focus back.
journey("Home: after Rename… from a row's menu, focus is on the renamed row (Finder)", async (page) => {
  await readToday(page, TESTING);
  const row = page.locator(".home-read").filter({ hasText: TESTING }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".home-read").getByRole("textbox", { name: "Title" }).fill("Testing, renamed");
  await page.keyboard.press("Enter");
  await until("focus is on the renamed row", async () => (await focusedOn(page)) === "Testing, renamed");
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old title back", async () => (await page.locator(".home-read .home-title").allInnerTexts()).includes(TESTING));
}, "webkit");

journey("Home: archiving today's reading brings another in its place, with focus on it; ⌘Z brings it back to the library", async (page) => {
  await readToday(page, TESTING);
  const title = page.locator(".home-read .home-title");
  await page.locator(".home-read").click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await until("another reading takes its place", async () => (await title.count()) === 1 && (await title.innerText()) !== TESTING);
  await until("focus is on it", async () => (await focusedOn(page)) === (await title.innerText()).trim());
  await page.keyboard.press("Meta+z");
  await inLibrary(page, [TESTING]);
});

journey("Home: Back puts Home where it was scrolled, and focus on the row he opened by the keyboard", async (page) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await readToday(page, TESTING);
  const home = page.locator(".home");
  await page.locator(".home-thing").last().waitFor();
  // Once today's question is in: its words move the steps, which take no press for a moment then (`data-moved`), and
  // Playwright scrolls Home elsewhere to try its click again. Back rightly returned to that place (CI on #1018).
  await page.locator(".home-cols:not([data-moved]) .home-ask").waitFor();
  await page.locator(".home-thing").last().scrollIntoViewIfNeeded();
  const want = await home.evaluate((el) => el.scrollTop);
  if (want < 40) throw new Error(`Home doesn't scroll at 480 high (${want})`);
  await page.locator(".home-thing .home-open").last().click();
  await page.locator(".skill-page").waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  await page.locator(".home-thing").last().waitFor();
  await until(`Home is back at ${want}`, async () => Math.abs((await home.evaluate((el) => el.scrollTop)) - want) < 2);
  const row = page.locator(".home-read .home-open").first();
  const title = (await row.innerText()).trim();
  await row.focus();
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  await until(`focus is back on “${title}”`, async () => (await focusedOn(page)) === title);
  await row.click();
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  await until("the reader has the keys", () => page.locator(".reader-scroll").evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Escape");
  await until(`focus is back on the clicked “${title}”`, async () => (await focusedOn(page)) === title);
});

journey("Home: today's reading dragged onto a sidebar skill is filed there, as in the source lists, and ⌥⌘R renames it from the keyboard (F10, D234)", async (page) => {
  await readToday(page, AGENTS);
  const row = page.locator(".home-read");
  await row.locator(".home-open").focus();
  await page.keyboard.press("Alt+Meta+KeyR");
  await row.locator("input").waitFor();
  if ((await row.locator("input").inputValue()) !== AGENTS) throw new Error(`⌥⌘R opened “${await row.locator("input").inputValue()}”`);
  await page.keyboard.press("Escape");
  // Dragged onto a skill it isn't under, it is filed there.
  const under = ((await ore("ls")) as { title: string; skills: string[] }[]).find((i) => i.title === AGENTS)!.skills;
  const targets = page.locator(".sidebar .side-item[data-drop-skill]:not([data-drop-skill=''])");
  const names = (await targets.allInnerTexts()).map((t) => t.trim());
  const ids = await targets.evaluateAll((els) => els.map((el) => el.getAttribute("data-drop-skill")!));
  const k = ids.findIndex((id) => !under.includes(id));
  if (k < 0) throw new Error(`no skill “${AGENTS}” isn't under`);
  const from = (await row.locator(".home-title").boundingBox())!;
  const to = (await targets.nth(k).boundingBox())!;
  await page.mouse.move(from.x + 4, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 4 });
  await page.locator(".row-ghost").waitFor();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await until("the skill under the pointer is lit", async () => (await targets.nth(k).getAttribute("class"))?.includes("drop-on") ?? false);
  await page.mouse.up();
  await page.getByText(`Filed “${AGENTS}” under ${names[k]}`).first().waitFor();
  if (await page.locator(".doc-head").count()) throw new Error("the drop opened the source");
  // ⌘Z takes it back off the skill.
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  await page.keyboard.press("Meta+KeyZ");
  await until("⌘Z takes the drop back", async () => !((await ore("show", id)) as { skills: string[] }).skills.includes(ids[k]!));
});

journey("Home: focus put on a row after an archive never comes back later: a review he starts and leaves ends with it left alone", async (page) => {
  await readToday(page, TESTING);
  await page.locator(".home-read").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  const next = page.locator(".home-read .home-title");
  await until("focus is on the one that took its place", async () => (await next.count()) === 1 && (await next.innerText()) !== TESTING && (await focusedOn(page)) === (await next.innerText()).trim());
  const title = (await next.innerText()).trim();
  try {
    // Later, something else: a review started with ⌘R where focus is, clicked through and left.
    await page.waitForTimeout(400);
    await page.keyboard.press("Meta+r");
    const pick = page.getByRole("dialog", { name: "What to review" });
    await pick.waitFor();
    await pick.locator(".home-go").click();
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
    await page.waitForTimeout(600);
    if ((await focusedOn(page)) === title) throw new Error("focus jumped back to the row the archive left it on, long after");
  } finally {
    await page.keyboard.press("Meta+z");
    await inLibrary(page, [TESTING]);
  }
});

journey("Home: a row opened by the keyboard gets focus back on Back only, not when Home is reached another way", async (page) => {
  await readToday(page, TESTING);
  const row = page.locator(".home-read .home-open").first();
  const title = (await row.innerText()).trim();
  await row.focus();
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  await page.keyboard.press("Meta+0"); // Go to Home, not Back
  await page.locator(".home-read").first().waitFor();
  await page.waitForTimeout(500);
  if ((await focusedOn(page)) === title) throw new Error("Home put focus on the row though he came by Go to Home, not Back");
});

journey("home: a reading row shows ⋯ on hover; it opens its menu without opening the source", async (page) => {
  await page.getByRole("button", { name: /^Home/ }).click();
  const row = page.locator(".home-read").first();
  await row.hover();
  await row.getByRole("button", { name: "Source actions" }).click();
  await page.getByRole("menuitem", { name: "Rename…" }).waitFor();
  // Show picks what the lists' rows say: here it would change nothing he sees.
  if (await page.getByRole("menuitem", { name: "Show" }).count()) throw new Error("Home's menu offers Show, which changes only the lists");
  await page.keyboard.press("Escape");
  await until("still on Home", async () => (await page.locator(".home-read").count()) > 0 && (await page.locator(".doc-head").count()) === 0);
});

journey("home: arrows move down today's path, and across to the sources beside it", async (page) => {
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-thing").first().waitFor();
  const focused = () => page.evaluate(() => (document.activeElement?.classList.contains("home-open") ? document.activeElement.textContent : null));
  const names = await page.locator(".home-path .home-open").allTextContents();
  await page.locator(".home .home-open").first().focus();
  for (const name of names.slice(1)) {
    await page.keyboard.press("ArrowDown");
    await until(`↓ moves to “${name}”`, async () => (await focused()) === name);
  }
  await page.keyboard.press("ArrowUp");
  await until("↑ moves back", async () => (await focused()) === names.at(-2));
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("ArrowDown");
  await until("an arrow with nothing focused picks the first", async () => (await focused()) === names[0]);
  const jump = await page.locator(".home-jump .home-open").allTextContents();
  await page.keyboard.press("ArrowLeft");
  await until("← crosses to the sources", async () => jump.includes((await focused())!));
  const from = jump.indexOf((await focused())!);
  await page.keyboard.press(from ? "ArrowUp" : "ArrowDown");
  await until("↑ and ↓ stay among them", async () => (await focused()) === jump[from ? from - 1 : 1]);
  await page.keyboard.press("ArrowRight");
  await until("→ comes back to the path", async () => names.includes((await focused())!));
});

journey("Home: Done after meeting the goal keeps the path still from its first paint (F125)", async (page) => {
  const log = oreCalls(page);
  const was = (await ore("today")) as { goal_minutes: number };
  try {
    await ore("goal", "--minutes", "1");
    await page.reload();
    await page.locator(".home-read").first().waitFor();
    await startReview(page, null);
    // Advance only the review's elapsed clock; the real CLI records the rating and computes Today.
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 61_000; });
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.locator(".review-goal").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".review-end").waitFor();
    // Widen the real refresh window, without changing Today's reply.
    await page.evaluate(() => {
      const w = window as unknown as { __ORE_SLOW: Record<string, number>; homeFrames: number[]; stopHomeFrames: boolean };
      w.__ORE_SLOW = { today: 500 };
      w.homeFrames = [];
      w.stopHomeFrames = false;
      const frame = () => {
        const row = document.querySelector(".home-read");
        if (!document.querySelector(".review") && row) w.homeFrames.push(row.getBoundingClientRect().y);
        if (!w.stopHomeFrames) setTimeout(frame, 10);
      };
      // Sampled on a timer, not each frame: WebKit headless on CI ran one animation frame for a still Home and no more.
      setTimeout(frame, 10);
    });
    await page.locator(".review-foot").getByRole("button", { name: "Done", exact: true }).click();
    await page.locator(".home-step[data-step=review][data-done] .home-title").filter({ hasText: "Goal met" }).waitFor();
    // Once Review has gone, then past the slowed refresh of Today (500 ms), which is what could move the rows.
    await page.locator(".review").waitFor({ state: "detached" });
    await page.waitForTimeout(800);
    const frames = await page.evaluate(() => {
      const w = window as unknown as { homeFrames: number[]; stopHomeFrames: boolean };
      w.stopHomeFrames = true;
      return w.homeFrames;
    });
    if (frames.length < 2) throw new Error(`no first and settled Home paints measured (${frames.length} frames; Continue reading rows: ${await page.locator(".home-read").count()}, hidden: ${await page.evaluate(() => document.hidden)})`);
    console.log(`      Continue reading first=${frames[0]}, settled=${frames.at(-1)}, range=${Math.max(...frames) - Math.min(...frames)}px (${frames.length} frames)`);
    if (Math.max(...frames) - Math.min(...frames) > 0.5) throw new Error(`Continue reading moved after Done: ${JSON.stringify(frames)}`);
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
  } finally {
    await log.undoAll();
    await ore("goal", "--minutes", String(was.goal_minutes));
  }
});

// Month rehearsal, 2026-12-26, course M11: it said "8 min left" over an empty progress line, as if he had stopped partway.
journey("Home: a course's next lesson, not opened yet, says its whole length", async (page) => {
  const { updateItemMeta } = (await import(join(import.meta.dir, "../../../../packages/core/src/items.ts"))) as { updateItemMeta: (lib: { root: string }, id: string, patch: (m: object) => object) => Promise<unknown> };
  const made: string[] = [];
  try {
    for (const n of [1, 2]) {
      const file = await textFile(`next-lesson-${n}.md`, `# Next lesson ${n}\n\n${"A lesson of some length, to be read through. ".repeat(100)}`);
      const { id } = (await ore("add", file, "--no-enrich")) as { id: string };
      made.push(id);
      await updateItemMeta({ root: LIB }, id, (m) => ({ ...m, course: { id: "next-course", title: "Next course", part: n }, ...(n === 1 && { status: "done", opened_at: new Date().toISOString() }) }));
    }
    await readToday(page, "Next lesson 2");
    const row = page.locator(".home-read");
    const left = await row.locator(".home-time").innerText();
    if (!/^\d+ min$/.test(left)) throw new Error(`a lesson never opened says "${left}"`);
  } finally {
    for (const id of made) await ore("archive", id).catch(() => {});
  }
});

journey("Home: a review started there keeps its exercise through Open in source, and Back from the question lands on it", async (page) => {
  await page.locator("button.home-ask").waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".review-q").waitFor();
  const calls = oreCalls(page);
  const link = page.getByRole("button", { name: /Open in source/ });
  for (let n = 0; n < 8; n++) {
    await reveal(page);
    if (await link.waitFor({ timeout: 1500 }).then(() => true, () => false)) break;
    const was = await page.locator(".review-card").getAttribute("data-id");
    await page.keyboard.press("Meta+KeyL");
    await until("the next exercise", async () => (await page.locator(".review-card").getAttribute("data-id")) !== was);
  }
  const card = await page.locator(".review-card").getAttribute("data-id");
  await link.click();
  await page.locator(".reader").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".review-rate").waitFor();
  if ((await page.locator(".review-card").getAttribute("data-id")) !== card) throw new Error("Back from the source opened another exercise");
  // Only a start: under test React runs the opening twice, and the spare session's end can come this late (F3275).
  if (calls.calls.some((a) => a[0] === "session" && a[1] === "start")) throw new Error("Back from the source started a new session");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  const row = page.locator(".home-thing").first();
  await row.locator(".home-open").focus();
  await page.keyboard.press("Enter");
  await page.locator(".desk-bar").waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  await until("Back puts the keys on the row he left from", () => row.locator(".home-open").evaluate((e) => e === document.activeElement));
});

journey("Home: Jump back in stands left of today's path without its reading; a row pinned from the keyboard goes first with focus on it, and Back lands on the row he opened", async (page) => {
  await readToday(page, AGENTS);
  const rows = page.locator(".home-jump .home-source"), names = page.locator(".home-jump .home-open");
  await rows.nth(2).waitFor();
  const [list, path] = [(await page.locator(".home-jump").boundingBox())!, (await page.locator(".home-path").boundingBox())!];
  if (list.x + list.width > path.x) throw new Error(`the sources end at ${list.x + list.width}, today's path starts at ${path.x}`);
  if ((await names.allInnerTexts()).includes(AGENTS)) throw new Error("today's reading is in Jump back in too");
  const row = rows.filter({ hasNot: page.getByLabel("Pinned") }).last();
  const title = (await row.locator(".home-open").innerText()).trim();
  await row.locator(".home-open").focus();
  await page.keyboard.press("Alt+Meta+KeyP");
  const mine = rows.filter({ hasText: title });
  await mine.getByLabel("Pinned").waitFor();
  await until("focus stays on it", async () => (await focusedOn(page)) === title);
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  // Read just now, it may be today's reading: Back finds it wherever it stands.
  await until("Back puts focus on it", async () => (await focusedOn(page)) === title);
  await page.keyboard.press("Meta+z");
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  await until("⌘Z unpins it", async () => !((await ore("show", id)) as { pinned_at?: string }).pinned_at);
});

journey("Home: in a narrow window today's path comes first and the sources go under it", async (page) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.locator(".home-jump .home-source").first().waitFor();
  const [list, path] = [(await page.locator(".home-jump").boundingBox())!, (await page.locator(".home-path").boundingBox())!];
  if (list.y < path.y + path.height || Math.abs(list.x - path.x) > 1) throw new Error(`path ${JSON.stringify(path)}, sources ${JSON.stringify(list)}`);
});

journey("Home: docked chat leaves the question, Start review and source titles in the visible pane", async (page) => {
  await page.addInitScript('localStorage.setItem("ore.tutor.fit", "dock"); localStorage.setItem("ore.tutorwidth", "800")');
  await page.reload();
  await page.locator(".home-ask").waitFor();
  await page.locator(".jump-title").first().waitFor();
  await page.locator(".tutor-bubble").click();
  await page.locator(".app.tutoring").waitFor();
  for (const width of [1100, 720]) {
    await page.setViewportSize({ width, height: 480 });
    await page.locator(".app.collapsed.tutoring").waitFor();
    await settled(page);
    // The sidebar slides away first: Home is where it stays only after that.
    await until(`docked chat leaves Home whole at ${width}`, () => page.locator(".home").evaluate((home) => {
      const pane = home.getBoundingClientRect();
      const radio = document.querySelector(".radio-orb")?.getBoundingClientRect();
      if (radio && home.querySelector(".home-jump h2")!.getBoundingClientRect().left < radio.right) return false;
      return [...home.querySelectorAll(".home-ask, .home-go, .jump-title")].every((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.left >= pane.left && box.right <= pane.right;
      });
    }));
  }
  await page.setViewportSize({ width: 1600, height: 800 });
  await page.locator(".sidebar:not([hidden])").waitFor();
});

journey("Home: the right edge of 2 minutes starts the short review", async (page) => {
  await page.setViewportSize({ width: 940, height: 680 });
  await page.locator(".home-ask").waitFor();
  await page.getByRole("button", { name: "Choose skills" }).waitFor();
  const short = page.getByRole("button", { name: "2 minutes", exact: true });
  const box = (await short.boundingBox())!;
  await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2);
  await page.locator(".review-q").waitFor();
});
