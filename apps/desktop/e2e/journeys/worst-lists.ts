// The Mac's Home, sidebar and lists on the worst-case library (scripts/mock/seed-worst.ts): what a long name, a short
// one beside it, or an empty list did to them (`/break-ui`, 2026-12-27). One journey a screen; each measures what is
// drawn: boxes that don't meet, edges that are level, words that are whole.
import type { Locator, Page } from "playwright";
import { journey, ore, until } from "../harness";

const box = async (l: Locator) => {
  const b = (await l.first().boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};
/** Every finding of one screen at once, so a red run says all that is wrong. */
const none = (wrong: string[]) => { if (wrong.length) throw new Error(wrong.join("; ")); };
const width = async (page: Page, w: number, h = 800) => {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300); // the panes measure themselves
};
const AUTHOR = "بودكاست التعلّم";

journey("worst case: Home's skill groups are level and evenly spaced, two minutes stands beside Start review, and a ring's hint opens alone", async (page) => {
  const wrong: string[] = [];
  const letter = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "Q")!;
  await ore("edit", letter.id, "--author", AUTHOR);
  // Groups of two, two and four: WebKit breaks the columns between them where it kept the last one's margin.
  await ore("skills", "set", "machine-learning", "--collection", "Life");
  // No exercise here has been explained on two days: give each skill its ring.
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "today") return route.fallback();
    const response = await route.fetch(), json = (await response.json()) as { skills: object[] };
    await route.fulfill({ response, json: { ...json, skills: json.skills.map((s) => ({ ...s, shown: { explained: 1868, applied: 2400, used: 32, habit: 12, history: [] } })) } });
  });
  await page.reload();
  await page.locator(".home-short").waitFor();
  const by = page.locator(".home-by", { hasText: AUTHOR });
  await by.waitFor();

  // An author written right to left: the dot stands before the name, as before any other.
  const gap = await by.evaluate((el) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    return words.getBoundingClientRect().left - el.previousElementSibling!.getBoundingClientRect().right;
  });
  if (gap < 9) wrong.push(`${gap}px stand between an Arabic author and what is before it`);

  const groups = () => page.locator(".home-skill-col > div").evaluateAll((all) => all.map((g) => {
    const r = g.getBoundingClientRect();
    return { name: g.querySelector("h2")!.textContent!, left: Math.round(r.left), top: Math.round(r.top), head: Math.round(g.querySelector("h2")!.getBoundingClientRect().top), over: Math.round(g.querySelector("h2")!.getBoundingClientRect().top - r.top) };
  }));
  for (const w of [1280, 720]) {
    await width(page, w);
    const [go, short] = [await box(page.locator(".home-go")), await box(page.locator(".home-short"))];
    if (Math.abs(go.y - short.y) > 1 || short.x < go.right) wrong.push(`at ${w} "2 minutes" is not beside Start review`);
    const all = await groups();
    const columns = [...new Set(all.map((g) => g.left))].map((left) => Math.min(...all.filter((g) => g.left === left).map((g) => g.head)));
    if (columns.length !== (w > 760 ? 2 : 1)) wrong.push(`at ${w} the skills stand in ${columns.length} columns`);
    if (Math.max(...columns) - Math.min(...columns) > 1) wrong.push(`at ${w} the columns start at ${columns}`);
    if (new Set(all.map((g) => g.over)).size > 1) wrong.push(`at ${w} the room over each heading differs: ${all.map((g) => `${g.name} ${g.over}`)}`);
  }

  await width(page, 1280);
  const tile = page.locator(".home-skill", { has: page.locator(".home-shown") }).first();
  await tile.scrollIntoViewIfNeeded();
  await tile.locator(".home-open").hover();
  await page.locator(".skill-fan").waitFor();
  await tile.locator(".home-shown").hover();
  await page.locator(".hint").waitFor();
  await page.waitForTimeout(400); // past the fan's own delay
  if (await page.locator(".skill-fan").count()) wrong.push("the due questions stay open under the ring's hint");
  await page.mouse.move(2, 2);
  await page.locator(".skill-fan, .hint").first().waitFor({ state: "detached" });
  await tile.locator(".home-open").focus();
  for (let i = 0; i < 3 && !(await tile.locator(".home-shown").evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.waitForTimeout(800); // both hints' delays
  if (await page.locator(".skill-fan").count()) wrong.push("the due questions open on the focused ring");
  none(wrong);
});

journey("worst case: a long collection's name ends before its arrow, ⋯ and + when the keyboard is on it", async (page) => {
  const head = page.locator(".side-head", { hasText: "Continuing professional" });
  await head.waitFor();
  await page.keyboard.press("Tab"); // the keyboard is in use, so focus shows
  await head.locator(".side-label").focus();
  await until("its ⋯ and + show", async () => (await head.locator(".side-head-tools").evaluate((e) => getComputedStyle(e).opacity)) === "1");
  const [name, caret, tools] = [await box(head.locator(".side-label-text")), await box(head.locator(".caret")), await box(head.locator(".side-head-tools"))];
  if (name.right > caret.x + 1 || caret.right > tools.x + 1) throw new Error(`the name ends at ${name.right}, its arrow stands from ${caret.x} to ${caret.right}, its buttons from ${tools.x}`);
});

journey("worst case: All sources keeps a one-letter skill's name, its place while renaming, one bar, and an empty list on the page", async (page) => {
  const wrong: string[] = [];
  const rows = page.locator(".list .row");
  const sources = async () => { await page.keyboard.press("Meta+1"); await rows.first().waitFor(); };
  await sources();
  await width(page, 720);
  const c = page.locator(".list .row").first().locator(".chip", { hasText: /^C$/ }).locator(".chip-name");
  const cut = await c.evaluate((e) => e.scrollWidth - e.clientWidth);
  if (cut > 0) wrong.push(`at 720 the skill "C" is cut by ${cut}px`);
  await width(page, 1280);

  // Rename… swaps the title alone: the row and the ones under it stay where they are.
  const row = page.locator(".list .row").filter({ has: page.locator(".title", { hasText: /^Q$/ }) });
  const id = (await row.getAttribute("id"))!;
  const under = page.locator(`[id="${id}"] ~ .row, .row`).filter({ hasText: "Untitled" }).first();
  const [was, next] = [await box(row), await box(under)];
  await row.locator(".title").click({ button: "right", position: { x: 4, y: 8 } });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.locator(".row-rename").waitFor();
  const [now, after] = [await box(page.locator(`[id="${id}"]`)), await box(under)];
  if (Math.abs(now.height - was.height) > 1 || Math.abs(after.y - next.y) > 1) wrong.push(`renaming takes the row from ${was.height} to ${now.height}px and moves the next by ${after.y - next.y}px`);
  await page.keyboard.press("Escape");

  // A list with an Archived tab, narrowed to No skill: Row details stays on the tabs' line.
  const spare = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "Notes 1")!;
  await ore("archive", spare.id);
  await page.reload();
  await page.locator(".side-item", { hasText: "No skill" }).first().click();
  await page.locator(".source-bar", { hasText: "Archived" }).locator(".filter-tag").waitFor();
  for (const w of [1512, 1280, 900]) {
    await width(page, w);
    const [tabs, search, details] = [await box(page.locator(".source-bar .head-tabs")), await box(page.locator(".source-bar .filter")), await box(page.locator(".source-bar .view-menu"))];
    if (details.y > tabs.bottom || search.y > tabs.bottom || details.x < search.right || search.x < tabs.right) wrong.push(`at ${w} the bar breaks: tabs to ${tabs.right}, search ${search.x} to ${search.right}, Row details at ${details.x}, ${details.y}`);
  }
  await width(page, 1280);

  // A list with nothing in it says so in the middle of the page, never in a box at its corner.
  await page.getByLabel("Search sources").fill("zzzzqq");
  const said = page.locator(".list .empty-state", { hasText: "Nothing in To read" });
  await said.waitFor();
  const [list, words] = [await box(page.locator(".list")), await box(said)];
  if (Math.abs(words.x + words.width / 2 - (list.x + list.width / 2)) > 8 || words.y - list.y < 60) wrong.push(`the empty list's words stand at ${words.x}, ${words.y - list.y}px down a list ${list.width}px wide`);
  none(wrong);
});

journey("worst case: in a small window a post's title keeps the room, whatever its publication is called", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>The Proceedings of the International Society for the Learning Sciences</title><link>http://localhost/</link><item><title>Why the second try matters more</title><link>http://localhost/second.html</link><pubDate>${day}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.getByRole("button", { name: /^Feed/ }).click();
    const title = page.locator(".row.post", { hasText: "Why the second try" }).locator(".title");
    await title.waitFor();
    await width(page, 720);
    const [wide, height] = await title.evaluate((e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]);
    if (wide! > 1 || height! > 1) throw new Error(`the title is cut: ${wide}px across, ${height}px down`);
  } finally {
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("worst case: a skill's proof counts fit beside its goal", async (page) => {
  const wrong: string[] = [];
  // Every count at its longest, so they have the least room they ever get.
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "stats") return route.fallback();
    const response = await route.fetch();
    const json = ((await response.json()) as { strength: object }[]).map((s) => ({ ...s, shown: { explained: 1868, applied: 2400, used: 32, habit: 12, history: [] } }));
    await route.fulfill({ response, json });
  });
  await page.locator(".side-main", { hasText: "Machine Learning" }).first().click();
  const level = page.locator(".skill-shown .shown-counts > span", { hasText: "Explained 1868" });
  for (const w of [720, 800, 900, 1280, 1728]) {
    await width(page, w);
    await level.waitFor();
    if (await page.locator(".desk-head-row").evaluate((e) => e.scrollWidth > e.clientWidth)) wrong.push(`at ${w} the header's first line runs out of the window`);
    // What is in the bar above it stands side by side, whole or gone (F3232).
    const over = await page.locator(".desk-bar").evaluate((bar) => {
      const shown = [...bar.querySelectorAll(".skill-badge, .skill-name button, .skill-importance, .desk-tabs")].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      return shown.some((r, i) => i > 0 && r.left < shown[i - 1]!.right - 1);
    });
    if (w >= 1280 && (await page.locator(".desk-bar .skill-name button").evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width > e.clientWidth - 11; }))) wrong.push(`at ${w} the name is cut with room to spare`);
    if (over) wrong.push(`at ${w} the bar's name, importance and tabs lie over each other`);
    const lines = await level.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(e.getBoundingClientRect().height / Math.max(...[...r.getClientRects()].map((x) => x.height))); });
    if (lines > 1) wrong.push(`at ${w} the level takes ${lines} lines`);
  }
  none(wrong);
});
