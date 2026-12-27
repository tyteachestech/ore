import { join } from "node:path";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { type Page } from "playwright";
import { AGENTS, inLibrary, journey, LIB, openSource, ore, oreCalls, reveal, startReview, TESTING, textFile, until } from "../harness";

journey("Home: a slow first read shows progress until today is ready (F1320)", async (page) => {
  // A first launch: later ones open on the last numbers Home read, and the launch before this one may have read them.
  await page.addInitScript('window.__ORE_HOLD = { today: Array(8).fill("manual") }; localStorage.removeItem("ore.today")');
  const home = page.locator(".home");
  const status = home.getByRole("status");
  try {
    await page.reload();
    await home.waitFor();
    await status.waitFor();
    if (await home.locator(".home-read, .home-go").count()) throw new Error("Home offered a row or Start review before today was ready");
  } finally {
    await page.evaluate('window.__ORE_HOLD = {}; window.__ORE_RELEASE("today")');
  }
  await home.locator(".home-goal").waitFor();
  if (await status.isVisible()) throw new Error("Home still says it is opening after today arrived");
});

// F1934
journey("Home: a failed Skills read keeps Today's choices for Start review and ⌘R", async (page) => {
  await page.addInitScript(`
    localStorage.removeItem("ore.skills.last");
    window.__ORE_FAIL = { skills: "Skills are downloading." };
  `);
  await page.reload();
  await page.locator(".toast").filter({ hasText: "Skills are downloading." }).waitFor();
  await page.locator(".home-goal").waitFor();
  const start = page.getByRole("button", { name: "Start review" });
  const available = await start.isVisible();
  const pick = page.getByRole("dialog", { name: "What to review" });
  await page.keyboard.press("Meta+r");
  await until("⌘R offered a choice or began Review", async () => await pick.isVisible() || await page.locator(".review").isVisible());
  if (!available || !await pick.isVisible()) throw new Error(`Start review visible: ${available}. ⌘R showed the picker: ${await pick.isVisible()}.`);
  const choices = pick.locator(".pick-row");
  await choices.nth(1).waitFor();
  const names = await choices.allInnerTexts();
  await page.keyboard.press("Escape");
  await pick.waitFor({ state: "detached" });
  await start.click();
  await choices.nth(1).waitFor();
  if ((await choices.allInnerTexts()).join() !== names.join()) throw new Error("Start review and ⌘R offered different skills");
});

// F901
journey("Home: focus starts at Start review, returns there from a palette-opened source, and has a fallback (run 7)", async (page) => {
  const home = page.locator(".home");
  const start = home.getByRole("button", { name: "Start review" });
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return el?.matches("button") ? el.textContent?.trim() : el?.tagName;
  });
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
  let fallback;
  try {
    await page.reload();
    // This launch opens on the last numbers it read, with Start review, until these land; the next one on these.
    await start.waitFor({ state: "detached" });
    await page.reload();
    await home.getByRole("button", { name: /Plan when you review|^After .* I review\.$/ }).waitFor();
    fallback = await focused();
  } finally {
    await page.unroute(path);
    await page.reload();
  }
  if (launch !== "Start review" || returned !== "Start review" || !/^(Plan when you review|After .* I review\.)$/.test(fallback ?? "")) {
    throw new Error(`Home focus at launch, after the reader, and without review: ${launch}, ${returned}, ${fallback}`);
  }
  await start.waitFor();
}, "webkit");

journey("Home: missing due skills leave focus on the review plan", async (page) => {
  const path = /\/ore$/;
  await page.route(path, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), due: 1, skills: [{ skill: "missing-skill", due: 1 }] } });
  });
  try {
    // Without the numbers saved last time (#918), which open Home on Start review: when that goes, focus lands on the
    // first row (F401). Cleared as the page loads: cleared before it, a read still on its way saved them again (CI on #928).
    await page.addInitScript('localStorage.removeItem("ore.today")');
    await page.reload();
    const plan = page.locator(".home").getByRole("button", { name: /Plan when you review|^After .* I review\.$/ });
    await until("the review plan has focus", () => plan.evaluate((el) => el === document.activeElement));
  } finally {
    await page.unroute(path);
  }
}, "webkit");

journey("Home: the ring, today's minutes and Start review stand on one line, the ring unframed (D417, D467)", async (page) => {
  await page.locator(".home-goal .home-go").waitFor();
  const look = await page.evaluate(() => {
    const css = (sel: string) => getComputedStyle(document.querySelector(sel)!);
    const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const number = rect(".home-goal h1 .roll"), circle = rect(".home-goal .ring"), go = rect(".home-goal .home-go");
    const within = (r: DOMRect) => r.top >= circle.top && r.bottom <= circle.bottom;
    return {
      minutes: css(".home-goal h1 .roll").fontSize, unit: css(".home-goal .goal-of").fontSize, ring: css(".home-goal .ring").boxShadow,
      order: circle.right <= number.left && rect(".home-goal .goal-of").right < go.left, line: within(number) && within(go),
    };
  });
  if (look.minutes !== "24px" || look.unit !== "24px") throw new Error(`goal number ${look.minutes}, unit ${look.unit}`);
  if (look.ring !== "none") throw new Error(`goal ring framed: ${look.ring}`);
  if (!look.order || !look.line) throw new Error(`Home's goal and button: ${JSON.stringify(look)}`);
});

journey("Home: one column in the middle of the window, clear of the mole (D445)", async (page) => {
  await page.locator(".home-read").first().waitFor();
  await page.locator(".home-skill").first().waitFor();
  const look = await page.evaluate(() => {
    const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const main = rect(".home"), column = rect(".home-cols"), mole = document.querySelector(".tutor-bubble")?.getBoundingClientRect();
    return { left: column.left - main.left, right: main.right - column.right, width: column.width, mole: mole ? mole.left - column.right : null };
  });
  if (Math.abs(look.left - look.right) > 2 || look.width > 720) throw new Error(`Home's column is not centred: ${JSON.stringify(look)}`);
  if (look.mole !== null && look.mole < 0) throw new Error(`the mole sits on Home's column: ${JSON.stringify(look)}`);
});

journey("Home: 9 minutes 33 seconds shows 9 of 10 min (F877) in one accessible heading and a long plan fits (F1322, F1323)", async (page) => {
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        plan: "I close my laptop after the morning meeting and put the first pot of coffee on",
        active_ms: 573_084, goal_minutes: 10, goal_ms: 600_000, counts: true, met: false, caught_up: false,
      },
    });
  });
  await page.reload();
  const goal = page.locator(".home-goal");
  const heading = goal.locator("h1");
  // Home opens on its last saved numbers, and the ones above replace them a moment later (#918).
  await until('Home says "9 of 10 min"', async () => (await heading.innerText()).replace(/\s+/g, " ").trim() === "9 of 10 min");
  if (await goal.getByRole("img", { name: /minutes today$/ }).count()) throw new Error("The ring repeats the goal as a second accessible item");
  const plan = goal.locator("button.home-plan");
  if (await plan.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) throw new Error("Home cuts off a long daily plan");
  // iOS also repeated the heading label on both pieces of visible text.
  const accessible = await heading.ariaSnapshot();
  if (accessible !== '- heading "9 of 10 minutes today" [level=1]') throw new Error(`Expected one spoken goal, got ${accessible}`);
});

journey("Home: a source whose doc.md can't be read gets one quiet line that shows it in Finder; gone, the line goes (files-10)", async (page) => {
  const items = (await ore("ls")) as { dir: string }[];
  // A folder of its own, so no other journey's source is touched; cut-off frontmatter, as a crash mid-write leaves.
  const dir = join(items[0]!.dir, "..", "broken-01JZZZZZZZZZZZZZZZZZZZZZZZ");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "doc.md"), "---\nid: [cut off\n");
  try {
    await page.reload();
    const line = page.getByRole("button", { name: "1 source couldn’t be read" });
    await line.waitFor();
    await line.hover();
    await page.locator(".hint", { hasText: "Show it in Finder" }).waitFor();
    await line.click();
    await until("the folder shown in Finder", () => page.evaluate((d) => JSON.stringify((window as unknown as { __ORE_REVEALED?: string[] }).__ORE_REVEALED) === JSON.stringify([`${d}/doc.md`]), dir));
    rmSync(dir, { recursive: true, force: true });
    await page.reload();
    await page.locator(".home-goal h1").waitFor();
    await until("the line gone with the folder", async () => !(await line.isVisible()));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("Home: every Continue reading picture sits in one wide box, a page from its top and a cover whole, with how long is left and where it is from under the title (F429, F432)", async (page) => {
  const dirOf = (slug: string) => (readdirSync(join(LIB, "items"), { recursive: true }) as string[]).find((d) => d.split("/").pop()!.startsWith(slug) && !d.endsWith(".md"))!;
  const sheet = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/><rect x="${w / 8}" y="${h / 8}" width="${w / 2}" height="${h / 16}" fill="#222"/></svg>`;
  // As an import leaves them: a cover (upright), a video's frame (16:9) and a capture far taller than either.
  const shapes: [string, string, number, number, string][] = [[TESTING, "the-testing-effect-why", 371, 480, "whole"], ["Building Effective Agents", "building-effective", 480, 270, "fill"], ["A very long title about", "a-very-long", 200, 900, "top"]];
  const files = shapes.map(([, slug, w, h]) => {
    const file = join(LIB, "items", dirOf(slug), "thumbnail.svg");
    writeFileSync(file, sheet(w, h));
    return file;
  });
  try {
    // Opened last, so sources other journeys added and opened don't push them off the list.
    for (const [title] of shapes) await openSource(page, title);
    await page.reload();
    await page.getByRole("button", { name: /^Home/ }).click();
    const row = (title: string) => page.locator(".home-read").filter({ hasText: title }).first();
    const box = async (title: string, part: string) => (await row(title).locator(part).boundingBox())!;
    const near = (a: number, b: number) => Math.abs(a - b) <= 1;
    for (const [title, , , , fit] of shapes) {
      await until(`${title}'s picture is drawn and placed`, async () => (await row(title).locator("img.thumb").getAttribute("data-fit")) === fit);
      const pic = await box(title, ".thumb-at");
      if (!(near(pic.width, 96) && near(pic.height, 54))) throw new Error(`${title}'s picture box is ${pic.width}×${pic.height}, want the one 96×54 box every row has`);
    }
    const cover = await row(TESTING).locator("img.thumb").evaluate((el) => ({ fit: getComputedStyle(el).objectFit, behind: getComputedStyle(el.parentElement!, "::before").backgroundImage }));
    if (cover.fit !== "contain" || !cover.behind.startsWith("url(")) throw new Error(`a cover is ${cover.fit} on ${cover.behind}: want it whole, on a blurred copy of itself`);
    const tall = await row("A very long title about").locator("img.thumb").evaluate((el) => getComputedStyle(el).objectPosition);
    if (!tall.endsWith(" 0%")) throw new Error(`a tall capture is placed at ${tall}: want its top, where its title is`);
    for (const part of [".thumb-at", ".title", ".home-meta"]) {
      const lefts = await Promise.all(shapes.map(async ([title]) => (await box(title, part)).x));
      if (!lefts.every((x) => near(x, lefts[0]!))) throw new Error(`${part} starts at ${lefts.join(", ")}: every row's must line up`);
    }
    const meta = await row("Building Effective Agents").locator(".home-meta").innerText();
    if (!/\d+ min left/.test(meta) || !meta.includes("anthropic.com")) throw new Error(`under the title: "${meta}", want how long is left and the site`);
    // The title sits over the line, not beside it, and a long one still ends inside the row.
    const [t, m, r] = [await box("A very long title about", ".title"), await box("A very long title about", ".home-meta"), (await row("A very long title about").boundingBox())!];
    if (!(m.y >= t.y + t.height - 1 && t.x + t.width <= r.x + r.width - 24)) throw new Error("the detail line is not under the title, or a long title runs under the row's ⋯");
    // With room on the line a course's name shows whole (month rehearsal, maker M2). The page is loaded again below.
    if (await row("Building Effective Agents").locator(".home-meta > span").last().evaluate((el) => { el.textContent = "Poor design… and how to make it better"; return el.scrollWidth > el.clientWidth; })) throw new Error("a course's name is cut with room beside it");
    // In a narrow column what doesn't fit drops whole: nothing on the line is cut to a stub.
    await page.addStyleTag({ content: ".home-cont { max-width: 300px !important; flex: none !important; }" });
    const long = await box("A very long title about", ".title");
    if (long.height < 32 || long.height > 46) throw new Error(`the long title needs two lines, got ${long.height}px`);
    const stub = await row("Building Effective Agents").locator(".home-meta").evaluate((el) => {
      const line = el.getBoundingClientRect();
      return [...el.children].filter((c) => { const b = c.getBoundingClientRect(); return b.top < line.bottom - 2 && b.right > line.right + 1; }).map((c) => c.textContent);
    });
    if (stub.length) throw new Error(`in a narrow column these run off the line instead of dropping: ${stub.join(", ")}`);
    // A source with no picture keeps the picture's place, so every title starts in one column (D341, D447; month rehearsal, thinker M12).
    rmSync(files[2]!);
    await page.reload();
    const plain = "A very long title about";
    await row(plain).locator(".thumb.none").waitFor();
    const icon = await box(plain, ".thumb-at");
    const title = await box(plain, ".title");
    if (!near(icon.width, 96) || !near(title.x, (await box(TESTING, ".title")).x)) {
      throw new Error(`the title of a source with no picture starts at ${title.x}, not under the others`);
    }
  } finally {
    for (const f of files) rmSync(f, { force: true });
  }
});

journey("Home: Continue reading rows rename from their menu, in place; Esc keeps the title, ⌘Z takes it back", async (page) => {
  // Opened last, so sources other journeys added and opened don't push it off the list.
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  const row = page.locator(".home-read").filter({ hasText: "The Testing Effect" }).first();
  await row.waitFor();
  const title = () => row.locator(".title").innerText();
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
  await until("⌘Z puts the old title back", async () => (await row.locator(".title").count()) === 1 && (await title()) === TESTING);
});

/** The text of the focused control, or null with focus on <body>. */
const focusedOn = (page: Page) => page.evaluate(() => (document.activeElement === document.body ? null : (document.activeElement?.textContent ?? "").trim()));

// In WebKit, where a click focuses no button: after Edit skill… only the row's own memory of it can bring focus back.
journey("Home: after Rename… or Edit skill… from a row's menu, focus is on the renamed row or tile (Finder)", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  const row = page.locator(".home-read").filter({ hasText: TESTING }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".home-read").getByRole("textbox", { name: "Title" }).fill("Testing, renamed");
  await page.keyboard.press("Enter");
  await until("focus is on the renamed row", async () => (await focusedOn(page)) === "Testing, renamed");
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old title back", async () => (await page.locator(".home-read .title").allInnerTexts()).includes(TESTING));
  const tile = page.locator(".home-skill").first();
  const name = (await tile.locator(".home-open").innerText()).trim();
  await tile.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit skill…" }).click();
  const field = page.getByRole("dialog").getByRole("textbox").first();
  await field.fill(`${name} too`);
  await page.keyboard.press("Enter");
  await until("focus is on the renamed tile", async () => (await focusedOn(page)) === `${name} too`);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the old name back", async () => (await page.locator(".home-skill .home-open").allInnerTexts()).includes(name));
}, "webkit");

journey("Home: archiving a Continue reading row or a skill tile from its menu puts focus on the one after it; ⌘Z brings it back", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-read").nth(1).waitFor();
  const titles = await page.locator(".home-read .title").allInnerTexts();
  await page.locator(".home-read").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await until(`focus moves to “${titles[1]}”`, async () => (await focusedOn(page)) === titles[1]);
  await page.keyboard.press("Meta+z");
  await inLibrary(page, [titles[0]!]);
  await page.locator(".home-skill").nth(1).waitFor();
  const names = (await page.locator(".home-skill .home-open").allInnerTexts()).map((n) => n.trim());
  await page.locator(".home-skill").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive skill" }).click();
  await until(`focus moves to “${names[1]}”`, async () => (await focusedOn(page)) === names[1]);
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings the skill back", async () => (await page.locator(".home-skill .home-open").allInnerTexts()).map((n) => n.trim()).includes(names[0]!));
});

journey("Home: Back puts Home where it was scrolled, and focus on the row or tile he opened by the keyboard", async (page) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  const home = page.locator(".home");
  await page.locator(".home-skill").last().waitFor();
  await page.locator(".home-skill").last().scrollIntoViewIfNeeded();
  const want = await home.evaluate((el) => el.scrollTop);
  if (want < 40) throw new Error(`Home doesn't scroll at 480 high (${want})`);
  await page.locator(".home-skill .home-open").last().click();
  await page.locator(".skill-page").waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  await page.locator(".home-skill").last().waitFor();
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

journey("Home: ⌘-click and ⇧-click pick Continue reading rows, ⋯ acts on them all, Esc clears; a row dragged onto a sidebar skill is filed there, as in the source lists (F9, F10)", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  // Opened again within ten minutes: the library keeps the first time (`markOpened`), this device the last.
  await openSource(page, AGENTS);
  await page.getByRole("button", { name: /^Home/ }).click();
  const rows = page.locator(".home-read");
  await rows.nth(1).waitFor();
  if (!(await rows.nth(0).innerText()).startsWith(AGENTS)) throw new Error(`first is not the source he just left: ${await rows.nth(0).innerText()}`);
  const picked = () => page.locator(".home-read.sel").count();
  await rows.nth(0).click({ modifiers: ["Meta"] });
  await rows.nth(1).click({ modifiers: ["Shift"] });
  await until("⌘-click then ⇧-click pick two rows", async () => (await picked()) === 2);
  if (await page.locator(".doc-head").count()) throw new Error("a ⌘-click opened the source");
  await rows.nth(1).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive 2 sources" }).waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await until("Esc clears the pick", async () => (await picked()) === 0);
  // Dragged onto a skill it isn't under, a row is filed there.
  const title = (await rows.nth(0).locator(".title").innerText()).trim();
  const under = ((await ore("ls")) as { title: string; skills: string[] }[]).find((i) => i.title === title)!.skills;
  const targets = page.locator(".sidebar .side-item[data-drop-skill]:not([data-drop-skill=''])");
  const names = (await targets.allInnerTexts()).map((t) => t.trim());
  const ids = await targets.evaluateAll((els) => els.map((el) => el.getAttribute("data-drop-skill")!));
  const k = ids.findIndex((id) => !under.includes(id));
  if (k < 0) throw new Error(`no skill “${title}” isn't under`);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 480 });
  const from = (await rows.nth(0).locator(".thumb, .title").first().boundingBox())!;
  const to = (await targets.nth(k).boundingBox())!;
  await page.mouse.move(from.x + 4, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 4 });
  await page.locator(".row-ghost").waitFor();
  // Home scrolls under the drag: the pointer, not the row, says where he is.
  if (!(await page.locator(".home").evaluate((h) => ((h.scrollTop += 60), h.scrollTop)))) throw new Error("Home has nothing to scroll");
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await until("the skill under the pointer is lit", async () => (await targets.nth(k).getAttribute("class"))?.includes("drop-on") ?? false);
  await page.mouse.up();
  await page.getByText(`Filed “${title}” under ${names[k]}`).first().waitFor();
  await page.setViewportSize(size);
  if (await page.locator(".doc-head").count()) throw new Error("the drop opened the source");
  // ⌘Z takes it back off the skill.
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  await page.keyboard.press("Meta+KeyZ");
  await until("⌘Z takes the drop back", async () => !((await ore("show", id)) as { skills: string[] }).skills.includes(ids[k]!));
});

journey("Home: ⇧↓ grows the pick on Continue reading, a click on empty space drops it, a title's first letters select its row, and ⌥⌘R renames the focused row (D232, D234)", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  const rows = page.locator(".home-read");
  await rows.nth(1).waitFor();
  const picked = () => page.locator(".home-read.sel").count();
  const focused = () => page.evaluate(() => document.activeElement?.closest<HTMLElement>(".home-read")?.querySelector(".title")?.textContent ?? "");
  await rows.nth(0).locator(".home-open").focus();
  await page.keyboard.type(AGENTS.slice(0, 5));
  await until("typing a title's first letters selects its row", async () => (await focused()) === AGENTS);
  await page.waitForTimeout(1100);
  await page.keyboard.type(TESTING.slice(0, 6));
  await until("another title's letters move to its row", async () => (await focused()) === TESTING);
  const first = (await rows.nth(0).locator(".title").innerText()).trim();
  await rows.nth(0).locator(".home-open").focus();
  await page.keyboard.press("Shift+ArrowDown");
  await until("⇧↓ picks two rows", async () => (await picked()) === 2);
  const home = (await page.locator(".home").boundingBox())!;
  await page.mouse.click(home.x + home.width - 12, home.y + home.height - 12);
  await until("a click on empty space drops the pick", async () => (await picked()) === 0);
  if (await page.locator(".doc-head").count()) throw new Error("the click opened a source");
  await rows.nth(0).locator(".home-open").focus();
  await page.keyboard.press("Alt+Meta+KeyR");
  const field = rows.nth(0).locator("input");
  await field.waitFor();
  if ((await field.inputValue()) !== first) throw new Error(`⌥⌘R opened “${await field.inputValue()}”`);
  await page.keyboard.press("Escape");
  await rows.nth(0).locator(".home-open").focus();
  await page.keyboard.press("Shift+Meta+KeyA");
  await until("⇧⌘A archives the row and focus goes to the next", async () => (await page.locator(".home-read .title", { hasText: first }).count()) === 0 && (await page.evaluate(() => !!document.activeElement?.closest(".home-read, .home-skill"))));
  await page.keyboard.press("Meta+z");
  await page.locator(".home-read .title", { hasText: first }).waitFor();
  await rows.nth(0).locator(".home-open").click({ button: "right" });
  const shown = (await page.getByRole("menuitem", { name: /Rename/ }).innerText()).replace(/\s+/g, "");
  await page.keyboard.press("Escape");
  if (!shown.includes("⌘R")) throw new Error(`Home's menu shows no Rename key: “${shown}”`);
});

// WebKit leaves a clicked button unfocused, so the first ⇧↓ after a ⌘-click found no row to grow from (F45).
journey("Home: after a ⌘-click picks a row, the first ⇧↓ grows the pick (Finder)", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  // Today's numbers slow to come, as on a busy Mac: the rows wait for them, or Today grows over the rows' place
  // as they come and a click aimed at a row lands beside it (the ⌘-click picked nothing, CI 2026-11-13).
  await page.evaluate(() => ((window as any).__ORE_SLOW = { today: 800 }));
  await page.getByRole("button", { name: /^Home/ }).click();
  const rows = page.locator(".home-read");
  await rows.nth(1).waitFor();
  if (!(await page.locator(".home-goal").count())) throw new Error("Continue reading showed before Today, which then pushed it down");
  await page.evaluate(() => delete (window as any).__ORE_SLOW);
  await rows.nth(0).locator(".home-open").click({ modifiers: ["Meta"] });
  await until("⌘-click picks the row", async () => (await page.locator(".home-read.sel").count()) === 1);
  await page.keyboard.press("Shift+ArrowDown");
  await until("the first ⇧↓ picks two rows", async () => (await page.locator(".home-read.sel").count()) === 2);
}, "webkit");

journey("Home: focus put on a row after an archive never comes back later: a review he starts and leaves ends with it left alone", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-read").nth(1).waitFor();
  const titles = await page.locator(".home-read .title").allInnerTexts();
  await page.locator(".home-read").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await until(`focus moves to “${titles[1]}”`, async () => (await focusedOn(page)) === titles[1]);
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
    if ((await focusedOn(page)) === titles[1]) throw new Error("focus jumped back to the row the archive left it on, long after");
  } finally {
    await page.keyboard.press("Meta+z");
    await inLibrary(page, [titles[0]!]);
  }
});

journey("Home: archiving the only Continue reading row puts focus on what is left of Home, a skill tile, not <body>", async (page) => {
  await openSource(page, AGENTS);
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
  const rows = page.locator(".home-read");
  await rows.nth(1).waitFor();
  const titles = await page.locator(".home-read .title").allInnerTexts();
  try {
    for (let n = titles.length; n > 0; n--) {
      await rows.first().click({ button: "right" });
      await page.getByRole("menuitem", { name: /^Archive/ }).click();
      await until(`${n - 1} rows left`, async () => (await rows.count()) === n - 1);
    }
    const tiles = (await page.locator(".home-skill .home-open").allInnerTexts()).map((t) => t.trim());
    await until("focus is on a skill tile", async () => tiles.includes((await focusedOn(page)) ?? ""));
  } finally {
    for (let n = 0; n < titles.length; n++) await page.keyboard.press("Meta+z");
    await inLibrary(page, titles);
  }
});

journey("Home: a row opened by the keyboard gets focus back on Back only, not when Home is reached another way", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("button", { name: /^Home/ }).click();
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

journey("home: a reading row and a skill tile show ⋯ on hover; it opens their menu without opening them", async (page) => {
  await page.getByRole("button", { name: /^Home/ }).click();
  const row = page.locator(".home-read").first();
  await row.hover();
  await row.getByRole("button", { name: "Source actions" }).click();
  await page.getByRole("menuitem", { name: "Rename…" }).waitFor();
  await page.keyboard.press("Escape");
  await until("still on Home", async () => (await page.locator(".home-read").count()) > 0 && (await page.locator(".doc-head").count()) === 0);
  const tile = page.locator(".home-skill").first();
  await tile.hover();
  await tile.getByRole("button", { name: "Skill actions" }).click();
  await until("its menu is open", async () => (await page.getByRole("menuitem").count()) > 0);
  await page.keyboard.press("Escape");
  await until("still on Home", async () => (await page.locator(".home-skill").count()) > 0);
});

// #193 made a tile's name its one focusable control, and the arrows went on looking for focus on the tile.
journey("home: arrows move between skill tiles and Continue reading, from the focused name", async (page) => {
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-skill").nth(1).waitFor();
  const focused = () => page.evaluate(() => document.activeElement?.closest(".home-skill, .home-read")?.querySelector(".home-open")?.textContent ?? null);
  const names = await page.locator(".home .home-skill .home-open").allTextContents();
  await page.locator(".home-skill .home-open").first().focus();
  await page.keyboard.press("ArrowRight");
  await until("→ moves to the next tile", async () => (await focused()) === names[1]);
  if (!(await page.evaluate(() => document.activeElement?.classList.contains("home-open")))) throw new Error("focus is not on the tile's name");
  await page.keyboard.press("ArrowLeft");
  await until("← moves back", async () => (await focused()) === names[0]);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("ArrowDown");
  await until("an arrow with nothing focused picks the first", async () => (await focused()) !== null);
});

journey("Home: Done after meeting the goal keeps Continue reading still from its first paint (F125)", async (page) => {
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
    await page.locator(".home-goal-text p").filter({ hasText: "Goal met" }).waitFor();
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

journey("Home: two Continue reading rows picked with ⌘ show the pick's bar, as All sources does (Codex UX sweep 4, D283)", async (page) => {
  const rows = page.locator(".home-read .home-open");
  await rows.nth(1).waitFor();
  await rows.nth(0).click({ modifiers: ["Meta"] });
  await rows.nth(1).click({ modifiers: ["Meta"] });
  const bar = page.getByRole("toolbar", { name: "Actions for 2 picked sources" });
  await bar.waitFor({ timeout: 3000 });
  await bar.getByRole("button", { name: "Mark done" }).waitFor();
  await page.keyboard.press("Escape");
  await bar.waitFor({ state: "detached" });
});

// F2296 (learning week, 2026-12-22): with every skill in no collection, Home's one Skills group was
// cut by the two columns into two raised boxes, its heading alone on an empty box on the left. A box broken across
// columns has a rect per column.
journey("Home: one group of skills stays one raised box, its skills in two columns inside it", async (page) => {
  const skills = await ore("skills") as { id: string; collection?: string }[];
  try {
    for (const s of skills) if (s.collection) await ore("skills", "set", s.id, "--collection", "");
    await page.reload();
    const box = page.locator(".home-skill-col > div");
    await until("Home shows one group of skills", async () => await box.count() === 1 && await box.locator(".home-skill").count() > 2);
    const rects = await box.evaluate((e) => e.getClientRects().length);
    if (rects !== 1) throw new Error(`the Skills group is drawn as ${rects} boxes`);
    const lefts = new Set(await box.locator(".home-skill").evaluateAll((tiles) => tiles.map((t) => Math.round(t.getBoundingClientRect().left))));
    if (lefts.size !== 2) throw new Error(`the skills sit in ${lefts.size} columns, not two`);
  } finally {
    for (const s of skills) if (s.collection) await ore("skills", "set", s.id, "--collection", s.collection);
  }
});

/** Five more skills in Life, each with a source, so Home's skills fill two columns of unequal groups (D445). */
async function moreLifeSkills(page: Page) {
  const names = ["Baking", "Cooking", "Gardening", "Running", "Sleep"];
  const have = ((await ore("skills")) as { id: string; name: string }[]).map((s) => s.name);
  for (const name of names) if (!have.includes(name)) await ore("skills", "add", name, "--collection", "Life");
  const src = ((await ore("ls")) as { id: string; title: string; skills: string[] }[]).find((i) => i.title === AGENTS)!;
  await ore("edit", src.id, "--skills", [...new Set([...src.skills, ...names.map((n) => n.toLowerCase())])].join(","));
  await page.reload();
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home-skill", { hasText: "Sleep" }).waitFor();
}

const skillTiles = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".home .home-skill")].map((t) => {
    const r = t.getBoundingClientRect();
    return { name: t.querySelector(".home-open")!.textContent!, left: Math.round(r.left), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  }));

// D445 sets Home's skills in two columns, a collection whole in one. In WebKit a collection's gap below it (a bottom
// margin on a group that may not break) stopped the columns balancing: every collection stood in the left column
// and the right half of Home was empty.
journey("Home: skills in several collections fill both columns, none left empty (D445)", async (page) => {
  await moreLifeSkills(page);
  const tiles = await skillTiles(page);
  if (new Set(tiles.map((t) => t.left)).size < 2) throw new Error(`Home's skills stand in one column: ${JSON.stringify(tiles)}`);
  // The gap sits above each collection after the first, so a column's first one must still start level with the other's.
  const tops = [...new Set(tiles.map((t) => t.left))].map((left) => Math.min(...tiles.filter((t) => t.left === left).map((t) => t.top)));
  if (Math.max(...tops) - Math.min(...tops) > 1) throw new Error(`Home's two columns start at different heights: ${JSON.stringify(tops)}`);
});

// Month rehearsal, 2026-12-25: WebKit paints an element whose transform moves as if the columns weren't there, so
// the swelling gem of a skill in the right column stood loose under the left one, its own place empty.
journey("Home: a gem due today swells in its own tile, in the right column too", async (page) => {
  await moreLifeSkills(page);
  const gem = page.locator(".home-skill", { hasText: "Sleep" }).locator(".gem-ring .gem");
  await gem.scrollIntoViewIfNeeded();
  const lefts = (await skillTiles(page)).map((t) => t.left);
  const clip = (await gem.boundingBox())!;
  if (clip.x < Math.max(...lefts)) throw new Error("the skill is not in the right column");
  await gem.evaluate((g) => g.setAttribute("data-breathe", "true"));
  const shown = await page.screenshot({ clip });
  await gem.evaluate((g) => { g.style.visibility = "hidden"; });
  if (shown.equals(await page.screenshot({ clip }))) throw new Error("the swelling gem is not drawn where it stands");
});

// ↑↓ go to the nearest tile in the row above or below. In two columns whose collections end at different heights,
// ↓ on a collection's last tile in the left column went to the right column's tile beside the gap, skipping the
// left column's next collection, and ↑ from there did not come back.
journey("Home: ↓ and ↑ stay in a skill tile's own column (D445)", async (page) => {
  await moreLifeSkills(page);
  const tiles = await skillTiles(page);
  if (new Set(tiles.map((t) => t.left)).size < 2) throw new Error(`Home's skills stand in one column: ${JSON.stringify(tiles)}`);
  const focused = () => page.evaluate(() => document.activeElement?.closest(".home-skill")?.querySelector(".home-open")?.textContent ?? null);
  const wrong: string[] = [];
  for (const [i, t] of tiles.entries()) {
    for (const key of ["ArrowDown", "ArrowUp"] as const) {
      const column = tiles.filter((o) => Math.abs(o.left - t.left) < 2 && (key === "ArrowDown" ? o.top > t.bottom - 1 : o.bottom < t.top + 1));
      if (!column.length) continue;
      const want = column.sort((a, b) => (key === "ArrowDown" ? a.top - b.top : b.top - a.top))[0]!.name;
      await page.locator(".home .home-skill .home-open").nth(i).focus();
      await page.keyboard.press(key);
      const got = await focused();
      if (got !== want) wrong.push(`${key} from ${t.name} went to ${got}, not ${want}`);
    }
  }
  if (wrong.length) throw new Error(wrong.join("; "));
});

// Month rehearsal, 2026-12-26, course M11: it said "8 min left" over an empty progress line, as if he had stopped partway.
journey("Home: a course's next lesson, not opened yet, says its whole length, with no reading line", async (page) => {
  const { updateItemMeta } = (await import(join(import.meta.dir, "../../../../packages/core/src/items.ts"))) as { updateItemMeta: (lib: { root: string }, id: string, patch: (m: object) => object) => Promise<unknown> };
  const made: string[] = [];
  try {
    for (const n of [1, 2]) {
      const file = await textFile(`next-lesson-${n}.md`, `# Next lesson ${n}\n\n${"A lesson of some length, to be read through. ".repeat(100)}`);
      const { id } = (await ore("add", file, "--no-enrich")) as { id: string };
      made.push(id);
      await updateItemMeta({ root: LIB }, id, (m) => ({ ...m, course: { id: "next-course", title: "Next course", part: n }, ...(n === 1 && { status: "done", opened_at: new Date().toISOString() }) }));
    }
    await page.reload();
    const row = page.locator(".home-read").filter({ hasText: "Next lesson 2" });
    await row.waitFor();
    const left = await row.locator(".home-left").innerText();
    if (!/^\d+ min$/.test(left)) throw new Error(`a lesson never opened says "${left}"`);
    if (await row.locator(".thumb-line").count()) throw new Error("a lesson never opened has a reading line");
  } finally {
    for (const id of made) await ore("archive", id).catch(() => {});
  }
});
