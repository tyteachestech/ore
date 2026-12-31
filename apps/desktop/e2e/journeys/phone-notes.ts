import { dirname, join } from "node:path";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { $ } from "bun";
import { createItem } from "../../../../packages/core/src/items";
import type { Locator, Page } from "playwright";
import { AGENTS, editorAwake, fits44, itemFile, journey, keyboardUp, macChanges, NOTED, NOTED_TEXT, pasteInto, PHONE_LIB, phoneReaderReady, phoneSource, phoneWith, skillSheet, press as hold, settled, slid, tap, TESTING, textFile, until, phoneTab, phoneTries, phoneNote } from "../harness";
import { phoneSkillReady } from "../../scripts/bench-phone-ux";
import { visibility } from "../../scripts/bench-ux";
import { stepBody } from "../../scripts/nightly-walk";

// The iPhone's notes, links, Add and skill pages; split from phone-reader.ts (2026-12-07), which set CI's pace at 365 s.
// iPhone sizes, not the Mac's (Tyler 2026-11-13, option A): list titles 17 pt, every tap 44 pt, the bar's buttons round.
// F2180
journey("phone: the skill page is ready by the measure the speed check waits for", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  // This asks if the measure knows a ready page, not how fast one comes: the first skill page of a run waits on the dev
  // server to build it, over five seconds on a busy machine (F3255).
  await page.locator(".phone-skill .sh-ask").waitFor({ timeout: 30_000 });
  // The page is held off the right edge until its slide gets a frame, and a busy machine can draw none for seconds.
  await page.evaluate(() => document.getAnimations().forEach((a) => Number.isFinite(a.effect?.getComputedTiming().endTime) && a.finish()));
  await until("the speed check sees the skill page ready", () => page.evaluate(`(() => { ${stepBody(visibility)}; return !!(${phoneSkillReady}); })()`) as Promise<boolean>);
}, "phone");

// F1827
journey("phone: every tap on a skill page is at least 44 pt (F89)", async (page) => {
  await phoneTab(page, "Skills");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { questions: "Questions are downloading." } }); });
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await page.locator(".phone-skill .sh-ask").waitFor();
  await slid(page); // Mid-slide WebKit reported a 44 pt button as 43.999992 pt at a fractional x.
  // The questions are a sheet (D438): their error and retry are there.
  const sheet = await skillSheet(page, "Questions");
  const alert = sheet.getByRole("alert").filter({ hasText: "Questions are downloading." });
  await alert.waitFor();
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: {} }); });
  await fits44(page, ".phone-sheet .empty-state.err button", "Retry loading questions");
  await tap(page, alert.getByRole("button", { name: "Try again" }));
  await sheet.locator(".desk-row[data-kind=question]").first().waitFor();
  if (await alert.isVisible()) throw new Error("Question error stayed after a successful retry");
  // What a finger hits: the control, grown by an unseen ::before or ::after laid over it (the question circles' way).
  const small = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(":is(.phone-skill, .phone-sheet) :is(button, [role=button], [role=tab])")].flatMap((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).visibility === "hidden") return [];
    let [w, h] = [r.width, r.height];
    for (const at of ["::before", "::after"]) {
      const cs = getComputedStyle(e, at);
      if (cs.content === "none" || cs.position !== "absolute") continue;
      const out = (v: string) => Math.max(0, -parseFloat(v) || 0);
      w = Math.max(w, r.width + out(cs.left) + out(cs.right));
      h = Math.max(h, r.height + out(cs.top) + out(cs.bottom));
    }
    return w < 44 || h < 44 ? [`${e.getAttribute("aria-label") ?? e.textContent?.trim().slice(0, 20)} ${Math.round(w)}×${Math.round(h)}`] : [];
  }));
  const check = async (where: string) => { const s = await small(); if (s.length) throw new Error(`taps under 44 pt on ${where}: ${s.join(", ")}`); };
  await check("the Questions sheet");
  await tap(page, page.getByRole("button", { name: "Close" }));
  await page.locator(".phone-sheet").waitFor({ state: "detached" });
  await skillSheet(page, "Reading");
  await check("the Sources sheet");
  await page.keyboard.press("Escape");
  await page.locator(".phone-sheet").waitFor({ state: "detached" });
  await check("the skill page");
  // Tries and a try's own page are skill pages too (D322).
  await phoneTries(page);
  await check("Tries");
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  await check("Tries, adding");
  await page.getByLabel("I’ll…").fill("Recall before rereading");
  await page.keyboard.press("Enter");
  await page.locator(".phone-skill .desk-row[data-kind=try]").first().waitFor();
  await check("Tries with a try");
  await tap(page, page.locator(".phone-skill .desk-row[data-kind=try]").first());
  await page.locator(".phone-skill .desk-one[data-kind=try] h1").waitFor();
  await check("a try's page");
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill nav[aria-label=Tries]").waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".phone-skill .sh-try").waitFor();
  await check("the skill page with a try");
}, "phone");

journey("phone: a long question on a skill page takes two lines before it cuts (F139)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Questions");
  const note = page.locator(".phone-sheet .desk-row[data-kind=question] .t").first();
  await note.waitFor();
  const lines = (text: string) => note.evaluate((el, text) => ((el.textContent = text), Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))), text);
  const two = await lines("Is a nap enough, or does it have to be a full night before it sticks?");
  if (two !== 2) throw new Error(`a question a line and a half long shows on ${two} line(s)`);
  const most = await lines("Is a nap enough, or does it have to be a full night before it sticks? ".repeat(4));
  if (most !== 2) throw new Error(`a very long question shows on ${most} lines`);
}, "phone");

// The phone's ⋯ is a sheet, not a menu: it draws the same icons as the Mac's menus (Tyler 2026-11-13).
journey("phone: a highlight's note being typed is still there after the app is quit with it open (F76)", async (page) => {
  // The note saved only when the popup closed: iOS quitting the app with it open lost what he typed.
  await phoneSource(page, TESTING);
  // He has read a little way in: his place is that, not the passage he looks up from Collected.
  for (const top of [500, 440]) await page.locator(".reader-scroll").evaluate((el, top) => el.scrollTo(0, top), top);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await tap(page, page.locator("aside.mynotes button").filter({ hasText: "after one week" }));
  const field = page.locator(".popup .field");
  await field.waitFor();
  await field.fill("A note typed on the bus, then the app was quit.");
  // His place is kept a moment after he scrolls; a quit before that reopens at the top.
  await until("his place is kept", () => page.evaluate(() => Object.keys(localStorage).some((k) => /scroll/i.test(k) && Number(localStorage.getItem(k)) > 0)));
  await page.reload();
  await phoneReaderReady(page);
  const kept = page.locator("aside.mynotes button").filter({ hasText: /A note typed on the bus|after one week/ });
  // The reader comes back at his place with its bars, as a jump keeps them (F1223): in the first two
  // seconds after a launch, coming back to his place counted as his finger's scroll and hid them, so a tap on
  // Collected landed on the text behind (F1128 waited for them by scrolling to the top, which the late return to his
  // place undid on a slow runner).
  await until("the reader is back at his place", () => page.evaluate(() => (document.querySelector(".phone-reader .reader-scroll")?.scrollTop ?? 0) > 0));
  await Bun.sleep(300);
  if (await page.locator(".phone-reader .reader.bars-hidden").count()) throw new Error("the reader came back at his place with its bars hidden");
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await kept.first().waitFor({ timeout: 6000 });
  await tap(page, kept);
  if ((await field.inputValue()) !== "A note typed on the bus, then the app was quit.") throw new Error(`the note came back as “${await field.inputValue()}”`);
}, "phone");

journey("phone: words pasted into Add are a text source at once, which opens, as in the Mac's Add box", async (page) => {
  // Impeccable eval round 10: the iPhone's Add took only links, so pasted notes went nowhere.
  const words = "Spacing beats cramming\n\nReviews spread over days keep what one long sitting loses within a week.";
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const field = page.locator(".add-link .field");
  await field.fill(words);
  // The keyboard's Go adds it, though the field takes lines now.
  await field.press("Enter");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “Spacing beats cramming”").waitFor();
  await page.locator(".phone-reader .doc").filter({ hasText: "keep what one long sitting loses" }).first().waitFor();
  if (await page.locator(".phone-waiting").count()) throw new Error("the text is listed as coming in, as a link would be");
}, "phone");

journey("phone: a text add finishing after its sheet was closed leaves the next sheet and its words alone, and says Adding… while it works (F551, F552)", async (page) => {
  // Codex test of #519 (UX-1, UX-4, E4): the first add's end closed the new sheet and emptied its draft; the wait showed no sign.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("https://example.com/held.png", async (r) => (await held, r.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") })));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const field = page.locator(".add-link .field");
  await pasteInto(field, "A held picture\nWords under it.", '<h2>A held picture</h2><img src="https://example.com/held.png"><p>Words under it.</p>');
  await field.press("Enter");
  await page.locator(".add-link [role=status]").filter({ hasText: "Adding" }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("My next note, half written");
  release();
  await page.getByText("Added “A held picture”").waitFor();
  await Bun.sleep(300);
  if (!(await page.locator(".add-link").count())) throw new Error("the first add's end closed the sheet he was writing in");
  const v = await page.locator(".add-link .field").inputValue();
  if (v !== "My next note, half written") throw new Error(`the next note's words are gone: "${v}"`);

  // This time the sheet closes itself on success. He goes elsewhere during the list refresh.
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { ls: 1800 }));
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  await phoneTab(page, "Skills");
  await page.locator(".toast", { hasText: "My next note" }).waitFor();
  if (await page.locator(".phone-reader").count()) throw new Error("the new source opened over Skills after Add closed");
  await page.getByRole("heading", { name: "Skills", level: 1 }).waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".toast", { hasText: "Undone: Added “My next note" }).waitFor();
}, "phone");

journey("phone: text added, undone and added again says it is back from Archived, with Undo, as on the Mac (F555)", async (page) => {
  // Codex test of #519 (E3): the phone said only "Already here", with no Undo for bringing it back.
  const add = async (name = "Add a source") => {
    await tap(page, page.getByRole("button", { name, exact: true }).last()); // over a skill, the sheet's own
    await page.locator(".add-link .field").fill("Interleaving notes\n\nMix problem kinds in one sitting.");
    await page.locator(".add-link .field").press("Enter");
    await page.locator(".add-link").waitFor({ state: "detached" });
  };
  await add();
  await page.locator(".toast").filter({ hasText: "Added “Interleaving notes”" }).waitFor();
  await page.keyboard.press("Meta+z");
  // Undo takes back the add, and the page it opened, as on the Mac.
  await page.locator(".phone-reader").waitFor({ state: "detached" });
  await add();
  const back = page.locator(".toast").filter({ hasText: "“Interleaving notes” is back from Archived" });
  await back.waitFor();
  // No button on it: a shake takes it back (D398).
  if (await back.locator("button").filter({ hasText: "Undo" }).count()) throw new Error("a toast on the iPhone has an Undo button");
  await page.keyboard.press("Meta+z");
  await page.locator(".phone-reader").waitFor({ state: "detached" });

  // F1626: the same add from a skill both restores the source and files it.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await slid(page);
  await skillSheet(page, "Reading");
  await add("Add a source to Learning");
  await phoneReaderReady(page);
  const filing = (archived: boolean) => page.evaluate(async (archived) => {
    const core = await import("/src/phone/core.ts" as string) as typeof import("../../src/phone/core");
    const rows = await core.run<{ title: string; skills: string[] }[]>(["ls", ...(archived ? ["--archived"] : [])], null);
    return rows.find((row) => row.title === "Interleaving notes")?.skills.join();
  }, archived);
  if (await filing(false) !== "learning") throw new Error("adding from Learning did not file the restored source");
  await page.keyboard.press("Meta+z");
  await page.locator(".phone-reader").waitFor({ state: "detached" });
  await settled(page);
  if (await filing(true) !== "") throw new Error("Undo left the restored source filed under Learning");
  await page.keyboard.press("Meta+Shift+z");
  await until("Redo restores the source and files it under Learning again", async () => await filing(false) === "learning");
}, "phone");

journey("phone: a skill's page is its note, its questions and sources a sheet each, and a course is one card on the shelf that opens its lessons (D228)", async (page) => {
  // Tyler 2026-11-12, iPhone parity phase 4: the phone's skill page listed only sources and a note row.
  // The overview is the page; Reading and Questions open as sheets from their names.
  const lesson = (part: number) => `topics: []\ncourse:\n  id: memory-101\n  title: Memory 101 for people who teach\n  part: ${part}\n`;
  await macChanges((lib) => itemFile(lib, "lecture-4-the-testing-effect", "doc.md"), "topics: []\n", lesson(10), () =>
    macChanges((lib) => itemFile(lib, "the-testing-effect", "doc.md"), "topics: []\n", lesson(11), () => macChanges((lib) => itemFile(lib, "lecture-4-the-testing-effect", "doc.md"), "status: inbox", "status: done", async () => {
      await page.reload();
      await phoneTab(page, "Skills");
      await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
      const sk = page.locator(".phone-skill");
      await sk.locator(".skill-goal").waitFor();
      await sk.locator(".skill-shown").waitFor();
      await sk.locator(".sh-ask").waitFor();
      await slid(page);
      const wide = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".phone-skill *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className).slice(0, 3));
      if (wide.length) throw new Error(`wider than the screen: ${wide.join(", ")}`);
      // A question's actions are its long press, as a row's are (its hover buttons never show on a phone).
      const questions = await skillSheet(page, "Questions");
      await questions.getByText("Does this hold for kids?").waitFor();
      await hold(page, questions.locator(".desk-row").first());
      await page.getByRole("menuitem", { name: "Mark answered" }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem", { name: "Mark answered" }).waitFor({ state: "detached" });
      await tap(page, questions.getByRole("button", { name: "Close" }));
      await questions.waitFor({ state: "detached" });
      const sources = await skillSheet(page, "Reading");
      const course = sources.locator(".shelf-card").filter({ hasText: "Memory 101" });
      await course.waitFor();
      await hold(page, course);
      await page.getByRole("menuitem", { name: "Archive course" }).waitFor();
      await page.keyboard.press("Escape");
      if (await sources.locator(".shelf-card").filter({ hasText: "Lecture 4 the testing effect" }).count()) throw new Error("a lesson is listed on its own beside its course");
      await tap(page, course);
      const lessons = page.locator(".phone-sources").filter({ has: page.locator("h1", { hasText: "Memory 101" }) });
      await lessons.waitFor();
      const titles = await lessons.locator("li .phone-lined > span").allInnerTexts();
      // One he has finished has the Mac's tick (month rehearsal, course M36).
      if ((await lessons.locator("li").evaluateAll((l) => l.map((x) => !!x.querySelector('[aria-label="Done"]')).join())) !== "true,false") throw new Error("the finished lesson alone should have a tick");
      if (!titles[0]?.startsWith("Lecture 4") || !titles[1]?.startsWith("The Testing Effect")) throw new Error(`the lessons aren't in course order: ${titles.join(" | ")}`);
      // A relaunch comes back to the course's lessons, as to any screen he was on.
      await page.reload();
      await lessons.waitFor();
      await tap(page, lessons.locator("li button").nth(1));
      await phoneReaderReady(page);
      // Its number in the course, as the lessons' list has it (nine of them didn't come in), on one line (month rehearsal, course M2, M12).
      const place = await page.locator(".course-at").evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return `${el.textContent} on ${new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size}`;
      });
      if (place !== "Lesson 11 of 11 on 1") throw new Error(`the lesson's place in its course reads: ${place} line(s)`);
    })),
  );
}, "phone");

journey("phone: a skill's sheet keeps the page behind out of reach, closes by Escape, Close or a tap above it with focus back on its button, comes back after a source it opened, and Contents goes to a part (D438)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  const sheet = await skillSheet(page, "Reading");
  const state = () => page.evaluate(() => ({ inert: !!document.getElementById("root")?.inert, inSheet: !!document.activeElement?.closest(".phone-sheet"), on: document.activeElement?.textContent?.trim() }));
  let s = await state();
  if (!s.inert || !s.inSheet) throw new Error(`with the sheet open the page is ${s.inert ? "" : "not "}out of reach and focus is on “${s.on}”`);
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  s = await state();
  if (s.inert || s.on !== "Reading") throw new Error(`after Escape the page is ${s.inert ? "still out of reach" : "back"} and focus is on “${s.on}”, not Reading`);
  await skillSheet(page, "Reading");
  await page.mouse.click(195, 120); // the dimmed page above it
  await sheet.waitFor({ state: "detached" });
  // A shelf card opens its source over the page; Back is on the page with the sheet open again.
  await skillSheet(page, "Reading");
  await tap(page, sheet.locator(".shelf-card").first());
  await phoneReaderReady(page);
  if (await sheet.count()) throw new Error("the sheet stayed over the source it opened");
  await tap(page, page.locator(".phone-source").getByRole("button", { name: "Back" }));
  await sheet.waitFor();
  await tap(page, sheet.getByRole("button", { name: "Close" }));
  await sheet.waitFor({ state: "detached" });
  if ((await state()).inert) throw new Error("Close left the page out of reach");
  await phoneNote(page);
  // With headings in the note, Contents by Back lists them and a tap goes to one.
  const note = page.locator(".phone-skill-note [contenteditable=true]");
  await tap(page, note);
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  // Typed, so "## " turns into a heading as he types it.
  for (const part of ["First", "Second"]) {
    await page.keyboard.type(`## ${part} part`);
    await page.keyboard.press("Enter");
    for (let i = 1; i <= 24; i++) (await page.keyboard.insertText(`Line ${i} of the ${part.toLowerCase()} part.`), await page.keyboard.press("Enter"));
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tap(page, page.getByRole("button", { name: "Contents" }));
  const parts = page.locator(".phone-sheet[aria-label=Contents]");
  await parts.waitFor();
  await tap(page, parts.getByRole("button").filter({ hasText: "Second part" }));
  await parts.waitFor({ state: "detached" });
  const head = page.locator(".phone-skill-note h2").filter({ hasText: "Second part" });
  await until("the part he picked is in sight", async () => { const b = await head.boundingBox(); return !!b && b.y > 0 && b.y < 400; });
  await tap(page, page.getByRole("button", { name: "Contents" }));
  await parts.locator('[aria-current="location"]').filter({ hasText: "Second part" }).waitFor();
  await page.keyboard.press("Escape");
  await parts.waitFor({ state: "detached" });
  // The note is empty again for the journeys below.
  await tap(page, note);
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await settled(page);
}, "phone");

// D443: the Mac's Recall a part, Read what you missed, recap and Ten minutes (D441, D442) on the iPhone.
const PARTS_NOTE = "## Retrieval\n\nPulling information out of memory beats putting it back in.\n\nA test with feedback beats a second read.\n\n## Spacing\n\nGaps between sessions make memory last longer.\n";
const withParts = (page: Page, run: () => Promise<void>, note = PARTS_NOTE) =>
  phoneWith(page, async () => {
    const dir = join(PHONE_LIB, "skills", "learning");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "notes.md"), note);
    return dir;
  }, run);
const openLearning = async (page: Page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await phoneNote(page);
  await page.locator(".phone-skill-note h2").filter({ hasText: "Spacing" }).waitFor();
  await slid(page);
};

journey("phone: a small drawing in a skill's note keeps to the page, and a question on a long passage has its answer box in sight (month 7)", async (page) => {
  const said = "Many years ago, in a study of chimpanzees, researchers saw them make up after a fight. ".repeat(5).trim();
  let item = "";
  await withParts(page, async () => {
    const dir = join(PHONE_LIB, "skills", "learning");
    mkdirSync(join(dir, "diagrams"), { recursive: true });
    writeFileSync(join(dir, "diagrams", "loop.excalidraw"), JSON.stringify({ type: "excalidraw", version: 2, elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width: 160, height: 70, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, roughness: 0, opacity: 100, seed: 1, version: 1, isDeleted: false, boundElements: [], groupIds: [], roundness: null }], appState: {}, files: {} }));
    const cli = join(import.meta.dir, "../../../../packages/cli/src/ore.ts");
    const ore = async (...args: string[]) => JSON.parse(await $`bun ${cli} ${args} --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB }).quiet().text()) as { id: string };
    const made = await createItem({ root: PHONE_LIB }, { type: "article", title: "Making up", skills: ["learning"], body: `${said}\n\nMore words after it.\n` });
    item = made.dir;
    await ore("highlight", made.meta.id, "--exact", said, "--intent", "question", "--note", "How do I tell a real wish to make up from a test?");
    await page.reload();
    await openLearning(page);
    const drawing = page.locator(".phone-skill-note .note-diagram");
    await drawing.locator("svg").waitFor();
    const [wide, room] = await drawing.evaluate((el) => [el.scrollWidth, el.clientWidth]);
    if (wide! > room!) throw new Error(`a drawing 160 wide is blown up to ${wide} on a page of ${room}`);
    await tap(page, page.locator(".phone-full .phone-back").first());
    const sheet = await skillSheet(page, "Questions");
    await tap(page, sheet.locator(".desk-row").filter({ hasText: "a real wish to make up" }));
    const box = (await sheet.locator(".desk-write textarea").boundingBox())!, view = (await sheet.boundingBox())!;
    if (box.y + box.height > view.y + view.height) throw new Error("the answer box is below the sheet's foot, out of sight");
  }, PARTS_NOTE + "\n![Diagram](diagrams/loop.excalidraw)\n").finally(() => item && rmSync(item, { recursive: true, force: true }));
}, "phone");

journey("phone: Recall a part of the skill note in a full sheet: he marks what he left out (no AI on the phone), reads where a source says it, and his draft outlives the sheet", async (page) => {
  const repeated = "Pulling information out of memory beats putting it back in.";
  await withParts(page, async () => {
    await openLearning(page);
    const mark = page.getByRole("button", { name: "Recall Retrieval from memory" });
    await fits44(page, ".part-recall-mark", "Recall beside a heading");
    await tap(page, mark);
    const sheet = page.locator(".phone-sheet[aria-label='Recall in Learning']");
    await sheet.waitFor();
    // The note stays out of sight while he writes: the sheet is full height and the page behind is out of reach.
    if (!(await page.evaluate(() => !!document.getElementById("root")?.inert))) throw new Error("the note is in reach behind the recall");
    if (!(await page.locator(".phone-sheet-layer[data-large]").count())) throw new Error("the recall opened as a half sheet, with the note showing above it");
    await sheet.locator("textarea").fill("Testing beats rereading.");
    await tap(page, sheet.getByRole("button", { name: /Compare with my note/ }));
    await sheet.getByRole("heading", { name: "Retrieval: tap what you left out" }).waitFor();
    await sheet.getByText("AI runs on your Mac for now.").waitFor();
    await fits44(page, ".phone-sheet .part-line", "A line to mark");
    const copies = sheet.getByRole("button", { name: repeated, exact: true });
    await tap(page, copies.nth(1));
    if (await copies.first().getAttribute("aria-pressed") !== "false" || await copies.nth(1).getAttribute("aria-pressed") !== "true")
      throw new Error("marking the second of two equal sentences should leave the first alone");
    await tap(page, sheet.getByRole("button", { name: "Left out one line" }));
    await sheet.getByText("You marked this line as left out.").waitFor();
    const marked = await sheet.locator(".part-compare li").evaluateAll((els) => els.flatMap((e, i) => e.classList.contains("left-out") ? [i + 1] : []));
    if (marked.join() !== "4") throw new Error(`marked the second copy on line 4, saved lines ${marked}`);
    // The marked line's bullet stays in line with the others (it sat 6 pt left in the Simulator check of #873).
    const lefts = await sheet.locator(".part-compare li").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    if (new Set(lefts).size > 1) throw new Error(`the verdict's lines start at ${lefts.join(", ")}`);
    await tap(page, sheet.getByRole("button", { name: "Read about what you missed" }));
    const source = sheet.locator(".part-missed-source").filter({ hasText: "The Testing Effect" });
    await source.waitFor();
    // The passage opens in the Reader; Back comes back to the recall where he left it.
    await tap(page, source);
    await phoneReaderReady(page);
    if (await sheet.count()) throw new Error("the recall stayed over the source it opened");
    await tap(page, page.locator(".phone-source").getByRole("button", { name: "Back" }));
    await sheet.locator(".part-missed-source").waitFor();
    await tap(page, sheet.getByRole("button", { name: "Next: recall Spacing" }));
    await sheet.getByRole("heading", { name: "Spacing" }).waitFor();
    await sheet.locator("textarea").fill("Space it out.");
    // Its close is the way back to the note, by the part he recalled; what he wrote waits for him.
    // The page can stay out of reach for a moment after the sheet goes, and a focus asked for then is dropped (F2366).
    await page.evaluate(() => {
      const root = document.getElementById("root")!, inert = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "inert")!;
      Object.defineProperty(root, "inert", { configurable: true, get: () => inert.get!.call(root), set: (v) => {
        delete (root as { inert?: boolean }).inert;
        setTimeout(() => inert.set!.call(root, v), 150);
      } });
    });
    await tap(page, sheet.getByRole("button", { name: "Close" }));
    await sheet.waitFor({ state: "detached" });
    await until("Recall beside Spacing has the focus", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Recall Spacing from memory"));
    await tap(page, page.getByRole("button", { name: "Recall Spacing from memory" }));
    await until("his words are back", async () => (await sheet.locator("textarea").inputValue()) === "Space it out.");
    await tap(page, sheet.getByRole("button", { name: /Compare with my note/ }));
    await tap(page, sheet.getByRole("button", { name: "I had them all" }));
    await tap(page, sheet.getByRole("button", { name: "End with a recap" }));
    await sheet.getByRole("heading", { name: "What next for Learning?" }).waitFor();
    await sheet.getByText("Recalled Spacing from memory, then compared with your note").waitFor();
    await fits44(page, ".phone-sheet .recap-choice", "A recap's next step");
    await tap(page, sheet.getByRole("button", { name: "Back to the note" }));
    await sheet.waitFor({ state: "detached" });
    // Mark both copies this time. Both positions matter in the comparison, the passage needs reading only once.
    await tap(page, mark);
    await sheet.locator("textarea").fill("A test with feedback.");
    await tap(page, sheet.getByRole("button", { name: /Compare with my note/ }));
    await tap(page, copies.first());
    await tap(page, copies.nth(1));
    await tap(page, sheet.getByRole("button", { name: "Left out 2 lines" }));
    await sheet.getByText("You marked these lines as left out.").waitFor();
    if (await sheet.locator(".part-compare li.left-out").count() !== 2) throw new Error("lost one of the two marks");
    await tap(page, sheet.getByRole("button", { name: "Read about what you missed" }));
    await source.first().waitFor();
    if (await source.count() !== 1) throw new Error("the same passage came back twice for two copies of one sentence");
    await tap(page, sheet.getByRole("button", { name: "End with a recap" }));
    await sheet.getByRole("heading", { name: "What next for Learning?" }).waitFor();
    if (await sheet.getByText(`Left out: “${repeated}”`, { exact: true }).count() !== 1) throw new Error("the recap should name the missed sentence once");
    await tap(page, sheet.getByRole("button", { name: "Back to the note" }));
    await sheet.waitFor({ state: "detached" });
  }, PARTS_NOTE.replace(repeated, `Quiz yourself. ${repeated}`).replace("second read.", `second read. ${repeated}`));
}, "phone");

journey("phone: Ten minutes is in the Recall menu and runs in a full sheet; each step names its minutes, and Close stops it with focus back on its button (D442)", async (page) => {
  // A try he is trying now, so the strip has its one-minute step (the Simulator found that step 34 pt wide).
  const cli = join(import.meta.dir, "../../../../packages/cli/src/ore.ts");
  const { item } = JSON.parse(await $`bun ${cli} try --skill learning --plan ${"Ask before telling."} --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB }).text()) as { item: string };
  const year = readdirSync(join(PHONE_LIB, "items")).filter((y) => /^\d{4}$/.test(y)).find((y) => readdirSync(join(PHONE_LIB, "items", y)).some((d) => d.endsWith(item)))!;
  const tried = { year, dir: readdirSync(join(PHONE_LIB, "items", year)).find((d) => d.endsWith(item))! };
  try {
  await withParts(page, async () => {
    await openLearning(page);
    await tap(page, page.locator(".phone-skill-tools button").filter({ hasText: "Recall" }));
    await fits44(page, ".desk-recall-pop button:last-child", "Ten minutes");
    await tap(page, page.getByRole("button", { name: "Ten minutes, guided" }));
    const sheet = page.locator(".phone-sheet[aria-label='Ten minutes on Learning']");
    await sheet.waitFor();
    await sheet.getByText(/^Step 1 of \d, about 3 min · Recall$/).waitFor();
    await sheet.getByRole("heading", { name: "Retrieval" }).waitFor();
    // Every step, not only the first: the try's one minute drew its step 34 pt wide (Simulator check of #873).
    for (let i = 1, n = await page.locator(".phone-sheet .ten-segs > *").count(); i <= n; i++) {
      const sel = `.phone-sheet .ten-segs > button.ten-seg:nth-child(${i})`;
      if (await page.locator(sel).count()) await fits44(page, sel, `Step ${i} on the strip`);
    }
    const wide = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".phone-sheet *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className).slice(0, 3));
    if (wide.length) throw new Error(`wider than the screen: ${wide.join(", ")}`);
    await tap(page, sheet.getByRole("button", { name: "Skip to Recap" }));
    await sheet.getByRole("heading", { name: "What next for Learning?" }).waitFor();
    await tap(page, sheet.getByRole("button", { name: "Close" }));
    await sheet.waitFor({ state: "detached" });
    await until("Recall has the focus", () => page.evaluate(() => document.activeElement?.textContent?.trim() === "Recall"));
  });
  } finally {
    rmSync(join(PHONE_LIB, "items", tried.year, tried.dir), { recursive: true, force: true });
  }
}, "phone");

journey("phone: New skill in Skills names one in place and opens its page; a name he has is refused there", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "New skill" }));
  const field = page.getByRole("textbox", { name: "New skill name" });
  await field.fill("learning");
  await field.press("Enter");
  await page.locator(".phone-new-error").filter({ hasText: "is taken" }).waitFor();
  // Leave while a write is out. Its answer must not open a skill over Today or take Search's focus.
  const saveWhileLeaving = async (name: string, leave: () => Promise<void>, refuse = false) => {
    if (!await field.isVisible()) await tap(page, page.locator(".phone-new"));
    await field.fill(name);
    await page.evaluate((fail) => void Object.assign(window, {
      __ORE_SLOW: { skills: 1800 }, __ORE_FAIL: fail ? { skills: "The library is read-only." } : {},
    }), refuse);
    await field.press("Enter");
    await page.locator(".phone-new-skill input[readonly]").waitFor();
    await leave();
    await page.evaluate(() => void Object.assign(window, { __ORE_SLOW: {}, __ORE_FAIL: {} }));
    await settled(page);
    if (await page.locator(".phone-skill").count()) throw new Error(`Saving ${name} opened its page after leaving the field`);
  };
  await saveWhileLeaving("Juggling scarves", () => phoneTab(page, "Today"), true);
  await page.getByRole("heading", { name: "Today", exact: true }).waitFor();
  const refusal = page.locator(".toast", { hasText: "The library is read-only." });
  await refusal.waitFor();
  await phoneTab(page, "Skills");
  await page.locator(".phone-skills").waitFor();
  if (!await field.isVisible() || await field.inputValue() !== "Juggling scarves" || !await page.locator(".phone-new-error", { hasText: "The library is read-only." }).isVisible())
    throw new Error("a new skill refused while on Today lost its name or the reason on return");
  if (await refusal.count()) throw new Error("the same refusal is still floating over its field");
  await saveWhileLeaving("Juggling scarves again", async () => {
    await tap(page, page.getByRole("button", { name: "Search", exact: true }));
    await page.locator(".palette-field input:focus").waitFor();
    await tap(page, page.locator(".palette-close"));
    await tap(page, page.locator(".phone-new"));
    await field.fill("Juggling");
  }, true);
  if (await field.inputValue() !== "Juggling" || await page.locator(".phone-new-error").count())
    throw new Error("an older refusal replaced the newer skill name");
  await field.press("Enter");
  await page.locator(".phone-skill h1").filter({ hasText: "Juggling" }).waitFor();
  await tap(page, page.locator(".phone-back").filter({ hasText: "Skills" }));
  await page.locator(".phone-skill").waitFor({ state: "detached" });
  // Back held focus. Now the Skills tab does. Checked here instead of relying on the focus watch,
  // which let it by whenever the next tap came within a quarter second (F399).
  await until("focus is on Skills once the new skill's page closes", () => page.evaluate(() =>
    !!document.activeElement?.matches(".phone-tabs [aria-current=page]") && document.activeElement.textContent === "Skills"));
  await page.locator(".phone-skills section button").filter({ hasText: "Juggling" }).waitFor();

  await saveWhileLeaving("Juggling clubs", async () => {
    await phoneTab(page, "Today");
    await page.keyboard.press("Meta+z"); // the second creation hasn't answered yet
  });
  await page.getByRole("heading", { name: "Today", exact: true }).waitFor();
  const undone = await page.locator(".toast", { hasText: "Undone: Created skill" }).innerText();
  if (!undone.includes("Juggling clubs")) throw new Error(`Undo took the previous skill: ${undone}`);
  await phoneTab(page, "Skills");
  await saveWhileLeaving("Juggling rings", () => tap(page, page.getByRole("button", { name: "Search", exact: true })));
  await page.locator(".palette-field input:focus").waitFor();
  await tap(page, page.locator(".palette-close"));
  const list = page.locator(".phone-skills section");
  await list.getByText("Juggling rings", { exact: true }).waitFor();
  await list.getByText("Juggling", { exact: true }).waitFor();
  if (await list.getByText("Juggling clubs", { exact: true }).count()) throw new Error("the new skill survived Undo");
}, "phone");

// F1377. Only iOS moves the caret to the wrong paragraph when the editor's scroller shrinks.
// In WebKit we can still check that opening the keyboard leaves the scroll area at its full height.
const noteFrame = async (note: import("playwright").Locator) => {
  const room = await note.evaluate((el) => {
    const pane = el.closest(".mynotes-text, .phone-note, .phone-skill")!;
    const bar = document.querySelector(".kb-bar")!.getBoundingClientRect();
    return { bottom: pane.getBoundingClientRect().bottom, screen: innerHeight, bar: bar.top };
  });
  if (room.bar >= room.screen - 300 || room.bottom < room.screen - 1)
    throw new Error(`the note moved when the keyboard opened: ${JSON.stringify(room)}`);
};

/** Found in the Simulator: iOS reveals the caret just above its own keyboard, under the note's bar, so as a
 *  note grew its last line and the caret went under the bar and he typed blind. */
async function typesAboveTheBar(page: Page, note: Locator) {
  await tap(page, note);
  // A browser has no on-screen keyboard: stand one in, as the app's own measure of it sets.
  await page.evaluate(() => document.documentElement.style.setProperty("--keyboard", "300px"));
  await page.locator(".kb-bar").waitFor();
  await noteFrame(note);
  await page.keyboard.press("Meta+ArrowDown");
  for (let i = 0; i < 14; i++) await page.keyboard.type(` line ${i} of a note that keeps growing past the bottom of the screen while he types it.`);
  // Where the caret is: its own box, or on a new empty line (which gives none) its line's.
  const CARET = `(() => { const sel = getSelection(); const r = sel.getRangeAt(0).getBoundingClientRect(); if (r.height) return r; const n = sel.focusNode; return (n instanceof Element ? n : n.parentElement).getBoundingClientRect(); })()`;
  // Leave the caret where iOS does, under the bar, and tell the page it moved, as a keystroke does (a
  // browser's own reveal would lift it: iOS's doesn't know the bar).
  const underBar = () =>
    page.evaluate((CARET) => {
      const caret = eval(CARET) as DOMRect;
      const bar = document.querySelector(".kb-bar")!.getBoundingClientRect();
      let box = document.activeElement as HTMLElement | null;
      while (box && !(box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== "visible")) box = box.parentElement;
      box!.scrollTop -= bar.bottom - 4 - caret.bottom;
      // The caret moving on, as each keystroke moves it on iOS (a collapse to where it already is fires nothing).
      document.dispatchEvent(new Event("selectionchange"));
    }, CARET);
  const above = () =>
    page.evaluate((CARET) => {
      const caret = eval(CARET) as DOMRect;
      const bar = document.querySelector(".kb-bar")!.getBoundingClientRect();
      return caret.bottom > 0 && caret.bottom <= bar.top;
    }, CARET);
  await underBar();
  await until("the caret sits above the keyboard bar", above);
  // Return at the end starts an empty line, whose caret has no box of its own.
  await page.keyboard.press("Enter");
  await underBar();
  await until("a new empty line sits above the keyboard bar", above);
}

journey("phone: typing a long note keeps the line being typed above the keyboard bar", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  await typesAboveTheBar(page, page.locator(".phone-reader [contenteditable=true]").first());
}, "phone");

// F2178, found in the Simulator on PR 848: the skill's note, now its page, was left out of the caret's keeping.
journey("phone: typing low in a skill's note keeps the line being typed above the keyboard bar (D438)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await phoneNote(page);
  const note = page.locator(".phone-skill-note [contenteditable=true]");
  await typesAboveTheBar(page, note);
  // The note is empty again for the journeys below.
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await settled(page);
}, "phone");

journey("phone: a tap opens Source actions and works the note's keyboard bar", async (page) => {
  // WebKit sends no click after a touch whose pointer-down was prevented: the ⋯ and the bar's buttons did nothing.
  await phoneSource(page, TESTING);
  const more = page.getByRole("button", { name: "Source actions" });
  await tap(page, more);
  await until("a tap on ⋯ opens Source actions", async () => (await more.getAttribute("aria-expanded")) === "true");
  await page.locator(".action-sheet").waitFor();
  await page.touchscreen.tap(195, 40); // outside the sheet, which closes it
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  await tap(page, note);
  await page.keyboard.type("a tapped line");
  const todo = page.locator(".kb-bar").getByRole("button", { name: "To-do" });
  await tap(page, todo);
  await until("a tap on the keyboard bar's To-do makes the line a to-do", async () => (await note.locator('li[data-item-type="task"]').filter({ hasText: "a tapped line" }).count()) === 1);
  const block = page.locator(".kb-bar").getByRole("button", { name: "Block actions" });
  await tap(page, block);
  await until("a tap on the bar's ⋯ opens Block actions", async () => (await block.getAttribute("aria-expanded")) === "true");
  // Color, as the Mac's ⋮⋮ has it (Notion's block menu): a tap on a colour paints the line.
  await tap(page, page.locator(".action-sheet .pick-row", { hasText: "Color" }));
  await page.locator(".action-sheet .pick-row .menu-swatch").first().waitFor();
  if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
  await tap(page, page.locator(".action-sheet .pick-row", { hasText: "Red text" }));
  await until("a tap on Red text paints the to-do red", async () => (await note.locator('.text-color[data-color="red"]', { hasText: "a tapped line" }).count()) === 1);
}, "phone");

journey("phone: a note's [[ link finds the library's sources", async (page) => {
  // The phone gave its notes no link targets: [[ and the keyboard bar's link button always said "No source or skill by that name".
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  await tap(page, note);
  await page.keyboard.type("[[Testing Eff");
  await page.locator(".note-menu-row").filter({ hasText: TESTING }).first().waitFor();
}, "phone");

journey("phone: a skill note's link results stay above the keyboard bar and insert on tap (F876)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await phoneNote(page);
  const note = page.locator(".phone-skill-note [contenteditable=true]");
  await tap(page, note);
  await page.keyboard.type("Sources for this skill");
  await page.keyboard.press("Enter");
  const bar = page.locator(".kb-bar");
  await tap(page, bar.getByRole("button", { name: "Link to a source or skill" }));

  const pick = async (query: string, title: string) => {
    await page.keyboard.type(query);
    const result = page.getByRole("option").filter({ hasText: title });
    await result.waitFor();
    const row = (await result.boundingBox())!;
    const toolbar = (await bar.boundingBox())!;
    if (row.width < 44 || row.height < 44 || row.y + row.height > toolbar.y) {
      throw new Error(`link target is ${row.width}×${row.height} pt, y ${row.y}–${row.y + row.height}, with the bar at y ${toolbar.y}`);
    }
    await page.touchscreen.tap(row.x + row.width / 2, row.y + row.height / 2);
    await note.getByRole("link", { name: title, exact: true }).waitFor();
  };
  await pick("Testing Eff", TESTING);
  await keyboardUp(page, 300);
  await noteFrame(note);
  await page.keyboard.press("Enter");
  await page.keyboard.type("[[");
  await pick("Building Effective Agents", "Building Effective Agents");
}, "phone");

journey("phone: Back from a source opened by a link in a skill's note returns to that note (F1001)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await phoneNote(page);
  const note = page.locator(".phone-skill-note [contenteditable=true]");
  await note.waitFor();
  const link = note.getByRole("link", { name: TESTING, exact: true }).first();
  if (!(await link.count())) {
    await tap(page, note);
    await page.keyboard.type("[[Testing Eff");
    await tap(page, page.getByRole("option").filter({ hasText: TESTING }));
    await link.waitFor();
  }
  for (const round of [1, 2]) {
    // The title wraps: the tap goes on its first line, not the gap between the two. Once the note has stopped
    // moving: a tap aimed while it still slid in landed beside the link (F1029).
    const place = () => link.evaluate((el) => {
      const r = el.getClientRects()[0]!;
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    let at = await place();
    await until("the note has come to rest", async () => {
      await page.waitForTimeout(120);
      const now = await place();
      const still = now.x === at.x && now.y === at.y;
      at = now;
      return still;
    });
    await page.touchscreen.tap(at.x, at.y);
    await page.locator(".phone-source").waitFor();
    await tap(page, page.locator(".phone-source").getByRole("button", { name: "Back" }));
    await until(`Back ${round} shows the skill's note again`, async () => (await note.isVisible()) && (await page.locator(".phone-source").count()) === 0, 3000);
  }
}, "phone");

journey("phone: Back from a skill opened by a link in a source's note returns to that note, open (real-use round 13)", async (page) => {
  // The other way round from F1001: the skill's Back went to Today and the source and its note were shut.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  await tap(page, note);
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.type(" See [[Learn");
  await tap(page, page.getByRole("option").filter({ hasText: "Learning" }));
  const link = note.getByRole("link", { name: "Learning", exact: true }).first();
  await link.waitFor();
  const at = await link.evaluate((el) => {
    const r = el.getClientRects()[0]!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.touchscreen.tap(at.x, at.y);
  await page.locator(".phone-skill").waitFor();
  await tap(page, page.locator(".phone-full:has(.phone-skill) .phone-back"));
  await until("Back shows the source's note again", async () => (await note.count()) === 1 && (await note.isVisible()) && (await page.locator(".phone-skill").count()) === 0, 3000);
  await until("the keyboard has a place to resume in the source", () =>
    page.evaluate(() => !!document.activeElement?.closest(".phone-source")));
  // Out of the note and the source the usual way: no skill waits behind.
  await tap(page, page.locator(".phone-source .phone-back"));
  await tap(page, page.locator(".phone-source .phone-back"));
  await until("the source closes to where it was opened from", async () => (await page.locator(".phone-source").count()) === 0 && (await page.locator(".phone-skill").count()) === 0, 3000);
}, "phone");

journey("phone: a source added on the phone and a new skill each take ⌘Z (F160)", async (page) => {
  const words = "Spacing out practice sessions makes what is learned last longer than cramming it into one sitting. ".repeat(12);
  const article = `<html><head><title>Spacing on the phone</title></head><body><article><h1>Spacing on the phone</h1>${`<p>${words}</p>`.repeat(3)}</article></body></html>`;
  await page.route("https://example.com/articles/spacing-phone", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "access-control-allow-origin": "*" }, body: article }));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://example.com/articles/spacing-phone");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  const added = page.locator(".toast").filter({ hasText: "Added “Spacing on the phone”" });
  await added.waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone: Added “Spacing on the phone”" }).waitFor();
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources").waitFor();
  await until("Undo takes the source out of Sources", async () => !(await page.locator(".phone-sources").getByText("Spacing on the phone").count()));
  // An inbox link, unlike pasted text, is read after the Add sheet closes.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await slid(page);
  await skillSheet(page, "Reading");
  await tap(page, page.locator(".phone-sheet").getByRole("button", { name: "Add a source to Learning", exact: true }));
  await page.locator(".add-link .field").fill("https://example.com/articles/spacing-phone");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".toast").filter({ hasText: "Added “Spacing on the phone” to Learning, back from Archived" }).waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone: Added “Spacing on the phone” to Learning" }).waitFor();
  // The Sources sheet he added from is back once the Add sheet closes; its Close comes first.
  await tap(page, page.locator(".phone-sheet").getByRole("button", { name: "Close" }));
  await page.locator(".phone-sheet").waitFor({ state: "detached" });
  await tap(page, page.locator(".phone-back").filter({ hasText: "Skills" }));
  await slid(page);
  const name = `Phone skill ${Date.now()}`;
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "New skill" }));
  await page.getByRole("textbox", { name: "New skill name" }).fill(name);
  await page.keyboard.press("Enter");
  await page.locator(".phone-skill").getByText(name).first().waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: `Undone: Created skill ${name}` }).waitFor();
  await phoneTab(page, "Skills");
  await until("Undo takes the skill out of Skills", async () => !(await page.locator(".phone-skills").getByText(name).count()));
}, "phone");

journey("phone: a refused link is read out and focus stays on the field; + Note puts focus on the note, with the source page out of reach (Codex sweep 3, a11y)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const field = page.locator(".add-link .field");
  await page.route("https://example.com/first-accepted", (r) => r.abort());
  await field.fill("https://example.com/first-accepted\nhttps://notalink");
  await tap(page, page.getByRole("button", { name: "Add", exact: true }));
  const error = page.locator(".add-link [role=alert]");
  await error.waitFor();
  const id = await error.getAttribute("id");
  if ((await field.getAttribute("aria-describedby")) !== id || (await field.getAttribute("aria-invalid")) !== "true") throw new Error("the field isn't tied to its error");
  if (!(await field.evaluate((e) => e === document.activeElement))) throw new Error("focus left the field he has to fix");
  if (await field.inputValue() !== "https://notalink") throw new Error("retrying would queue a link it had already accepted");
  await page.keyboard.press("Escape");
  const first = page.locator(".phone-waiting").filter({ hasText: "example.com/first-accepted" });
  await first.getByText("Your Mac will try it.").waitFor();
  await tap(page, first.getByRole("button", { name: "Remove" }));
  await first.waitFor({ state: "detached" });
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await page.locator(".reader.noting").waitFor();
  await until("focus is on the note's page, on screen", async () => page.evaluate(() => {
    const a = document.activeElement;
    const r = a?.getBoundingClientRect();
    return !!a && !!a.closest(".mynotes") && !!r && r.right > 0 && r.left < innerWidth;
  }));
  if (!(await page.locator(".reader-pane").evaluate((e) => (e as HTMLElement).inert))) throw new Error("the source page slid away is still in reach");
}, "phone");

journey("phone: the note's keyboard bar moves a block, edits a table and adds a picture; a diagram opens to view (D235)", async (page) => {
  const notes = (lib: string) => itemFile(lib, "the-testing-effect", "notes.md");
  const diagram = join(dirname(itemFile(PHONE_LIB, "the-testing-effect", "notes.md")), "diagrams", "loop.excalidraw");
  mkdirSync(dirname(diagram), { recursive: true });
  writeFileSync(diagram, JSON.stringify({ type: "excalidraw", version: 2, elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width: 160, height: 70, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, roughness: 0, opacity: 100, seed: 1, version: 1, isDeleted: false, boundElements: [], groupIds: [], roundness: null }], appState: {}, files: {} }));
  const extra = "\n\n![Diagram](diagrams/loop.excalidraw)\n\n| Term | Meaning |\n| --- | --- |\n| Spacing | Gaps between reviews |\n\nfirst line\n\nsecond line\n\nthird line";
  try {
    await macChanges(notes, "= hypercorrection", `= hypercorrection${extra}`, async () => {
      await page.reload();
      await page.locator(".phone-app").waitFor();
      await phoneSource(page, TESTING);
      await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
      const note = page.locator(".phone-reader [contenteditable=true]").first();
      const bar = page.locator(".kb-bar");
      // Move: ⋮⋮ ▸ Move picks the block up, ↑ carries it, Done puts the caret back in it.
      await tap(page, note.locator("p").filter({ hasText: "third line" }));
      await tap(page, bar.getByRole("button", { name: "Block actions" }));
      await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Move", exact: true }));
      await tap(page, bar.getByRole("button", { name: "Move up" }));
      await tap(page, bar.getByRole("button", { name: "Move up" }));
      await tap(page, bar.getByRole("button", { name: "Done moving" }));
      await until("third line moved above first line", async () => {
        const t = await note.innerText();
        return t.indexOf("third line") < t.indexOf("first line");
      });
      // A table cell swaps the block kinds for the table's edits.
      await tap(page, note.locator("td").filter({ hasText: "Gaps" }));
      await until("F52: the one table-cell tap places the native caret in that cell", () => page.evaluate(() => {
        const selection = getSelection(), node = selection?.anchorNode;
        const cell = (node?.nodeType === Node.ELEMENT_NODE ? node as Element : node?.parentElement)?.closest("td");
        return !!cell?.textContent?.includes("Gaps") && !!document.activeElement?.closest("[contenteditable=true]");
      }));
      await bar.getByRole("button", { name: "Table actions" }).waitFor();
      if (await bar.getByRole("button", { name: "To-do" }).count()) throw new Error("the bar offers To-do inside a table cell");
      const rows = await note.locator("tr").count();
      await tap(page, bar.getByRole("button", { name: "Table actions" }));
      await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Insert row below", exact: true }));
      await until("a row was added", async () => (await note.locator("tr").count()) === rows + 1);
      // A picture: iOS's own sheet answers the file field.
      await tap(page, note.locator("p").filter({ hasText: "second line" }));
      const chooser = page.waitForEvent("filechooser");
      await tap(page, bar.getByRole("button", { name: "Add a picture" }));
      await (await chooser).setFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
      await until("the picture is in the note", async () => (await note.locator("img.note-image").count()) === 1);
      // A diagram opens to view, with no way to draw on it.
      await tap(page, note.locator(".note-diagram").first());
      const view = page.locator(".diagram-view");
      await view.locator(".diagram-art svg").waitFor();
      if (await page.locator(".kb-bar").count()) throw new Error("the keyboard bar stayed over the diagram");
      if (await view.locator(".draw, [role=toolbar]").count()) throw new Error("the phone's diagram has drawing tools");
      await tap(page, view.getByRole("button", { name: "Done" }));
      await view.waitFor({ state: "detached" });
    });
  } finally {
    rmSync(dirname(diagram), { recursive: true, force: true });
  }
}, "phone");

// The every-control sweep sees a cut word or a short tap only on a screen a journey reaches at that text size (cut text, small tap).
journey("phone: at iOS's largest text a filter's chip holds its words whole, and the rows of the note's + menu stay 44 pt apart (F1577)", async (page) => {
  await page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
  await phoneTab(page, "Sources");
  await tap(page, page.getByRole("button", { name: /^Filter by/ }));
  await tap(page, page.locator(".action-sheet .pick-row").filter({ hasText: "Kind" }));
  await tap(page, page.locator(".action-sheet").getByRole("checkbox", { name: /^Audio/ }));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  const chip = page.locator(".phone-filter-tag > span").first();
  await chip.waitFor();
  const [words, box] = await chip.evaluate((el) => [el.scrollHeight, el.clientHeight]);
  if (words! > box! + 1) throw new Error(`the chip's words are ${words} px high in a ${box} px chip`);
  await tap(page, page.locator(".phone-filter-tag").first());
  await tap(page, page.locator(".phone-sources li").filter({ hasText: "Testing Effect" }).first());
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  await tap(page, page.locator(".phone-reader [contenteditable=true]").first().locator("p").first());
  await tap(page, page.locator(".kb-bar").getByRole("button", { name: "Add a block" }));
  await page.locator(".note-menu").waitFor();
  // Each row's words lie inside the row, so no row's words take the touch meant for the next.
  const over = await page.locator(".note-menu-row").evaluateAll((rows) => rows.flatMap((r) => { const q = r.getBoundingClientRect(), l = r.querySelector(".label")?.getBoundingClientRect(); return q.height < 44 || (l && (l.top < q.top - 0.5 || l.bottom > q.bottom + 0.5)) ? [`${r.textContent}: row ${q.height} px, words ${l?.height} px`] : []; }));
  if (over.length) throw new Error(`rows whose words run out of them: ${over.slice(0, 3).join("; ")}`);
}, "phone");

journey("phone: the note's keyboard bar fits the screen, and the + menu stays under the header with the keyboard up", async (page) => {
  // ten 44pt buttons on a 402pt screen put Hide the keyboard past the edge, with nothing to say the bar scrolls.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  const bar = page.locator(".kb-bar");
  await tap(page, note.locator("p").first());
  const hide = bar.getByRole("button", { name: "Hide the keyboard" });
  const onScreen = async () => ((await hide.boundingBox())?.x ?? Infinity) + 44 <= (page.viewportSize()?.width ?? 0) + 0.5;
  await until("Hide the keyboard is on screen outside a list", onScreen);
  if (await bar.getByRole("button", { name: "Indent" }).count()) throw new Error("Indent shows outside a list, where it does nothing");
  await tap(page, bar.getByRole("button", { name: "Bulleted list" }));
  await bar.getByRole("button", { name: "Indent" }).waitFor();
  await until("Hide the keyboard is on screen in a list", onScreen);
  await until("the bar fades where more buttons are", async () => (await bar.locator(".kb-scroll[data-more]").count()) === 1);
  await tap(page, bar.getByRole("button", { name: "Bulleted list" }));
  // the + menu grew past the header when the keyboard left less than 40vh.
  await keyboardUp(page, 420); // with iOS's own bar and the notch, as on a 402pt iPhone
  await tap(page, bar.getByRole("button", { name: "Add a block" }));
  const menu = page.locator(".note-menu");
  await menu.waitFor();
  const head = await page.locator(".phone-source > .phone-bar").boundingBox();
  await until("the + menu fits between the header and keyboard bar", async () => {
    const box = await menu.boundingBox();
    return !!box && box.y >= head!.y + head!.height && box.y + box.height <= (await bar.boundingBox())!.y + 1;
  });
}, "phone");

journey("phone: a source's edit fields and the note's keyboard bar answer a 44pt touch", async (page) => {
  await phoneSource(page, TESTING);
  const action = async (name: RegExp) => {
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet").getByRole("button", { name }));
  };
  await action(/^Rename/);
  await fits44(page, ".doc-head .title-edit", "the title field");
  await page.keyboard.press("Escape");
  await action(/author/);
  await fits44(page, ".doc-head .author-edit", "the author field");
  await page.keyboard.press("Escape");
  await action(/^Add a key point here/);
  await fits44(page, ".cp-input", "the key point field");
  await page.keyboard.press("Escape");
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  if (!(await page.locator(".preq-input").count())) await tap(page, page.locator(".preq-head"));
  await fits44(page, ".preq-input", "the empty answer to What do you already know?");
  await action(/^Finish/);
  await fits44(page, '[aria-label="Skip a part of this source?"]', "Finish's Skip a part of this source?");
  await tap(page, page.getByRole("button", { name: "Close quiz" }));
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  await tap(page, page.locator(".phone-reader [contenteditable=true]").first());
  await page.locator(".kb-bar").waitFor();
  const n = await page.locator(".kb-bar > .kb-btn, .kb-bar > button").count();
  for (let i = 1; i <= n; i++) await fits44(page, `.kb-bar > :nth-child(${i})`, `the keyboard bar's button ${i}`);
}, "phone");

journey("phone: a note's to-do box answers a touch over 44pt around it, and a tap on its text still edits it", async (page) => {
  // The box is a 17pt ::before on a 27pt row: taps 12pt above, below or right of its centre landed on the text or
  // the next row and did nothing.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  await tap(page, note);
  await page.keyboard.press("Meta+ArrowDown"); // the end of the note, then out of its list onto a line of its own
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("First task");
  await tap(page, page.locator(".kb-bar").getByRole("button", { name: "To-do" }));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second task");
  const first = note.locator('li[data-item-type="task"]').filter({ hasText: "First task" });
  const second = note.locator('li[data-item-type="task"]').filter({ hasText: "Second task" });
  await second.waitFor();
  const at = () =>
    first.evaluate((li) => {
      const r = li.getBoundingClientRect();
      const s = getComputedStyle(li, "::before");
      const w = parseFloat(s.width) + parseFloat(s.borderLeftWidth) * 2;
      const [x, y] = [r.left + parseFloat(s.left) + w / 2, r.top + parseFloat(s.top) + w / 2];
      const text = li.querySelector("p")!.getBoundingClientRect();
      return { x, y, textLeft: text.left, textMid: text.left + 30, textY: text.top + text.height / 2 };
    });
  const checked = async (li: typeof first) => (await li.getAttribute("data-checked")) === "true";
  const b = await at();
  for (const [what, dx, dy] of [
    ["12pt above", 0, -12],
    ["12pt below", 0, 12],
    ["12pt left of", -12, 0],
    ["just right, before the text,", Math.min(12, b.textLeft - 1 - b.x), 0],
    ["the centre of", 0, 0],
  ] as const) {
    const [was, next] = [await checked(first), await checked(second)];
    await page.touchscreen.tap(b.x + dx, b.y + dy);
    await until(`a tap ${what} the box toggles it`, async () => (await checked(first)) !== was, 1500).catch(() => {
      throw new Error(`a tap ${what} the first to-do's box (${Math.round(dx)}, ${dy}) did not toggle it`);
    });
    if ((await checked(second)) !== next) throw new Error(`a tap ${what} the first box toggled the second to-do`);
  }
  const was = await checked(first);
  await page.touchscreen.tap(b.textMid, b.textY);
  await Bun.sleep(300);
  if ((await checked(first)) !== was) throw new Error("a tap on the to-do's text toggled it");
  const caret = await first.evaluate((li) => {
    const s = getSelection();
    return s?.isCollapsed && li.querySelector("p")!.contains(s.anchorNode) ? "" : (s?.anchorNode?.parentElement?.closest("li, p")?.textContent ?? "nowhere");
  });
  if (caret) throw new Error(`a tap on the to-do's text put the caret in “${caret}”, not in its text`);
}, "phone");

journey("phone: a link to a part of the page that wasn't saved says the next step is on the Mac", async (page) => {
  // The toast said to Reimport from ⋯, which the phone doesn't offer.
  await macChanges((lib) => itemFile(lib, "building-effective-agents", "doc.md"), "\n# Building Effective Agents\n", "\n# Building Effective Agents\n\nSee [the missing part](#a-part-not-saved).\n", async () => {
    await page.reload(); // the phone reads the Mac's change on a relaunch, as every journey here does
    await page.locator(".phone-opening").waitFor({ state: "detached" });
    await phoneSource(page, AGENTS);
    await tap(page, page.locator(".phone-reader .doc a").filter({ hasText: "the missing part" }));
    const toast = page.locator(".toasts").filter({ hasText: "wasn’t saved" });
    await toast.waitFor();
    const said = await toast.innerText();
    if (said.includes("⋯") || !said.includes("Mac")) throw new Error(`the toast gives a step the phone can't take: “${said}”`);
  });
}, "phone");

journey("phone: Back from a note's link returns to that note, and a Linked from row opens the note it quotes (Codex UX sweep 9)", async (page) => {
  await phoneSource(page, AGENTS);
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await page.locator(".reader.noting").waitFor();
  const editor = page.locator(".phone-reader [contenteditable=true]").first();
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type("Bus link: [[Testing");
  await tap(page, page.getByRole("option", { name: new RegExp(TESTING.slice(0, 20)) }).first());
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await Bun.sleep(600); // the note saves
  await page.locator(".phone-reader [contenteditable] a").filter({ hasText: "The Testing Effect" }).first().click();
  await page.locator(".phone-reader .doc h1, .phone-reader .doc-head h1").filter({ hasText: "Testing" }).first().waitFor();
  // Its note's Linked from opens the note it quotes, not the article.
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await tap(page, page.locator(".linked-from .backlink").filter({ hasText: AGENTS }).first());
  await page.locator(".reader.noting").waitFor({ timeout: 3000 });
  await page.locator(".mynotes").filter({ hasText: "Bus link:" }).waitFor();
  // From there, a link and Back: back on the note it left.
  await page.locator(".phone-reader [contenteditable] a").filter({ hasText: "The Testing Effect" }).first().click();
  await page.locator(".phone-reader .doc-head h1").filter({ hasText: "Testing" }).first().waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first());
  await page.locator(".reader.noting").waitFor({ timeout: 3000 });
  await page.locator(".mynotes").filter({ hasText: "Bus link:" }).waitFor();
}, "phone");

journey("phone: a skill's note lists the notes that link to it under Linked from, and a row opens that note (real-use round 9)", async (page) => {
  // The Mac's skill page drew Linked from under its note; the phone's skill note drew the note alone.
  await phoneSource(page, AGENTS);
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await page.locator(".reader.noting").waitFor();
  const editor = page.locator(".phone-reader [contenteditable=true]").first();
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Apply this in [[Learn");
  await tap(page, page.getByRole("option", { name: /^Learning/ }).first());
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await Bun.sleep(600); // the note saves
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await tap(page, page.locator(".phone-full .phone-back").first()).catch(() => {});
  await tap(page, page.locator(".phone-full .phone-back").first()).catch(() => {});
  // Found by Search, which Back from a source its note leads to is no way back to.
  await tap(page, page.getByRole("button", { name: "Search" }));
  const search = page.getByRole("dialog", { name: "Search" });
  await search.locator("input").fill("Learning");
  await tap(page, search.getByRole("option", { name: /^Learning/ }).first());
  await phoneNote(page);
  const row = page.locator(".phone-skill-note .linked-from .backlink").filter({ hasText: AGENTS }).first();
  await row.waitFor({ timeout: 5000 }).catch(() => { throw new Error("the skill's note shows no Linked from row for the note that links to it"); });
  await tap(page, row);
  await page.locator(".reader.noting").waitFor({ timeout: 3000 });
  await page.locator(".mynotes").filter({ hasText: "Apply this in" }).waitFor();
  await tap(page, page.locator(".phone-source .phone-back").first());
  if (await page.locator(".phone-source").count()) await tap(page, page.locator(".phone-source .phone-back").first());
  await until("Back is on the skill's page, with no search over it", async () => (await page.locator(".phone-skill").count()) === 1 && (await page.locator(".phone-source").count()) === 0 && (await search.count()) === 0, 3000);
}, "phone");

journey("phone: from a skill's overview, Tries opens at its top and a part of the note at that part; Back is where the overview was", async (page) => {
  const words = (n: number) => `## Part ${n}\n\n${`Line of part ${n}. `.repeat(60)}\n`;
  const cli = (...args: string[]) => $`bun ${join(import.meta.dir, "../../../../packages/cli/src/ore.ts")} notes --skill learning ${args} --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB }).text();
  const was = (JSON.parse(await cli()) as { text: string }).text;
  await cli("--set", [1, 2, 3, 4, 5, 6].map(words).join("\n"));
  try {
    await page.reload();
    await phoneTab(page, "Skills");
    await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
    await page.locator(".phone-skill .sh-part").nth(4).waitFor();
    await slid(page);
    const at = () => page.locator(".phone-skill").evaluate((e) => (e.closest(".phone-page") ?? e.querySelector(".phone-page") ?? e).scrollTop);
    const down = async () => {
      await page.locator(".phone-skill .sh-note").scrollIntoViewIfNeeded();
      await until("the overview is scrolled down", async () => (await at()) > 100);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // its scroll is heard on the next frame; no finger is that fast
      return at();
    };
    const from = await down();
    await page.locator('.sh-name[data-to="Tries"]').evaluate((e) => (e as HTMLElement).click());
    await page.locator(".phone-skill nav[aria-label=Tries]").waitFor();
    if ((await at()) !== 0) throw new Error(`Tries opened ${await at()}px down`);
    await tap(page, page.locator(".phone-full .phone-back").first());
    await until("Back is where the overview was", async () => Math.abs((await at()) - from) < 4).catch(async () => { throw new Error(`Back is at ${await at()}, not ${from}`); });
    await hold(page, page.locator(".sh-part").nth(4));
    await tap(page, page.getByRole("menuitem", { name: "Open in the note" }));
    await until("the note is at that part", () => page.locator(".note-editor h2").nth(4).evaluate((h) => Math.abs(h.getBoundingClientRect().top - 90) < 80));
  } finally {
    await cli("--set", was);
  }
}, "phone");

journey("phone: a part's notes sit under one shut Notes row a finger can hit; a tap on a mark shows its note where he reads (D386)", async (page) => {
  await phoneWith(page, async () => {
    const file = await textFile("noted.md", NOTED_TEXT);
    const r = JSON.parse(await $`bun ${join(import.meta.dir, "../../../../packages/cli/src/ore.ts")} add ${file} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB, ORE_NO_ENRICH: "1" }).text()) as { path: string };
    return join(PHONE_LIB, r.path, "..");
  }, async () => {
    await phoneSource(page, NOTED);
    const row = page.locator(".phone-reader .notes > .front-head").first();
    const body = page.locator(".phone-reader .notes > .front-body").first();
    await row.waitFor();
    await fits44(page, ".phone-reader .notes > .front-head", "Notes");
    if (await body.isVisible()) throw new Error("the notes show before he opens them");
    // A tap on a mark: its note where he is, the row still shut.
    await tap(page, page.locator(".phone-reader .doc a.fn").first());
    await page.locator(".tip.note").getByText("The harbour ledger of 1911 gives the hours").waitFor();
    if (await body.isVisible()) throw new Error("a tap on a mark opened the notes under it");
    await tap(page, page.locator(".phone-reader .doc h2").first());
    await page.locator(".tip.note").waitFor({ state: "detached" });
    const ink = () => row.evaluate((r) => getComputedStyle(r).color);
    const rest = await ink();
    await tap(page, row);
    await body.getByText("The three who lost resigned").waitFor();
    // The tap leaves :hover on the row: it reads as it did at rest, not lit as under a pointer.
    if ((await ink()) !== rest) throw new Error(`the row is ${await ink()} after a tap, ${rest} before it`);
    const wide = await page.locator(".phone-reader .reader-scroll").evaluate((e) => e.scrollWidth - e.clientWidth);
    if (wide > 1) throw new Error(`the open notes run ${wide}px past the screen's edge`);
    await tap(page, row);
    await until("a second tap shuts it", async () => !(await body.isVisible()));
  });
}, "phone");

journey("phone: while he types in the note beside a source, its highlights' tints are off the page; they are back when he is back on the source (F736)", async (page) => {
  // WebKit slows every key in the note while a highlight is painted in a long source a page away: 51 keys took 6.8 s
  // in his 638 KB book, 2 s with none painted. The lag itself only shows in WebKit on a long source; this holds its cause.
  await phoneSource(page, TESTING);
  const tints = () => page.evaluate(() => ["keep", "card", "question", "apply"].reduce((n, k) => n + (CSS.highlights.get(`hl-${k}`)?.size ?? 0), 0));
  await until("the source's highlights are tinted", async () => (await tints()) > 0);
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await page.locator(".reader.noting").waitFor();
  await until("focus is on the note", () => page.evaluate(() => !!document.activeElement?.closest(".mynotes")));
  await until("no tint is painted while the note has the keyboard", async () => (await tints()) === 0);
  // Off for as long as the note covers the source (F927): back with the source.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  await page.locator(".reader.noting").waitFor({ state: "detached" });
  await until("the tints are back once he is back on the source", async () => (await tints()) > 0);
}, "phone");

journey("phone: the tints are off before the note takes the focus, so opening it beside a book with many highlights doesn't freeze (F927)", async (page) => {
  // Each move of the focus or caret has WebKit walk every painted highlight's range: in the stress library's 6 MB book
  // with 1,500 highlights, the tap on Note never came back (over two minutes). The tints went only once the note had
  // the focus, too late for the focus itself. Too slow to hold in a journey at that size; this holds its cause.
  await phoneSource(page, TESTING);
  await page.evaluate(() => document.addEventListener("focusin", (e) => {
    if ((e.target as Element).closest?.(".mynotes")) (window as unknown as { tintsAtFocus: number }).tintsAtFocus = ["keep", "card", "question", "apply"].reduce((n, k) => n + (CSS.highlights.get(`hl-${k}`)?.size ?? 0), 0);
  }, { capture: true }));
  await until("the source's highlights are tinted", () => page.evaluate(() => (CSS.highlights.get("hl-keep")?.size ?? 0) + (CSS.highlights.get("hl-card")?.size ?? 0) > 0));
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await until("focus is on the note", () => page.evaluate(() => !!document.activeElement?.closest(".mynotes")));
  const at = await page.evaluate(() => (window as unknown as { tintsAtFocus?: number }).tintsAtFocus);
  if (at !== 0) throw new Error(`${at} highlights were still painted as the focus came into the note`);
}, "phone");

journey("phone: while he types in the note, the source's text a page away is out of the page, its place kept; it is back when he leaves the field (F922)", async (page) => {
  // His recording: in his 638 KB book each letter in the note took half a second to land. WebKit does work over the
  // whole source on every key while its text is in the page, though a page away off screen: 350 ms a key beside that
  // book in cloud WebKit, 20 ms with its text out of the page. The lag shows only in WebKit on a long source; this holds the cause.
  await phoneSource(page, TESTING);
  const scroller = page.locator(".phone-reader .reader-scroll");
  await scroller.evaluate((el) => el.scrollTo(0, 400));
  const at = () => scroller.evaluate((el) => [el.scrollTop, el.querySelector(".doc")!.getBoundingClientRect().height]);
  const before = await at();
  const shown = () => page.locator(".phone-reader .doc").evaluate((d) => [...d.children].some((c) => getComputedStyle(c).display !== "none"));
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  await page.locator(".reader.noting").waitFor();
  await until("focus is on the note", () => page.evaluate(() => !!document.activeElement?.closest(".mynotes")));
  await until("the source's text is out of the page while the note has the keyboard", async () => !(await shown()));
  // Its box keeps its height: the scroll, his place and Continue reading stay where they were.
  const away = await at();
  if (away[0] !== before[0] || Math.abs(away[1]! - before[1]!) > 1) throw new Error(`the source's scroll or height moved while its text was away: ${before} to ${away}`);
  // Nothing in the text measures while it is away: a scroll (Auto turning the page dark does one) saves no place.
  const places = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => /^ore\.(place|reached)\./.test(k)).sort().join());
  const kept = await places();
  await scroller.evaluate((el) => el.dispatchEvent(new Event("scroll")));
  await page.waitForTimeout(300);
  if ((await places()) !== kept) throw new Error(`a place was saved from the text while it was away: ${kept} to ${await places()}`);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await until("the text is back once he leaves the field", shown);
  if ((await scroller.evaluate((el) => el.scrollTop)) !== before[0]) throw new Error("the source's place moved");
}, "phone");

journey("phone: the note opened from its source shows no focus frame around the page (F925)", async (page) => {
  // His iPhone: a gray frame round the whole note under the bar. Opening the note puts focus on the note's page (so
  // VoiceOver lands there, not a screen to the left), and iOS WebKit counts that as a focus to show: the default
  // focus ring drew round the page. Here the open comes after a key, which makes any browser show it.
  await phoneSource(page, TESTING);
  await page.keyboard.press("ArrowDown");
  await page.locator(".phone-tools button").filter({ hasText: "Note" }).evaluate((b: HTMLElement) => b.click());
  await page.locator(".reader.noting").waitFor();
  const pane = page.locator(".phone-reader .mynotes-text");
  await until("focus is on the note's page", () => pane.evaluate((el) => document.activeElement === el));
  const ring = await pane.evaluate((el) => [el.matches(":focus-visible"), getComputedStyle(el).outlineStyle]);
  if (ring[0] && ring[1] !== "none") throw new Error(`the note's page draws a focus frame (${ring[1]})`);
}, "phone");

journey("phone: words selected inside a highlight he already made open that highlight, its note there, instead of a second one (F1169)", async (page) => {
  await phoneSource(page, TESTING);
  // The system's selection, as a long press and its handles leave it.
  const pick = (phrase: string) => page.evaluate((phrase) => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf(phrase);
      if (i < 0) continue;
      n.parentElement!.scrollIntoView({ block: "center" });
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + phrase.length);
      const sel = getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
      return;
    }
    throw new Error(`“${phrase}” is not in the text`);
  }, phrase);
  const bar = page.getByRole("group", { name: "Highlight as" });
  const field = page.locator(".popup .field");
  // One he made here, on the phone, with a note.
  await pick("Each successful retrieval changes the memory itself");
  await bar.waitFor();
  await tap(page, bar.getByRole("button", { name: "Highlight", exact: true }));
  await field.waitFor();
  await field.fill("Morning plan: recall before reading.");
  await page.keyboard.press("Escape");
  await field.waitFor({ state: "detached" });
  await pick("successful retrieval");
  await bar.waitFor();
  await tap(page, bar.getByRole("button", { name: "Highlight", exact: true }));
  await field.waitFor();
  if ((await field.inputValue()) !== "Morning plan: recall before reading.") throw new Error(`the popup's note is “${await field.inputValue()}”: a second highlight was made inside the first`);
  await page.keyboard.press("Escape");
  // Three in the seed and the one he made: no fifth.
  await until("Collected counts one new highlight, not two", async () => /Collected 4$/.test((await page.locator(".phone-tools .collected-chip").innerText()).trim()));
}, "phone");

journey("phone: the bin on a highlight that has a note asks first, and a shake brings both back (D398)", async (page) => {
  // No toast with Undo follows a change on the iPhone, so what can't be found again asks before it goes.
  await phoneSource(page, TESTING);
  const row = page.locator("aside.mynotes button").filter({ hasText: /after one week|Worth keeping/ });
  const field = page.locator(".popup .field");
  const scroll = (top: number) => page.evaluate((t) => document.querySelector(".phone-reader .reader-scroll")?.scrollTo({ top: t }), top);
  const open = async () => {
    await until("the bars are back at the top of the text", async () => {
      if (await page.locator(".phone-reader .reader:not(.bars-hidden)").count()) return true;
      await scroll(200);
      await Bun.sleep(150);
      await scroll(0);
      await Bun.sleep(250);
      return false;
    }, 10000);
    const button = page.locator(".phone-tools .collected-chip");
    if (!await button.locator("svg").evaluate((icon) => getComputedStyle(icon).pointerEvents === "none")) {
      throw new Error("The replaceable Collected icon can take the tap instead of its button");
    }
    await tap(page, button);
    await tap(page, row.first());
    await field.waitFor();
  };
  // A note saved as the popup closes (a tap away): what Remove would take with it.
  await open();
  // A note pops the icon. Replacing its button can lose the next tap (F3105).
  const collected = await page.locator(".phone-tools .collected-chip").elementHandle();
  await field.fill("Worth keeping: asked before it goes.");
  await page.touchscreen.tap(195, 120);
  await page.locator(".popup").waitFor({ state: "detached" });
  if (!await collected.evaluate((el) => el.isConnected)) throw new Error("Collected lost its tap target as the icon popped");
  await open();
  await tap(page, page.locator(".popup").getByRole("button", { name: "Remove highlight" }));
  const sure = page.locator(".popup").getByRole("button", { name: "Remove it and its note" });
  await sure.waitFor();
  if (!(await field.count())) throw new Error("one tap on the bin removed a highlight that has a note");
  // Closed without it, it asks anew: it stood armed at the next opening (month rehearsal 5, food M36).
  await page.touchscreen.tap(195, 120);
  await page.locator(".popup").waitFor({ state: "detached" });
  await open();
  await tap(page, page.locator(".popup").getByRole("button", { name: "Remove highlight" }));
  await sure.waitFor();
  // A line typed since the note was last saved goes and comes back with it.
  await field.fill("Worth keeping: asked before it goes.\nAnd its last line.");
  await tap(page, sure);
  await page.locator(".popup").waitFor({ state: "detached" });
  if (await page.locator(".toast").filter({ hasText: "removed" }).count()) throw new Error("a removal that worked raised a toast on the iPhone");
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone" }).waitFor();
  await open();
  await until("the highlight is back with its note", async () => (await field.inputValue().catch(() => "")) === "Worth keeping: asked before it goes.\nAnd its last line.");
}, "phone");

journey("phone: over selected words the format bar's Turn into, link field and colours stay open, above the keyboard, and each applies (F1370, F1371)", async (page) => {
  // A menu of the bar took the focus from the note, the bar left with the focus, and the menu went with its bar:
  // each closed the moment it opened. The fields and colours also opened downwards, under the keys.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  const note = page.locator(".phone-reader [contenteditable=true]").first();
  const bar = page.locator(".kb-bar .sel-bar");
  const line = note.locator("li").filter({ hasText: "Effortful" });
  const pick = async () => {
    await tap(page, line);
    // F1401: Shift+Home can leave a collapsed caret. Set the same native selection a long press leaves.
    await until("the tap put the caret in the line", () => line.evaluate((li) => document.activeElement?.closest("[contenteditable=true]") != null && li.contains(getSelection()?.anchorNode ?? null)));
    await page.evaluate(() => document.documentElement.style.setProperty("--keyboard", "300px"));
    await editorAwake(page);
    await line.evaluate((li) => {
      const walk = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const start = n.textContent?.indexOf("Effortful") ?? -1;
        if (start < 0) continue;
        getSelection()!.setBaseAndExtent(n, start, n, start + "Effortful".length);
        return;
      }
      throw new Error("the word Effortful is missing from the list line");
    });
    await until("the format bar has selected words in the list line", () => page.evaluate(() => getSelection()?.toString() === "Effortful"));
    await bar.waitFor();
  };
  const overBar = (sel: string) =>
    page.evaluate((sel) => {
      const [m, b] = [document.querySelector(sel)!.getBoundingClientRect(), document.querySelector(".kb-bar")!.getBoundingClientRect()];
      return m.height > 0 && m.bottom <= b.top + 1 && m.left >= 0 && m.right <= innerWidth;
    }, sel);
  try {
    await pick();
    await fits44(page, '.kb-bar .sel-bar button[aria-label="Bold"]', "the format bar's Bold");
    // Colour: its swatches open over the bar and stay; one paints the words.
    await tap(page, bar.getByRole("button", { name: "Colour" }));
    const yellow = page.getByRole("button", { name: "Highlight: Yellow" });
    await yellow.waitFor();
    await Bun.sleep(500); // it closed within a tenth of a second
    await until("the colours are still open, above the bar", () => overBar(".sel-colors"));
    await fits44(page, '.sel-colors [aria-label="Highlight: Yellow"]', "a colour");
    await tap(page, yellow);
    await until("the words are marked yellow", async () => (await line.locator('mark[data-color="yellow"]').count()) === 1);
    // A web link: its field stays, above the bar, and Return links the words.
    await pick();
    await tap(page, bar.getByRole("button", { name: "Link", exact: true }));
    const field = page.getByPlaceholder("Paste a link");
    await field.waitFor();
    await Bun.sleep(500);
    await until("the link field is still open, above the bar", () => overBar(".sel-pop"));
    await field.fill("https://example.com/retrieval");
    await page.keyboard.press("Enter");
    await until("the words are a link", async () => (await line.locator('a[href="https://example.com/retrieval"]').count()) === 1);
    // Turn into: its sheet stays and a row changes the block.
    await pick();
    await tap(page, bar.getByRole("button", { name: "Turn into" }));
    const sheet = page.locator(".action-sheet");
    await sheet.waitFor();
    await Bun.sleep(500);
    await tap(page, sheet.getByRole("button", { name: "To-do list", exact: true }));
    await until("the line is a to-do", async () => (await note.locator('li[data-item-type="task"]').filter({ hasText: "Effortful" }).count()) === 1);
    // At the largest text (F1376): the link field stays inside the screen, and a row of the link
    // list is as tall as its words.
    await page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
    await pick();
    await tap(page, bar.getByRole("button", { name: "Link", exact: true }));
    await field.waitFor();
    await until("the link field is inside the screen at the largest text", () => overBar(".sel-pop"));
    await page.keyboard.press("Escape");
    await pick();
    await tap(page, bar.getByRole("button", { name: "Link to a source or skill note" }));
    await page.locator(".sel-pop [cmdk-item]").first().waitFor();
    await Bun.sleep(400); // its opening scale is done
    const cut = await page.locator(".sel-pop [cmdk-item]").evaluateAll((rows) => rows.filter((r) => { const [b, l] = [r.getBoundingClientRect(), r.querySelector(".label")!.getBoundingClientRect()]; return b.height < 44 || l.top < b.top - 0.5 || l.bottom > b.bottom + 0.5; }).map((r) => { const [b, l] = [r.getBoundingClientRect(), r.querySelector(".label")!.getBoundingClientRect()]; return `${r.textContent} (row ${b.top.toFixed(1)} to ${b.bottom.toFixed(1)}, words ${l.top.toFixed(1)} to ${l.bottom.toFixed(1)})`; }));
    if (cut.length) throw new Error(`at the largest text these link rows are shorter than their words: ${cut.join(", ")}`);
    await page.keyboard.press("Escape");
  } finally {
    await page.evaluate(() => (document.documentElement.style.removeProperty("--keyboard"), document.documentElement.style.removeProperty("--type")));
  }
}, "phone");

journey("phone: a quote added on Mac opens the exact highlight from its source note", async (page) => {
  // F1478. A source can have several marks, and this link points back into the open source.
  const { addHighlight, createItem, openLibrary, setNotes } = await import("../../../../packages/core/src/index");
  const title = "Reading the tide tables";
  const exact = "Check the depth at the harbour mouth.";
  const question = "How deep is it at low tide?";
  await phoneWith(page, async () => {
    const lib = openLibrary(PHONE_LIB);
    const first = "Watch the tide change.";
    const source = await createItem(lib, { type: "article", title, body: first + "\n\n" + exact });
    addHighlight(source, { intent: "keep", exact: first, note: "At the pier" });
    const mark = addHighlight(source, { intent: "question", exact, note: question });
    await setNotes(lib, source.meta.id, `[${title} ↗](ore:item/${source.meta.id}#highlight-${mark.id})\n\n“${exact}”`);
    return source.dir;
  }, async () => {
    await phoneSource(page, title);
    await tap(page, page.locator(".phone-tools").getByRole("button", { name: "Note", exact: true }));
    const pageId = await page.evaluate(() => performance.timeOrigin);
    await tap(page, page.locator(".phone-reader [contenteditable] a").filter({ hasText: title }));
    await page.locator(".reader.noting").waitFor({ state: "detached" });
    await page.locator(".reader-scroll[data-whole]").waitFor();
    if (await page.evaluate(() => performance.timeOrigin) !== pageId) throw new Error("the note link reloaded the app");
    const popup = page.getByRole("dialog", { name: "Highlight", exact: true });
    await popup.waitFor();
    if (await popup.getByRole("textbox", { name: "Question" }).inputValue() !== question) throw new Error("the quote opened a different mark");
    // A touch also sends mouseover. On iOS the half-second Mac preview opened over the mark after the jump.
    await Bun.sleep(600);
    if (await page.locator(".peek").isVisible()) throw new Error("the note link's hover preview covered the passage");
    // F1553. After the source slides back, both edges must be on screen.
    const { x, width } = (await popup.boundingBox())!;
    const screen = page.viewportSize()!.width;
    if (x < 0 || x + width > screen) throw new Error(`the linked highlight runs from ${x} to ${x + width} on a ${screen} pt screen`);
  });
}, "phone");

journey("phone: a question deleted from its own page goes back to the list, never to another question", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  const sheet = await skillSheet(page, "Questions");
  await tap(page, sheet.getByRole("button", { name: "Ask a question" }));
  await sheet.getByLabel("New question").fill("Delete me?");
  await page.keyboard.press("Enter");
  const row = sheet.locator(".desk-row").filter({ hasText: "Delete me?" });
  await tap(page, row);
  await sheet.locator(".desk-one h1", { hasText: "Delete me?" }).waitFor();
  await tap(page, sheet.getByRole("button", { name: "Question actions" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Delete question" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Delete this question" }));
  await sheet.locator(".desk-row").first().waitFor();
  if (await sheet.locator(".desk-one").count()) throw new Error("another question opened in its place");
  if (await row.count()) throw new Error("it is still in the list");
}, "phone");
