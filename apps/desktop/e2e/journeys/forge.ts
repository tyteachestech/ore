import { type Page } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openLibrary, writeNewCard } from "../../../../packages/core/src/index";
import { answered, awayAndBack, duringReply, hold, isHeld, journey, LIB, loaded, openSource, ore, oreCalls, release, reveal, searchPick, select, settled, startReview, TESTING, type TryRec, until } from "../harness";

journey("try it: 4 marks a technique, the Forge makes it the one he is trying, each use is kept (through a failed save and a reload), and the third makes it his", async (page) => {
  await openSource(page, TESTING);
  await select(page, "Each successful retrieval changes the memory itself");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("4");
  const sw = page.getByRole("dialog", { name: "Highlight" }).getByRole("button", { name: "Try it" });
  await until("Try it is on", async () => (await sw.getAttribute("aria-pressed")) === "true");
  await until("the plan field has the caret", async () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Plan"));
  await page.keyboard.type("Quiz myself before each edit session");
  await page.keyboard.press("Enter");
  await page.locator(".collected-chip.apply").waitFor();
  await until("the plan is saved", async () => JSON.stringify(await ore("tries")).includes("Quiz myself before each edit session")).catch(async (e) => { throw new Error(`${(e as Error).message}: ${JSON.stringify(await ore("tries"))}`); });
  const PLAN = "Quiz myself before each edit session";
  /** Its page, from the skill page through the Forge. */
  const openTry = async () => {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Forge" }).click();
    await page.locator(".forge-open").filter({ hasText: PLAN }).click();
    await page.locator(".try-title").filter({ hasText: PLAN }).waitFor();
  };
  await openTry();
  // Another journey's try may be the one in the works: he picks this one.
  const pick = page.locator(".try-go", { hasText: "Try this now" });
  if (await pick.count()) await pick.click();
  // The plan's cue, written in place: Enter saves it.
  await page.getByLabel("When").fill("I sit down to edit");
  await page.keyboard.press("Enter");
  await until("the cue is saved", async () => ((await ore("tries")) as { note?: string; when?: string }[]).some((t) => t.note === PLAN && t.when === "I sit down to edit"));
  await page.locator(".try-go", { hasText: "I did it" }).click();
  const field = page.getByLabel("How did it go?");
  await field.fill("Caught two gaps before recording");
  // Left half-written (a reload, a restart): the try opens on his words, not on "I did it" again (real-use round 16).
  await Bun.sleep(500);
  await page.reload();
  await openTry();
  await field.waitFor({ timeout: 5000 }).catch(() => { throw new Error("the try came back with his half-written write-up hidden behind I did it"); });
  if ((await field.inputValue()) !== "Caught two gaps before recording") throw new Error("the half-written write-up is gone");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { tried: "The library is read-only." }));
  await page.keyboard.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  if (!(await field.isVisible()) || (await field.inputValue()) !== "Caught two gaps before recording") throw new Error("the failed save lost what he wrote");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  await field.focus();
  await page.keyboard.press("Enter");
  const round = page.locator(".try-round", { hasText: "Caught two gaps before recording" });
  await round.waitFor();
  if (await page.getByRole("button", { name: "It’s mine" }).count()) throw new Error("It's mine was offered before the third use");
  await Bun.sleep(500);
  await page.reload();
  await openTry();
  await round.waitFor();
  // The skill page shows it in one line with its cue; its box asks how it went there too.
  await page.locator(".crumbs button").first().click();
  const now = page.locator(".try-now").filter({ hasText: PLAN });
  await now.waitFor();
  if (!(await now.innerText()).includes("I sit down to edit")) throw new Error("the line lost its cue");
  await now.getByRole("checkbox", { name: "I did it" }).click();
  // Its buttons squeezed the box to 95 px in the page's narrow column (month rehearsal).
  const room = await now.evaluate((el) => el.querySelector(".try-did .field")!.getBoundingClientRect().width / el.getBoundingClientRect().width);
  if (room < 0.75) throw new Error(`the box to write in is ${Math.round(room * 100)}% of the column`);
  await page.getByLabel("How did it go?").fill("Faster this time");
  // Save, not "Again", Review's lowest rating: he looked for Save, clicked away and nothing was kept (F2312).
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByLabel("How did it go?").waitFor({ state: "detached" });
  await until("the second use is kept", async () => ((await ore("tries")) as { note?: string; uses?: unknown[] }[]).find((t) => t.note === PLAN)?.uses?.length === 2);
  // The third use: it can be his, and then it is a tool beside the goal.
  await now.getByRole("checkbox", { name: "I did it" }).click();
  await page.getByLabel("How did it go?").fill("No notes needed");
  await page.getByRole("button", { name: "It’s mine" }).click();
  const tool = page.getByRole("button", { name: `Yours: ${PLAN}` });
  await tool.waitFor();
  if (await now.count()) throw new Error("a try that is his is still the one in the works");
  // ⌘Z takes it back: it is the one he is trying again, with its two uses.
  await page.locator(".skill-page, main").first().click({ position: { x: 2, y: 2 } }).catch(() => {});
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts it back in the works", async () => (await tool.count()) === 0 && (await now.count()) === 1);
  const mine = ((await ore("tries")) as { note?: string; status: string; uses?: unknown[]; reflection?: string }[]).find((t) => t.note === PLAN);
  if (!mine || mine.status !== "open" || mine.uses?.length !== 2 || mine.reflection) throw new Error(`the library kept it as his: ${JSON.stringify(mine)}`);
});

journey("forge: a use written up keeps its moment, the mole says one line under it, and the keys land in When for a new one (D324)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: /^Focus & Attention$/ }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill("Phone in the other room");
  await page.getByLabel("When…").fill("I sit down to write");
  await page.keyboard.press("Enter");
  const row = page.locator(".forge-row").filter({ hasText: "Phone in the other room" });
  await row.locator(".forge-open").click();
  const id = (await page.locator(".try-page").getAttribute("data-try"))!;
  try {
    await page.getByRole("button", { name: "I did it" }).click();
    await page.getByLabel("How did it go?").fill("Wrote for an hour without checking it.");
    await page.keyboard.press("Enter");
    const use = page.locator(".try-use").filter({ hasText: "Wrote for an hour without checking it." });
    await use.locator("small").filter({ hasText: "I sit down to write" }).waitFor();
    await use.locator(".try-mole").filter({ hasText: "Cut the rewind to two beats" }).waitFor();
    // The next use somewhere new: When has the keys with its words selected, so typing replaces them...
    await until("the keys are in When, its words selected", () => page.evaluate(() => { const f = document.activeElement as HTMLTextAreaElement | null; return !!f?.closest(".plan-line") && f.selectionStart === 0 && f.selectionEnd === f.value.length && f.value === "I sit down to write"; }));
    await page.keyboard.type("I open my inbox");
    await page.keyboard.press("Enter");
    await until("the new cue is saved", async () => ((await ore("tries", "--skill", "focus-attention")) as { id: string; when?: string }[]).find((t) => t.id === id)?.when === "I open my inbox");
    // ...and the use keeps the moment it happened in.
    await use.locator("small").filter({ hasText: "I sit down to write" }).waitFor();
  } finally {
    await page.locator(".sidebar .side-item").first().click().catch(() => {}); // off the try's page before it goes
    await ore("annotate", id, "--status", "deleted");
  }
});

journey("try it: the exercise made from a try opens a review of its source, where it is answered (real-use round 14)", async (page) => {
  const PLAN = "Quiz myself before each edit session";
  const t = ((await ore("tries")) as { id: string; item: string; note?: string }[]).find((x) => x.note === PLAN)!;
  const made = writeNewCard(openLibrary(LIB), { kind: "card", item: t.item, skills: ["learning"], topics: [], content_type: "fact", question: "What did quizzing before an edit session change?", answer: "It got faster each time.", rubric: [], annotation: t.id });
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Forge" }).click();
    await page.locator(".forge-open").filter({ hasText: PLAN }).click();
    await page.getByRole("button", { name: "What did quizzing before an edit session change?" }).click();
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("card", "retire", made.meta.id);
  }
});

journey("forge: a try typed with no passage waits, Try this now swaps it in, and Remove takes it out with Undo", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: /^Creativity$/ }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill("Lay out running shoes the night before");
  await page.getByLabel("When…").fill("I brush my teeth");
  await page.keyboard.press("Enter");
  const row = page.locator(".forge-row").filter({ hasText: "Lay out running shoes the night before" });
  await row.waitFor();
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill("Walk before the first coffee");
  await page.keyboard.press("Enter");
  const second = page.locator(".forge-row").filter({ hasText: "Walk before the first coffee" });
  await until("the first he added is the one in the works, the second waits", async () => (await row.getAttribute("data-state")) === "now" && (await second.getAttribute("data-state")) === "waiting");
  // Neither is a source: the skill's list and All sources don't show them.
  if (((await ore("ls")) as { title: string }[]).some((i) => /running shoes|first coffee/.test(i.title))) throw new Error("a typed try is listed as a source");
  await second.hover();
  await second.getByRole("button", { name: "Try this now" }).click();
  await until("the pick swaps them", async () => (await second.getAttribute("data-state")) === "now" && (await row.getAttribute("data-state")) === "waiting");
  // ↓ from a row moves to the next; Enter opens its page; the crumb goes back.
  await second.locator(".forge-open").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.locator(".try-title").filter({ hasText: "Lay out running shoes the night before" }).waitFor();
  if (await page.locator(".try-from").count()) throw new Error("a typed try shows a passage it never had");
  // One he did while it waited is written up from its menu, and the one he is on stays his.
  await page.getByRole("button", { name: "Try actions" }).click();
  await page.getByRole("menuitem", { name: "I did it" }).click();
  await page.getByLabel("How did it go?").fill("Ran before work.");
  await page.keyboard.press("Enter");
  await page.locator(".try-use").filter({ hasText: "Ran before work." }).waitFor();
  await page.getByRole("button", { name: "Try this now" }).waitFor();
  await page.locator(".crumbs button", { hasText: "Forge" }).click();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await until("the row is gone", async () => (await row.count()) === 0);
  await page.locator(".toast").filter({ hasText: "Removed" }).getByRole("button", { name: "Undo" }).click();
  await row.waitFor();
  // Back steps through the pages like any view: the try's page he came from, the Forge, then the skill.
  const back = page.getByRole("button", { name: "Back", exact: true }).first();
  await back.click();
  await page.locator(".try-title").waitFor();
  await back.click();
  await page.locator(".forge-row").first().waitFor();
  await back.click();
  await page.locator(".skill-hero").waitFor();
});

/** A try he types into the Forge of `skill`, opened on its own page; returns its id. */
async function newTry(page: Page, skill: string, plan: string) {
  await page.locator(".sidebar .side-item", { hasText: new RegExp(`^${skill}$`) }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill(plan);
  await page.keyboard.press("Enter");
  await page.locator(".forge-row").filter({ hasText: plan }).locator(".forge-open").click();
  return (await page.locator(".try-page").getAttribute("data-try"))!;
}

const tryById = async (id: string) => ((await ore("tries", "--skill", "creativity")) as TryRec[]).find((t) => t.id === id);

journey("forge: ⌘Z while a plan edit is still being written takes back that edit, never the try (Codex UX sweep)", async (page) => {
  const id = await newTry(page, "Creativity", "Sketch one idea before lunch");
  try {
    await hold(page, "try");
    const when = page.locator(".plan-line", { hasText: /^When/ }).locator("textarea");
    await when.click();
    await page.keyboard.type("After breakfast");
    await page.keyboard.press("Enter");
    await until("the plan's write is out", () => isHeld(page, "try"));
    await page.keyboard.press("Meta+z");
    await release(page, "try");
    await until("the When edit is taken back", async () => (await tryById(id))?.when === "" || (await tryById(id))?.when === undefined);
    if (!(await tryById(id))) throw new Error("⌘Z took the whole try away");
    await page.locator(".try-page").waitFor();
  } finally {
    await page.locator(".sidebar .side-item").first().click().catch(() => {});
    await ore("annotate", id, "--status", "deleted");
  }
});

journey("forge: Again pressed twice while its use is being saved keeps one use (Codex UX sweep)", async (page) => {
  // The button reads Save since F2312; the title keeps the guard phrase of F460.
  const id = await newTry(page, "Creativity", "Write three bad first lines");
  try {
    const go = page.getByRole("button", { name: "Try this now" });
    if (await go.count()) await go.click();
    await page.getByRole("button", { name: "I did it" }).first().click();
    await page.getByLabel("How did it go?").fill("Two were usable.");
    await hold(page, "tried");
    const again = page.getByRole("button", { name: "Save", exact: true });
    await again.click();
    await until("the use's write is out", () => isHeld(page, "tried"));
    if (!(await again.isDisabled())) throw new Error("Save still offers another press while its write is out");
    await again.click({ force: true });
    await release(page, "tried");
    await until("the use is saved", async () => ((await tryById(id))?.uses?.length ?? 0) > 0);
    await Bun.sleep(500);
    const n = (await tryById(id))?.uses?.length;
    if (n !== 1) throw new Error(`one use was saved ${n} times`);
  } finally {
    await page.locator(".sidebar .side-item").first().click().catch(() => {});
    await ore("annotate", id, "--status", "deleted");
  }
});

journey("forge: a try typed with the pointer is added with its Add button (Codex UX sweep)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: /^Creativity$/ }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await page.getByRole("button", { name: "Add something to try" }).click();
  const add = page.locator(".forge-add").getByRole("button", { name: "Add", exact: true });
  if (!(await add.isDisabled())) throw new Error("Add is live with nothing typed");
  await page.getByLabel("I’ll…").fill("Hum the tune before writing it down");
  await hold(page, "try");
  await add.click();
  await until("the add's write is out", () => isHeld(page, "try"));
  await add.click({ timeout: 1000 }).catch(() => {}); // a double-click, or a second Enter
  await release(page, "try");
  const row = page.locator(".forge-row").filter({ hasText: "Hum the tune before writing it down" });
  await row.first().waitFor();
  await page.waitForLoadState("networkidle");
  const made = ((await ore("tries", "--skill", "creativity")) as { id: string; note?: string }[]).filter((x) => x.note === "Hum the tune before writing it down");
  for (const t of made) await ore("annotate", t.id, "--status", "deleted");
  if (made.length !== 1) throw new Error(`one Add made ${made.length} tries`);
});

/** The tries on the skill page whose text has `text`: the one in the works, or a waiting one's stone. */
const tryRows = (page: Page, text: string) => page.locator(`.try-now:has-text(${JSON.stringify(text)}), button.try-stone[aria-label*=${JSON.stringify(text)}]`);

journey("try it: a plan written just before the skill page opens shows there once it saves, though the page read its tries first", async (page) => {
  await openSource(page, TESTING);
  await select(page, "explaining an idea aloud all count"); // a passage no other journey highlights
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("4");
  await until("the plan field has the caret", async () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Plan"));
  await page.keyboard.type("Explain it aloud on the walk home");
  // Try it has saved, in the library, not only no read left in flight: on a slow runner its write was still to come, the
  // hold below took it, and the plan's own write went out after the page had read its tries.
  await until("Try it has saved", async () => JSON.stringify(await ore("tries")).includes("explaining an idea aloud all count"));
  await loaded(page); // only the plan's write is left
  // The plan's write waits until the skill page has read its tries, as on a busy Mac.
  await hold(page, "annotate");
  await page.keyboard.press("Enter");
  // Out and held before he goes: on a slow runner the page's read could land before the write even went out (CI, #896).
  await until("the plan's write is out, held", () => isHeld(page, "annotate"));
  const read = answered(page, "tries");
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await read;
  if (await tryRows(page, "Explain it aloud on the walk home").count()) throw new Error("the skill page did not read its tries before the plan saved");
  await release(page, "annotate");
  await until("the try shows its plan once it saves", async () => (await tryRows(page, "Explain it aloud on the walk home").count()) === 1);
});

journey("try it: a plan written while its highlight is still being made shows on a skill page opened meanwhile, once both save", async (page) => {
  await searchPick(page, "spaced repetition scheduling", "Notes on spaced repetition scheduling (FSRS)"); // in Done, so ⌘K finds it
  await page.locator(".doc-head").filter({ hasText: "Notes on spaced repetition scheduling (FSRS)" }).waitFor();
  await hold(page, "highlight"); // the highlight itself is still being made when he goes
  await select(page, "FSRS models stability and difficulty");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("4");
  await until("the plan field has the caret", async () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Plan"));
  await page.keyboard.type("Check stability before each exam");
  await page.keyboard.press("Enter");
  const read = answered(page, "tries");
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await read;
  if (!(await isHeld(page, "highlight")) || (await tryRows(page, "Check stability before each exam").count())) throw new Error("the skill page did not read its tries before the highlight was made");
  await release(page, "highlight");
  await until("the try shows with its plan once both save", async () => (await tryRows(page, "Check stability before each exam").count()) === 1);
});

journey("a key typed on a highlight that has a note goes in after its words, not in front of them (F2203)", async (page) => {
  await searchPick(page, "Story Spine", "The Story Spine");
  await page.locator(".doc-head").filter({ hasText: "The Story Spine" }).waitFor();
  const popup = page.getByRole("dialog", { name: "Highlight" });
  const note = popup.getByLabel("Note");
  await select(page, "The spine forces cause and effect");
  await popup.waitFor();
  await page.keyboard.type("Why this order");
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await select(page, "The spine forces cause and effect");
  // A bare timeout here said nothing (F2265): say whether the popup opened and what its note held.
  await until("the popup shows its note", async () => (await note.inputValue()) === "Why this order").catch(async (e) => {
    const open = await popup.isVisible();
    throw new Error(`${(e as Error).message} (popup ${open ? "open" : "closed"}, note ${open ? JSON.stringify(await note.inputValue().catch(() => "?")) : "n/a"}, highlights on the page ${await page.locator(".doc mark").count()})`);
  });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // A digit is text once the note has words (D133): at the end, where he sees it.
  await page.keyboard.type("z4");
  if ((await note.inputValue()) !== "Why this orderz4") throw new Error(`what he typed went in at the start: “${await note.inputValue()}”`);
});

journey("try it: a plan typed and left unsent (he clicks away) shows on the skill page he went to, once it saves", async (page) => {
  await searchPick(page, "Story Spine", "The Story Spine"); // in Done, so ⌘K finds it
  await page.locator(".doc-head").filter({ hasText: "The Story Spine" }).waitFor();
  await select(page, "what separates a story from a list of events"); // the preceding phrase has a saved try already
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("4");
  await until("the plan field has the caret", async () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Plan"));
  await page.keyboard.type("Outline the next talk as a spine");
  // Try it has saved, in the library: on a slow runner its write was still to come and the hold below took it (F2294, as F2284).
  await until("Try it has saved", async () => JSON.stringify(await ore("tries")).includes("what separates a story from a list of events"));
  await loaded(page); // the try is made; the plan is saved only as the source closes
  await hold(page, "annotate");
  const read = answered(page, "tries");
  await page.locator(".sidebar .side-item", { hasText: "Storytelling" }).first().click(); // no Enter
  await read;
  // The plan's write goes out as the source closes, alongside the page's reads: it may follow the read (F2294).
  await until("the plan's write is out, held", () => isHeld(page, "annotate"));
  if (await tryRows(page, "Outline the next talk as a spine").count()) throw new Error("the plan saved before the skill page read its tries");
  await release(page, "annotate");
  await until("the try shows its plan once it saves", async () => (await tryRows(page, "Outline the next talk as a spine").count()) === 1);
});

journey("try it: 4 on the reading focus makes a try that shows on a skill page opened while it saves", async (page) => {
  await openSource(page, "A very long title about the neuroscience of habit formation");
  await page.locator(".doc").getByText("Habits form when a cue").waitFor();
  await loaded(page);
  await hold(page, "highlight");
  await page.keyboard.press("ArrowDown"); // the reading focus, on the source's first line
  await page.keyboard.press("4"); // a try of it, in one `ore highlight --intent apply`
  await until("the try is being made", () => isHeld(page, "highlight"));
  await page.keyboard.press("Escape");
  const read = answered(page, "tries");
  await page.locator(".sidebar .side-item", { hasText: /^Habits$/ }).first().click();
  const shown = (await (await read).json()) as unknown[];
  if (shown.length) throw new Error("the skill page read a try before the one being made");
  await release(page, "highlight");
  await until("the try shows once it is made", async () => (await page.locator(".try-now").count()) === 1);
});

journey("dig: a finished session offers one skill's dig; he explains the goal from memory, answers the mole's question, and its key points show as stones, with nothing graded (D325)", async (page) => {
  const GOAL = "Explain how to study to a new teacher in two minutes, from memory, with an example of my own";
  const calls = oreCalls(page);
  const src = ((await ore("ls", "--skill", "learning")) as { id: string; title: string }[]).find((i) => i.title.startsWith("The Testing Effect"))!;
  const note = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  const marks: { id: string }[] = [];
  for (const exact of ["Effortful retrieval, the kind that feels a little hard, produces larger gains than easy retrieval.", "The advantage only appears after a delay"]) marks.push((await ore("highlight", src.id, "--exact", exact, "--intent", "card")) as { id: string });
  await ore("skills", "set", "learning", "--goal", GOAL);
  try {
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    // The end of a session: one line for the one skill ready to dig, and a click opens it on the skill's page.
    await startReview(page, null);
    await reveal(page);
    await page.getByRole("button", { name: "Good", exact: true }).click();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    const line = page.locator(".review-dig");
    await line.waitFor();
    if (!(await line.innerText()).includes(GOAL)) throw new Error(`the end screen offers the wrong dig: ${await line.innerText()}`);
    // In a window the end screen outgrows, the Done bar lay over it, and a long goal pushed out the word that says what it is (month rehearsal).
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: 480 });
    const seen = await line.locator(".review-try-from").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.right - 4, r.top + r.height / 2)?.closest(".review-dig") != null;
    });
    if (!seen) throw new Error("the dig's line is out of sight in a short window");
    await page.setViewportSize(size);
    await line.click();
    await page.locator(".review").waitFor({ state: "detached" });
    const dig = page.getByRole("dialog", { name: GOAL });
    await dig.waitFor();
    await calls.undoAll(); // the rating, for the journeys after this one

    // He writes it; the mole reads it and asks at an idea he left out.
    await dig.getByLabel("What you remember").fill("Quiz yourself instead of rereading.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("Which quiz does more for you").waitFor();
    if (await dig.getByLabel("What you remember").count()) throw new Error("what he wrote stayed on screen while the mole asks");
    await until("the keys are in the answer", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Your answer"));
    await page.keyboard.type("The hard one, the effort is what builds it.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("all your quizzing in one evening").waitFor();
    await dig.getByRole("button", { name: "Skip" }).click();

    // The skill's ideas, a stone each, a row per source: no number, no grade.
    const stones = dig.locator(".dig-idea");
    await stones.first().waitFor();
    const states = await stones.evaluateAll((all) => all.map((b) => `${b.getAttribute("data-state")} ${b.getAttribute("aria-label")}`));
    const want = ["nudge Came with a nudge: Effortful retrieval", "own Came on its own: The advantage only appears", "missed Didn’t come: Space the sessions out."];
    if (states.length !== 3 || want.some((w, i) => !states[i]!.startsWith(w))) throw new Error(`the stones read ${JSON.stringify(states)}`);
    if ((await dig.locator(".dig-vein").count()) !== 2) throw new Error("the ideas are not a row per source");
    if (/\d\s*(of|\/|%)/.test(await dig.innerText())) throw new Error(`the dig shows a score: ${await dig.innerText()}`);
    await stones.nth(2).hover();
    await page.getByRole("tooltip").filter({ hasText: "Didn’t come" }).waitFor();
    // Month rehearsal, 2026-12-25: Back from one missed idea's passage showed the skill page, the other stones gone.
    await stones.nth(2).click();
    await dig.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await until("Back from a stone's passage shows the Dig's stones again", async () => (await stones.count()) === 3);
    // Left for good, the page opens clear of it.
    await stones.nth(2).click();
    await dig.waitFor({ state: "detached" });
    await page.locator(".sidebar").getByRole("button", { name: "Home", exact: true }).click();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Dig", exact: true }).waitFor();
    if (await dig.count()) throw new Error("an old Dig covers the skill's page");

    // Kept: the dig with the skill's ideas as they stood, and his words in the skill note under today's date.
    const kept = (await ore("dig", "learning")) as { last: { text: string; ideas: { id: string }[] } | null; ready: boolean };
    if (kept.last?.text !== "Quiz yourself instead of rereading." || kept.ready) throw new Error(`the dig was not kept, or the skill is still ready: ${JSON.stringify(kept)}`);
    if (marks.some((m) => !kept.last!.ideas.some((i) => i.id === m.id))) throw new Error("the dig was kept without the skill's key points");
    const now = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
    if (!/^## Dig, \d{4}-\d{2}-\d{2}$/m.test(now) || !now.includes("Quiz yourself instead of rereading.")) throw new Error("his words are not in the skill note");
    if (now.split("The hard one, the effort is what builds it.").length !== 2 || !/^> .*Which quiz does more for you.*\n\nThe hard one/m.test(now)) throw new Error("his answer to the mole is not in the skill note once, under its question");
    // The button on the goal says when he last dug.
    await page.getByRole("button", { name: "Dig", exact: true }).hover();
    await page.getByRole("tooltip").filter({ hasText: "last dig" }).waitFor();
  } finally {
    const last = ((await ore("dig", "learning")) as { last: { id: string } | null }).last;
    if (last) await ore("dig", "learning", "--drop", last.id);
    await ore("skills", "set", "learning", "--goal", "");
    await ore("notes", "--skill", "learning", "--set", note);
    for (const m of marks) await ore("annotate", m.id, "--status", "deleted").catch(() => {});
  }
});

journey("dig: Esc during the mole's questions keeps the answer he sent and the one he was typing (real-use round 14)", async (page) => {
  const GOAL = "Explain how to study to a new teacher, from memory";
  const src = ((await ore("ls", "--skill", "learning")) as { id: string; title: string }[]).find((i) => i.title.startsWith("The Testing Effect"))!;
  const note = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  const marks: { id: string }[] = [];
  for (const exact of ["Effortful retrieval, the kind that feels a little hard, produces larger gains than easy retrieval.", "The advantage only appears after a delay"]) marks.push((await ore("highlight", src.id, "--exact", exact, "--intent", "card")) as { id: string });
  await ore("skills", "set", "learning", "--goal", GOAL);
  const calls = oreCalls(page);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Dig", exact: true }).click();
    const dig = page.getByRole("dialog", { name: GOAL });
    await dig.getByLabel("What you remember").fill("Quiz yourself instead of rereading.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("Which quiz does more for you").waitFor();
    await until("the keys are in the answer", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Your answer"));
    await page.keyboard.type("The hard one, the effort is what builds it.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("all your quizzing in one evening").waitFor();
    await until("the keys are in the next answer", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Your answer"));
    await page.keyboard.type("Spread it over the week.");
    await page.keyboard.press("Escape");
    await dig.waitFor({ state: "detached" });
    // The mock's mole answers from a file, so the library is not what to read here: the call that leaves is
    // (`digAnswer` keeping them is the core's test).
    await until("both answers go to the library as he leaves", async () => calls.calls.some((c) => c[0] === "dig" && c.some((a) => a.includes("The hard one, the effort is what builds it.")) && c.some((a) => a.includes("Spread it over the week."))));
    await until("both answers are in the skill note", async () => {
      const now = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
      return now.includes("The hard one, the effort is what builds it.") && now.includes("Spread it over the week.");
    });
  } finally {
    const last = ((await ore("dig", "learning")) as { last: { id: string } | null }).last;
    if (last) await ore("dig", "learning", "--drop", last.id);
    await ore("skills", "set", "learning", "--goal", "");
    await ore("notes", "--skill", "learning", "--set", note);
    for (const m of marks) await ore("annotate", m.id, "--status", "deleted").catch(() => {});
  }
});

journey("dig: the app opened again during the mole's questions comes back to the question he was on, his sent answer and the one he was typing kept, two days later too (F1167)", async (page) => {
  const GOAL = "Explain how to study to a new teacher, from memory";
  const src = ((await ore("ls", "--skill", "learning")) as { id: string; title: string }[]).find((i) => i.title.startsWith("The Testing Effect"))!;
  const note = ((await ore("notes", "--skill", "learning")) as { text: string }).text;
  const marks: { id: string }[] = [];
  for (const exact of ["Effortful retrieval, the kind that feels a little hard, produces larger gains than easy retrieval.", "The advantage only appears after a delay"]) marks.push((await ore("highlight", src.id, "--exact", exact, "--intent", "card")) as { id: string });
  await ore("skills", "set", "learning", "--goal", GOAL);
  const calls = oreCalls(page);
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Dig", exact: true }).click();
    const dig = page.getByRole("dialog", { name: GOAL });
    await dig.getByLabel("What you remember").fill("Quiz yourself instead of rereading.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("Which quiz does more for you").waitFor();
    await until("the keys are in the answer", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Your answer"));
    await page.keyboard.type("The hard one, the effort is what builds it.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByText("all your quizzing in one evening").waitFor();
    await until("the keys are in the next answer", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Your answer"));
    await page.keyboard.type("Spread it over the week.");
    await page.waitForTimeout(300);
    // The mock's mole answers from a file and writes nothing, under an id of its own: its questions are put in the
    // library's dig, and his kept answers under that dig's id, as the real mole leaves them.
    const real = ((await ore("dig", "learning")) as { last: { id: string } }).last.id;
    const file = join(LIB, "skills", "learning", "digs.json");
    const digs = JSON.parse(readFileSync(file, "utf8")) as { asks?: unknown; at: string }[];
    // He comes back two evenings later: his answers are still kept, so the Dig is still his to finish (real-use round 16).
    digs.at(-1)!.at = new Date(Date.now() - 2 * 86_400_000).toISOString();
    digs.at(-1)!.asks = (JSON.parse(readFileSync(join(import.meta.dir, "..", "ai", "dig.ask.json"), "utf8")) as { asks: unknown }).asks;
    writeFileSync(file, JSON.stringify(digs, null, 2));
    await page.evaluate((id) => {
      const rows = JSON.parse(localStorage.getItem("ore.dig-asks")!) as [string, { v: { dig: string } }][];
      for (const [, r] of rows) r.v.dig = id;
      localStorage.setItem("ore.dig-asks", JSON.stringify(rows));
    }, real);
    // The app quits (a restart, a crash): no Esc, no Close.
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    // The button says his Dig is waiting (real-use round 16).
    await page.getByRole("button", { name: "Continue Dig", exact: true }).click();
    await dig.getByText("all your quizzing in one evening").waitFor().catch(() => { throw new Error("the Dig opened blank: the question he was on is gone"); });
    if ((await dig.getByLabel("Your answer").inputValue()) !== "Spread it over the week.") throw new Error("the answer he was typing is gone");
    await dig.getByRole("button", { name: /^Answer/ }).click();
    await until("both answers go to the library", async () => calls.calls.some((c) => c[0] === "dig" && c.some((a) => a.includes("The hard one, the effort is what builds it.")) && c.some((a) => a.includes("Spread it over the week."))));
    // Ended: nothing of it is kept, so the button of the journeys below says Dig again.
    await until("the ended Dig's answers are no longer kept", () => page.evaluate(() => !(localStorage.getItem("ore.dig-asks") ?? "").includes("Spread it over the week.")));
  } finally {
    const last = ((await ore("dig", "learning")) as { last: { id: string } | null }).last;
    if (last) await ore("dig", "learning", "--drop", last.id);
    await ore("skills", "set", "learning", "--goal", "");
    await ore("notes", "--skill", "learning", "--set", note);
    for (const m of marks) await ore("annotate", m.id, "--status", "deleted").catch(() => {});
  }
});

journey("skill page: the app reopens in the Forge or on the try he was on, as the iPhone does (real-use round 10)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".skill-page .forge-door").click();
  await page.locator(".skill-page .forge").waitFor();
  await page.reload();
  await page.locator(".skill-page .forge").waitFor({ timeout: 6000 }).catch(() => { throw new Error("a reload in the Forge came back to the skill's page"); });
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill("Draw the idea from memory before rereading");
  await page.getByLabel("When…").fill("After the morning standup");
  await page.locator(".forge-add").getByRole("button", { name: "Add" }).click();
  await page.locator(".skill-page .forge .forge-open").filter({ hasText: "Draw the idea" }).first().click();
  await page.locator(".skill-page .try-main").waitFor();
  await page.reload();
  await page.locator(".skill-page .try-main").waitFor({ timeout: 6000 }).catch(() => { throw new Error("a reload on a try came back to the skill's page"); });
  if (!(await page.locator(".skill-page .try-title").innerText()).includes("Draw the idea")) throw new Error("it reopened on another try");
  // Another skill still opens on its own page.
  await page.locator(".sidebar .side-item", { hasText: "Teaching" }).first().click();
  await page.locator(".skill-page .forge-door").waitFor();
});

journey("try: a plan line whose save failed is still in its field after the app is opened again (real-use round 5)", async (page) => {
  const PLAN = "Explain the idea aloud before rereading";
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await page.getByRole("button", { name: "Add something to try" }).click();
  await page.getByLabel("I’ll…").fill(PLAN);
  await page.keyboard.press("Enter");
  const open = async () => {
    await page.locator(".forge-open").filter({ hasText: PLAN }).click();
    await page.locator(".try-title").filter({ hasText: PLAN }).waitFor();
  };
  await open();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { try: "The library is read-only." }));
  await page.getByLabel("When").fill("the meeting starts");
  await page.keyboard.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide"))); // the app quits
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByRole("button", { name: "Forge" }).click();
  await open();
  if ((await page.getByLabel("When").inputValue()) !== "the meeting starts") throw new Error(`the line he typed is gone: "${await page.getByLabel("When").inputValue()}"`);
  // Saved this time, and nothing is kept behind it.
  await page.getByLabel("When").focus();
  await page.keyboard.press("Enter");
  await until("the cue is saved", async () => ((await ore("tries")) as { note?: string; when?: string }[]).some((t) => t.note === PLAN && t.when === "the meeting starts"));
});

journey("dig: in a skill with one key point nothing is checked, so no stone says it didn't come (real-use round 5)", async (page) => {
  const state = (await ore("dig", "learning")) as { ideas?: number };
  await ore("skills", "set", "learning", "--goal", "Explain the delayed benefit to a beginner");
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByRole("button", { name: "Dig", exact: true }).click();
    const dig = page.getByRole("dialog", { name: "Explain the delayed benefit to a beginner" });
    await dig.getByLabel("What you remember").fill("Space the sessions out, days apart.");
    await page.keyboard.press("Meta+Enter");
    await dig.getByRole("button", { name: "Done" }).waitFor();
    const last = ((await ore("dig", "learning")) as { last: { ideas: { state?: string }[] } }).last;
    if (last.ideas.length !== 1 || last.ideas[0]!.state) throw new Error(`this journey needs a skill with one key point, unchecked: ${JSON.stringify([state, last.ideas])}`);
    const said = await dig.locator(".dig-idea").evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")));
    if (said.some((s) => s?.startsWith("Didn’t come"))) throw new Error(`an idea nothing checked reads ${JSON.stringify(said)}`);
    // It ends by saying it is saved and why nothing was checked (real-use round 18).
    await dig.getByText("it has fewer than two so far").waitFor({ timeout: 2000 });
    await page.keyboard.press("Escape");
  } finally {
    const last = ((await ore("dig", "learning")) as { last: { id: string } | null }).last;
    if (last) await ore("dig", "learning", "--drop", last.id);
    await ore("skills", "set", "learning", "--goal", "");
  }
});

journey("dig and forge: an explanation and a write-up he was typing, and a try not yet added, are still in their fields after the app is opened again (real-use round 7)", async (page) => {
  await ore("skills", "set", "learning", "--goal", "Explain the delayed benefit to a beginner");
  let id: string | null = null;
  const skill = (name: RegExp) => page.locator(".sidebar .side-item", { hasText: name }).first().click();
  const dig = page.getByRole("dialog", { name: "Explain the delayed benefit to a beginner" });
  try {
    await page.reload();
    // A Dig he was writing, closed before Done.
    await skill(/^Learning$/);
    await page.getByRole("button", { name: "Dig", exact: true }).click();
    await dig.getByLabel("What you remember").fill("Spacing works because the forgetting between");
    await page.keyboard.press("Escape");
    await dig.waitFor({ state: "detached" });
    // A try made, done, and its write-up left half typed: in a skill with nothing being tried, so it is the one tried now.
    await skill(/^Focus & Attention$/);
    await page.getByRole("button", { name: "Forge" }).click();
    await page.getByRole("button", { name: "Add something to try" }).click();
    await page.getByLabel("I’ll…").fill("Quiz myself before rereading");
    await page.keyboard.press("Enter");
    const row = page.locator(".forge-row").filter({ hasText: "Quiz myself before rereading" });
    await row.locator(".forge-open").click();
    id = await page.locator(".try-page").getAttribute("data-try");
    await page.getByRole("button", { name: "I did it" }).click();
    await page.getByLabel("How did it go?").fill("Got three of five, the rest");
    await page.keyboard.press("Escape");
    // A try typed in another skill and not added.
    await skill(/^Creativity$/);
    await page.getByRole("button", { name: "Forge" }).click();
    await page.getByRole("button", { name: "Add something to try" }).click();
    await page.getByLabel("I’ll…").fill("Sketch it before naming it");
    await page.keyboard.press("Escape");

    await page.reload();
    await skill(/^Creativity$/);
    await page.getByRole("button", { name: "Forge" }).click();
    await page.getByRole("button", { name: "Add something to try" }).click();
    await until("the try he was typing is back in its field", async () => (await page.getByLabel("I’ll…").inputValue()) === "Sketch it before naming it");
    await page.getByLabel("I’ll…").fill("");
    await page.keyboard.press("Escape");
    await skill(/^Learning$/);
    await page.getByRole("button", { name: "Continue Dig", exact: true }).click();
    await until("the explanation he was writing is back in the Dig", async () => (await dig.getByLabel("What you remember").inputValue()) === "Spacing works because the forgetting between");
    await dig.getByLabel("What you remember").fill("");
    await page.keyboard.press("Escape");
    await dig.waitFor({ state: "detached" });
    await skill(/^Focus & Attention$/);
    await page.getByRole("button", { name: "Forge" }).click();
    await row.locator(".forge-open").click();
    // The page opens on the write-up he left (F1182): no "I did it" to press first.
    await until("the write-up he was typing is back", async () => (await page.getByLabel("How did it go?").inputValue()) === "Got three of five, the rest");
    await page.getByLabel("How did it go?").fill("");
    await page.keyboard.press("Escape");
  } finally {
    await page.locator(".sidebar .side-item").first().click().catch(() => {});
    if (id) await ore("annotate", id, "--status", "deleted");
    await ore("skills", "set", "learning", "--goal", "");
  }
});

journey("forge: rehearse from memory, pick a different cue, then undo the plan without recording a use", async (page) => {
  const id = await newTry(page, "Creativity", "Sketch before outlining");
  try {
    await page.locator(".try-rehearse").click();
    const practice = page.locator(".rehearsal");
    await practice.waitFor();
    if ((await page.locator(".try-page").innerText()).includes("Sketch before outlining")) throw new Error("recall showed the plan");
    for (const answer of ["Sketch", "Catch gaps early", "Draw two ideas", "Draw only the ending"]) {
      await practice.locator("textarea").fill(answer);
      await page.keyboard.press("Enter");
    }
    await practice.locator(".plan-line textarea").first().fill("Before the next script");
    await practice.getByRole("button", { name: "Save plan" }).click();
    await practice.waitFor({ state: "detached" });
    const now = await tryById(id);
    if (now?.when !== "Before the next script" || now.uses?.length) throw new Error("practice must only change the plan");
    await page.keyboard.press("Meta+z");
    await until("Undo restores the cue", async () => !(await tryById(id))?.when);
    if (!(await tryById(id))) throw new Error("Undo removed the try");
  } finally {
    await page.locator(".sidebar .side-item").first().click().catch(() => {});
    await ore("annotate", id, "--status", "deleted");
  }
});

// F1966, F1967, F1986
journey("forge: a late save leaves the newer reflection in its field and records one use", async (page) => {
  const id = await newTry(page, "Creativity", "Draw an outline");
  try {
    const pick = page.getByRole("button", { name: "Try this now" });
    if (await pick.count()) await pick.click();
    const did = page.getByRole("button", { name: "I did it" });
    await did.click();
    const field = page.getByLabel("How did it go?");
    const first = "The outline worked.";
    // The first keystroke of the next sentence alone must keep the caret.
    const later = first + " ";
    await field.fill(first);
    await duringReply(page, "tried", () => field.press("Enter"), () => field.fill(later));
    await page.locator(".try-use", { hasText: first }).waitFor();
    await settled(page);
    if (!await field.isVisible() || (await field.inputValue()) !== later) throw new Error("A late save closed or erased the newer reflection");
    if (!await field.evaluate(el => document.activeElement === el)) throw new Error("A late save moved the caret away from the newer reflection");
    await page.keyboard.type("Next time");
    await field.press("Escape");
    await did.click();
    if ((await field.inputValue()) !== later + "Next time") throw new Error("Reopening the plan lost the newer reflection");
    if ((await tryById(id))?.uses?.length !== 1) throw new Error("The same use was recorded twice");
    await field.press("Escape");
  } finally {
    await ore("annotate", id, "--status=deleted");
  }
});

// F1968
journey("forge: a late plan save keeps my newer draft until a different device edits the same line", async (page) => {
  const id = await newTry(page, "Creativity", "Sketch the next example");
  try {
    const field = page.locator(".plan-line", { hasText: "I’ll" }).locator("textarea");
    const title = page.locator(".try-title");
    const first = "Draw the first example";
    const later = "Draw the second one too";
    const remote = "Use the diagram from the phone";
    await field.fill(first);
    await duringReply(page, "try", () => field.press("Enter"), () => field.fill(later));
    await title.filter({ hasText: first }).waitFor();
    await settled(page);
    if ((await field.inputValue()) !== later) throw new Error("The previous save erased the newer plan");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await page.reload();
    await title.filter({ hasText: first }).waitFor();
    if ((await field.inputValue()) !== later) throw new Error("Reopening lost the newer draft");
    await ore("try", id, "--plan", remote);
    await awayAndBack(page);
    await title.filter({ hasText: remote }).waitFor();
    await until("an independent edit replaces the draft", async () => (await field.inputValue()) === remote);
  } finally {
    await ore("annotate", id, "--status=deleted");
  }
});

// F1984, F2138
journey("forge: reopening before a save replies keeps the next plan draft", async (page) => {
  const id = await newTry(page, "Creativity", "Original");
  try {
    const field = page.locator(".plan-line", { hasText: "I’ll" }).locator("textarea");
    await field.fill("First");
    await duringReply(page, "try", () => field.press("Enter"), async () => {
      await field.fill("Second");
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      await page.reload();
      await page.locator(".try-title", { hasText: "First" }).waitFor();
      if ((await field.inputValue()) !== "Second") throw new Error("Reopening before the reply lost the newer draft");
    });
    await field.press("Enter");
    await page.locator(".try-title", { hasText: "Second" }).waitFor();
    await settled(page);
    if ((await tryById(id) as { note?: string })?.note !== "Second") throw new Error("The second draft did not reach the file");
  } finally {
    await ore("annotate", id, "--status=deleted");
  }
  // A complete refresh can remove the plan under the caret, as a deletion
  // from another device does. The Forge that replaces it must take the keys.
  await awayAndBack(page);
  await page.locator(".try-page").waitFor({ state: "detached" });
  await until("the Forge takes focus when the edited plan is gone", () => page.locator(".skill-page.sub").evaluate(el => el.contains(document.activeElement)));
});

// F1985
journey("forge: saving the original plan again during an earlier save takes its own turn in Undo", async (page) => {
  const id = await newTry(page, "Creativity", "Original");
  try {
    const field = page.locator(".plan-line", { hasText: "I’ll" }).locator("textarea");
    await field.fill("First");
    await duringReply(page, "try", () => field.press("Enter"), async () => {
      await field.fill("Original");
      await field.press("Enter");
    });
    await settled(page);
    const saved = async () => (await tryById(id) as { note?: string })?.note;
    if (await saved() !== "Original") throw new Error("Enter did not save the original again");
    await page.keyboard.press("Meta+z");
    await until("Undo restores the preceding save", async () => await saved() === "First");
    await page.keyboard.press("Meta+Shift+z");
    await until("Redo restores the second save", async () => await saved() === "Original");
  } finally {
    await ore("annotate", id, "--status=deleted");
  }
});

// F1987
journey("forge: a choice changed on another device leaves the preceding Undo reachable", async (page) => {
  const first = await ore("try", "--skill=creativity", "--plan", "Read the introduction") as { id: string };
  await ore("try", first.id, "--pick");
  const id = await newTry(page, "Creativity", "Sketch a diagram");
  try {
    const when = page.locator(".plan-line").filter({ hasText: /^When/ }).locator("textarea");
    await when.fill("Before recording");
    await when.press("Enter");
    await until("the cue saves", async () => (await tryById(id))?.when === "Before recording");
    await page.getByRole("button", { name: "Try this now" }).click();
    await page.getByRole("button", { name: "I did it" }).waitFor();
    const remote = await ore("try", id, "--pick") as { picked: string };
    await page.keyboard.press("Meta+z");
    await page.getByRole("alert").filter({ hasText: "This choice changed" }).waitFor();
    await settled(page);
    await page.keyboard.press("Meta+z");
    await settled(page);
    const plan = await tryById(id) as TryRec & { picked: string };
    if (plan.when || plan.picked !== remote.picked) throw new Error("The stale choice blocked Undo of the cue or replaced the newer pick");
  } finally {
    await ore("annotate", id, "--status=deleted");
    await ore("annotate", first.id, "--status=deleted");
  }
});

// F1990
journey("forge: a plan reopened while its write waits shows the save and keeps the next draft", async (page) => {
  const id = await newTry(page, "Creativity", "Outline the essay");
  try {
    const field = page.locator(".plan-line", { hasText: "I’ll" }).locator("textarea");
    await hold(page, "try");
    await field.fill("Write the introduction");
    await field.press("Enter");
    await until("the write is waiting", () => isHeld(page, "try"));
    await page.locator(".sidebar .side-item", { hasText: /^Learning$/ }).first().click();
    await page.locator(".skill-hero").waitFor();
    await page.getByRole("button", { name: "Back", exact: true }).first().click();
    await page.locator(".try-title", { hasText: "Outline the essay" }).waitFor();
    await field.fill("Write one paragraph");
    await release(page, "try");
    await settled(page);
    await page.locator(".try-title", { hasText: "Write the introduction" }).waitFor();
    if ((await field.inputValue()) !== "Write one paragraph") throw new Error("The save erased the next draft");
  } finally {
    await release(page, "try");
    await ore("annotate", id, "--status=deleted");
  }
});
