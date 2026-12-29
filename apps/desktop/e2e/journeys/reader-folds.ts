import { join } from "node:path";
import { FIXTURES, journey, NOTED, NOTED_TEXT, openSource, ore, pointAt, textFile, until } from "../harness";

// The Reader's folds: a book's Front matter and Back matter (D354) and a chapter's Notes (D386). Out of
// reader.ts when it passed 3,000 lines and its CI part ran past 15 minutes (F974).
journey("reader: a book opens on its text, its publisher's pages under one shut row that opens in place, and a click on its cover shows it larger (D354)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "front-matter.epub"), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "The Slow Lamp");
    const row = page.locator(".front-head").first();
    const front = page.locator(".front-body").first();
    const back = page.locator(".front-body").last();
    await row.waitFor();
    // What he can read, top down: nothing of the publisher's before the prologue.
    const visible = () => page.locator(".doc").evaluate((doc) => [...doc.querySelectorAll<HTMLElement>("p, h1, h2")].filter((e) => e.checkVisibility()).map((e) => e.textContent ?? ""));
    const shut = await visible();
    if (shut.some((t) => /Thank you for buying|personal use only|night shift/.test(t))) throw new Error(`the publisher's pages show before he opens them: ${shut.slice(0, 4).join(" | ")}`);
    if (!/^Prologue/.test(shut[0] ?? "")) throw new Error(`the book's first line is "${shut[0]}", not its prologue`);
    if ((await row.getAttribute("aria-expanded")) !== "false") throw new Error("the row says it is open while shut");
    if (await front.locator("a img").first().isVisible()) throw new Error("the newsletter button shows in the reading flow");
    // The outline is the book's own chapters, not the folded pages' headings.
    // The first slices appear before the outline is built (F2320).
    await page.locator(".outline-panel button", { hasText: /^Prologue/ }).first().waitFor({ state: "attached" });
    // Find reaches only what shows.
    await page.keyboard.press("Meta+f");
    await page.locator(".find-bar input").waitFor();
    await page.keyboard.type("night shift");
    await page.waitForTimeout(300);
    if ((await front.isVisible()) || (await back.isVisible())) throw new Error("Find opened the folded pages");
    await page.keyboard.press("Escape");
    await page.locator(".reader-scroll").evaluate((e) => (e.scrollTop = 0)); // Find went to "night" in the text as he typed
    // Open: the pages are all there, and the row he clicked has not moved under the pointer.
    const y = async () => Math.round((await row.boundingBox())!.y);
    const was = await y();
    await row.click();
    await front.filter({ hasText: "Thank you for buying this Lantern House ebook." }).waitFor();
    await front.filter({ hasText: "To the night shift" }).waitFor();
    if (await back.isVisible()) throw new Error("opening the front matter opened the back matter too");
    await page.waitForTimeout(300);
    if (Math.abs((await y()) - was) > 1) throw new Error(`the row moved ${(await y()) - was}px when it opened`);
    if ((await row.getAttribute("aria-expanded")) !== "true") throw new Error("the row says it is shut while open");
    // Keys: Enter on the row shuts it again.
    await row.focus();
    await page.keyboard.press("Enter");
    await until("Enter on the row shuts it", async () => !(await front.isVisible()));
    if (Math.abs((await y()) - was) > 1) throw new Error(`the row moved ${(await y()) - was}px when it shut`);
    // The book's end: its acknowledgments and notes show; the publisher's last pages sit under a second shut row.
    const end = page.locator(".front-head").last();
    if (((await end.textContent()) ?? "").trim() !== "Back matter") throw new Error(`the last row says "${await end.textContent()}"`);
    if (!shut.some((t) => t === "Acknowledgments") || !shut.some((t) => /harbour ledger of 1911/.test(t))) throw new Error("the acknowledgments or the notes are folded away");
    if (shut.some((t) => /ALSO BY|NOTE ABOUT THE AUTHOR/.test(t))) throw new Error("the publisher's last pages show before he opens them");
    await end.click();
    await back.filter({ hasText: "A NOTE ABOUT THE AUTHOR" }).waitFor();
    await end.click();
    await until("a second click shuts the back matter", async () => !(await back.isVisible()));
    await page.locator(".reader-scroll").evaluate((e) => (e.scrollTop = 0));
    // The cover: a click opens it at its own size, Esc closes it.
    const cover = page.locator("img.doc-thumb");
    await until("the cover has loaded", () => cover.evaluate((i: HTMLImageElement) => i.naturalWidth > 0));
    const small = (await cover.boundingBox())!;
    await cover.click();
    const zoom = page.locator(".figure-zoom.open");
    await zoom.waitFor();
    await page.waitForTimeout(500);
    const big = (await zoom.locator("img").boundingBox())!;
    if (big.height < small.height * 1.5) throw new Error(`the opened cover is ${Math.round(big.height)}px tall, the thumbnail ${Math.round(small.height)}px`);
    if (big.height > 602) throw new Error(`the cover is blown up past its own 600px: ${Math.round(big.height)}px`);
    await page.keyboard.press("Escape");
    await until("Esc closes the cover", async () => (await page.locator(".figure-zoom").count()) === 0);
    // A library search whose words are only in the folded pages opens them, so Find has the words to light.
    await page.locator(".sidebar .side-item", { hasText: "Home" }).first().click();
    await page.keyboard.press("Meta+k");
    await page.keyboard.type("night shift");
    await page.locator("[cmdk-item]").filter({ hasText: "The Slow Lamp" }).first().click();
    await front.filter({ hasText: "To the night shift" }).waitFor();
    await until("Find counts the match", async () => /^\d+\/\d+$/.test((await page.locator(".find-count").textContent().catch(() => "")) ?? ""));
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("reader: a book's own link (its Begin Reading) goes to that page's heading, out of the opened front matter, and one to a page goes to the line there (F1028)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "front-matter.epub"), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "The Slow Lamp");
    await page.locator(".front-head").first().click();
    const link = page.locator(".front-body a", { hasText: "Begin Reading" }).first();
    await link.waitFor();
    await page.waitForTimeout(300);
    await link.click();
    const prologue = page.locator(".doc h1", { hasText: "Prologue: The First Evening" });
    await until("Begin Reading brings the prologue's heading to the top of the page", async () => {
      const [h, pane] = await Promise.all([prologue.boundingBox(), page.locator(".reader-scroll").boundingBox()]);
      return !!h && !!pane && h.y >= pane.y - 2 && h.y < pane.y + pane.height / 2;
    });
    if (await page.locator(".toast.error").count()) throw new Error(`the link said: ${await page.locator(".toast.error").first().textContent()}`);
    // One to a page of answers names the line there by its words, here the second that starts so.
    const picture = "https://pictures.test/sums.svg";
    await page.route(`${picture}*`, (route) => route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${route.request().url().endsWith("table") ? 500 : 240}"><rect width="400" height="100%"/></svg>` }));
    const sums = "Work this one out by hand, then look at the answer.\n\n".repeat(30);
    const answers = (await ore("add", await textFile("answers.md", `# Sums at the Back\n\n**Set II.** (See [page 9](#set-ii~2), [Fig. 1](#figure-1-the-sums) and [Table 4](#table-4-the-same-sums).)\n\n${sums}## Answers\n\n${sums}**Set II.** All are $$x$$.\n\n${sums}![](${picture})\n\nFigure 1. The sums. ${"What each part of it shows is told at length. ".repeat(60)}\n\n${sums}![](${picture}?table)\n\nTable 4. The same sums.\n\n${sums}`), "--no-enrich")) as { id: string };
    try {
      await page.reload();
      await openSource(page, "Sums at the Back");
      await page.locator(".doc a", { hasText: "page 9" }).click();
      await until("the link brings the second Set II into view", () => page.locator(".doc p", { hasText: "All are" }).evaluate((p) => {
        const [r, pane] = [p.getBoundingClientRect(), p.closest(".reader-scroll")!.getBoundingClientRect()];
        return r.top > pane.top && r.bottom < pane.bottom;
      }));
      // A figure's long caption stood in the middle of the page, its picture out of sight over it (month rehearsal, science M24).
      await page.locator(".doc a", { hasText: "Fig. 1" }).click();
      await until("the link to a figure shows its picture and its caption's start", () => page.locator(".doc p", { hasText: "Figure 1. The sums" }).evaluate((p) => {
        const [picture, pane] = [p.previousElementSibling!.getBoundingClientRect(), p.closest(".reader-scroll")!.getBoundingClientRect()];
        return picture.top >= pane.top - 20 && p.getBoundingClientRect().top < pane.bottom - 40;
      }));
      // A table saved as a picture is shown from its column heads down, too (month rehearsal, clinician M12).
      await page.locator(".doc a", { hasText: "Table 4" }).click();
      await until("the link to a table shows it from its top", () => page.locator(".doc p", { hasText: "Table 4. The same sums" }).evaluate((p) => {
        const [picture, pane] = [p.previousElementSibling!.getBoundingClientRect(), p.closest(".reader-scroll")!.getBoundingClientRect()];
        return picture.height > 300 && picture.top >= pane.top - 20 && picture.top < pane.top + 200;
      }));
    } finally {
      await ore("archive", answers.id).catch(() => {});
    }
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("reader: a part's notes sit under one shut Notes row that opens in place; a mark shows its note, a click on it or a search for its words opens the row (D386)", async (page) => {
  const made = (await ore("add", await textFile("noted.md", NOTED_TEXT), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, NOTED);
    const rows = page.locator(".doc .notes > .front-head");
    const first = page.locator(".doc .notes > .front-body").first();
    const last = page.locator(".doc .notes > .front-body").last();
    await rows.first().waitFor();
    // One row for each run of notes, saying only what it is: no count beside it.
    if ((await rows.allTextContents()).map((t) => t.trim()).join("|") !== "Notes|Notes") throw new Error(`the rows read "${(await rows.allTextContents()).join("|")}"`);
    if ((await rows.first().getAttribute("aria-expanded")) !== "false") throw new Error("the row says it is open while shut");
    // What he can read, top down: the text of both parts, none of the notes.
    const visible = () => page.locator(".doc").evaluate((doc) => [...doc.querySelectorAll<HTMLElement>("p, h2")].filter((e) => e.checkVisibility()).map((e) => e.textContent ?? ""));
    const shut = await visible();
    if (shut.some((t) => /harbour ledger|Board minutes|three who lost|Three accounts/.test(t))) throw new Error(`a note shows before he opens it: ${shut.join(" | ")}`);
    if (!shut.some((t) => t === "What the boats saw") || !shut.some((t) => /^Thanks to the reading room/.test(t))) throw new Error("the text after the notes is folded away with them");
    // A formula set on its own line in a note is folded with it, not left in the text between two rows.
    if (await page.locator(".doc .katex-display").first().isVisible()) throw new Error("a note's formula shows in the text while its row is shut");
    // A mark still shows its note where he is reading.
    await page.locator(".doc a.fn").first().hover();
    // The mark of a note's own note is left out: it read "the last boat.^2" (month 5, historian M4).
    const said = await page.locator(".tip.note").textContent();
    if (said !== "The harbour ledger of 1911 gives the hours: dusk until the last boat.") throw new Error(`the note's preview reads "${said}"`);
    await page.mouse.move(5, 5);
    await page.locator(".tip.note").waitFor({ state: "detached" });
    // Open: every note of the run and a note's second paragraph with it, and the row has not moved under the pointer.
    const y = async () => Math.round((await rows.first().boundingBox())!.y);
    const was = await y();
    await rows.first().click();
    await first.getByText("The three who lost resigned").waitFor();
    if (!(await first.getByText("Board minutes, March 1909").isVisible())) throw new Error("the row opened without its second note");
    if (await last.isVisible()) throw new Error("opening one part's notes opened the other's");
    await page.waitForTimeout(300);
    if (Math.abs((await y()) - was) > 1) throw new Error(`the row moved ${(await y()) - was}px when it opened`);
    if ((await rows.first().getAttribute("aria-expanded")) !== "true") throw new Error("the row says it is shut while open");
    // Open, a note's later paragraph reads as the notes do, not as the text.
    const sizes = await first.locator("p").evaluateAll((ps) => ps.map((p) => getComputedStyle(p).fontSize + getComputedStyle(p).color));
    if (new Set(sizes).size !== 1) throw new Error(`the notes' paragraphs are set ${[...new Set(sizes)].join(" and ")}`);
    // Keys: Enter on the row shuts it.
    await rows.first().focus();
    await page.keyboard.press("Enter");
    await until("Enter on the row shuts it", async () => !(await first.isVisible()));
    // A click on a mark goes to its note, opening the row it is under.
    await page.locator(".doc a.fn").nth(3).click();
    await until("the mark's click opens its notes", () => last.getByText("Three accounts agree").isVisible());
    if (await first.isVisible()) throw new Error("a click on the third mark opened the first part's notes");
    // A highlight dragged across a shut row takes its notes too (they are between its ends in the text): the row
    // opens, so what the highlight holds is what he sees. Dragged upward, from the heading under the row.
    const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
    const from = await pointAt(page, "What the boats saw");
    const to = await pointAt(page, "what burned was her own");
    if (await first.isVisible()) throw new Error("the first part's notes are open before the drag");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await until("a highlight across a shut Notes row opens it", () => first.getByText("Board minutes, March 1909").isVisible());
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+z");
    await until("the highlight is taken back", async () => !(await kept()).length);
    // A library search whose words are only in a shut note opens that note, so Find has the words to light.
    await page.locator(".sidebar .side-item", { hasText: "Home" }).first().click();
    await page.keyboard.press("Meta+k");
    await page.keyboard.type("resigned bound volume");
    await page.locator("[cmdk-item]").filter({ hasText: NOTED }).first().click();
    await first.getByText("The three who lost resigned").waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("reader: in a long book with notes, a Notes row opens in place after the scroll bar is dragged far, and the place past the folded notes is kept (F969, F968)", async (page) => {
  const title = "A long book with notes";
  // Passages of every length, as a book's are: a block's place in parked text is a guess from its number among them.
  let seed = 7;
  const next = (n: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16) % n;
  const WORDS = "the keeper lamp harbour ledger boats evening winter oil light hill water slow long wick board minutes vote paper hand line night shape road beam account year meeting volume county heading method".split(" ");
  const sentence = (n: number) => `${Array.from({ length: n }, () => WORDS[next(WORDS.length)]).join(" ")}.`;
  const part = (c: number) => `## Part ${c}\n\n${Array.from({ length: 30 }, (_, i) => `Part ${c} passage ${i + 1}. ${Array.from({ length: 5 }, () => sentence(8 + next(9))).join(" ")}[^${c}-${i + 1}]`).join("\n\n")}\n\n${Array.from({ length: 30 }, (_, i) => `[^${c}-${i + 1}]: Note ${i + 1} of part ${c}. ${sentence(14)} ${sentence(10)}`).join("\n\n")}`;
  const made = (await ore("add", await textFile("long-noted.md", `# ${title}\n\n${Array.from({ length: 40 }, (_, c) => part(c + 1)).join("\n\n")}\n`), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, title);
    // Its 1,200 notes take 5 s to draw on a quick machine, twice that on a busy one.
    await page.locator(".marks").first().waitFor({ state: "attached", timeout: 25_000 });
    const rows = page.locator(".doc .notes > .front-head");
    if ((await rows.count()) !== 40) throw new Error(`${await rows.count()} Notes rows for 40 parts: a part's notes were cut in two, or left out`);
    // The scroll bar dragged halfway down, into text not laid out yet.
    const pane = page.locator(".reader-scroll");
    await pane.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
    // The first Notes row below the view's top, brought into view.
    const first = () => pane.evaluate((el) => {
      const top = el.getBoundingClientRect().top;
      return [...el.querySelectorAll<HTMLElement>(".doc .notes > .front-head")].findIndex((r) => r.getBoundingClientRect().height > 0 && r.getBoundingClientRect().top > top);
    });
    // Read on from there until the part's Notes row is laid out below.
    await until("a Notes row is laid out below where he dragged to", async () => (await first()) >= 0 || (await pane.evaluate((el) => el.scrollBy(0, 1200)), false));
    const n = await first();
    await rows.nth(n).scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    // To the top and back by the scroll bar: the page comes to rest on text that was parked a moment before, and
    // no scroll of his follows it. The place the reader keeps for a reflow was read while that text had no place yet.
    const there = await pane.evaluate((el) => el.scrollTop);
    for (let i = 0; i < 2; i++) {
      await pane.evaluate((el) => (el.scrollTop = 0));
      await page.waitForTimeout(900);
      await pane.evaluate((el, y) => (el.scrollTop = y), there);
      await page.waitForTimeout(900);
    }
    const row = rows.nth(n);
    const y = async () => Math.round((await row.boundingBox())!.y);
    const was = await y();
    await row.click();
    await page.locator(".doc .notes > .front-body:not([hidden])").first().waitFor();
    await page.waitForTimeout(300);
    if (Math.abs((await y()) - was) > 1) throw new Error(`the row moved ${(await y()) - was}px when it opened`);
    await row.click();
    // His place, past twenty runs of folded notes: the book opens on it again.
    const top = () => pane.evaluate((el) => {
      const view = el.getBoundingClientRect();
      const p = [...el.querySelectorAll<HTMLElement>(".doc p")].find((p) => p.getBoundingClientRect().height > 0 && p.getBoundingClientRect().top >= view.top);
      return p ? `${p.textContent!.slice(0, 20)} @${Math.round(p.getBoundingClientRect().top - view.top)}` : "";
    });
    await pane.evaluate((el) => el.scrollBy(0, 240));
    await page.waitForTimeout(700); // the place is saved a moment after the scroll ends
    const left = await top();
    if (!/^Part \d+ passage/.test(left)) throw new Error(`no passage at the top of the view: "${left}"`);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, title);
    // The same passage, within a pixel: the place is saved to a thousandth of a block and the page scrolls by whole pixels.
    const same = (a: string, b: string) => {
      const [x, y] = [a.split(" @"), b.split(" @")];
      return x[0] === y[0] && Math.abs(+x[1]! - +y[1]!) <= 1;
    };
    let seen = "";
    await until(`the book opens where he left it (${left})`, async () => same((seen = await top()), left)).catch((e) => {
      throw new Error(`${e.message}; it opened at "${seen}"`);
    });
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});
