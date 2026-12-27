// The Reader, Review and Finish on the `worst` library (scripts/mock/seed-worst.ts): a paper with fifteen authors and a
// two-line-long title, a wide table, a 380-letter question, a page as narrow as the window lets it be. Each journey is
// one screen, and measures what he sees: what is whole, what lines up, what he can reach.
import type { Page } from "playwright";
import { journey, openSource, pointAt } from "../harness";
import { box, dateBesideNames, down, PAPER, renameFrom } from "../worst";

/** Where the text itself starts, not its box. */
const textLeft = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => {
  const r = document.createRange();
  r.selectNodeContents(el);
  return Math.min(...[...r.getClientRects()].map((c) => c.left));
});
journey("worst case: the Reader's head, highlight popup, Rename and Find hold at a wide window and the narrowest", async (page) => {
  await page.setViewportSize({ width: 720, height: 700 }); // in a wide list the middle of its row is a skill's icon
  await openSource(page, PAPER);
  for (const width of [1280, 720]) {
    await page.setViewportSize({ width, height: 700 });
    await page.waitForTimeout(400);
    const middle = (sel: string) => box(page, sel).then((b) => b.y + b.height / 2);
    const line = await middle(".side-toggle");
    for (const sel of [".nav-arrows button", ".reader-tools .width-toggle", ".panel-toggle"]) {
      const m = await middle(sel);
      if (Math.abs(m - line) > 1.5) throw new Error(`at ${width} ${sel} sits ${(m - line).toFixed(1)}px off the sidebar button's line (F-new-reader-tools-line)`);
    }
    await dateBesideNames(page);

    const at = await pointAt(page, "In part 1, practice");
    await page.mouse.click(at.x, at.y);
    await page.locator(".popup").waitFor();
    await page.waitForTimeout(400);
    const pane = await box(page, ".reader-scroll"), popup = await box(page, ".popup");
    if (popup.x < pane.x || popup.right > pane.right) throw new Error(`at ${width} the highlight popup runs ${Math.round(popup.x)} to ${Math.round(popup.right)}, the text's pane ${Math.round(pane.x)} to ${Math.round(pane.right)} (F-new-popup-narrow)`);
    for (const b of await page.locator(".popup .intents .intent").all()) {
      const r = (await b.boundingBox())!, wide = await b.evaluate((e) => e.scrollWidth - e.clientWidth);
      if (r.x < popup.x || r.x + r.width > popup.right || wide > 1) throw new Error(`at ${width} “${await b.innerText()}” does not fit the highlight popup`);
    }
    await page.keyboard.press("Escape");
    await page.locator(".popup").waitFor({ state: "detached" });

    await down(page, 1800);
    await renameFrom(page, () => page.keyboard.press("Meta+Alt+r"), ".title-edit", "Escape");
    await renameFrom(page, async () => {
      await page.getByRole("button", { name: "Source actions" }).click();
      await page.getByRole("menuitem", { name: "Edit author…" }).click();
    }, ".author-edit", "Enter");
  }
  // Still at the narrowest, where the find bar is as wide as the text: stepping back, each match is clear of it.
  await down(page, 0);
  await page.keyboard.press("Meta+f");
  await page.keyboard.type("practice");
  await page.locator(".find-count").filter({ hasText: /\/\d/ }).waitFor();
  for (let i = 0; i < 14; i++) await page.keyboard.press("Enter");
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Shift+Enter");
    await page.waitForTimeout(120);
    const under = await page.evaluate(() => {
      const r = ([...((CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("find-on") ?? [])][0])!.getBoundingClientRect();
      const b = document.querySelector(".find-bar")!.getBoundingClientRect();
      return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
    });
    if (under) throw new Error(`match ${await page.locator(".find-count").innerText()} is under the find bar (F-new-find-under-bar)`);
  }
  await page.keyboard.press("Escape");
  // The names cut there are read whole on hover.
  await page.setViewportSize({ width: 1280, height: 800 });
  await down(page, 0);
  await page.locator(".doc-head button.by").hover();
  await page.locator(".hint").filter({ hasText: "王秀英" }).filter({ hasText: "Edit author" }).waitFor();
});

journey("worst case: in a wide table a sentence keeps a width it can be read at, and what stands over the text starts where the title does", async (page) => {
  await openSource(page, "Everything a page can hold");
  const notes = await page.locator(".doc table td").filter({ hasText: "the most effective" }).evaluate((td) => ({ w: td.getBoundingClientRect().width, lines: Math.round((td.getBoundingClientRect().height - 8) / parseFloat(getComputedStyle(td).lineHeight)) }));
  if (notes.lines > 3) throw new Error(`the table's Notes column is ${Math.round(notes.w)}px wide and ${notes.lines} lines deep (F-new-table-sentence)`);
  const head = page.locator(".preq-head.failed");
  await head.waitFor();
  const [words, title] = [await textLeft(page, ".preq-head.failed"), await textLeft(page, ".doc-head h1")];
  if (Math.abs(words - title) > 1) throw new Error(`“What do you already know?” starts ${Math.round(words - title)}px from the title's left edge (F-new-preq-left)`);
});

journey("worst case: What to review shows a skill's name, a long question opens with its box in view, and his whole answer shows after it", async (page) => {
  await page.setViewportSize({ width: 720, height: 700 });
  await page.locator(".home-today").waitFor();
  await page.keyboard.press("Meta+r");
  const rows = page.locator(".review-pick .pick-row");
  await rows.first().waitFor();
  // No row here has a gem to win back: its column takes no room from the names.
  const gap = await rows.first().evaluate((row) => row.getBoundingClientRect().right - Math.max(...[...row.querySelectorAll(".pick-gems > span")].map((e) => e.getBoundingClientRect().right)));
  if (gap > 40) throw new Error(`an empty column ${Math.round(gap)}px wide stands after the gems while a name is cut (F-new-pick-names)`);
  await rows.filter({ has: page.locator(".name", { hasText: /^C$/ }) }).click({ modifiers: ["Alt"] });
  await page.locator(".review-pick").getByRole("button", { name: /^Start review/ }).click();
  const q = page.locator(".review-q");
  await q.waitFor();
  if (!(await q.innerText()).startsWith("A colleague")) await page.keyboard.press("Meta+l"); // the skill's other one came first
  await q.filter({ hasText: "A colleague" }).waitFor();
  await page.waitForTimeout(600);
  const field = await box(page, ".quiz-answer"), bar = await box(page, ".review-bar"), first = await box(page, ".review-q"), body = await box(page, ".review-body");
  if (field.bottom > bar.y) throw new Error(`the box he answers in runs ${Math.round(field.bottom - bar.y)}px under the bar (F-new-review-field)`);
  if (first.y < body.y - 6) throw new Error(`the question's first line is ${Math.round(body.y - first.y)}px out of view (F-new-review-field)`);
  await page.keyboard.insertText(`${"The harder second try is part of why it works. ".repeat(16)}The end.`);
  await page.keyboard.press("Meta+Enter");
  const yours = page.locator(".quiz-yours");
  await yours.waitFor();
  const hidden = await yours.evaluate((el) => el.scrollHeight - el.clientHeight);
  if (hidden > 1) throw new Error(`${hidden}px of his answer are cut with nothing to say so (F-new-answer-cut)`);
  // No passage to quote: the source stands on the page as text does, in no box of its own.
  await page.locator(".review-passage figcaption").waitFor();
  if (await page.locator(".review-passage blockquote").count()) throw new Error("this exercise has a passage now: the journey needs one without");
  const [source, question] = [await textLeft(page, ".review-passage figcaption"), await textLeft(page, ".review-q")];
  if (Math.abs(source - question) > 1) throw new Error(`the source line stands ${Math.round(source - question)}px inside an empty box (F-new-source-box)`);
});

journey("worst case: Finish on a source with a very long title keeps the box he answers in clear of the buttons", async (page) => {
  await page.setViewportSize({ width: 720, height: 700 });
  await openSource(page, PAPER);
  await page.locator(".reader-tools").getByRole("button", { name: "Finish" }).click();
  await page.getByLabel("Free recall").waitFor();
  await page.waitForTimeout(400);
  const field = await box(page, ".quiz-answer"), foot = await box(page, ".quiz-foot");
  if (field.bottom > foot.y) throw new Error(`the recall box runs ${Math.round(field.bottom - foot.y)}px under the buttons (F-new-finish-title)`);
  await page.keyboard.press("Escape");
});
