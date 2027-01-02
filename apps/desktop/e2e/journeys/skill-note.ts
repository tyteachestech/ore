import { type Page } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { failNext, hold, isHeld, journey, loaded, onSkill, ore, skillTab, textFile, unhold, until } from "../harness";

// The Mac's skill page: its overview, and the note, reading, questions and tries each opened from it.

const PARTS = ["Spacing", "Retrieval", "Interleaving", "Desirable difficulty", "What I still mix up"];
// The first part holds a code block with a `# comment`: code, not a heading (F2183).
const LONG = PARTS.map((h, i) => `## ${h}\n\n${i === 0 ? "```sh\n# not a heading\n```\n\n" : ""}${Array.from({ length: 9 }, (_, n) => `Paragraph ${n + 1} of part ${i + 1}: what I know about ${h.toLowerCase()}, in my own words, long enough to wrap onto a second line of the column.`).join("\n\n")}`).join("\n\n");

// The canned AI's answer (e2e/ai/recall-part.json) marks the last of these four lines as left out.
const RECALL_NOTE = "## Retrieval\n\nPulling an answer out of memory changes the memory.\n\nRereading only makes the page feel familiar.\n\n- A failed attempt still helps, as long as the answer follows.\n- Confident mistakes get corrected hardest once you see the answer.\n\n## Nothing yet\n\n## Spacing\n\nThe same minutes work harder when they are spread out.\n";

/** Learning with a note of five parts, put back as it was afterwards. */
async function withLongNote(page: Page, body: () => Promise<void>) {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  await ore("notes", "--skill", "learning", "--set", LONG);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await skillTab(page, "Note");
    await page.locator(".skill-note .ProseMirror h2").first().waitFor();
    await body();
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
    await ore("notes", "--skill", "learning", "--set", was);
  }
}

const view = (page: Page) => page.locator(".skill-page").getAttribute("data-view");
const LEARNING = (page: Page) => page.locator(".sidebar .side-item", { hasText: "Learning" }).first();
const lead = (page: Page) => page.locator(".sh-ask");
const shelf = (page: Page) => page.locator(".desk-reading-head [aria-selected='true']").innerText();
const note = (page: Page) => page.locator(".desk-note");
const top = (page: Page) => note(page).evaluate((e) => e.scrollTop);
const scrollTo = (page: Page, y: number) => note(page).evaluate((e, y) => void (e.scrollTop = y), y);
const inNote = (page: Page) => page.evaluate(() => !!document.activeElement?.closest(".note-editor"));

journey("skill page: it opens on one page that says what waits in it; each thing and each name opens in one click, Esc is back on it at that name, and a skill always reopens on it", async (page) => {
  const learning = () => LEARNING(page).click();
  const t = (await ore("try", "--skill", "learning", "--plan", "Quiz myself before the lecture", "--when", "When I sit down")) as { id: string };
  try {
    await ore("try", t.id, "--pick");
    await page.reload();
    await learning();
    await lead(page).waitFor();
    if ((await view(page)) !== "home") throw new Error(`the skill opened on ${await view(page)}`);
    // Every name opens its own page, and Esc is back beside that name with the keys on it.
    for (const [name, at] of [["Reading", "read"], ["Questions", "questions"], ["Tries", "tries"], ["Note", "note"]] as const) {
      await skillTab(page, name);
      await onSkill(page, at);
      // In the note Esc takes the line, then lets go of the text, before it leaves.
      for (let i = 0; i < 3 && (await view(page)) !== "home"; i++) await page.keyboard.press("Escape");
      await until(`Esc on ${name} is back on the overview, at its name`, async () => (await view(page)) === "home" && (await page.evaluate(() => (document.activeElement as HTMLElement).dataset.to)) === name);
    }
    const cover = page.locator("button.sh-cover").first();
    const title = (await cover.locator(".t").innerText()).trim();
    if (!(await cover.locator(".s").innerText()).trim()) throw new Error("a cover doesn't say how far he is in it");
    await cover.click();
    await page.locator(".doc-head").filter({ hasText: title.slice(0, 20) }).waitFor();
    await page.keyboard.press("Meta+BracketLeft");
    await onSkill(page, "home");
    await page.locator(".sh-does", { hasText: "Quiz myself before the lecture" }).click();
    await page.locator(".desk-one[data-kind=try] h1", { hasText: "Quiz myself before the lecture" }).waitFor();
    await page.locator(".desk-home").click();
    const q = page.locator(".sh-open").first();
    const asked = (await q.locator(".t").innerText()).trim();
    await q.click();
    await until("the question opens on its own page", async () => (await page.locator(".desk-one[data-kind=question] h1").innerText()).trim() === asked);

    await page.keyboard.press("Meta+2");
    await until("⌘2 opens Done", async () => (await view(page)) === "read" && (await shelf(page)) === "Done");
    await page.keyboard.press("Meta+1");
    await until("⌘1 opens To read, its list with the keys", async () => (await shelf(page)) === "To read" && (await page.evaluate(() => !!document.activeElement?.closest(".list"))));
    await page.keyboard.press("n");
    await until("N opens the note with the caret in it", () => inNote(page));
    // Left on a list, a skill still opens on its overview.
    await page.keyboard.press("Meta+2");
    await until("Done is open", async () => (await shelf(page)) === "Done");
    await page.locator(".sidebar .side-item", { hasText: "Teaching" }).first().click();
    await until("another skill is open", async () => (await page.locator("h1.skill-name").innerText()).includes("Teaching"));
    await learning();
    await until("the skill reopened on its overview", async () => (await page.locator("h1.skill-name").innerText()).includes("Learning") && (await view(page)) === "home");
  } finally {
    await ore("annotate", t.id, "--status=deleted");
  }
});

journey("skill overview: a part recalled from it comes back to it, filled, and is not asked for again; the review it starts opens on the question it showed; a cover renames in place", async (page) => {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  await ore("notes", "--skill", "learning", "--set", RECALL_NOTE);
  try {
    await page.reload();
    await LEARNING(page).click();
    const parts = page.locator(".sh-part");
    await parts.first().waitFor();
    const names = async () => (await parts.locator("b").allInnerTexts()).join("|");
    if ((await names()) !== "Retrieval|Spacing") throw new Error(`the note's parts: ${await names()}`);
    // The words stay hidden: seeing them would be the answer.
    if ((await page.locator(".sh-note").innerText()).includes("Pulling")) throw new Error("the overview shows the note's words");
    const next = page.locator(".sh-part[data-next]");
    const inked = (i: number) => parts.nth(i).evaluate((e) => Number(getComputedStyle(e).getPropertyValue("--ink")));
    if ((await next.innerText()).split("\n")[0] !== "Retrieval" || (await inked(0)) !== 0) throw new Error("the first part never recalled is not the one asked for");
    await parts.first().click();
    const field = page.getByRole("textbox", { name: "Retrieval" });
    await until("the field takes the keys", () => field.evaluate((e) => e === document.activeElement));
    await page.keyboard.type("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Escape");
    await until("Esc is back on the overview, on that part", () => parts.first().evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Enter");
    // The journeys' AI is canned and keeps nothing, so the recall it would keep is kept here; the page reads it again.
    const lines = RECALL_NOTE.split("## ")[1]!.split("\n").slice(1).filter((l) => l.trim()).map((l) => l.replace(/^- /, ""));
    await ore("recall-part", "learning", "--part", "Retrieval", "--text", "Pulling it out of memory is what makes it stick.", "--left-out", JSON.stringify({ lines, left_out: [] }));
    await page.keyboard.press("Meta+Enter");
    await page.locator(".part-compare li.left-out").waitFor();
    await page.getByRole("button", { name: "End with a recap" }).click();
    await page.getByRole("button", { name: "Back to the overview" }).click();
    await until("it is filled in, and the other is the one asked for", async () => (await inked(0)) > 0.9 && (await next.innerText()).split("\n")[0] === "Spacing");
    if ((await view(page)) !== "home") throw new Error(`the recap went back to ${await view(page)}`);

    // Rename… is typed on the cover itself, and Esc gives the cover the keys back.
    const cover = page.locator("button.sh-cover").first();
    await cover.click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Rename/ }).click();
    await until("the title is a field with the keys", () => page.evaluate(() => document.activeElement?.matches(".sh-cover input") ?? false));
    await page.keyboard.press("Escape");
    await until("Esc is back on the cover", () => cover.evaluate((e) => e === document.activeElement));

    if (!(await page.locator(".sh-lead").getByRole("button", { name: "Start review" }).count())) throw new Error("nothing due in Learning: this journey needs a review to start");
    const asked = (await lead(page).innerText()).trim();
    await page.getByRole("button", { name: "2 minutes" }).click();
    await until("the review asks the question he pressed under", async () => (await page.locator(".review").innerText().catch(() => "")).includes(asked.slice(0, 40)));
  } finally {
    await page.keyboard.press("Escape");
    await ore("notes", "--skill", "learning", "--set", was);
  }
});

journey("skill page: an answer typed under the question due is kept through a relaunch, goes into Review checked, and is still there when he leaves without rating; rated, the next question is blank", async (page) => {
  await LEARNING(page).click();
  const field = page.locator(".sh-answer");
  await field.fill("Because pulling it out is the practice");
  const asked = (await lead(page).innerText()).trim();
  await page.reload();
  await LEARNING(page).click();
  await until("what he typed is back", async () => (await field.inputValue().catch(() => "")) === "Because pulling it out is the practice");
  await field.focus();
  await page.keyboard.press("Meta+Enter");
  const review = page.locator(".review");
  await review.locator(".quiz-yours, .quiz-answer-line[data-tried]").first().waitFor();
  if (!(await review.innerText()).includes(asked.slice(0, 40))) throw new Error("Review checked another question");
  // Esc: Review closes, its end screen too, and the field has the keys and the words again.
  for (let i = 0; i < 4 && (await review.count()); i++) await page.keyboard.press("Escape"), await page.waitForTimeout(300);
  await until("the field has the keys again", () => field.evaluate((e) => e === document.activeElement));
  if ((await field.inputValue()) !== "Because pulling it out is the practice") throw new Error("the answer he had not rated is gone");
  // Changed after a relaunch, the new words are the ones checked, not the check Review had kept.
  await page.waitForTimeout(500);
  await page.reload();
  await LEARNING(page).click();
  await field.fill("Rereading only feels like knowing");
  // Now through to its rating. A Fact missed once is asked once more.
  await page.getByRole("button", { name: "Check answer" }).click();
  if (await review.locator(".quiz-answer-line[data-tried]").waitFor({ timeout: 1500 }).then(() => true, () => false)) await page.keyboard.press("Enter");
  await review.locator(".quiz-yours", { hasText: "Rereading only feels like knowing" }).waitFor();
  await page.keyboard.press("3");
  await until("the next one is asked", async () => !(await review.locator(".quiz-yours").count()));
  for (let i = 0; i < 4 && (await review.count()); i++) await page.keyboard.press("Escape"), await page.waitForTimeout(300);
  await onSkill(page, "home");
  await until("another question, or none, and nothing typed under it", async () => (await lead(page).innerText()).trim() !== asked && !(await field.inputValue({ timeout: 200 }).catch(() => "")));
  if (await page.evaluate(() => document.activeElement === document.body)) throw new Error("focus fell to the page");
});

journey("skill page: the note keeps its place under the other pages, through a search in them and through being read again", async (page) => {
  await withLongNote(page, async () => {
    await scrollTo(page, 900);
    await page.keyboard.press("Meta+1");
    await until("To read is open", async () => (await view(page)) === "read");
    await page.getByRole("button", { name: "Search sources" }).click();
    await page.keyboard.type("retrieval");
    // Esc clears the search, then closes it: the list stays.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await until("the search is closed", async () => (await page.getByRole("textbox", { name: "Search sources" }).count()) === 0);
    if ((await view(page)) !== "read") throw new Error("Esc in the search left the list");
    await page.keyboard.press("n");
    await until("N puts the caret in the note", () => inNote(page));
    await page.waitForTimeout(300);
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`the note came back at ${await top(page)}, not where he left it`);
    // N again, on the note, puts the caret in it where he is reading, without taking the page to the caret at its top.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("n");
    await until("N on the note puts the caret in it", () => inNote(page));
    await page.waitForTimeout(300);
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`N on the note moved it from 900 to ${await top(page)}`);
    // Another tab opened while the note is still being read keeps the place he left it at, not the top of a page not there yet.
    await page.locator(".sidebar .side-item", { hasText: "Teaching" }).first().click();
    await until("another skill is open", async () => (await page.locator("h1.skill-name").innerText()).includes("Teaching"));
    await hold(page, "notes", 9);
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await until("the note is still being read", () => isHeld(page, "notes"));
    await skillTab(page, "Questions");
    await unhold(page, "notes");
    await loaded(page);
    await skillTab(page, "Note");
    await until("the note is back where it was before it was read again", async () => Math.abs((await top(page)) - 900) <= 1);
  });
});

journey("skill page: F6 goes between the bar and the note, or the list on another page, and the note doesn't move", async (page) => {
  await withLongNote(page, async () => {
    await scrollTo(page, 900);
    const inBar = () => page.evaluate(() => !!document.activeElement?.closest(".desk-bar"));
    // Opened to read: a letter typed now must not land in his words (it did on a slow start, and took the page up).
    if (await inNote(page) || !(await page.evaluate(() => document.activeElement?.matches(".desk-note")))) throw new Error("opening the note put the keys elsewhere than the page");
    await page.keyboard.press("n");
    await until("the caret is in the note", () => inNote(page));
    await page.keyboard.press("F6");
    await until("F6 goes from the note to the bar", inBar);
    await page.keyboard.press("F6");
    await until("and back into the note", () => inNote(page));
    await page.waitForTimeout(200);
    if (Math.abs((await top(page)) - 900) > 1) throw new Error(`F6 scrolled the note to ${await top(page)}`);
    await page.keyboard.press("Meta+1");
    await until("the list has the keys", () => page.evaluate(() => !!document.activeElement?.closest(".list")));
    await page.keyboard.press("F6");
    await until("F6 goes from the list to the bar", inBar);
    await page.keyboard.press("F6");
    await until("and back to the list", () => page.evaluate(() => !!document.activeElement?.closest(".list")));
  });
});

journey("skill note Contents (D440): it lists the headings with a dot on the one he is in, a pick brings one to the top, and arrows walk it", async (page) => {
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
    const y0 = (await note(page).boundingBox())!.y;
    await until("the heading sits just under the bar", async () => {
      const h = (await page.locator(".skill-note h2", { hasText: PARTS[2] }).boundingBox())!;
      return h.y >= y0 && h.y < y0 + 60;
    });
    await page.locator(".skill-note h2", { hasText: PARTS[4] }).evaluate((h) => h.scrollIntoView({ block: "start" }));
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
  });
});

journey("skill note Recall (D441): note and list hidden while he writes a part, the AI marks what he left out, his sources show where it is said, his wording goes in with ⌘Z, Next and a recap end the run", async (page) => {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  await ore("notes", "--skill", "learning", "--set", RECALL_NOTE);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await skillTab(page, "Note");
    await page.locator(".skill-note .ProseMirror h2").first().waitFor();
    const marks = page.locator(".part-recall-mark");
    await until("Recall sits beside each part with lines, none beside an empty one", async () => (await marks.allInnerTexts()).length === 2);
    const names = await marks.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    if (names.join("|") !== "Recall Retrieval from memory|Recall Spacing from memory") throw new Error(`Recall marks: ${names.join("|")}`);
    // Beside its heading, on its line.
    const h = (await page.locator(".skill-note .ProseMirror h2").first().boundingBox())!;
    const m = (await marks.first().boundingBox())!;
    if (Math.abs(m.y + m.height / 2 - (h.y + h.height / 2)) > 4) throw new Error(`Recall is ${m.y} beside a heading at ${h.y}`);

    await marks.first().click();
    const field = page.getByRole("textbox", { name: "Retrieval" });
    await until("the field takes the keys", () => field.evaluate((e) => e === document.activeElement));
    if (await page.locator(".skill-note").isVisible()) throw new Error("the note shows while he recalls");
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
    // Back from the Reader (its jump first, then the page) is back where he was, the passage still there. Esc in the
    // very moment it is back is heard too: it was lost until the page had been drawn.
    await page.evaluate(() => {
      const seen = new MutationObserver(() => {
        if (!document.querySelector(".part-missed .part-passage")) return;
        seen.disconnect();
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      seen.observe(document.body, { childList: true, subtree: true });
    });
    await until("back is back on the passage, and Esc on the note", async () => {
      if (await page.locator(".doc-head").count()) await page.keyboard.press("Meta+BracketLeft");
      return page.locator(".skill-note").isVisible();
    });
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

journey("skill page Ten minutes (D442): in the Recall menu, never the opening; a strip of planned steps, the part he has not recalled, read what he missed, a check-in on his try, a recap; every step skippable, Stop and Esc end it", async (page) => {
  const was = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  // Nothing to recall and nothing being tried: no Ten minutes.
  await ore("notes", "--skill", "learning", "--set", "## Only a heading\n");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByRole("button", { name: "Plan something to try" }).waitFor(); // his tries are read
  await skillTab(page, "Note");
  await page.locator(".skill-note .ProseMirror h2").first().waitFor();
  await page.getByRole("button", { name: "Write what you know" }).waitFor(); // no menu, so no Ten minutes in it
  await ore("notes", "--skill", "learning", "--set", "## Retrieval\n\nPulling an answer out of memory changes the memory.\n\nRereading only makes the page feel familiar.\n\n- A failed attempt still helps, as long as the answer follows.\n- Confident mistakes get corrected hardest once you see the answer.\n\n## Nothing yet\n");
  const t = (await ore("try", "--skill", "learning", "--plan", "Open my next video with a question", "--when", "When I outline a video")) as { id: string };
  const id = t.id;
  await ore("try", t.id, "--pick");
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await skillTab(page, "Note");
    await page.locator(".skill-note .ProseMirror h2").first().waitFor();
    const button = page.locator(".desk-recall");
    const ten = { click: async () => (await button.click(), await page.getByRole("button", { name: "Ten minutes, guided" }).click()) };
    await ten.click();
    const strip = page.getByRole("navigation", { name: "Ten minutes on Learning" });
    const labels = async () => (await strip.locator(".ten-seg .lb").allInnerTexts()).map((l) => l.split("\n")[0]).join("|");
    await strip.waitFor();
    if ((await labels()) !== "Recall a part|Read what you missed|Your try|Recap") throw new Error(`the strip: ${await labels()}`);
    // Esc in the try's box ends it too, not only the box.
    const how = page.getByRole("textbox", { name: "What happened" });
    await strip.getByRole("button", { name: "Skip to Your try" }).click();
    // Begun and left for the recall, it is still a step of this run, with his words in it.
    await how.fill("Counted to three first");
    await strip.getByRole("button", { name: "Back to Recall a part" }).click();
    await strip.getByRole("button", { name: "Skip to Your try" }).click();
    if ((await how.inputValue()) !== "Counted to three first") throw new Error("his words about the try were lost on the way back to it");
    await how.fill("");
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
    await until("Recall takes the keys, the note out of sight", async () => (await field.evaluate((e) => e === document.activeElement)) && !(await page.locator(".skill-note").isVisible()));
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
    await page.keyboard.press("Enter"); // the same plan next time
    await until("what the mole says back has the way on", () => page.getByRole("button", { name: "Next: the recap" }).evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Enter");
    await page.getByText("Ten minutes done").waitFor();
    const did = await page.locator(".recap-did li").allInnerTexts();
    if (!did[0]?.startsWith("Recalled Retrieval") || !did.includes("Your try: “Asked first, then waited.”")) throw new Error(`the recap says: ${did.join(" | ")}`);
    await page.keyboard.press("Escape");
    await page.locator(".skill-note").waitFor();
    await until("Esc ends it on the button that started it", () => button.evaluate((e) => e === document.activeElement));

    // Any step can be skipped from the strip; Stop ends it.
    await ten.click();
    await strip.getByRole("button", { name: "Skip to Recap" }).click();
    await page.getByText("Ten minutes done").waitFor();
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

journey("skill overview: a cover's keys act on that source alone; Reading and Questions opened by the keys take them; a note of one part just recalled isn't asked for again, one with no heading still opens, and a Linked from row opens the note it quotes", async (page) => {
  const read = async (skill: string) => ((await ore("notes", "--skill", skill)) as { text: string }).text;
  const was = await read("learning"), habits = await read("habits");
  const copied = () => page.evaluate(() => (window as unknown as { copied: string[] }).copied);
  try {
    await ore("notes", "--skill", "learning", "--set", "Said with no heading over it.");
    await ore("notes", "--skill", "habits", "--set", `${habits}\n\nThe quoted line, from [Learning](ore:skill/learning).`);
    await page.reload();
    await LEARNING(page).click();
    // ⌥⌘C on a cover: that source's path, once. The hidden list's first row took the same press.
    const cover = page.locator("button.sh-cover").nth(1);
    await cover.focus();
    await page.evaluate(() => {
      const w = window as unknown as { copied: string[] };
      w.copied = [];
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void w.copied.push(t) } });
    });
    const id = await cover.getAttribute("data-id");
    await page.keyboard.press("Alt+Meta+KeyC");
    await until("the cover's path is copied", async () => (await copied()).length > 0);
    await page.waitForTimeout(200);
    const paths = await copied();
    if (paths.length !== 1 || !paths[0]!.includes(id!)) throw new Error(`copied ${JSON.stringify(paths)}, not only ${id}`);

    // Dragged onto a sidebar skill it isn't under, a cover is filed there, as a row in the lists is; the drop never opens it.
    // Measured once the try over it is in: past a second the covers no longer wait for it (F3440).
    await page.locator(".sh-try .sh-does").waitFor();
    const from = (await cover.boundingBox())!, onto = page.locator(".sidebar .side-item[data-drop-skill='habits']"), box = (await onto.boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x - 20, from.y + 30, { steps: 4 });
    await page.locator(".row-ghost").waitFor();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
    await until("the skill under the pointer is lit", async () => (await onto.getAttribute("class"))?.includes("drop-on") ?? false);
    await page.mouse.up();
    const filed = async () => ((await ore("ls")) as { id: string; skills: string[] }[]).find((i) => i.id === id)!.skills.includes("habits");
    await until("the cover is filed under Habits", filed);
    if ((await view(page)) !== "home") throw new Error("the drop opened the source");
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes it back", async () => !(await filed()));

    for (const [name, to] of [["Reading", ".list"], ["Questions", ".desk-pane"]] as const) {
      await page.locator(`.sh-name[data-to="${name}"]`).focus();
      await page.keyboard.press("Enter");
      await until(`${name} has the keys`, () => page.evaluate((to) => !!document.activeElement?.closest(to), to));
      await page.keyboard.press("Escape");
      await until("Esc is back on the overview", async () => (await view(page)) === "home");
    }

    await page.locator(".sh-note").getByRole("button", { name: "Open your note" }).click();
    await until("the note opens", async () => (await view(page)) === "note");
    await page.locator(".linked-from .backlink", { hasText: "The quoted line" }).click();
    await until("the row opens the note it quotes", async () => (await page.locator("h1.skill-name").innerText()).includes("Habits") && (await view(page)) === "note");

    // One part, recalled on this visit through the recall view, which takes the overview's place.
    await ore("notes", "--skill", "learning", "--set", "## Retrieval\n\nPulling an answer out of memory changes the memory.\n");
    await page.reload();
    await LEARNING(page).click();
    const part = page.locator(".sh-part");
    await page.locator(".sh-part[data-next]").waitFor();
    await part.click();
    await page.getByRole("textbox", { name: "Retrieval" }).waitFor();
    await ore("recall-part", "learning", "--part", "Retrieval", "--text", "Pulling it out.", "--left-out", JSON.stringify({ lines: ["Pulling an answer out of memory changes the memory."], left_out: [] }));
    await page.keyboard.type("Pulling it out of memory is what makes it stick.");
    await page.keyboard.press("Meta+Enter");
    // With a try planned, the recap offers to rehearse it in Back's place: none is here.
    for (const t of (await ore("tries", "--skill=learning")) as { id: string; when?: string }[]) if (t.when) await ore("try", t.id, "--when=");
    // What is due comes in while he presses Back: Review never takes Back's place under the press (F3326).
    await hold(page, "due", 9);
    await page.getByRole("button", { name: "End with a recap" }).click();
    await page.getByRole("button", { name: "Back to the overview" }).hover();
    await until("what is due is being read", () => isHeld(page, "due"));
    await page.mouse.down();
    await unhold(page, "due");
    await page.waitForTimeout(400);
    await page.mouse.up();
    await until("it is filled in", () => part.evaluate((e) => Number(getComputedStyle(e).getPropertyValue("--ink")) > 0.9));
    if (await page.locator(".sh-part[data-next]").count()) throw new Error("the part he just recalled is asked for again");
  } finally {
    await ore("notes", "--skill", "learning", "--set", was);
    await ore("notes", "--skill", "habits", "--set", habits);
  }
});

journey("skill page at its worst: an empty skill says what each part is for; words that never break stay in their boxes, on the overview, in the lists and the recall", async (page) => {
  const empty = (await ore("skills", "add", "Worst Case Skill")) as { id: string };
  const long = "Retrieval" + "practice".repeat(30);
  const file = await textFile("worst-case.md", `# ${long}\n\nConfident mistakes get corrected hardest once you see the answer, the hypercorrection effect.\n`);
  const open = async () => (await page.reload(), await page.locator(".sidebar .side-item", { hasText: "Worst Case Skill" }).first().click());
  await open();
  await until("an empty skill's ways to start", async () => (await page.locator(".sh-lead .home-go, .sh-blank, .sh-first, .sh-sheet").allInnerTexts()).map((t) => t.trim().replace(/\s+/g, " ")).join("|") === "Add a source|When I’ll|Ask a question|What do you already know?");
  if (await page.locator(".skill-shown .shown-line").count()) throw new Error("a history line before two proofs");

  const made = (await ore("add", file, "--no-enrich", `--skill=${empty.id}`)) as { id: string };
  await ore("notes", "--skill", empty.id, "--set", `## ${long}\n\n- Confident mistakes get corrected hardest once you see the answer.\n`);
  const t = (await ore("try", "--skill", empty.id, "--plan", long, "--when", long)) as { id: string };
  await ore("try", t.id, "--pick");
  await ore("snippet", "--text", long, "--intent=question", `--skill=${empty.id}`, "--no-enrich");
  await open();
  const cover = page.locator("button.sh-cover");
  await cover.locator(".sh-face", { hasText: "Retrieval" }).waitFor();
  if (!/Not started/.test(await cover.locator(".s").innerText())) throw new Error(`where he is in it: ${await cover.locator(".s").innerText()}`);
  /** Anything whose words run past its own box and are cut there with no "…" to say so (a row of Questions is drawn 10 px
   *  wider than its section on purpose). */
  const out = (sel: string) => page.locator(sel).first().evaluate((box) =>
    [box, ...box.querySelectorAll<HTMLElement>("*")]
      .filter((e) => e.clientWidth > 0 && !e.matches(".sh-asks") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== "ellipsis" && !(e instanceof SVGElement))
      .map((e) => `${e.tagName}.${e.getAttribute("class")}`).slice(0, 3));
  const fits = async (sel: string) => { const o = await out(sel); if (o.length) throw new Error(`${sel} runs out of its box: ${o.join(", ")}`); };
  for (const s of [".sh-does", ".sh-open", ".sh-part"]) await page.locator(s, { hasText: "practice" }).waitFor();
  await fits(".sh");
  await skillTab(page, "Note");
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
  await fits(".desk-pane");
  await page.keyboard.press("Escape");
  for (const tab of ["Questions", "Tries"] as const) {
    await skillTab(page, tab);
    await page.locator(".desk-one h1").waitFor();
    await fits(".desk-list");
    await fits(".desk-one");
  }
  // Everything read: Reading keeps its name, for what he has read, and offers to add.
  await ore("status", made.id, "done");
  await open();
  await until("nothing left to read on", async () => (await page.locator(".sh-read .sh-first").innerText()).trim() === "Add something to read");
  await ore("edit", made.id, "--skills", "");
});

journey("skill note, empty: a click on its one empty line always gives the caret, also after Esc selected the line, and typing lands (F2269)", async (page) => {
  await ore("skills", "add", "Empty Note Skill");
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Empty Note Skill" }).first().click();
  await skillTab(page, "Note");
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
  await page.locator(".desk-bar").click({ position: { x: 700, y: 6 } });
  await until("a press on the page's bar lets go", async () => (await page.locator(".skill-note .block-sel").count()) === 0);
  // A click beside the line, right of the note's column, puts the caret at the line's end (Notion): it went nowhere.
  const ed = (await page.locator(".skill-note .ProseMirror").boundingBox())!;
  await page.mouse.click(ed.x + ed.width + 20, b.y + b.height / 2);
  await page.keyboard.type(" and beside");
  await until("a click beside the line types at its end", async () => (await line.innerText()).trim().endsWith("It takes typing again and beside"));
});

/** A drawing of three boxes, wide enough to go beside its text only in a wide window. */
const LOOP = JSON.stringify({
  type: "excalidraw", version: 2, appState: {}, files: {},
  elements: ["Recall", "Check", "Space"].flatMap((name, i) => {
    const at = { angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, roughness: 0, opacity: 100, seed: 1, version: 1, isDeleted: false, groupIds: [], roundness: null };
    return [
      { ...at, id: `b${i}`, type: "rectangle", x: 0, y: i * 130, width: 180, height: 70, boundElements: [{ id: `t${i}`, type: "text" }] },
      { ...at, id: `t${i}`, type: "text", x: 40, y: i * 130 + 22, width: 100, height: 25, text: name, originalText: name, fontSize: 20, fontFamily: 2, textAlign: "center", verticalAlign: "middle", containerId: `b${i}`, lineHeight: 1.25, boundElements: [] },
    ];
  }),
});

journey("skill page, a drawing: it goes beside its text in a wide window and back, his line stays put, it opens beside its own part's words, and Esc keeps what he drew from memory", async (page) => {
  const { dir } = (await ore("notes", "--skill", "learning")) as { dir: string };
  const file = join(dir, "diagrams", "e2e-loop.excalidraw");
  mkdirSync(join(dir, "diagrams"), { recursive: true });
  writeFileSync(file, LOOP);
  try {
    await withLongNote(page, async () => {
      const long = LONG.replace("## Retrieval\n\n", "## Retrieval\n\n![The loop](diagrams/e2e-loop.excalidraw)\n\nWhat retrieval is for.\n\n");
      await ore("notes", "--skill", "learning", "--set", long);
      await page.reload();
      await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
      await skillTab(page, "Note");
      const drawing = page.locator(".skill-note .note-diagram");
      await drawing.locator("svg").first().waitFor();
      const beside = () => drawing.evaluate((e) => e.hasAttribute("data-beside"));
      if (await beside()) throw new Error("beside its text with no room for it");
      // Below the drawing, the line at the top stays at the top through each new width.
      const line = page.locator(".skill-note p", { hasText: "Paragraph 3 of part 3" });
      const off = async () => (await line.boundingBox())!.y - (await note(page).boundingBox())!.y;
      await scrollTo(page, (await top(page)) + (await off()) - 4);
      const was = await off();
      for (const [width, side] of [[1720, true], [1280, false]] as const) {
        await page.setViewportSize({ width, height: 800 });
        await until(`${width} wide: the drawing is ${side ? "beside" : "across"}`, async () => (await beside()) === side);
        await until(`${width} wide: his line is where it was`, async () => Math.abs((await off()) - was) < 24);
      }
      // Its own part's words are beside it, not the code of the part over it, which has a # comment.
      await drawing.scrollIntoViewIfNeeded();
      await drawing.click();
      const opened = page.getByRole("dialog", { name: "Diagram: Retrieval" });
      await opened.waitFor();
      await opened.getByText("What retrieval is for.").waitFor();
      // Two fingers down: the pinch zooms it, and neither finger drags it back.
      const zoom = await opened.locator(".focus-stage").evaluate(async (e) => {
        Element.prototype.setPointerCapture = () => {}; // made-up fingers can't be captured
        const wide = () => Number(e.querySelector(".focus-art")!.getAttribute("viewBox")!.split(" ")[2]);
        const finger = (type: string, pointerId: number, clientX: number) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX, clientY: 400, button: 0 }));
        const frame = () => new Promise((r) => setTimeout(r, 60));
        const was = wide();
        finger("pointerdown", 21, 400); finger("pointerdown", 22, 500);
        await frame();
        e.dispatchEvent(Object.assign(new Event("gesturestart", { cancelable: true })));
        e.dispatchEvent(Object.assign(new Event("gesturechange", { cancelable: true }), { scale: 2, clientX: 450, clientY: 400 }));
        await frame();
        finger("pointermove", 21, 340); finger("pointermove", 22, 560);
        await frame();
        finger("pointerup", 21, 340); finger("pointermove", 22, 600); finger("pointerup", 22, 600);
        await frame();
        return wide() / was;
      });
      if (zoom > 0.7) throw new Error(`the pinch snapped back: ${zoom}`);
      await opened.getByRole("button", { name: "Draw from memory" }).click();
      const canvas = opened.locator(".diagram-canvas");
      await canvas.waitFor();
      await loaded(page);
      const box = (await canvas.boundingBox())!;
      await page.keyboard.press("r");
      await page.mouse.move(box.x + 200, box.y + 160);
      await page.mouse.down();
      await page.mouse.move(box.x + 360, box.y + 240, { steps: 4 });
      await page.mouse.up();
      await opened.getByRole("button", { name: "Compare", exact: true }).click();
      await opened.getByRole("button", { name: "Draw more" }).waitFor();
      await page.keyboard.press("Escape");
      await opened.getByRole("button", { name: "Go on drawing" }).waitFor();
      await page.keyboard.press("Escape");
      await until("Esc is back on the note", async () => (await opened.count()) === 0);
      await drawing.click();
      await opened.getByRole("button", { name: "Go on drawing" }).waitFor();
      // Recalled again, it can start from a blank page: with nothing drawn, Stop has nothing to go on with.
      await opened.getByRole("button", { name: "Start again" }).click();
      await page.locator(".toast", { hasText: "Started a blank page" }).getByRole("button", { name: "Undo" }).click();
      await opened.getByRole("button", { name: "Stop" }).click();
      await opened.getByRole("button", { name: "Go on drawing" }).waitFor(); // Undo gave it back
      await opened.getByRole("button", { name: "Start again" }).click();
      await opened.getByRole("button", { name: "Stop" }).click();
      await opened.getByRole("button", { name: "Draw from memory" }).waitFor();
      await page.keyboard.press("Escape");
    });
  } finally {
    rmSync(file, { force: true });
  }
});

journey("skill page: an answer goes in a part, never in a kept Dig; Reading's keys work while a recall waits; Contents marks a short last part; nothing is asked for over what has not loaded", async (page) => {
  await withLongNote(page, async () => {
    await ore("notes", "--skill", "learning", "--set", `${LONG}\n\n## Last\n\nShort.\n\n## Dig, 2026-12-20\n\n- What I wrote.\n`);
    // Nothing is said of what is not read yet.
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await hold(page, "questions", 9);
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await lead(page).waitFor();
    if (await page.locator(".sh-asks .sh-first").count()) throw new Error("it asks for a question over the ones he has, still loading");
    await unhold(page, "questions");
    await page.locator(".sh-open").first().waitFor();
    await skillTab(page, "Note");
    await page.locator(".skill-note .ProseMirror h2").first().waitFor();
    // The last parts can't reach the top.
    await scrollTo(page, 99_999);
    await page.getByRole("button", { name: "Contents" }).click();
    const outline = page.getByRole("navigation", { name: "In this note" });
    await until("the part at the foot is marked", async () => /Dig|Last/.test(await outline.locator("[aria-current]").innerText()));
    await page.keyboard.press("Escape");
    // A recall left open on the note.
    await page.locator(".desk-recall").click();
    await page.getByRole("button", { name: /^Spacing/ }).first().click();
    await page.getByRole("textbox", { name: "Spacing" }).waitFor();
    await skillTab(page, "Reading"); // by the overview, which the note's recall doesn't cover
    await page.keyboard.press("Meta+2");
    await until("⌘2 opens Done", async () => (await shelf(page)) === "Done");
    await skillTab(page, "Questions");
    await page.getByRole("button", { name: "Ask a question" }).first().click();
    await page.getByLabel("New question").fill("What is a dig for?");
    await page.keyboard.press("Enter");
    await page.locator(".desk-row", { hasText: "What is a dig for?" }).click();
    await page.getByLabel("Your answer to What is a dig for?").fill("It asks the whole goal at once.");
    await page.keyboard.press("Meta+Enter");
    await page.locator(".desk-earned button", { hasText: "In your note, under Last" }).waitFor();
  });
});

journey("skill overview: showing Recall leaves the next row of headings still", async (page) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => {
    const text = ["Intro", "Spaced retrieval practice", "Evidence", "Examples"].map((h) => `## ${h}\n\nA short answer.`).join("\n\n");
    (window as unknown as { __ORE_EDIT: object }).__ORE_EDIT = { notes: (note: object) => ({ ...note, text }) };
  });
  await LEARNING(page).click();
  const part = page.getByRole("button", { name: "Recall Spaced retrieval practice" });
  await part.scrollIntoViewIfNeeded();
  const top = () => page.locator(".sh-part").nth(2).evaluate((el) => el.getBoundingClientRect().top - el.closest(".sh-page")!.getBoundingClientRect().top);
  const before = await top();
  await part.hover();
  if ((await top()) !== before) throw new Error("Showing Recall moved the next heading");
});
