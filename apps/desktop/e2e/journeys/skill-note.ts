import { type Page } from "playwright";
import { failNext, hold, isHeld, journey, loaded, ore, textFile, unhold, until } from "../harness";

// The Mac's skill page with the note as the page (D437, D440): one list beside it, the one scroll, the side column.

const PARTS = ["Spacing", "Retrieval", "Interleaving", "Desirable difficulty", "What I still mix up"];
// The first part holds a code block with a `# comment`: code, not a heading (F2183).
const LONG = PARTS.map((h, i) => `## ${h}\n\n${i === 0 ? "```sh\n# not a heading\n```\n\n" : ""}${Array.from({ length: 9 }, (_, n) => `Paragraph ${n + 1} of part ${i + 1}: what I know about ${h.toLowerCase()}, in my own words, long enough to wrap onto a second line of the column.`).join("\n\n")}`).join("\n\n");

/** Learning with a note of five parts, put back as it was afterwards. */
async function withLongNote(page: Page, body: () => Promise<void>) {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  await ore("notes", "--skill", "learning", "--set", LONG);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.locator(".note-page .ProseMirror h2").first().waitFor();
    await body();
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ore("notes", "--skill", "learning", "--set", was);
  }
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "Learning views" });
const open = (page: Page) => tabs(page).locator("[aria-selected='true']").innerText();
const top = (page: Page) => page.locator(".skill-page").evaluate((e) => e.scrollTop);
const scrollTo = (page: Page, y: number) => page.locator(".skill-page").evaluate((e, y) => void (e.scrollTop = y), y);
const barY = async (page: Page) => Math.round((await page.locator(".skill-bar").boundingBox())!.y);

journey("skill page (D440): it opens on the note beside one list; Read next opens a source, its last row the whole list in the note's place; Esc and N go back, and a skill always reopens on its note", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".skill-grid .skill-note").waitFor();
  if ((await tabs(page).count()) || (await page.locator(".skill-page .list").count())) throw new Error("a tab row or the sources show over the note");
  // The side column is one list, in the order it needs him: his try, his questions, what to read next, his strength at the foot.
  const side = page.locator(".skill-rail");
  const heads = await side.locator(".card-title").allInnerTexts();
  if (heads.map((h) => h.trim()).join("|") !== "Trying now|Questions|Read next") throw new Error(`the side column's groups: ${heads.join("|")}`);
  const read = side.locator(".read-next-row:not(.more)");
  const first = await read.count();
  if (first < 1 || first > 3) throw new Error(`Read next shows ${first} sources, not one to three`);
  const title = (await read.first().locator(".t").innerText()).trim();
  if (!/^(Reading|Not started) · /.test(await read.first().locator(".p").innerText())) throw new Error("a Read next row doesn't say where he is in it");
  await read.first().click();
  await page.locator(".doc-head").filter({ hasText: title.slice(0, 20) }).waitFor();
  await page.keyboard.press("Meta+BracketLeft");
  await page.locator(".skill-grid .skill-note").waitFor();
  // The row under them opens the rest in the note's place, Back and Esc go back to the note.
  await side.locator(".read-next-row.more").click();
  await until("the whole list takes the note's place", async () => (await page.locator(".skill-page .list .row").count()) > 0 && !(await page.locator(".skill-grid .skill-note").count()));
  await page.keyboard.press("Meta+2");
  await until("⌘2 opens Done", async () => (await open(page)) === "Done");
  await page.keyboard.press("Meta+1");
  await until("⌘1 opens To read", async () => (await open(page)) === "To read");
  await page.keyboard.press("n");
  await until("N opens the note with the caret in it", async () => (await page.locator(".skill-grid .skill-note").count()) > 0 && (await page.evaluate(() => !!document.activeElement?.closest(".note-editor"))));
  // Opened from the note by a click that gives the row no focus (WebKit's buttons), the list still takes the keys
  // rather than letting them fall to the window with the note (F2182).
  await side.locator(".read-next-row.more").dispatchEvent("click");
  await until("the list takes the keys from the note", () => page.evaluate(() => !!document.activeElement?.closest(".list")));
  // F6 the moment the editor takes the caret back: the page's own wait to put the caret in the note must not take
  // the keys back from the side column a few frames later (F2216).
  const f6 = page.evaluate(() => new Promise<void>((done) => {
    const watch = () => {
      const at = document.activeElement;
      if (!at?.closest(".note-editor")) return void requestAnimationFrame(watch);
      at.dispatchEvent(new KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true }));
      done();
    };
    requestAnimationFrame(watch);
  }));
  await page.keyboard.press("Escape");
  await f6;
  await page.waitForTimeout(300); // a few frames, where the late focus landed
  if (!(await page.evaluate(() => !!document.activeElement?.closest(".skill-rail")))) throw new Error("F6 the moment the note took the caret was taken back to the note");
  await page.keyboard.press("Shift+F6");
  await until("Esc from the list goes back to the note", async () => (await page.locator(".skill-grid .skill-note").count()) > 0);
  // On a note with no Contents, F6 still goes on from the note to the side column, and ↓ walks Read next.
  if (await page.getByRole("button", { name: "Contents" }).count()) throw new Error("the seeded note has parts: this step needs one without");
  await until("the caret is in the note", () => page.evaluate(() => !!document.activeElement?.closest(".note-editor")));
  await page.keyboard.press("F6");
  await until("F6 goes from the note to the side column", () => page.evaluate(() => !!document.activeElement?.closest(".skill-rail")));
  await read.first().focus();
  await page.keyboard.press("ArrowDown");
  await until("↓ moves to the next Read next row", () => page.evaluate(() => document.activeElement?.matches(".read-next-row") === true && document.activeElement !== document.querySelector(".read-next-row")));
  await page.keyboard.press("Meta+1");
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await until("Back goes to the note", async () => (await page.locator(".skill-grid .skill-note").count()) > 0);
  // Left on a list, a skill still opens on its note.
  await page.keyboard.press("Meta+2");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".skill-grid .skill-note").waitFor();
  if (await tabs(page).count()) throw new Error("the skill reopened on a list");
});

journey("skill page: the header scrolls away and the bar over the note stays, also when a short list replaces a long note", async (page) => {
  await withLongNote(page, async () => {
    const page0 = (await page.locator(".skill-page").boundingBox())!.y;
    await scrollTo(page, 900);
    await until("the bar sticks under the window's top", async () => (await barY(page)) === Math.round(page0));
    if (await page.locator("h1.skill-name").evaluate((e) => e.getBoundingClientRect().bottom > 0 && e.getBoundingClientRect().top >= 38)) throw new Error("the header stayed over the note");
    const y = await barY(page);
    await page.keyboard.press("Meta+1");
    await until("To read is open", async () => (await open(page)) === "To read");
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if ((await barY(page)) !== y) throw new Error(`the tab row moved from ${y} to ${await barY(page)} when a short list took the note's place`);
    await page.getByRole("button", { name: "Search sources" }).click();
    await page.keyboard.type("retrieval");
    await page.waitForTimeout(300);
    if ((await barY(page)) !== y) throw new Error("typing in the search moved the tab row");
    // Esc clears the search, then closes it: the list stays.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await until("the search is closed", async () => (await page.getByRole("textbox", { name: "Search sources" }).count()) === 0);
    if ((await open(page)) !== "To read") throw new Error("Esc in the search left the list");
    // What moves the page from here on, for the message if its place is lost (it was, on slow CI runners only).
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".skill-page")!;
      const trail: string[] = ((window as unknown as { __trail: string[] }).__trail = []);
      const st = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop")!;
      Object.defineProperty(el, "scrollTop", {
        configurable: true,
        get() { return st.get!.call(this); },
        set(v: number) {
          trail.push(`set ${Math.round(v)} by ${new Error().stack?.split("\n").slice(2, 4).map((l) => l.trim().replace(/\(.*\//, "(")).join(" < ")}`);
          st.set!.call(this, v);
          trail.push(`  now ${Math.round(st.get!.call(this))} of ${this.scrollHeight}`);
        },
      });
      el.addEventListener("scroll", () => trail.push(`at ${Math.round(st.get!.call(el))} of ${el.scrollHeight}, focus ${document.activeElement?.className || document.activeElement?.tagName}`));
    });
    // Back on the note, it is where he left it.
    await page.keyboard.press("n");
    await until("the note is back at its place", async () => Math.abs((await top(page)) - 900) <= 1).catch(async (e) => {
      throw new Error(`${e}: ` + (await page.evaluate(() => {
        const el = document.querySelector(".skill-page")!;
        return JSON.stringify({ top: el.scrollTop, saved: Object.entries(localStorage).filter(([k]) => k.startsWith("ore.skillnote.scroll.")), trail: (window as unknown as { __trail: string[] }).__trail.slice(-30) });
      })));
    });
    // N again, on the note, puts the caret in it where he is reading, without taking the page to the caret at its top.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("n");
    await until("N on the note puts the caret in it", () => page.evaluate(() => !!document.activeElement?.closest(".note-editor")));
    await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`N on the note moved it from 900 to ${await top(page)}`);
    // A list opened before the page has heard of its last scroll (a slow machine, a jump just made) still keeps the bar
    // stuck: the short list must not let the page fall back to its top (F2177).
    await scrollTo(page, 0);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 100)));
    await page.locator(".skill-page").evaluate((e) => {
      e.scrollTop = 900;
      e.querySelector<HTMLElement>(".read-next-row.more")!.click();
    });
    await until("a list is open again", async () => (await tabs(page).count()) > 0);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if ((await barY(page)) !== y) throw new Error(`a list opened right after a scroll let the bar move from ${y} to ${await barY(page)}`);
    // And the note comes back to that place, not to the one before it (F2186).
    await page.getByRole("button", { name: "Note", exact: true }).click();
    await until("the note is back where that last scroll left it", async () => Math.abs((await top(page)) - 900) <= 1);
    // A list opened while the note is still being read keeps the place he left it at, not the top of a page not there yet.
    await page.locator(".sidebar .side-item", { hasText: "Teaching" }).first().click();
    await until("another skill is open", async () => (await page.locator("h1.skill-name").innerText()).includes("Teaching"));
    await hold(page, "notes", 9);
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await until("the note is still being read", () => isHeld(page, "notes"));
    await page.locator(".read-next-row.more").click();
    await unhold(page, "notes");
    await loaded(page);
    await page.getByRole("button", { name: "Note", exact: true }).click();
    await until("the note is back where it was before it was read again", async () => Math.abs((await top(page)) - 900) <= 1);
  });
});

journey("skill page: keys go into the note without moving it, and F6 walks the bar, the note and the side column", async (page) => {
  await withLongNote(page, async () => {
    await scrollTo(page, 900);
    await page.getByRole("button", { name: "Contents" }).focus();
    await page.keyboard.press("Tab");
    await until("Tab from Contents puts the caret in the note", () => page.evaluate(() => !!document.activeElement?.closest(".note-editor")));
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`Tab into the note scrolled it to ${await top(page)}`);
    const at = () => page.evaluate(() => { const a = document.activeElement; return a?.closest(".skill-rail") ? "side" : a?.closest(".skill-bar") ? "tabs" : a?.closest(".note-editor") ? "note" : "elsewhere"; });
    await page.keyboard.press("F6");
    await until("F6 goes to the side column", async () => (await at()) === "side");
    await page.keyboard.press("F6");
    await until("then the bar", async () => (await at()) === "tabs");
    await page.keyboard.press("F6");
    await until("then the note", async () => (await at()) === "note");
    await page.keyboard.press("Shift+F6");
    await until("⇧F6 goes back", async () => (await at()) === "tabs");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`F6 scrolled the note to ${await top(page)}`);
  });
});

journey("skill note Contents (D440): it lists the headings with a dot on the one he is in, a pick brings one under the bar, and arrows walk it", async (page) => {
  await withLongNote(page, async () => {
    const button = page.getByRole("button", { name: "Contents" });
    const outline = page.getByRole("navigation", { name: "In this note" });
    const rows = outline.locator(".skill-part");
    await button.click();
    await until("every heading is listed", async () => (await rows.allInnerTexts()).join("|") === PARTS.join("|"));
    const current = () => outline.locator("[aria-current]").innerText();
    if ((await current()) !== PARTS[0]) throw new Error(`at the top the dot is on “${await current()}”`);
    await rows.nth(2).click();
    await outline.waitFor({ state: "hidden" });
    const bar = (await page.locator(".skill-bar").boundingBox())!;
    await until("the heading sits just under the bar", async () => {
      const h = (await page.locator(".note-page h2", { hasText: PARTS[2] }).boundingBox())!;
      return h.y >= bar.y + 38 && h.y < bar.y + bar.height + 30;
    });
    await page.locator(".note-page h2", { hasText: PARTS[4] }).evaluate((h) => h.scrollIntoView({ block: "start" }));
    await page.mouse.move(600, 500);
    await page.mouse.wheel(0, 2);
    await page.waitForTimeout(300);
    await button.focus();
    await page.keyboard.press("Enter");
    await until("the dot follows the scroll, and focus starts on it", async () => (await current()) === PARTS[4] && (await page.evaluate(() => document.activeElement?.textContent)) === PARTS[4]);
    await page.keyboard.press("ArrowUp");
    await until("↑ moves through the headings", async () => (await page.evaluate(() => document.activeElement?.textContent)) === PARTS[3]);
    await page.keyboard.press("Escape");
    await until("Esc closes it, focus back on Contents", async () => !(await outline.count()) && (await button.evaluate((e) => e === document.activeElement)));
    // On a list of sources there is no note to outline.
    await page.keyboard.press("Meta+1");
    await until("Contents leaves with the note", async () => (await button.count()) === 0);
    await page.keyboard.press("n");
  });
});

journey("skill page side panel: its button and ⌥⌘S hide it and the note keeps its place; in a narrow window it floats, takes focus, and Esc gives focus back", async (page) => {
  await withLongNote(page, async () => {
    const side = page.locator(".skill-rail");
    await page.locator(".note-page h2", { hasText: PARTS[2] }).evaluate((h) => h.scrollIntoView({ block: "start" }));
    await page.mouse.move(600, 500);
    await page.mouse.wheel(0, 2);
    const headY = async () => Math.round((await page.locator(".note-page h2", { hasText: PARTS[2] }).boundingBox())!.y);
    await page.waitForTimeout(200);
    const y = await headY();
    await page.keyboard.press("Alt+Meta+s");
    await until("⌥⌘S hides the side column", async () => !(await side.isVisible()));
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    if (Math.abs((await headY()) - y) > 2) throw new Error(`hiding the side column moved the heading he was reading from ${y} to ${await headY()}`);
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.locator(".note-page .ProseMirror h2").first().waitFor();
    if (await side.isVisible()) throw new Error("the side column came back after a reload");
    await page.getByRole("button", { name: "Show side panel" }).click();
    await side.waitFor();
    // Narrow: no room beside a readable note, so the same button opens it over the page.
    await page.setViewportSize({ width: 1000, height: 700 });
    await until("the side column leaves a narrow window", async () => !(await side.isVisible()));
    const button = page.getByRole("button", { name: "Show side panel" });
    await button.focus();
    await page.keyboard.press("Enter");
    await until("it opens as a dialog holding the focus", async () => (await side.getAttribute("role")) === "dialog" && (await side.evaluate((e) => e.contains(document.activeElement))));
    await page.keyboard.press("Escape");
    await until("one Esc closes it, focus back on its button", async () => !(await side.isVisible()) && (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Show side panel");
    await button.click();
    await side.waitFor();
    await page.mouse.click(500, 400);
    await until("a click outside closes it", async () => !(await side.isVisible()));
  });
});

// The canned AI's answer (e2e/ai/recall-part.json) marks the last of these four lines as left out.
const RECALL_NOTE = "## Retrieval\n\nPulling an answer out of memory changes the memory.\n\nRereading only makes the page feel familiar.\n\n- A failed attempt still helps, as long as the answer follows.\n- Confident mistakes get corrected hardest once you see the answer.\n\n## Nothing yet\n\n## Spacing\n\nThe same minutes work harder when they are spread out.\n";

journey("skill note Recall (D441): note and list hidden while he writes a part, the AI marks what he left out, his sources show where it is said, his wording goes in with ⌘Z, Next and a recap end the run", async (page) => {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  await ore("notes", "--skill", "learning", "--set", RECALL_NOTE);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.locator(".note-page .ProseMirror h2").first().waitFor();
    const marks = page.locator(".part-recall-mark");
    await until("Recall sits beside each part with lines, none beside an empty one", async () => (await marks.allInnerTexts()).length === 2);
    const names = await marks.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    if (names.join("|") !== "Recall Retrieval from memory|Recall Spacing from memory") throw new Error(`Recall marks: ${names.join("|")}`);
    // Beside its heading, on its line.
    const h = (await page.locator(".note-page .ProseMirror h2").first().boundingBox())!;
    const m = (await marks.first().boundingBox())!;
    if (Math.abs(m.y + m.height / 2 - (h.y + h.height / 2)) > 4) throw new Error(`Recall is ${m.y} beside a heading at ${h.y}`);

    await marks.first().click();
    const field = page.getByRole("textbox", { name: "Retrieval" });
    await until("the field takes the keys", () => field.evaluate((e) => e === document.activeElement));
    if ((await page.locator(".skill-note").count()) || (await page.locator(".skill-rail").count())) throw new Error("the note or the side column shows while he recalls");
    const compare = page.getByRole("button", { name: /Compare with my note/ });
    if (await compare.isEnabled()) throw new Error("Compare works on an empty recall");
    await page.keyboard.type("Pulling it out of memory is what makes it stick.");
    // Esc keeps the draft; Recall again brings it back.
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    await until("focus is back on that part's Recall", () => marks.first().evaluate((e) => e === document.activeElement));
    await marks.first().click();
    if ((await field.inputValue()) !== "Pulling it out of memory is what makes it stick.") throw new Error("Esc lost what he wrote");

    // A compare that fails says so where he is, his words kept.
    await failNext(page, "recall-part", "The AI is busy. Try again in a moment.");
    await page.keyboard.press("Meta+Enter");
    await page.getByRole("alert").filter({ hasText: "The AI is busy" }).waitFor();
    await failNext(page, "recall-part", null);
    if (!(await field.inputValue())) throw new Error("a failed compare emptied his recall");

    await page.keyboard.press("Meta+Enter");
    await page.getByText("Comparing with your note").waitFor();
    const out = page.locator(".part-compare li.left-out");
    await out.waitFor();
    if (!(await out.innerText()).startsWith("Confident mistakes get corrected hardest")) throw new Error(`marked as left out: ${await out.innerText()}`);
    // The words that say a line was left out sit under that line's note, not under what he wrote (F2302).
    if (!(await page.locator(".part-compare .pane.theirs .part-verdict").filter({ hasText: "marked this line as left out" }).count())) throw new Error("the left-out verdict is not under his note's lines");
    const next = page.getByRole("button", { name: "Next: recall Spacing" });
    const read = page.getByRole("button", { name: "Read about what you missed" });
    await until("with a line left out, reading about it is the way on, and takes the keys", () => read.evaluate((e) => e === document.activeElement));

    // His wording goes at the end of that part, before the next heading, and ⌘Z takes it back.
    await page.getByRole("button", { name: "Add my wording to the note" }).click();
    await page.getByRole("button", { name: "Added to the note" }).waitFor();
    const note = async () => ((await ore("notes", "--skill", "learning")) as { text: string }).text;
    await until("the wording is in Retrieval", async () => /see the answer\.\n\nPulling it out of memory is what makes it stick\.[\s\S]*\n## Nothing yet/.test(await note()));
    await until("the button that was pressed hands the keys on", () => read.evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes the wording back out", async () => !(await note()).includes("what makes it stick"));

    // Where his sources say what he left out: a search, no AI; its source opens at that passage.
    await read.press("Enter");
    const missed = page.locator(".part-missed");
    await missed.locator(".part-passage", { hasText: "hypercorrection effect" }).waitFor();
    if (!(await missed.locator("blockquote").innerText()).startsWith("Confident mistakes")) throw new Error("the passage is not under the line he left out");
    await missed.locator(".part-missed-source").click();
    await page.locator(".doc-head").waitFor();
    await until("the Reader is at that passage", () =>
      page.locator(".doc p", { hasText: "hypercorrection effect" }).first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }),
    );
    // Back from the Reader (its jump first, then the page) is back where he was, the passage still there.
    await until("back is back on the passage", async () => {
      if (await page.locator(".doc-head").count()) await page.keyboard.press("Meta+BracketLeft");
      return (await missed.locator(".part-passage").count()) > 0;
    });
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();

    await marks.first().click();
    await page.getByRole("textbox", { name: "Retrieval" }).fill("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Meta+Enter");
    await page.locator(".part-compare li.left-out").waitFor();
    await read.click();
    await until("after reading, Next takes the keys", () => next.evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Enter");
    await page.getByRole("textbox", { name: "Spacing" }).waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    await until("focus is back on Spacing's Recall", () => marks.nth(1).evaluate((e) => e === document.activeElement));
    // A run ends with a recap: what it did, and each way on one press away.
    await marks.first().click();
    await page.getByRole("textbox", { name: "Retrieval" }).fill("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Meta+Enter");
    await page.getByRole("button", { name: "End with a recap" }).click();
    const did = await page.locator(".recap-did li").allInnerTexts();
    if (!did[0]?.startsWith("Recalled Retrieval") || !did.some((d) => d.startsWith("Left out: “Confident mistakes"))) throw new Error(`the recap says: ${did.join(" | ")}`);
    const choices = page.getByRole("group", { name: "What next" }).locator(".recap-choice .t");
    await choices.filter({ hasText: "Review only Learning" }).waitFor(); // once it knows some are due (F2300)
    const ways = await choices.allInnerTexts();
    if (ways.at(-1) !== "Back to the note") throw new Error(`what next: ${ways.join(" | ")}`);
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    // In a window too narrow for the side column the recall keeps the note's column, not a gutter.
    await page.setViewportSize({ width: 900, height: 760 });
    await marks.first().click();
    const w = (await page.getByRole("textbox", { name: "Retrieval" }).boundingBox())!.width;
    if (w < 400) throw new Error(`in a narrow window the recall field is ${w}px wide`);
    await page.keyboard.press("Escape");
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
    await failNext(page, "recall-part", null);
    await ore("notes", "--skill", "learning", "--set", was);
  }
});

journey("skill page Ten minutes (D442): a button, never the opening; a strip of planned steps, the part he has not recalled, read what he missed, a check-in on his try, a recap; every step skippable, Stop and Esc end it", async (page) => {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  // Nothing to recall and nothing being tried: no Ten minutes.
  await ore("notes", "--skill", "learning", "--set", "## Only a heading\n");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".note-page .ProseMirror h2").first().waitFor();
  await until("the side column has read his tries", async () => (await page.locator(".skill-rail").innerText()).includes("Mark a technique"));
  if (await page.getByRole("button", { name: "Ten minutes" }).count()) throw new Error("Ten minutes shows with nothing to recall and no try");
  await ore("notes", "--skill", "learning", "--set", "## Retrieval\n\nPulling an answer out of memory changes the memory.\n\nRereading only makes the page feel familiar.\n\n- A failed attempt still helps, as long as the answer follows.\n- Confident mistakes get corrected hardest once you see the answer.\n\n## Nothing yet\n");
  const t = (await ore("try", "--skill", "learning", "--plan", "Open my next video with a question", "--when", "When I outline a video")) as { id: string };
  const id = t.id;
  await ore("try", t.id, "--pick");
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.locator(".note-page .ProseMirror h2").first().waitFor();
    const ten = page.getByRole("button", { name: "Ten minutes" });
    await ten.click();
    const strip = page.getByRole("navigation", { name: "Ten minutes on Learning" });
    const labels = async () => (await strip.locator(".ten-seg .lb").allInnerTexts()).map((l) => l.split("\n")[0]).join("|");
    await strip.waitFor();
    if ((await labels()) !== "Recall a part|Read what you missed|Your try|Recap") throw new Error(`the strip: ${await labels()}`);
    // Esc in the try's box ends it too, not only the box.
    const how = page.getByRole("textbox", { name: "How did it go?" });
    await strip.getByRole("button", { name: "Skip to Your try" }).click();
    await how.click();
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    // Asked today, it is left alone until tomorrow (F2301): the rest of this run is that next day.
    if (!((await page.evaluate(() => localStorage.getItem("ore.try-asked"))) ?? "").includes(id)) throw new Error("the try step didn't count as asked");
    await page.evaluate(() => localStorage.removeItem("ore.try-asked"));
    await ten.click();
    await strip.waitFor();
    if ((await labels()) !== "Recall a part|Read what you missed|Your try|Recap") throw new Error(`the next day's strip: ${await labels()}`);
    const now = async () => (await strip.locator("[aria-current=step] .lb").innerText()).split("\n")[0];
    const field = page.getByRole("textbox", { name: "Retrieval" });
    await until("Recall takes the keys, the note and the list out of sight", async () => (await field.evaluate((e) => e === document.activeElement)) && !(await page.locator(".skill-note, .skill-rail").count()));
    if (!(await page.getByText("Step 1 of 4 · Recall").count())) throw new Error("the recall doesn't say its step");
    await page.keyboard.type("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Meta+Enter");
    const read = page.getByRole("button", { name: "Read about what you missed" });
    await until("reading what he missed takes the keys", () => read.evaluate((e) => e === document.activeElement));
    await page.getByRole("button", { name: "Skip: your try" }).waitFor();
    await read.press("Enter");
    await page.locator(".part-passage", { hasText: "hypercorrection effect" }).waitFor();
    await until("the strip is on Read", async () => (await now()) === "Read what you missed");
    // Back to Recall from the strip is back on the field, not the passages under a strip that says Recall.
    await strip.getByRole("button", { name: "Back to Recall a part" }).click();
    await field.fill("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Meta+Enter");
    await read.click();
    await page.locator(".part-passage", { hasText: "hypercorrection effect" }).waitFor();
    const onward = page.getByRole("button", { name: "Next: your try" });
    await until("Next: your try takes the keys", () => onward.evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Enter");

    // His try: how it went, saved as a use; Enter goes on to the recap.
    await page.getByRole("heading", { name: "Open my next video with a question" }).waitFor();
    await until("the check-in takes the keys", () => how.evaluate((e) => e === document.activeElement));
    await page.keyboard.type("Asked first, then waited.");
    await page.keyboard.press("Enter");
    await page.getByText("Ten minutes done").waitFor();
    const did = await page.locator(".recap-did li").allInnerTexts();
    if (!did[0]?.startsWith("Recalled Retrieval") || !did.includes("Your try: “Asked first, then waited.”")) throw new Error(`the recap says: ${did.join(" | ")}`);
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    await until("Esc ends it on the button that started it", () => ten.evaluate((e) => e === document.activeElement));

    // Any step can be skipped from the strip; Stop ends it.
    await ten.click();
    await strip.getByRole("button", { name: "Skip to Recap" }).click();
    await page.getByText("Ten minutes done").waitFor();
    await page.getByRole("button", { name: "Stop" }).click();
    await page.locator(".skill-note").waitFor();
    // Started from inside a recall, Stop is back on the note, not on that recall.
    await page.locator(".part-recall-mark").first().click();
    await field.waitFor();
    await ten.click();
    await page.getByRole("button", { name: "Stop" }).click();
    await page.locator(".skill-note").waitFor();
    // Written up a moment ago, his try rests (F2301): asked even on a later day, Ten minutes leaves it out.
    await page.evaluate(() => localStorage.removeItem("ore.try-asked"));
    await ten.click();
    await strip.waitFor();
    if ((await labels()) !== "Recall a part|Read what you missed|Recap") throw new Error(`asked about his try right after he wrote how it went: ${await labels()}`);
    await page.getByRole("button", { name: "Stop" }).click();
    await page.locator(".skill-note").waitFor();
  } finally {
    await ore("notes", "--skill", "learning", "--set", was);
  }
});

journey("skill page at its worst (D440, D442): an empty skill opens on Start with nothing broken; a title that never breaks wraps in Read next and the recall; every row says its kind", async (page) => {
  const empty = (await ore("skills", "add", "Worst Case Skill")) as { id: string };
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Worst Case Skill" }).first().click();
  await page.getByRole("button", { name: "Start" }).waitFor();
  if (await page.getByRole("button", { name: "Ten minutes" }).count()) throw new Error("Ten minutes on a skill with nothing in it");
  if (await page.locator(".skill-strength-line").count()) throw new Error("a strength line on a skill with no exercises");

  const long = "Retrieval" + "practice".repeat(30);
  const file = await textFile("worst-case.md", `# ${long}\n\nConfident mistakes get corrected hardest once you see the answer, the hypercorrection effect.\n`);
  const made = (await ore("add", file, "--no-enrich", `--skill=${empty.id}`)) as { id: string };
  await ore("notes", "--skill", empty.id, "--set", `## ${long}\n\n- Confident mistakes get corrected hardest once you see the answer.\n`);
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Worst Case Skill" }).first().click();
  const row = page.locator(".read-next-row", { hasText: "Retrieval" });
  await row.waitFor();
  const kind = await row.locator(".p").innerText();
  if (!/Not started · \w/.test(kind) || /undefined/.test(kind)) throw new Error(`its kind: ${kind}`);
  const wide = (sel: string) => page.locator(sel).first().evaluate((e) => e.scrollWidth - e.clientWidth);
  if (await row.evaluate((e) => { const t = e.querySelector(".t")!; return t.scrollWidth > t.clientWidth + 1 || e.getBoundingClientRect().right > e.closest(".skill-rail-lists")!.getBoundingClientRect().right; })) throw new Error("a title that never breaks runs out of its Read next row");
  // Recall sits after the heading's words, not on them, even when they fill every line.
  const over = await page.locator(".part-recall-mark").first().evaluate((m) => {
    const b = m.getBoundingClientRect();
    const h = m.closest(".skill-note")!.querySelector(".ProseMirror h2")!;
    const words = document.createRange();
    words.selectNodeContents(h);
    return [...words.getClientRects()].some((r) => r.width > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top);
  });
  if (over) throw new Error("Recall is drawn over the heading's words");
  await page.locator(".part-recall-mark").first().click();
  await page.locator(".part-recall h2").waitFor();
  if ((await wide(".skill-main.recall-main")) > 1) throw new Error("a part name that never breaks runs out of the recall");
  await page.keyboard.press("Escape");
  // The side column too short for its lists ends inside Read next, not after the last question with it out of sight
  // and room to spare (month rehearsal, course M14).
  const asked = (await ore("snippet", "--text", "Does a confident mistake get corrected hardest ".repeat(4), "--intent=question", `--skill=${empty.id}`, "--no-enrich")) as { annotation: { id: string } };
  await ore("add", file, "--no-enrich", `--for=${asked.annotation.id}`);
  await ore("snippet", "--text", "Is it so or is it not so ".repeat(8), "--intent=question", `--skill=${empty.id}`, "--no-enrich");
  await page.reload();
  // The dot of a source that may answer it stands beside its words, not on them (month rehearsal, mind M24).
  await page.locator(".q-lead").waitFor();
  const onWords = await page.locator(".question:has(.q-lead)").evaluate((q) => {
    const dot = q.querySelector(".q-lead")!.getBoundingClientRect(), words = document.createRange();
    words.selectNodeContents(q.querySelector(".note")!);
    return [...words.getClientRects()].some((w) => w.right > dot.left && w.top < dot.bottom && w.bottom > dot.top);
  });
  if (onWords) throw new Error("the dot of a source that may answer it sits on the question's words");
  // Nor does the ⋯ he gets by pointing at a question, with a dot beside it or without (month rehearsal, thinker M8).
  for (const row of [page.locator(".question:has(.q-lead)"), page.locator(".question").filter({ hasNot: page.locator(".q-lead") })]) {
    await row.first().hover();
    const over = await row.first().evaluate((q) => {
      const more = q.querySelector(".more")!.getBoundingClientRect(), words = document.createRange();
      words.selectNodeContents(q.querySelector(".note")!);
      return more.width === 0 || [...words.getClientRects()].some((w) => w.right > more.left && w.left < more.right && w.top < more.bottom && w.bottom > more.top);
    });
    if (over) throw new Error("the ⋯ stands on the question's words");
  }
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 560 });
  try {
    await page.locator(".skill-rail-lists[data-cut] .question").first().waitFor();
    const [lists, next] = await Promise.all([page.locator(".skill-rail-lists"), page.locator(".fold", { hasText: "Read next" }).locator(".card-head")].map(async (l) => (await l.boundingBox())!));
    if (lists!.y + lists!.height < next!.y + next!.height) throw new Error("the side column stops before Read next, with room under it");
  } finally {
    await page.setViewportSize(size);
  }
  // Everything read: the box held only the word "Finished" (month rehearsal, papers M27).
  await ore("status", made.id, "done");
  await page.reload();
  const box = page.locator(".fold", { hasText: "Read next" });
  await box.getByText("Nothing left to read").waitFor();
  await box.getByRole("button", { name: "Finished sources" }).click();
  await page.getByRole("tab", { name: "Done", selected: true }).waitFor();
  await ore("edit", made.id, "--skills", "");
});

journey("skill note, empty: a click on its one empty line always gives the caret, also after Esc selected the line, and typing lands (F2269)", async (page) => {
  await ore("skills", "add", "Empty Note Skill");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Empty Note Skill" }).first().click();
  const line = page.locator(".skill-note .ProseMirror > p").first();
  // A press under the line that moves a few pixels, as a trackpad click does: it boxed the line.
  const at = (await line.boundingBox())!;
  await page.mouse.move(at.x + 120, at.y + at.height + 6);
  await page.mouse.down();
  await page.mouse.move(at.x + 121, at.y + at.height, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.type("Typed after a wobbly press");
  await until("a wobbly press under the empty line gives the caret, not the box", async () => (await line.innerText()).includes("Typed after a wobbly press") && (await page.locator(".skill-note .block-sel").count()) === 0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty again", async () => !(await line.innerText()).trim());
  await line.click();
  await page.keyboard.press("Escape");
  await until("Esc selects the empty line", async () => (await page.locator(".skill-note .block-sel").count()) === 1);
  // Tyler, 2026-12-21: the box stayed through his clicks, with no caret and nothing typed landing.
  await line.click();
  await until("a click on the selected empty line lets go", async () => (await page.locator(".skill-note .block-sel").count()) === 0);
  await page.keyboard.type("It takes typing again");
  await until("and typing lands", async () => (await line.innerText()).includes("It takes typing again"));
  // The same on a line with words, pressed past their end.
  await page.keyboard.press("Escape");
  await until("Esc selects the line", async () => (await page.locator(".skill-note .block-sel").count()) === 1);
  const b = (await line.boundingBox())!;
  await page.mouse.click(b.x + b.width - 6, b.y + b.height / 2);
  await until("a click past its words lets go", async () => (await page.locator(".skill-note .block-sel").count()) === 0);
  // A press elsewhere on the page lets the selected block go too (Notion): the box stayed on a note he had left.
  await page.keyboard.press("Escape");
  await until("Esc selects the line again", async () => (await page.locator(".skill-note .block-sel").count()) === 1);
  await page.locator(".skill-page h1").first().click({ position: { x: 4, y: 4 } });
  await until("a press on the page's title lets go", async () => (await page.locator(".skill-note .block-sel").count()) === 0);
  // A click beside the line, right of the note's column, puts the caret at the line's end (Notion): it went nowhere.
  const ed = (await page.locator(".skill-note .ProseMirror").boundingBox())!;
  await page.mouse.click(ed.x + ed.width + 20, b.y + b.height / 2);
  await page.keyboard.type(" and beside");
  await until("a click beside the line types at its end", async () => (await line.innerText()).trim().endsWith("It takes typing again and beside"));
});
