// The iPhone's screens on the `worst` library (seed-worst.ts): every value at its realistic limit, and iOS's largest
// text on the smallest iPhone. One journey a screen, measured as he sees it: nothing over anything else, nothing cut.
import type { Locator, Page } from "playwright";
import { doubleTap, journey, layout, phoneSource, phoneTab, pointAt, press, skillSheet, slid, tap, until } from "../harness";

const PAPER = "The effects of distributed practice";
const FULL = "Everything a page can hold";
const largest = (page: Page) => page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
const small = (page: Page) => page.setViewportSize({ width: 375, height: 667 });
/** What `inner` holds that runs past the box of the `outer` it is in, or comes nearer its side than `clear`. */
const outOf = (outer: Locator, inner: string, clear = 0) => outer.evaluateAll((all, [inner, clear]) => all.flatMap((o) => {
  const b = o.getBoundingClientRect(), range = document.createRange();
  return [...o.querySelectorAll(inner as string)].filter((i) => i.getClientRects().length).flatMap((i) => {
    range.selectNodeContents(i);
    const r = i.matches("svg") || !i.textContent ? i.getBoundingClientRect() : range.getBoundingClientRect(), c = clear as number;
    return r.left < b.left + c || r.right > b.right - c || r.top < b.top || r.bottom > b.bottom ? [`${o.textContent?.trim().slice(0, 20)}: ${[r.left - b.left, b.right - r.right, r.top - b.top, b.bottom - r.bottom].map(Math.round).join(", ")}`] : [];
  });
}), [inner, clear] as const);
/** Left edges of a wrapping row's lines. */
const lineStarts = (row: Locator) => row.evaluateAll((all) => {
  const lines = new Map<number, number>();
  for (const e of all) { const r = e.getBoundingClientRect(), y = Math.round(r.top); lines.set(y, Math.min(lines.get(y) ?? 1e4, Math.round(r.left))); }
  return [...lines.values()];
});

journey("phone, worst case: at the largest text Today's skills stand clear of each other, their names up to their level", async (page) => {
  await page.locator(".home-skill").first().waitFor();
  await largest(page);
  const rows = await page.locator(".home-skill").evaluateAll((all) => all.map((e) => {
    const n = e.querySelector(".home-skill-name")!.getBoundingClientRect(), level = e.querySelector(".home-level")!.getBoundingClientRect();
    return { name: e.textContent!.slice(0, 20), top: n.top, bottom: n.bottom, spare: level.left - n.right };
  }));
  if (!rows.some((r) => r.bottom - r.top > 52)) throw new Error("no skill's name is taller than a row's 52 pt: this journey tests nothing");
  rows.forEach((r, i) => {
    if (i && r.top < rows[i - 1]!.bottom) throw new Error(`“${r.name}” lies ${Math.round(rows[i - 1]!.bottom - r.top)} pt over the name above it`);
  });
  const spare = rows.filter((r) => r.spare > 24);
  if (spare.length) throw new Error(`“${spare[0]!.name}” leaves ${Math.round(spare[0]!.spare)} pt empty before its level`);
}, "phone");

journey("phone, worst case: Skills stands on the same margins as Sources, and a tap outside a skill's menu only closes it", async (page) => {
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources button").first().waitFor();
  const edge = (sel: string) => page.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  const sources = await edge(".phone-sources section");
  await phoneTab(page, "Skills");
  const rows = page.locator(".phone-skills section button");
  await rows.first().waitFor();
  const skills = await edge(".phone-skills section");
  if (skills !== sources) throw new Error(`Skills' groups start at ${skills}, Sources' at ${sources}`);
  await press(page, rows.first());
  const menu = page.getByRole("menu");
  await menu.waitFor();
  await page.waitForTimeout(400);
  // On another skill's row, clear of the menu.
  const at = await rows.evaluateAll((all) => {
    for (const e of all.slice(1)) {
      const r = e.getBoundingClientRect(), m = document.querySelector("[role=menu]")!.getBoundingClientRect(), [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      if (y < innerHeight - 120 && (y < m.top || y > m.bottom)) return [x, y];
    }
  });
  if (!at) throw new Error("the menu covers every other skill");
  await page.touchscreen.tap(at[0]!, at[1]!);
  await menu.waitFor({ state: "detached" });
  await page.waitForTimeout(500);
  if (await page.locator(".phone-skill").count()) throw new Error("the tap that closed the menu also opened the skill under it");
  await page.touchscreen.tap(at[0]!, at[1]!); // The next tap is a real one.
  await page.locator(".phone-skill").waitFor();
}, "phone");

journey("phone, worst case: a skill's title breaks between words, its shelf keeps authors to a line, and a tap outside its strength only closes it", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Industrial-Organizational" }));
  const title = page.locator(".skill-hero h1");
  await title.waitFor();
  // Each word on one line: at 34 pt "Organizational" left its last letter to the next.
  const broken = () => title.evaluate((h) => {
    const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), range = document.createRange(), out: string[] = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode())
      for (const m of n.nodeValue!.matchAll(/[^\s-]+/g)) {
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.push(m[0]);
      }
    return out;
  });
  if ((await broken()).length) throw new Error(`the title breaks inside ${await broken()}`);
  await small(page);
  await largest(page);
  await until("the title's words whole at the largest text on the smallest iPhone", async () => !(await broken()).length);
  await page.evaluate(() => document.documentElement.style.removeProperty("--type"));
  await tap(page, page.locator(".skill-strength-line"));
  await page.locator(".strength-pop").waitFor();
  await page.waitForTimeout(300);
  await tap(page, page.locator(".phone-skill-tools button").filter({ hasText: "Reading" }));
  await page.locator(".strength-pop").waitFor({ state: "detached" });
  await page.waitForTimeout(500);
  if (await page.locator(".phone-sheet").count()) throw new Error("the tap that closed the strength also opened Sources under it");
  const sheet = await skillSheet(page, "Reading");
  const card = sheet.locator(".shelf-card small").filter({ hasText: "Vaswani" }).first();
  const lines = await card.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize)));
  if (lines > 1) throw new Error(`fifteen authors take ${lines} lines on the shelf`);
}, "phone");

journey("phone, worst case: the paper's skills wrap to the title's edge, and a 2,000-letter note stops where Collected cuts it", async (page) => {
  await phoneSource(page, PAPER);
  await slid(page);
  const starts = await lineStarts(page.locator(".phone-reader .chips").first().locator(".chip"));
  if (starts.length < 2) throw new Error("the skills fit on one line: this journey tests nothing");
  const text = await page.locator(".phone-reader .doc-title, .phone-reader h1").first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  // The first line follows the date.
  if (starts.slice(1).some((x) => x !== text)) throw new Error(`the title starts at ${text}, the lines of skills under it at ${starts.slice(1).join(" and ")}`);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await tap(page, page.getByRole("button", { name: /^Highlights/ }));
  await page.locator(".cp-note").first().waitFor();
  await layout(page, "phone-worst-collected");
}, "phone");

journey("phone, worst case: at the largest text a highlight's kinds fit their buttons, a table's column covers from a 44 pt tap, and Finish shows no scrap of the hidden source", async (page) => {
  await small(page);
  await phoneSource(page, FULL);
  // Covered, the table changes, and the every-control sweep looks at the screen it is on: the cover's own tap with it.
  const cover = page.locator(".doc .col-cover").first();
  await cover.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await tap(page, cover);
  await page.locator(".doc td.covered").first().waitFor();
  await page.waitForTimeout(500);
  await page.locator(".reader-scroll").evaluate((e) => e.scrollTo(0, 0));
  await largest(page);
  await page.locator(".doc p").first().evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(500);
  const word = await pointAt(page, "remembered");
  await doubleTap(page, word.x, word.y);
  await page.locator(".popup .intents").waitFor();
  await page.waitForTimeout(300);
  const out = await outOf(page.locator(".popup .intents .intent"), "svg, span", 1);
  if (out.length) throw new Error(`a kind's icon, name or tick runs out of its button (left, right, top, bottom): ${out.join("; ")}`);
  await page.evaluate(() => document.documentElement.style.removeProperty("--type"));
  await page.keyboard.press("Escape");
  await page.locator(".reader-scroll").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await tap(page, page.locator(".phone-finish button"));
  await page.getByRole("button", { name: "Just mark done" }).waitFor();
  await page.waitForTimeout(500);
  if (await page.getByText("Source hidden while you answer").count()) throw new Error("Finish shows the Mac's “Source hidden while you answer”");
}, "phone");

journey("phone, worst case: Review's four ratings stand clear of each other at the largest text, and Keep going stands clear of Done", async (page) => {
  await small(page);
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  const pick = page.locator(".review-pick");
  await tap(page, pick.getByRole("button", { name: "Deselect all" }));
  await tap(page, pick.locator(".pick-row").filter({ hasText: "Vietnamese" }));
  await tap(page, pick.getByRole("button", { name: /^Start review/ }));
  await largest(page);
  await tap(page, page.getByRole("button", { name: "No idea" }));
  const rates = page.locator(".review-rate button");
  await rates.nth(3).waitFor();
  await page.waitForTimeout(500);
  const names = await rates.evaluateAll((all) => all.map((b) => {
    const r = document.createRange();
    r.selectNodeContents(b);
    const { left, right } = r.getBoundingClientRect();
    return [Math.round(left), Math.round(right)] as const;
  }));
  const gaps = [names[0]![0], ...names.slice(1).map(([left], i) => left - names[i]![1]), await page.evaluate(() => innerWidth) - names.at(-1)![1]];
  if (gaps.some((g) => g < 8)) throw new Error(`the ratings' names touch each other or the screen's edge: ${JSON.stringify(gaps)}`);
  await page.evaluate(() => document.documentElement.style.removeProperty("--type"));
  await tap(page, rates.filter({ hasText: "Good" }));
  const [more, done] = [page.locator(".review-end").getByRole("button", { name: "Keep going" }), page.locator(".review-end").getByRole("button", { name: "Done" })];
  await more.waitFor();
  await page.waitForTimeout(1500); // the end screen's rise
  const [a, b] = [(await done.boundingBox())!, (await more.boundingBox())!];
  const gap = Math.round(b.y - a.y - a.height);
  if (gap < 8) throw new Error(`Keep going starts ${gap} pt under Done`);
}, "phone");

journey("phone, worst case: at the largest text the Select bar says how many are picked in full, its actions on screen", async (page) => {
  await small(page);
  await phoneTab(page, "Sources");
  await tap(page, page.getByRole("button", { name: "Select", exact: true }));
  await tap(page, page.locator(".phone-sources .phone-title").nth(1));
  await largest(page);
  const n = page.locator(".pick-bar .pick-n");
  await n.waitFor();
  await page.waitForTimeout(400);
  const cut = await n.evaluate((e) => e.scrollWidth - e.clientWidth);
  if (cut > 0) throw new Error(`“${await n.textContent()}” is cut by ${cut} pt`);
  await layout(page, "phone-worst-select");
}, "phone");

journey("phone, worst case: a library with nothing in it opens on one same button, and Skills on no empty box", async (page) => {
  await page.evaluate(async () => {
    const core = (await import("/src/phone/core.ts" as string)) as { run: <T>(args: string[], input: string | null) => Promise<T> };
    for (const i of await core.run<{ id: string }[]>(["ls", "--json"], null)) await core.run(["archive", i.id, "--json"], null);
    for (const s of await core.run<{ id: string }[]>(["skills", "--json"], null)) await core.run(["skills", "rm", s.id, "--json"], null);
    await ((await import("/src/phone/fs.ts" as string)) as { saved: () => Promise<void> }).saved(); // a write lands in the background
  });
  await page.reload();
  await page.locator(".phone-app").waitFor();
  const look = async () => {
    const b = page.getByRole("button", { name: "Add your first source" });
    await b.waitFor();
    return b.evaluate((e) => [e.getBoundingClientRect().height, getComputedStyle(e).fontSize].join(" pt, "));
  };
  const today = await look();
  await phoneTab(page, "Sources");
  const sources = await look();
  if (today !== sources) throw new Error(`Add your first source is ${today} on Today and ${sources} on Sources`);
  await phoneTab(page, "Skills");
  await page.locator(".phone-skills").getByRole("button", { name: "New skill" }).waitFor();
  const boxes = await page.locator(".phone-skills section").allInnerTexts();
  if (boxes.length) throw new Error(`Skills with no skill shows a box holding only “${boxes.join()}”`);
}, "phone");
