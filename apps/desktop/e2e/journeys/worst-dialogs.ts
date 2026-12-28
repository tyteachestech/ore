// The Mac's boxes and menus on the `worst` library (scripts/mock/seed-worst.ts): ⌘K, Add, Settings, the skill and
// exercise lists, a pick of sources and a try's page, with long names, eight skills on one source and 240 exercises,
// at the window's smallest size. What `/break-ui` found there on 2026-12-27, measured as he sees it.
import type { Locator, Page } from "playwright";
import { journey, ore, until, skillTab } from "../harness";

const SMALL = { width: 720, height: 600 };
const LONG = "Industrial-Organizational Psychology & Workplace Wellbeing Assessment";
const box = async (l: Locator) => (await l.boundingBox())!;
/** Its words don't all fit in it. */
const cut = (l: Locator) => l.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
const lines = (l: Locator) => l.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((b) => Math.round(b.bottom / 8))).size; });
const settings = async (page: Page, tab: string) => {
  await page.keyboard.press("Meta+,");
  await page.getByRole("tab", { name: tab, exact: true }).click();
};
const act = async (page: Page, on: Locator, name: RegExp) => {
  await on.click({ button: "right" });
  await page.getByRole("menuitem", { name }).click();
};

journey("worst case: ⌘K keeps a found name in one piece, a long question on one line, and a book's headings without their marks", async (page) => {
  await page.locator(".home-today").waitFor();
  await page.keyboard.press("Meta+k");
  const field = page.locator(".panel-input");
  for (const [typed, name] of [["ind", LONG], ["ngọc", "Đặng Thị Ngọc Hân's Vietnamese lessons"]] as const) {
    await field.fill(typed);
    const row = page.locator("[cmdk-item]", { hasText: name }).first();
    const mark = row.locator("mark").first();
    await mark.waitFor();
    // The letters either side of the mark touch it.
    const gap = await mark.evaluate((m) => {
      const at = m.getBoundingClientRect(), r = document.createRange();
      const w = document.createTreeWalker(m.closest("[cmdk-item]")!, NodeFilter.SHOW_TEXT);
      let after: Node | null = null;
      while ((after = w.nextNode())) if (m.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING && !m.contains(after)) break;
      r.setStart(after!, 0); r.setEnd(after!, 1);
      return r.getBoundingClientRect().left - at.right;
    });
    if (Math.abs(gap) > 1) throw new Error(`“${name}” is split ${gap}px after “${typed}”`);
  }
  await field.fill("Can you find the article about how distributed practice and retrieval difficulty interact over a twelve-month follow-up, the one Ana sent me");
  const ask = page.locator("[cmdk-item]", { hasText: "Ask your library" });
  await ask.waitFor();
  if ((await lines(ask)) > 1) throw new Error("the long question wraps in its row");
  await field.fill("spread over days");
  const hit = page.locator("[cmdk-item]", { hasText: "Mind: Volume II" }).first();
  await hit.locator(".sub mark").first().waitFor();
  const said = await hit.locator(".sub").first().innerText();
  if (/#/.test(said) || !said.includes("Chapter 1")) throw new Error(`the book's line reads “${said}”`);
});

journey("worst case: at the smallest window Settings keeps × and every section in view, a long plan ends in … and reads whole on hover, and the shortcut groups stand apart", async (page) => {
  await page.setViewportSize(SMALL);
  const plan = "I have walked Aleksandra Wiśniewska-Kowalczyk to school and made the first coffee";
  await settings(page, "Review");
  const field = page.getByLabel("After what do you review?");
  await field.fill(plan);
  await field.press("Enter");
  const cutBy = await field.evaluate((e) => getComputedStyle(e).textOverflow);
  if (cutBy !== "ellipsis") throw new Error("the plan is cut mid-letter");
  await field.hover();
  await page.locator(".hint", { hasText: plan.slice(0, 80) }).first().waitFor();
  await page.getByRole("tab", { name: "Keyboard shortcuts" }).click();
  const sheet = await box(page.locator(".settings-sheet"));
  for (const [what, l] of [["×", page.getByLabel("Close settings")], ["General", page.getByRole("tab", { name: "General" })], ["Keyboard shortcuts", page.getByRole("tab", { name: "Keyboard shortcuts" })]] as const) {
    const b = await box(l);
    if (b.x < sheet.x || b.x + b.width > sheet.x + sheet.width) throw new Error(`${what} runs from ${b.x} to ${b.x + b.width}, outside the sheet (${sheet.x} to ${sheet.x + sheet.width})`);
  }
  const groups = page.locator(".keys-body section");
  const room = (await box(groups.nth(1).locator("h3"))).y - (await groups.nth(0).evaluate((s) => s.lastElementChild!.getBoundingClientRect().bottom));
  if (room < 16) throw new Error(`a group of shortcuts starts ${room}px under the last row of the one before`);
});

journey("worst case: the Add box with five skills names two and counts the rest, says a refused page whole, and shows when Add is off", async (page) => {
  await page.setViewportSize(SMALL);
  await page.locator(".home-today").waitFor();
  await page.keyboard.press("Meta+n");
  const add = page.locator(".add-box .panel-foot button", { hasText: "Add" });
  const look = () => add.evaluate((e) => { const s = getComputedStyle(e); return `${s.opacity} ${s.backgroundColor}`; });
  const off = await look();
  await add.hover({ force: true });
  await Bun.sleep(200);
  if ((await look()) !== off) throw new Error("Add lights under the pointer while it is off");
  await page.keyboard.press("Tab");
  const rows = page.locator(".skill-picker [cmdk-item]");
  for (let i = 0; i < 5; i++) await rows.nth(i).click();
  await page.keyboard.press("Escape");
  await page.locator(".skill-picker").waitFor({ state: "detached" });
  const site = Bun.serve({ port: 0, fetch: () => new Response("<html><head><title>Just a moment...</title></head><body><p>Checking your browser. Verify you are human.</p></body></html>", { headers: { "content-type": "text/html" } }) });
  try {
    await page.getByLabel("Link, file path or text").fill(`http://localhost:${site.port}/wall`);
    const why = page.locator(".add-box .add-what");
    await why.getByText("Can’t read this page").waitFor();
    if (await cut(why)) throw new Error("“Can’t read this page” is cut");
  } finally {
    site.stop(true);
  }
  await until("Add is on", async () => (await look()) !== off);
  const names = page.locator(".add-box .chips > .chip .chip-name");
  if ((await names.count()) !== 2) throw new Error(`the box names ${await names.count()} skills`);
  for (const n of await names.all()) if ((await box(n)).width < 8) throw new Error(`“${await n.textContent()}” is cut to nothing`);
  // The three it only counts are named by the hint, and the picker lists all five first.
  const more = page.locator(".add-box .chip-more");
  if ((await more.textContent()) !== "+3") throw new Error(`the box counts ${await more.textContent()}`);
  await page.locator(".add-box .chips-button").hover();
  await page.locator(".hint", { hasText: "Machine Learning" }).filter({ hasText: "Change skills" }).waitFor();
});

journey("worst case: a source's skills show one hint, with every name and what a click does; the lists longer than their box fade", async (page) => {
  await page.keyboard.press("Meta+1");
  const row = page.locator("main .row").filter({ has: page.locator(".chip-more") }).first();
  for (const on of [".chip", ".chip-more"]) {
    await page.mouse.move(2, 2);
    await page.locator(".hint").waitFor({ state: "detached" });
    await row.locator(on).first().hover();
    await page.locator(".hint", { hasText: "Change skills" }).waitFor();
    await Bun.sleep(300); // a second one came up with the first
    const hints = page.locator(".hint");
    if ((await hints.count()) !== 1) throw new Error(`${await hints.count()} hints over ${on}`);
    const said = await hints.innerText();
    for (const n of [LONG, "Public Speaking"]) if (!said.includes(n)) throw new Error(`the hint leaves out ${n}: ${said}`);
  }
  // Icons alone show every skill, evenly apart.
  await page.evaluate(() => void (document.documentElement.dataset.chips = "icon"));
  const at = await row.locator(".chip:not(.chip-more)").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })));
  const gaps = at.slice(1).map((r, i) => Math.round(r.left - at[i]!.right));
  if (gaps.length < 2 || new Set(gaps).size > 1) throw new Error(`the skill icons stand ${gaps.join(", ")}px apart`);
  await page.evaluate(() => void (document.documentElement.dataset.chips = "name"));
  // The menus and lists with a role are the sweep's to check (controls.ts, "hard cut"): this opens the long ones.
  await row.locator(".chips-button").click();
  await page.locator(".skill-picker [cmdk-item]").first().waitFor();
  await Bun.sleep(400);
  await page.keyboard.press("Escape");
  await settings(page, "Review");
  await page.getByRole("button", { name: /remind/i }).first().click();
  await page.locator(".settings-times").waitFor();
  await Bun.sleep(400);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await act(page, page.locator(".sidebar div.side-item", { hasText: "Machine Learning" }), /^Edit exercises/);
  await page.locator(".exercise-row").nth(20).waitFor();
  const fade = () => page.locator(".panel.exercises").evaluate((e) => { const s = getComputedStyle(e, "::after"); return s.content === "none" ? "no fade" : s.opacity; });
  await until("the exercises fade at the foot", async () => (await fade()) === "1");
  await page.locator(".panel.exercises").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await until("the fade goes at the end", async () => (await fade()) === "0");
});

journey("worst case: at the smallest window the pick bar stays on the list it acts on, clear of the mole, and a try's way back keeps one line", async (page) => {
  await page.setViewportSize(SMALL);
  await page.keyboard.press("Meta+1");
  const bar = page.locator(".pick-bar");
  // Home has a bar of its own.
  for (const [open, titles] of [["Meta+0", ".home-read .home-open"], ["Meta+1", ".row .title"]] as const) {
    await page.keyboard.press(open);
    for (const i of [0, 1]) await page.locator(`main ${titles}`).nth(i).click({ modifiers: ["Meta"] });
    await bar.waitFor();
    await until("the bar has settled", () => bar.evaluate((e) => e.getAnimations().length === 0));
    const [b, main, mole] = [await box(bar), await box(page.locator("main.main")), await box(page.locator(".tutor-bubble"))];
    if (b.x < main.x || b.x + b.width > mole.x) throw new Error(`on ${open} the bar runs from ${b.x} to ${b.x + b.width}: the list starts at ${main.x}, the mole at ${mole.x}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const [w, m] = [await box(bar), await box(page.locator("main.main"))];
  if (Math.abs(w.x + w.width / 2 - (m.x + m.width / 2)) > 1) throw new Error(`the bar's middle is ${w.x + w.width / 2}, the list's ${m.x + m.width / 2}`);
  await page.keyboard.press("Escape");

  const skill = ((await ore("skills")) as { id: string; name: string }[]).find((s) => s.name === LONG)!;
  const tried = (await ore("try", "--skill", skill.id, "--plan", "Quiz myself on Monday")) as { id: string };
  await ore("try", tried.id, "--pick");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Industrial" }).first().click();
  await page.setViewportSize(SMALL);
  await skillTab(page, "Tries");
  await page.locator(".desk-one[data-kind=try] h1").waitFor();
  const cut = await page.locator(".desk-bar").evaluate((e) => e.scrollWidth - e.clientWidth);
  if (cut > 0) throw new Error(`the skill page's bar runs ${cut}px past its end`);
  for (const t of await page.locator(".desk-tabs [role=tab]").all()) if ((await lines(t)) > 1) throw new Error(`“${await t.textContent()}” wraps`);
});

journey("one source: deleting its skill asks about it, not them", async (page) => {
  const skill = (await ore("skills", "add", "Sourdough")) as { id: string };
  await ore("snippet", "--text", "Feed the starter the night before.", `--skill=${skill.id}`, "--no-enrich");
  await page.reload();
  await act(page, page.locator(".sidebar div.side-item", { hasText: "Sourdough" }), /^Delete skill/);
  const ask = page.getByRole("alertdialog");
  await ask.waitFor();
  const said = await ask.innerText();
  if (/\b(them|they)\b/i.test(said) || !/Keep it\s+It stays in All sources/.test(said) || !said.includes("Archive it")) throw new Error(said);
});
