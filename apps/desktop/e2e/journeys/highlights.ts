import { join } from "node:path";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { type Page } from "playwright";
import { addHighlight, createItem, openLibrary, setNotes } from "../../../../packages/core/src/index";
import { AGENTS, answered, askFieldIsPlain, awayAndBack, FIXTURES, highlightMenu, hold, isHeld, journey, LIB, loaded, longPassages, openSource, ore, pointAt, release, select, settled, TESTING, until } from "../harness";

journey("highlight: it shows, survives a reload, and ⌘Z takes it back", async (page) => {
  await openSource(page, TESTING);
  const keeps = page.locator(".collected-chip.keep");
  const before = Number(await keeps.innerText());
  await select(page, "Each successful retrieval changes the memory itself");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await until("the Keep count goes up", async () => Number(await keeps.innerText()) === before + 1);
  await page.keyboard.press("Enter"); // keeps it (Esc would drop a fresh one)
  await page.keyboard.press("Meta+z");
  await until("⌘Z removes it", async () => Number(await keeps.innerText()) === before);
  // The count shows at once; reload only once the redo's write has reached the library (slow on CI).
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && /"annotate".*"--status","open"/.test(r.request().postData() ?? ""));
  await page.keyboard.press("Meta+Shift+z");
  await until("⇧⌘Z puts it back", async () => Number(await keeps.innerText()) === before + 1);
  await saved;
  await page.reload();
  await openSource(page, TESTING);
  await until("it is still there after a relaunch", async () => Number(await keeps.innerText()) === before + 1);
});

journey("quote in source note: a pending edit survives the quote, undo and redo, and the link opens that exact highlight", async (page) => {
  await openSource(page, TESTING);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const words = "after one week the tested group remembered roughly 50% more";
  const { annotations } = (await ore("show", id, "--annotations")) as { annotations: { id: string; exact: string }[] };
  const mark = annotations.find((a) => a.exact === words)!;
  const saved = async () => ((await ore("notes", id)) as { text: string }).text;
  const was = await saved();
  const draft = "This is still saving.";
  const note = page.locator(".mynotes-text .ProseMirror");
  const link = note.getByText("What the testing effect is ↗", { exact: true });
  const href = `ore:item/${id}#highlight-${mark.id}`;
  await note.waitFor();
  await hold(page, "notes");
  try {
    await note.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(draft);
    await highlightMenu(page, "tested group remembered", "Quote in source note");
    await link.waitFor();
    await until("the save is pending", () => isHeld(page, "notes"));
    if (!(await note.evaluate((el) => el === document.activeElement))) throw new Error("the quote left the cursor outside the note");
    const quoted = await note.innerText();
    if (!quoted.includes(draft) || !quoted.includes(`“${words}”`)) throw new Error(`lost my words or the passage: ${quoted}`);
    // Milkdown uses the platform modifier, including Ctrl on Linux (F1489).
    await page.keyboard.press("ControlOrMeta+z");
    await link.waitFor({ state: "hidden" });
    if (!(await note.innerText()).includes(draft) || (await note.innerText()).includes(words)) throw new Error("undo did not take back just the quote");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await link.waitFor();
    await release(page, "notes");
    await until("the draft and linked passage both reached the file", async () => {
      const text = await saved();
      return text.includes(href) && text.includes(draft) && text.includes(words) && text.includes("## Big idea");
    });
    await page.reload();
    await openSource(page, TESTING);
    const active = () => page.evaluate((s) => [...(CSS.highlights.get("hl-active") ?? [])].some((r) => r.toString() === s), words);
    const documentStart = await page.evaluate(() => performance.timeOrigin);
    // Click alone (no mouseup) opens the mark. Mouseup alone must not also open it.
    await link.evaluate((a: HTMLElement) => a.click());
    await until("a click without a pointer opens the original highlight", active);
    await page.keyboard.press("Escape");
    await until("the popup closes", async () => !(await active()));
    await link.evaluate((a) => a.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); }, { once: true }));
    await link.click();
    if (await active()) throw new Error("the link opened on mouseup even though its click was cancelled");
    await link.click();
    await until("a pointer click opens the original highlight", active);
    if ((await page.evaluate(() => performance.timeOrigin)) !== documentStart) throw new Error("following a quote reloaded the app");
    await page.keyboard.press("Escape");
    await page.locator(".mark-icon.card").first().click();
    await page.keyboard.press("Meta+k");
    await page.locator("[cmdk-input]").fill("Quote in source note");
    await page.locator("[cmdk-item][data-selected=true]", { hasText: /^Quote in source note/ }).waitFor();
    await page.keyboard.press("Enter");
    await until("⌘K quotes the open highlight", async () => (await link.count()) === 2);
    await page.keyboard.press("ControlOrMeta+z");
    await until("undo takes back the quote made from the keyboard", async () => (await link.count()) === 1);
    await page.getByRole("tab", { name: "Collected" }).click();
    await page.locator(".cp-line", { hasText: words }).getByRole("button", { name: "Highlight actions" }).click();
    await page.getByRole("menuitem", { name: "Quote in source note" }).click();
    await until("the note opens again with the new quote", async () => (await link.count()) === 2);
    await page.keyboard.press("ControlOrMeta+z");
    await until("the second quote undoes separately", async () => (await link.count()) === 1);
    await page.getByRole("tab", { name: "Collected" }).click();
    await page.locator(".qp-line", { hasText: "Does this hold for kids?" }).getByRole("button", { name: "Question actions" }).click();
    await page.getByRole("menuitem", { name: "Quote in source note" }).click();
    await note.getByText("Using it well ↗", { exact: true }).waitFor();
    if (!(await note.innerText()).includes("“this is called the hypercorrection effect”")) throw new Error("the question quoted his words instead of its passage");
  } finally {
    await release(page, "notes");
    if (await page.locator("[cmdk-input]").count()) {
      await page.locator("[cmdk-input]").fill("");
      await page.keyboard.press("Escape");
    }
    if (await page.getByRole("menu").count()) await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^All sources/ }).click();
    await settled(page);
    await ore("notes", id, `--set=${was}`);
  }
});

journey("quote in source note: code keeps its operators and type arguments after the note reopens", async (page) => {
  const title = "Code in two forms";
  const source = await createItem(openLibrary(LIB), { type: "article", title, body: "## Overview\n\nExpressions\n-----------\n\nMultiply with `x*y`.\n\n```\nList<String> names\n```\n\nThe type is `<String>`." });
  const words = ["x*y", "List<String>"];
  const marks = words.map((exact) => addHighlight(source, { intent: "keep", exact }));
  addHighlight(source, { intent: "question", exact: "<String>", start: source.body.lastIndexOf("<String>"), note: "What type is it?" });
  await ore("notes", source.meta.id, `--set=[Practice](ore:skill/practice#highlight-${marks[0]!.id})`);
  await page.reload();
  await openSource(page, title);
  const note = page.locator(".mynotes-text .ProseMirror");
  for (const mark of marks) {
    await highlightMenu(page, mark.exact, "Quote in source note");
    await until("the linked quote reaches the file", async () => ((await ore("notes", source.meta.id)) as { text: string }).text.includes("#highlight-" + mark.id));
  }
  await page.reload();
  await openSource(page, title);
  const saved = await note.innerText();
  const skill = note.getByText("Practice", { exact: true });
  if ((await skill.evaluate((a) => getComputedStyle(a).borderBottomStyle)) !== "dashed") throw new Error("a skill ID containing #highlight- took the style of a quote");
  if (words.some((word) => !saved.includes(`“${word}”`))) throw new Error(`code changed in the saved quotes: ${saved}`);
  const names = await note.getByText("Expressions ↗", { exact: true }).count();
  await page.getByRole("tab", { name: "Collected" }).click();
  const question = page.locator(".qp-row", { hasText: "What type is it?" });
  await question.waitFor();
  const sections = await page.locator(".cp-section h3").allTextContents();
  if (names !== 2 || sections.join() !== "Expressions") throw new Error(`underlined heading on ${names} links, listed under ${sections}`);
  const listed = await page.locator(".cp-line .cp-text").allTextContents();
  const excerpt = await question.locator(".cp-quote").allTextContents();
  if (listed.join("|") !== words.join("|") || excerpt[0] !== "“<String>”") throw new Error(`code changed in Collected: ${listed}, under the question: ${excerpt}`);
  await page.getByRole("button", { name: "Filter collected" }).click();
  await page.getByRole("textbox", { name: "Filter collected" }).fill("x*y");
  await page.locator(".cp-line .cp-text", { hasText: "x*y" }).waitFor();
});

journey("quote in another note: early and late passages in a book land on the open highlight as it finishes drawing", async (page) => {
  const lib = openLibrary(LIB);
  const words = ["The summer ferry leaves at dawn.", "The last boat crosses before dusk."];
  const filler = "Ferries link harbours on opposite shores of the lake. ".repeat(8);
  const body = [words[0], ...Array.from({ length: 600 }, (_, i) => `Passage ${i + 1}. ${filler}`), words[1], ...Array(12).fill(filler)].join("\n\n");
  const book = await createItem(lib, { type: "article", title: "A guide to the lake", body });
  const other = await createItem(lib, { type: "article", title: "Taking the ferry", body: "Two possible crossings." });
  const links = words.map((exact) => {
    const mark = addHighlight(book, { intent: "keep", exact });
    return `[${exact}](ore:item/${book.meta.id}#highlight-${mark.id})`;
  });
  await setNotes(lib, other.meta.id, links.join("\n\n"));
  await page.reload();
  const holdDraw = (hold: boolean) => page.evaluate((hold) => { (window as unknown as { __ORE_HOLD_DRAW: boolean }).__ORE_HOLD_DRAW = hold; }, hold);
  for (const exact of words) {
    await openSource(page, other.meta.title);
    await holdDraw(true);
    try {
      await page.locator(".mynotes-text .ProseMirror").getByText(exact).click();
      const target = page.locator(".doc p", { hasText: exact });
      await target.waitFor({ timeout: 5000 });
      await until("the requested passage is painted ahead of the rest of the book", () => page.evaluate((s) =>
        [...CSS.highlights.values()].some((h) => [...h].some((r) => r.toString() === s)), exact));
      if (!(await page.locator(".doc > .slab:not([data-full])").count())) throw new Error("the book had finished drawing before the jump");
    } finally {
      await holdDraw(false);
    }
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await page.locator(".popup").waitFor({ timeout: 4000 });
    await until("the linked highlight is open and visible", () => page.evaluate((s) => [...(CSS.highlights.get("hl-active") ?? [])].some((r) => {
      const box = (r as Range).getBoundingClientRect(), pane = document.querySelector(".reader-scroll")!.getBoundingClientRect();
      return r.toString() === s && box.height > 0 && box.top >= pane.top && box.bottom <= pane.bottom;
    }), exact));
    await page.keyboard.press("Escape");
  }
});

journey("highlight popup: it follows the marked line in a clear margin and returns to the text if the margin is occupied", async (page) => {
  await openSource(page, TESTING);
  await page.locator(".mynotes-text .ProseMirror").waitFor();
  const gem = page.locator(".mark-icon.card").first();
  await gem.click();
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  const inMargin = async () => {
    const p = (await popup.boundingBox())!, line = (await gem.boundingBox())!, text = (await page.locator(".doc").boundingBox())!;
    const y = line.y + line.height / 2;
    return p.x > text.x + text.width && p.x + p.width <= page.viewportSize()!.width && p.y <= y && p.y + p.height >= y;
  };
  if (!(await inMargin())) throw new Error("the highlight editor covers the next sentence instead of using the clear margin");
  const first = (await popup.boundingBox())!.y;
  await page.locator(".reader-scroll").evaluate((el) => el.scrollTop += 60);
  await until("the editor follows the passage when it scrolls", async () => (await inMargin()) && (await popup.boundingBox())!.y < first - 50);
  const note = popup.getByLabel("Note");
  await note.fill("An idea worth checking");
  if (!(await inMargin())) throw new Error("typing moved the editor over the text");
  await note.fill("");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Collected" }).click();
  await gem.click();
  await popup.waitFor();
  const panel = (await page.locator(".mynotes").boundingBox())!;
  const p = (await popup.boundingBox())!;
  if (p.x + p.width > panel.x) throw new Error("the editor covers the Collected list");
  await page.keyboard.press("Escape");
});

journey("highlight popup: a click in the margin beside the text closes it and the highlight stays", async (page) => {
  await openSource(page, TESTING);
  const keeps = page.locator(".collected-chip.keep");
  const before = Number(await keeps.innerText());
  await select(page, "The advantage only appears after a delay"); // a passage no other journey highlights
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  await until("the highlight is made", async () => Number(await keeps.innerText()) === before + 1);
  // Beside the column, level with the text: in the reader's scroll area but off the page.
  const box = (await page.locator(".reader-scroll").boundingBox())!;
  const col = (await page.locator(".page").boundingBox())!;
  if (col.x - box.x < 20) throw new Error("no margin beside the page to click in");
  await page.mouse.click(box.x + (col.x - box.x) / 2, col.y + 80);
  await popup.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if (Number(await keeps.innerText()) !== before + 1) throw new Error("the click away dropped the highlight");
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it back", async () => Number(await keeps.innerText()) === before);
});

journey("highlight popup open: typing writes the note, and no letter runs a shortcut (L, O, C, Q, N)", async (page) => {
  await openSource(page, TESTING);
  await select(page, "Each successful retrieval changes the memory itself");
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  await page.evaluate(() => {
    const t = (window as any).__TAURI_INTERNALS__;
    const invoke = t.invoke;
    (window as any).__calls = [];
    t.invoke = (cmd: string, args: unknown) => ((window as any).__calls.push(cmd), invoke(cmd, args));
    // Each key's way in (F2266): where it went, whether something stopped it, what the field held after it, and every
    // field that came or went. Printed only if the note comes out wrong.
    const log: string[] = ((window as any).__keys = []);
    const t0 = performance.now();
    const at = () => `${Math.round(performance.now() - t0)}`;
    const who = (el: EventTarget | null) => el instanceof HTMLElement ? `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}${el instanceof HTMLTextAreaElement ? `“${el.value}”` : ""}` : String(el);
    addEventListener("keydown", (e: KeyboardEvent) => log.push(`${at()} down ${e.key} on ${who(e.target)}`), true);
    addEventListener("keydown", (e: KeyboardEvent) => e.defaultPrevented && log.push(`${at()} ${e.key} prevented`));
    addEventListener("input", (e) => log.push(`${at()} input on ${who(e.target)}`), true);
    addEventListener("focusin", (e) => log.push(`${at()} focus ${who(e.target)}`), true);
    addEventListener("focusout", (e) => log.push(`${at()} blur ${who(e.target)}`), true);
    new MutationObserver((ms) => ms.forEach((m) => [...m.addedNodes, ...m.removedNodes].forEach((n) => (n as Element).querySelector?.("textarea") && log.push(`${at()} field ${m.addedNodes.length ? "added" : "removed"}`)))).observe(document.body, { childList: true, subtree: true });
  });
  const words = "Look: cue, quiz, notes";
  await page.keyboard.type(words);
  const note = popup.locator("textarea");
  const typed = await note.inputValue();
  if (typed !== words) {
    // Say where the other letters went (F2266): what has the keys, how many note fields there are, and each key's way in.
    const where = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return `keys on <${a?.tagName.toLowerCase()} class="${a?.className}">${a instanceof HTMLTextAreaElement ? ` holding “${a.value}”` : ""}, ${document.querySelectorAll('[role="dialog"] textarea').length} note field(s), calls ${JSON.stringify((window as any).__calls)}; ${((window as any).__keys as string[]).slice(0, 60).join(" | ")}`;
    });
    throw new Error(`the note says “${typed}” (${where})`);
  }
  if (await page.locator(".listen-bar").count()) throw new Error("L started Listen");
  const toast = (await page.locator(".toast").allInnerTexts()).join(" ");
  if (/read aloud|Reading aloud/i.test(toast)) throw new Error(`L started Listen: ${toast}`);
  const opened = ((await page.evaluate(() => (window as any).__calls)) as string[]).filter((c) => c.includes("opener"));
  if (opened.length) throw new Error(`O opened the original: ${opened}`);
  if (!(await popup.isVisible())) throw new Error("a letter closed the popup");
  // Once the note has words, a digit is text even if focus went back to the page (D133: 1–4 set the type only while it is empty).
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("2");
  const after = await note.inputValue();
  if (after !== words + "2") throw new Error(`a 2 typed after the note became “${after}”`);
});

journey("highlight note: ⇧↵ carries a list on, an empty item ends it, and a long note widens the popup", async (page) => {
  await openSource(page, TESTING);
  await select(page, "Each successful retrieval changes the memory itself");
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  const note = popup.getByLabel("Note");
  const width = (await popup.boundingBox())!.width;
  await page.keyboard.type("1. cue");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("quiz");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("- a");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("b");
  const typed = await note.inputValue();
  if (typed !== "1. cue\n2. quiz\n• a\n• b") throw new Error(`the note shows ${JSON.stringify(typed)}`);
  if (!(await popup.isVisible())) throw new Error("⇧↵ closed the popup");
  await page.keyboard.type(" and a longer thought that runs on for a while about how the cue works".repeat(2));
  await until("a note past four lines widens the popup", async () => (await popup.boundingBox())!.width > width + 40);
  const box = (await popup.boundingBox())!;
  if (box.x < 0 || box.x + box.width > page.viewportSize()!.width) throw new Error("the wide popup runs off the window");
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  // Saved as Markdown: the bullets are "- " in the file, and come back as bullets.
  await select(page, "Each successful retrieval changes the memory itself");
  await popup.waitFor();
  await until("the note comes back with its bullets", async () => (await note.inputValue()).startsWith("1. cue\n2. quiz\n• a\n• b"));
});

journey("highlight note: \"2.\" in an empty note starts a numbered list, and leaves the type as it was (D133's 2 is Key point)", async (page) => {
  await openSource(page, TESTING);
  await select(page, "Space the tests out");
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  // Both shortcuts now open their own fields. A numbered list still belongs where it started.
  for (const lead of ["3.", "4)"]) {
    const note = popup.getByLabel("Note");
    await note.focus();
    await page.keyboard.type(lead + " item");
    if ((await note.inputValue()) !== lead + " item") throw new Error(`typing ${lead} moved the list out of Note`);
    if (await popup.locator('.intents [aria-pressed="true"]').count()) throw new Error(`${lead} changed the marks`);
    await note.fill("");
  }
  await page.keyboard.type("2. second");
  const typed = await popup.getByLabel("Note").inputValue();
  if (typed !== "2. second") throw new Error(`the note says ${JSON.stringify(typed)}`);
  await page.waitForTimeout(300);
  if ((await popup.locator(".intent.card").getAttribute("aria-pressed")) === "true") throw new Error("the 2 left it a Key point");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("x");
  if ((await popup.getByLabel("Note").inputValue()) !== "2. second\n3. x") throw new Error("⇧↵ didn't count on to 3.");
});

journey("Collected: marks wrap under their own heading in reading order, with the passage under each question and a clearable type filter", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const panel = page.locator(".cp");
  const section = (title: string) => panel.locator(".cp-section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  const start = section("What the testing effect is");
  const last = section("Using it well");
  const question = last.locator(".qp-row", { hasText: "Does this hold for kids?" });
  await panel.locator(".qp-row").first().waitFor();
  if (!(await start.count()) || !(await last.count())) throw new Error("the marks lost the sections they come from");
  const rows = start.locator(".cp-row");
  const lines = await rows.allTextContents();
  if (!lines[0]?.includes("pulling information out") || !lines[1]?.includes("50% more")) throw new Error(`the passages are out of order: ${lines}`);
  if (!(await start.locator(".cp-text").first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight > 2 * parseFloat(getComputedStyle(el).lineHeight))))
    throw new Error("the excerpt is still cut short");
  if (!(await question.innerText()).includes("“this is called the hypercorrection effect”")) throw new Error("the question has no passage");
  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await until("the next key point has focus", () => rows.nth(1).evaluate((el) => document.activeElement === el));
  await page.locator(".collected-chip.card").click();
  const clear = panel.getByRole("button", { name: "Clear", exact: true });
  await clear.waitFor();
  if ((await panel.locator(".cp-row").count()) !== 1 || (await last.count()) || !(await start.innerText()).includes("50% more")) throw new Error("the Key points filter left other marks or an empty heading");
  await clear.click();
  await question.waitFor();
  if (!(await rows.first().innerText()).includes("pulling information out")) throw new Error("Clear left highlights out");
  await page.locator(".collected-chip.question").click();
  await question.waitFor();
  if (await start.count()) throw new Error("the Questions filter left other sections");
  await question.press("Enter");
  await panel.getByRole("textbox", { name: "Your answer to Does this hold for kids?" }).waitFor();
  await page.keyboard.press("Escape");
  await until("closing the answer returns to the question", () => question.evaluate((el) => document.activeElement === el));
});

journey("Collected row menu: change a highlight's type and remove it without opening it, ⌘Z takes each back", async (page) => {
  await openSource(page, TESTING);
  // Its own highlight, so it never leans on what an earlier journey left (or took back).
  const keeps = page.locator(".collected-chip.keep");
  const count = async () => ((await keeps.count()) ? Number(await keeps.innerText()) : 0);
  const before = (await count()) + 1;
  await select(page, "the text feels familiar, and familiarity is easily mistaken for knowing");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("Enter");
  await until("the Keep count goes up", async () => (await count()) === before);
  await page.getByRole("tab", { name: "Collected" }).click();
  const row = () => page.locator(".cp-line:has(.cp-symbol.keep)").filter({ hasText: "familiarity is easily mistaken" }).first();
  await row().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Type" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Question" }).dispatchEvent("click");
  await until("it is a question now", async () => (await count()) === before - 1);
  await page.keyboard.press("Meta+z");
  await until("⌘Z makes it a highlight again", async () => (await count()) === before);
  await row().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove highlight" }).click();
  await until("it is gone", async () => (await count()) === before - 1);
  // At once: the remove is the newest step on the history as soon as the row goes.
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings it back", async () => (await count()) === before);
  // Leave the library as it was for the journeys after this one.
  await page.waitForTimeout(300);
  await row().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove highlight" }).click();
  await until("it is gone again", async () => (await count()) === before - 1);
  await page.waitForTimeout(500); // the write lands before the next journey reads the library
});

journey("Collected: a new question is typed in place, with no line over it and no box (F578)", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.getByRole("button", { name: "Ask a question" }).click();
  await askFieldIsPlain(page, page.locator(".cp"));
  await page.keyboard.press("Escape");
  // In WebKit, clicking the button focuses its scroller. The field must hand the
  // keyboard back to the button itself so Tab can continue from it.
  await until("Escape returns to Ask a question", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Ask a question"));
}, "webkit");

journey("Collected: a key point he is typing survives filtering to questions and switching to the note and back", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.getByRole("button", { name: "Add a key point" }).click();
  const field = page.getByRole("textbox", { name: "Key point", exact: true });
  await until("+ puts the caret in the field", () => field.evaluate((el) => el === document.activeElement));
  await field.fill("Retrieval beats rereading for the long run");
  await page.locator(".collected-chip.question").click();
  await field.waitFor({ state: "hidden" });
  await page.locator(".cp-tools").getByRole("button", { name: "Clear" }).click();
  if ((await field.inputValue()) !== "Retrieval beats rereading for the long run") throw new Error("filtering to questions lost his words");
  await page.getByRole("tab", { name: "Source note" }).click();
  await page.getByRole("tab", { name: "Collected" }).click();
  if ((await field.inputValue()) !== "Retrieval beats rereading for the long run") throw new Error("switching to the note lost his words");
  if (await field.evaluate((el) => el === document.activeElement)) throw new Error("coming back to Collected took the caret into the kept field");
  const clear = page.locator(".cp-tools").getByRole("button", { name: "Clear" });
  const keys = page.locator(".collected-chip.card");
  await keys.click();
  await field.press("Escape");
  await until("Escape returns to Clear in the filtered list", () => clear.evaluate((el) => el === document.activeElement));
  await clear.click();
  await page.getByRole("button", { name: "Add a key point" }).click();
  const line = "Space retrieval over several days";
  await field.fill(line);
  await keys.click();
  await field.press("Enter");
  const added = page.locator(".cp-row", { hasText: line });
  await added.waitFor();
  await until("saving returns to Clear in the filtered list", () => clear.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Meta+z");
  await added.waitFor({ state: "detached" });
});

journey("Collected: questions that fail to load say why, and Try again shows them", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { questions: "The library is busy." }));
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "The library is busy." });
  await alert.waitFor();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  await alert.getByRole("button", { name: "Try again" }).click();
  await page.locator(".qp-row").first().waitFor();
  if (await alert.count()) throw new Error("the error stayed after the list loaded");
});

journey("search while reading (D219): ⌘F names what it finds in; Collected has its own filter, which hides groups with no match", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.keyboard.press("Meta+f");
  const find = page.locator(".find-bar input");
  await until("with Collected open, ⌘F finds in the source alone", async () => (await find.getAttribute("placeholder")) === "Find in source");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Source note" }).click();
  await page.keyboard.press("Meta+f");
  await until("with the note open, it says so", async () => (await find.getAttribute("placeholder")) === "Find in source and note");
  await find.fill("just a measurement");
  const count = page.locator(".find-count");
  await until("words only in the note are found", async () => (await count.innerText()) === "1/1");
  await page.getByRole("tab", { name: "Collected" }).click();
  await until("switching to Collected, the bar counts again without the note", async () => /not found/i.test(await count.innerText()));
  if ((await find.getAttribute("placeholder")) !== "Find in source") throw new Error("the field still names the note");
  await find.fill("");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Filter collected" }).click();
  const field = page.getByRole("textbox", { name: "Filter collected" });
  await until("the glass opens a field with the caret", () => field.evaluate((el) => el === document.activeElement));
  await field.fill("tested group");
  await page.locator(".cp-row", { hasText: "the tested group remembered" }).waitFor();
  if (await page.locator(".cp-section h3", { hasText: "Using it well" }).count() || await page.locator(".cp-symbol.keep").count())
    throw new Error("an empty section or a highlight with no match still shows");
  await field.press("ArrowDown");
  await until("↓ moves into the rows", () => page.evaluate(() => !!document.activeElement?.closest(".cp-row")));
  await field.fill("zzqxv");
  await page.getByText("Nothing collected here matches “zzqxv”.").waitFor();
  await field.press("Escape");
  await until("Esc clears it", async () => (await field.inputValue()) === "");
  await page.locator(".cp-symbol.keep").first().waitFor();
  await page.locator(".cp-section h3", { hasText: "Using it well" }).waitFor();
  await field.press("Escape");
  await until("a second Esc closes the row, focus back on the glass", async () => (await field.count()) === 0 && (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Filter collected");
});

journey("Collected: the row names the matching note or passage and Enter opens its own highlight", async (page) => {
  const title = "Testing delayed recall";
  const keep = "Spacing reviews strengthens memory";
  const note = "Space the lighthouse examples across reviews";
  const point = "The tested group remembered roughly half";
  const idea = "The tester repeated this after a delay";
  const source = await createItem(openLibrary(LIB), { type: "article", title, body: `## Recall\n\n${keep}.\n\n${point}.` });
  addHighlight(source, { intent: "keep", exact: keep, note });
  addHighlight(source, { intent: "card", exact: point, note: idea });
  await page.reload();
  await openSource(page, title);
  await page.getByRole("tab", { name: "Collected" }).click();
  const rows = page.locator(".cp-row");
  const defaults = () => until("passage first for a highlight, note first for a Key point", async () => (await rows.allTextContents()).join("|") === [keep, idea].join("|"));
  await defaults();
  await page.getByRole("button", { name: "Filter collected" }).click();
  const field = page.getByRole("textbox", { name: "Filter collected" });
  const popup = page.getByRole("dialog", { name: "Highlight" });
  for (const [query, text, saved] of [["lighthouse", note, note], ["roughly", point, idea], ["space", note, note], ["tested", point, idea]] as const) {
    await field.fill(query);
    await until(`only the match for ${query} remains`, async () => (await rows.count()) === 1);
    if ((await rows.innerText()) !== text || !(await rows.ariaSnapshot()).includes(text)) throw new Error(`“${query}” found a row named ${await rows.ariaSnapshot()}`);
    await field.press("ArrowDown");
    await until("the matching row takes focus", () => rows.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Enter");
    if ((await popup.getByRole("textbox", { name: "Note", exact: true }).inputValue()) !== saved) throw new Error("the match opened another highlight");
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "detached" });
  }
  await field.fill("reviews");
  await until("a match in both keeps the usual passage", async () => (await rows.allTextContents()).join() === keep);
  await field.fill("lighthouse memory");
  await until("when neither alone matches the whole query, both parts are visible in one row", async () =>
    (await rows.count()) === 1 && (await rows.innerText()).includes(note) && (await rows.locator(".cp-quote").allTextContents()).join() === `“${keep}”`);
  await field.press("Escape");
  await defaults();
});

journey("highlight: a selection snaps to whole words and the full stop, ⌥ keeps it exact", async (page) => {
  await openSource(page, TESTING);
  const active = () => page.evaluate(() => [...(CSS.highlights.get("hl-active") ?? [])].map((r) => r.toString()).join("|"));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await select(page, "ach successful retrieval changes the memory its");
  await popup.waitFor();
  await until("it snaps out to whole words", async () => (await active()) === "Each successful retrieval changes the memory itself.");
  await page.keyboard.press("Backspace"); // takes the fresh one away (Esc keeps it, D393)
  await popup.waitFor({ state: "hidden" });
  // At once, before the reader has finished with the first drag: on a busy Mac its clearing of that selection came
  // after this press and took the new one with it (the Highlight popup never came, 16 runs in 20).
  await page.keyboard.down("Alt");
  await select(page, "trengthens the route bac");
  await page.keyboard.up("Alt");
  await popup.waitFor();
  await until("⌥ keeps exactly what he selected", async () => (await active()) === "trengthens the route bac");
  await page.keyboard.press("Escape");
});

journey("highlight: a double click keeps its sentence in one step, ⌥ double click just the word (D224)", async (page) => {
  await openSource(page, TESTING);
  const active = () => page.evaluate(() => [...(CSS.highlights.get("hl-active") ?? [])].map((r) => r.toString()).join("|"));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await page.waitForTimeout(300);
  const writes: string[] = [];
  page.on("request", (r) => void (/"(?:highlight|annotate)"/.test(r.postData() ?? "") && writes.push(r.postData()!)));
  const word = await pointAt(page, "strengthens");
  await page.mouse.dblclick(word.x, word.y);
  await popup.waitFor();
  await until("the sentence is the highlight", async () => (await active()) === "It strengthens the route back to the information and adds new cues, so the next retrieval is easier.");
  if (writes.length !== 1) throw new Error(`a double click wrote ${writes.length} times`);
  await page.keyboard.press("Backspace"); // takes the fresh one away (Esc keeps it, D393)
  await popup.waitFor({ state: "hidden" });
  const other = await pointAt(page, "Effortful");
  await page.keyboard.down("Alt");
  await page.mouse.dblclick(other.x, other.y);
  await page.keyboard.up("Alt");
  await popup.waitFor();
  await until("⌥ keeps just the word", async () => (await active()) === "Effortful");
  await page.keyboard.press("Escape");
});

journey("highlight: a triple click keeps the paragraph as one step, so one ⌘Z takes it all back", async (page) => {
  await openSource(page, TESTING);
  const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await page.waitForTimeout(300);
  const at = (await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf("Rereading, by contrast");
      if (i < 0) continue;
      n.parentElement!.scrollIntoView({ block: "center" });
      const r = document.createRange();
      r.setStart(n, i + 2);
      r.setEnd(n, i + 3);
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2 };
    }
  }))!;
  const writes: string[] = [];
  page.on("request", (r) => void (/"(?:highlight|annotate)"/.test(r.postData() ?? "") && writes.push(r.postData()!)));
  await page.mouse.click(at.x, at.y, { clickCount: 3 });
  await popup.waitFor();
  await until("the paragraph is highlighted", async () => (await kept()).some((t) => t.startsWith("Rereading, by contrast") && t.includes("weaker results.")));
  // Not the double click's word first, then grown to the paragraph: two steps for one act.
  if (writes.length !== 1) throw new Error(`a triple click wrote ${writes.length} times: ${writes.join(" | ")}`);
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("one ⌘Z leaves nothing of it highlighted", async () => !(await kept()).some((t) => t.includes("Rereading")));
  await page.waitForTimeout(800); // the undo's writes are back
  const left = await kept();
  if (left.some((t) => t.includes("Rereading"))) throw new Error(`one ⌘Z left ${JSON.stringify(left)}`);
});

journey("highlight note: a long note's hover preview stays inside the window", async (page) => {
  await openSource(page, AGENTS);
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await page.waitForTimeout(300);
  await select(page, "Evaluator-optimiser loops");
  await popup.waitFor();
  await popup.getByLabel("Note").fill("A long thought about this loop, written out at length. ".repeat(55));
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await page.waitForTimeout(400);
  // Hover near the right edge and low in the window, where an unclamped preview runs off both.
  const at = (await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf("Evaluator-optimiser loops");
      if (i < 0) continue;
      const scroll = document.querySelector(".reader-scroll")!;
      const r0 = document.createRange();
      r0.setStart(n, i);
      r0.setEnd(n, i + 1);
      scroll.scrollTop += r0.getBoundingClientRect().top - (innerHeight - 120);
      const r = document.createRange();
      r.setStart(n, i + 10);
      r.setEnd(n, i + 11);
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2 };
    }
  }))!;
  await page.mouse.move(at.x - 5, at.y);
  await page.mouse.move(at.x, at.y);
  const tip = page.locator(".tip");
  await tip.waitFor();
  const box = (await tip.boundingBox())!;
  const view = page.viewportSize()!;
  if (box.y < 0 || box.y + box.height > view.height || box.x + box.width > view.width) throw new Error(`the preview runs off the window: ${JSON.stringify(box)}`);
});

journey("highlight: one the core can't place says what to do, not “text not found in item <id>”", async (page) => {
  await openSource(page, TESTING);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { highlight: 'ore: text not found in item 01M6Y59CWZB27HBM869RVJPBGR: "Tom & Jerry"' }));
  await page.waitForTimeout(300);
  await select(page, "Space the tests out, mix topics together"); // a passage no other journey highlights
  await until("an error toast", async () => (await page.locator(".toast").allInnerTexts()).some((t) => t.includes("Couldn’t highlight")));
  const toast = (await page.locator(".toast").allInnerTexts()).join(" ");
  if (/01M6Y|text not found/.test(toast)) throw new Error(`the toast shows the core's words: ${toast}`);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
});

journey("highlight: a drag that starts right after a double click keeps both, the double click's sentence without a popup", async (page) => {
  await openSource(page, TESTING);
  const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
  const active = () => page.evaluate(() => [...(CSS.highlights.get("hl-active") ?? [])].map((r) => r.toString()).join("|"));
  await page.waitForTimeout(300);
  const word = await pointAt(page, "laboratory");
  await page.mouse.dblclick(word.x, word.y);
  await select(page, "Free recall, short-answer questions"); // within the double-click time
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await until("the drag's passage is highlighted, its popup open", async () => (await active()).startsWith("Free recall, short-answer questions"));
  await until("the double click's sentence is kept too", async () => (await kept()).some((t) => t.startsWith("Decades of laboratory") && t.endsWith("no feedback is given.")));
  // The drag's highlight goes again: the vein journey below highlights these words as new.
  await highlightMenu(page, "Free recall, short-answer questions", "Remove highlight");
  await until("the drag's highlight is gone", async () => !(await kept()).some((t) => t.startsWith("Free recall, short-answer questions")));
});

journey("highlight: a triple click whose selection runs past the text keeps the double click's sentence", async (page) => {
  await openSource(page, TESTING);
  const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
  await page.waitForTimeout(300);
  const word = await pointAt(page, "Decades");
  await page.mouse.dblclick(word.x, word.y);
  // WebKit's triple click on the last paragraph selects past the end of the text: the reader can't
  // highlight that, so the sentence he double-clicked stays his.
  await page.evaluate(({ x, y }) => {
    const p = document.elementFromPoint(x, y)!.closest("p")!;
    const r = document.createRange();
    r.setStart(p, 0);
    r.setEnd(document.body, document.body.childNodes.length);
    const sel = getSelection()!;
    sel.removeAllRanges();
    for (const type of ["mousedown", "mouseup"]) {
      if (type === "mouseup") sel.addRange(r);
      p.dispatchEvent(new MouseEvent(type, { bubbles: true, detail: 3, button: 0, clientX: x, clientY: y }));
    }
  }, word);
  await until("the sentence is highlighted", async () => (await kept()).some((t) => t.startsWith("Decades of laboratory") && t.endsWith("no feedback is given.")));
});

journey("highlight: Esc on one he just made closes its popup and keeps it, and an edge move that fails to save puts the edge back", async (page) => {
  await openSource(page, AGENTS);
  const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  const fail = (on: boolean) => page.evaluate((on) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = on ? { annotate: "The library is busy." } : {}), on);
  await page.waitForTimeout(300);
  await select(page, "Agents are systems where the model"); // a passage no other journey highlights
  await popup.waitFor();
  await until("the highlight is saved", async () => (await kept()).includes("Agents are systems where the model"));
  const knob = (await page.locator(".grab-edge.end").boundingBox())!;
  const to = await pointAt(page, "tool usage");
  await fail(true);
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await until("the move fails and says so", async () => (await page.locator(".toast").allInnerTexts()).some((t) => t.includes("The library is busy.")));
  await fail(false);
  await until("the edge is back where it was", async () => (await kept()).includes("Agents are systems where the model"));
  // Esc closes the popup and keeps the highlight, as Enter does (D393): it used to take it away with no word.
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await page.waitForTimeout(400);
  if (!(await kept()).includes("Agents are systems where the model")) throw new Error("Esc took the highlight he had just made");
});

journey("highlight: an edge he dragged is his, so Esc keeps the highlight and ⌘Z moves the edge back", async (page) => {
  await openSource(page, AGENTS);
  const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await page.waitForTimeout(300);
  await select(page, "That might mean not building"); // a passage no other journey highlights
  await popup.waitFor();
  await until("the highlight is saved", async () => (await kept()).includes("That might mean not building"));
  const knob = (await page.locator(".grab-edge.end").boundingBox())!;
  const to = (await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf("is often enough.");
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i + "is often enough.".length - 1);
      r.setEnd(n, i + "is often enough.".length);
      const b = r.getBoundingClientRect();
      return { x: b.right - 1, y: b.top + b.height / 2 };
    }
  }))!;
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  const long = "That might mean not building an agent at all: a single call with retrieval and good examples is often enough.";
  await until("the edge moved", async () => (await kept()).includes(long));
  await page.waitForTimeout(300); // the move is saved
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  if (!(await kept()).includes(long)) throw new Error(`Esc dropped the resized highlight: ${JSON.stringify(await kept())}`);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts the edge back", async () => (await kept()).includes("That might mean not building"));
});

/** Drags from a passage low on the screen to its bottom edge and holds there (Books, Kindle): after a moment the
 *  page turns and the highlight runs on into the next screen. */
async function selectPastTheEdge(page: Page, knob = false) {
  const dir = mkdtempSync(join(tmpdir(), "ore-edge-"));
  const file = join(dir, "edge.md");
  writeFileSync(file, longPassages("A passage across the page"));
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "A passage across the page");
    await page.locator(".doc p", { hasText: "Passage 40 " }).waitFor();
    await page.waitForTimeout(300);
    const pane = page.locator(".reader-scroll");
    const top = () => pane.evaluate((e) => e.scrollTop);
    const at = await page.evaluate(() => {
      const b = document.querySelector<HTMLElement>(".reader-scroll")!.getBoundingClientRect();
      const ps = [...document.querySelectorAll<HTMLElement>(".doc p")];
      const p = ps.find((p) => p.getBoundingClientRect().top > b.top + b.height / 2 && p.getBoundingClientRect().bottom < b.bottom - 80)!;
      const last = ps.findLast((p) => p.getBoundingClientRect().top < b.bottom)!;
      const r = p.getBoundingClientRect();
      const n = (e: HTMLElement) => Number(e.textContent!.match(/Passage (\d+)/)![1]);
      return { x: r.left + 1, y: r.top + 6, x2: r.left + r.width / 2, bottom: b.bottom, from: n(p), last: n(last) };
    });
    const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
    if (knob) {
      // A highlight's end knob (D117) dragged there carries it on the same way.
      await select(page, `Passage ${at.from} goes on`); // scrolls it to the middle
      await until("the highlight is saved", async () => (await kept()).includes(`Passage ${at.from} goes on`));
      at.last = await page.evaluate(() => {
        const b = document.querySelector<HTMLElement>(".reader-scroll")!.getBoundingClientRect();
        const last = [...document.querySelectorAll<HTMLElement>(".doc p")].findLast((p) => p.getBoundingClientRect().top < b.bottom)!;
        return Number(last.textContent!.match(/Passage (\d+)/)![1]);
      });
      const k = (await page.locator(".grab-edge.end").boundingBox())!;
      await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
    } else await page.mouse.move(at.x, at.y);
    const was = await top();
    await page.mouse.down();
    // Above the last 20px, where the browser scrolls a drag by itself at once.
    await page.mouse.move(at.x2, at.bottom - 28, { steps: 8 });
    await page.waitForTimeout(300);
    if ((await top()) !== was) throw new Error("the page turned the moment the drag reached the edge, before any pause");
    await until("held at the bottom, the page turns", async () => (await top()) > was + 300, 3000);
    await page.waitForTimeout(500); // the turn lands
    await page.mouse.up();
    const beyond = `Passage ${at.last + 2} `;
    await until("the highlight runs from where the drag began into the next screen", async () => (await kept()).some((t) => t.startsWith(`Passage ${at.from} `) && t.includes(beyond)));
    await page.keyboard.press("Backspace"); // the same text comes in again for the next journey: nothing of this one stays on it
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

// F331: a saved highlight over a code block crashed WebKit's page as it opened (a click, or a drag carried
// over it): the popup's underline lay between the code's colours and the highlight's tint, a priority WebKit can't paint.
// F339: with Find open on a word in the code, a highlight made over it came in between Find and the code.
journey("highlight: a saved highlight over a code block opens in WebKit without taking the page down, with Find open on it too", async (page) => {
  let crashed = false;
  page.on("crash", () => (crashed = true));
  const dir = mkdtempSync(join(tmpdir(), "ore-code-hl-"));
  const file = join(dir, "code.md");
  const prose = "Retrieval strengthens a memory when the learner reconstructs the idea before seeing the answer.";
  writeFileSync(file, `# Code under a highlight\n\nFirst words here. ${prose}\n\n\`\`\`javascript\n// A comment\nconst message = "remember the exact words";\nconsole.log(message);\n\`\`\`\n\nLast words there. ${prose}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Code under a highlight");
    await until("the code is coloured", async () => page.evaluate(() => CSS.highlights.has("code-keyword")));
    const ends = await page.evaluate(() => {
      const ps = [...document.querySelectorAll(".doc p")];
      const at = (p: Element, end: boolean) => {
        const t = p.firstChild as Text;
        const r = document.createRange();
        r.setStart(t, end ? t.length - 1 : 0);
        r.setEnd(t, end ? t.length : 1);
        const b = r.getBoundingClientRect();
        return { x: end ? b.right - 1 : b.left + 1, y: b.top + b.height / 2 };
      };
      return [at(ps.find((p) => p.textContent!.startsWith("First words"))!, false), at(ps.find((p) => p.textContent!.startsWith("Last words"))!, true)] as const;
    });
    // Find open on a word in the code: its matches over the code's colours, then a highlight made between them.
    await page.keyboard.press("Meta+f");
    await page.getByLabel(/^Find in /).fill("message");
    await until("Find marks the word in the code", async () => page.evaluate(() => [...(CSS.highlights.get("find") ?? []), ...(CSS.highlights.get("find-on") ?? [])].length > 0));
    await page.mouse.move(ends[0].x, ends[0].y);
    await page.mouse.down();
    await page.mouse.move(ends[1].x, ends[1].y, { steps: 8 });
    await page.mouse.up();
    const kept = () => page.evaluate(() => [...(CSS.highlights.get("hl-keep") ?? [])].map((r) => r.toString()));
    await until("the highlight over the code is saved", async () => (await kept()).some((t) => t.includes("const message") && t.startsWith("First words")));
    await page.mouse.click(5, 400); // away from it: the popup closes, the highlight stays
    await page.locator(".popup").waitFor({ state: "detached" });
    // Clicked again, it opens: its underline over the tint and the code's colours.
    await page.mouse.click(ends[0].x + 30, ends[0].y);
    await page.locator(".popup").waitFor();
    await page.waitForTimeout(500);
    if (crashed) throw new Error("the page crashed");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Close find" }).click();
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}, "webkit");

journey("highlight: a drag held at the bottom of the screen turns the page after a moment and the highlight runs on (Books)", (page) => selectPastTheEdge(page));

journey("highlight: in WebKit too, a drag held at the bottom of the screen turns the page and the highlight runs on", (page) => selectPastTheEdge(page), "webkit");

journey("highlight: a highlight's end knob held at the bottom of the screen turns the page and the highlight runs on", (page) => selectPastTheEdge(page, true));

journey("highlight note: what he types is kept when he clicks away or presses Esc, and after a reload", async (page) => {
  await openSource(page, AGENTS);
  const note = page.getByRole("dialog", { name: "Highlight" }).getByLabel("Note");
  /** Clicks the middle of a phrase in the reader: a highlight there opens its popup. */
  const clickOn = async (phrase: string) => {
    const at = await page.evaluate((phrase) => {
      const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
        const i = n.data.indexOf(phrase);
        if (i < 0) continue;
        n.parentElement!.scrollIntoView({ block: "center" });
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + phrase.length);
        const b = r.getClientRects()[0]!;
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      }
      return null;
    }, phrase);
    if (!at) throw new Error(`“${phrase}” is not in the reader`);
    await page.mouse.click(at.x, at.y);
  };
  const reopen = async (phrase: string, typed: string) => {
    await clickOn(phrase);
    await until(`the note reads “${typed}”`, async () => (await note.isVisible()) && (await note.inputValue()) === typed);
  };

  await select(page, "Prompt chaining decomposes a task");
  await note.click();
  await page.keyboard.type("Each step feeds the next");
  await clickOn("Workflows are systems where language models"); // click away, as he does
  await until("the popup closes", async () => !(await note.isVisible()));
  await reopen("decomposes a task", "Each step feeds the next");
  await clickOn("Workflows are systems where language models");

  await select(page, "The orchestrator-workers pattern");
  await note.click();
  await page.keyboard.type("How is it unlike routing?");
  await page.keyboard.press("Escape");
  await until("Esc closes the popup", async () => !(await note.isVisible()));
  await reopen("orchestrator-workers", "How is it unlike routing?");
  await clickOn("Workflows are systems where language models");

  // The highlight's save lands while he is typing (1 run in 10 lost the note, 2026-11-06): hold the
  // save, then let it land and type in the same moment, before the reader has redrawn.
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = (async (url: RequestInfo, init?: RequestInit) => {
      if (!String(init?.body ?? "").includes('"highlight"')) return real(url, init);
      window.fetch = real;
      // Read in full first, so once let go it reaches the reader in microtasks alone.
      const j = await (await real(url, init)).json();
      await new Promise((go) => ((window as unknown as { __land: () => void }).__land = () => go(null)));
      return { ok: true, json: async () => j } as Response;
    }) as typeof fetch;
  });
  await select(page, "Routing classifies an input");
  await note.click();
  await page.keyboard.type("Pick a path");
  await page.waitForFunction(() => "__land" in window);
  await page.evaluate(async () => {
    (window as unknown as { __land: () => void }).__land();
    for (let i = 0; i < 200; i++) await null; // the save's handlers run; the redraw waits for a task
    const field = document.querySelector<HTMLTextAreaElement>('[role=dialog][aria-label=Highlight] textarea')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, field.value + " first");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.keyboard.type(", then answer");
  await clickOn("Workflows are systems where language models");
  await until("the popup closes", async () => !(await note.isVisible()));
  await reopen("Routing classifies an input", "Pick a path first, then answer");

  await page.reload();
  await openSource(page, AGENTS);
  await reopen("decomposes a task", "Each step feeds the next");
});

journey("highlight note: words typed in a highlight's note are still there after the app is quit with the note open (real-use round 5)", async (page) => {
  // The note saved when its popup closed: a reload, a crash or a quit with it open lost what he had typed (the
  // phone kept it as he typed, F76; the Mac did not).
  await openSource(page, AGENTS);
  const note = page.getByRole("dialog", { name: "Highlight" }).getByLabel("Note");
  const clickOn = async (phrase: string) => {
    const at = await page.evaluate((phrase) => {
      const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
        const i = n.data.indexOf(phrase);
        if (i < 0) continue;
        n.parentElement!.scrollIntoView({ block: "center" });
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + phrase.length);
        const b = r.getClientRects()[0]!;
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      }
      return null;
    }, phrase);
    if (!at) throw new Error(`“${phrase}” is not in the reader`);
    await page.mouse.click(at.x, at.y);
  };
  await select(page, "Start with the simplest solution possible");
  await note.waitFor();
  await page.keyboard.press("Escape");
  await until("the highlight is saved", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  await clickOn("Start with the simplest solution possible");
  await note.click();
  await page.keyboard.type("A half-typed reflection is still my work");
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  await openSource(page, AGENTS);
  await clickOn("Start with the simplest solution possible");
  await until("the note has the words he typed before the quit", async () => (await note.isVisible()) && (await note.inputValue()) === "A half-typed reflection is still my work");
  await page.keyboard.press("Escape");
});

journey("highlight note: a note whose save fails is kept, and saves when the highlight next closes", async (page) => {
  await openSource(page, AGENTS);
  const note = page.getByRole("dialog", { name: "Highlight" }).getByLabel("Note");
  // A click off the popup, as he does, on the page's empty edge. Not on the title: a click there opens its rename
  // field, and the field taking the keys scrolls the page back up to it a moment later, after `open` below had
  // scrolled to the passage, so the click landed on other words and no popup came (F2249).
  const away = async () => {
    const at = await page.locator(".reader .page").evaluate((el) => {
      const b = el.getBoundingClientRect();
      const at = { x: b.left + 4, y: Math.max(b.top, 0) + 300 };
      const under = document.elementFromPoint(at.x, at.y);
      return { ...at, under: under === el ? "" : `${under?.tagName}.${under?.className}` };
    });
    if (at.under) throw new Error(`the page's edge has something on it: ${at.under}`);
    await page.mouse.click(at.x, at.y);
  };
  const fail = (on: boolean) => page.evaluate((on) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = on ? { annotate: "The library is busy." } : {}), on);
  const open = async () => {
    const at = await page.evaluate(() => {
      const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
        const i = n.data.indexOf("subtasks at once");
        if (i < 0) continue;
        n.parentElement!.scrollIntoView({ block: "center" });
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + 8);
        const b = r.getClientRects()[0]!;
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      }
      return null;
    });
    if (!at) throw new Error("the passage is not in the reader");
    await page.mouse.click(at.x, at.y);
    await note.waitFor().catch(async (e) => {
      const now = await page.evaluate((at) => {
        const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
        let b: DOMRect | null = null;
        for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) if (n.data.includes("subtasks at once")) b = n.parentElement!.getBoundingClientRect();
        const el = document.elementFromPoint(at.x, at.y);
        return { top: document.querySelector(".reader-scroll")!.scrollTop, block: b && [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], under: el && `${el.tagName}.${el.className}`, focus: document.activeElement && `${document.activeElement.tagName}.${document.activeElement.className}`, sel: String(getSelection()) };
      }, at);
      throw new Error(`${(e as Error).message.split("\n")[0]}: clicked ${JSON.stringify(at)}; now ${JSON.stringify(now)}`);
    });
  };
  await select(page, "Parallelisation runs subtasks at once");
  await note.click();
  await page.keyboard.type("first thought");
  await away();
  await until("the popup closes", async () => !(await note.isVisible()));
  await open();
  await until("the first note is saved", async () => (await note.inputValue()) === "first thought");
  await note.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and two");
  await fail(true);
  await away();
  await until("the failed save says so", async () => (await page.locator(".toast").allInnerTexts()).some((t) => t.includes("The library is busy.")));
  await fail(false);
  // Leaving the source and coming back keeps them too.
  await page.getByRole("button", { name: /^Home/ }).click();
  await openSource(page, AGENTS);
  await open();
  await until("the words he typed are still there", async () => (await note.inputValue()) === "first thought and two");
  await away();
  await until("the popup closes", async () => !(await note.isVisible()));
  await page.reload();
  await openSource(page, AGENTS);
  await open();
  await until("the retried save landed", async () => (await note.inputValue()) === "first thought and two");
  // Its highlight goes again: the explain journeys below select words inside this passage as new.
  await highlightMenu(page, "subtasks at once", "Remove highlight");
  await note.waitFor({ state: "detached" });
});

// F350: Remove highlight put its step on the history only once its write was back, so a ⌘Z
// meanwhile took back the step before it, his note, and cleared it; and Undo of a removal wrote back only its status.
journey("highlight: ⌘Z while its removal is being written brings it back with its type and note (F350)", async (page) => {
  const title = `Pending removal ${Date.now()}`;
  const NOTE = "My explanation must remain.";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\nThe essential passage should survive an immediate undo. Another sentence provides context.`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Another sentence provides context").waitFor();
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await select(page, "essential passage");
  await popup.waitFor();
  await popup.locator(".intent.card").click();
  await popup.getByLabel("Note").fill(NOTE);
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  type Saved = { id: string; intent: string; note?: string };
  const saved = async () => ((await ore("show", id)) as { annotations: Saved[] }).annotations;
  const kept = async () => {
    const l = await saved();
    return l.length === 1 && l[0]!.intent === "card" && l[0]!.note === NOTE;
  };
  await until("the Key point and its note are saved", kept);
  const open = async () => {
    const at = await pointAt(page, "essential passage");
    await page.mouse.click(at.x, at.y);
    await popup.waitFor();
  };
  await open();
  const slow = (ms: number | null) => page.evaluate((ms) => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = ms ? { annotate: ms } : undefined), ms);
  await slow(1500);
  await highlightMenu(page, "essential passage", "Remove highlight");
  await page.waitForTimeout(100);
  await page.keyboard.press("Meta+z");
  await settled(page);
  await slow(null);
  if (!(await kept())) throw new Error(`⌘Z during the removal left ${JSON.stringify(await saved())}`);
  // Brought back whole: a note changed while it was gone (here by another device) comes back as it went.
  const aid = (await saved())[0]!.id;
  await open();
  await highlightMenu(page, "essential passage", "Remove highlight");
  await settled(page);
  await until("it is removed", async () => (await saved()).length === 0);
  await ore("annotate", aid, "--note=");
  await page.keyboard.press("Meta+z");
  await settled(page);
  if (!(await kept())) throw new Error(`Undo of the removal brought back ${JSON.stringify(await saved())}`);
});

/** A new source with one Key point that has a note, for the races of a slow removal: its popup, its saved highlights
 *  and a click that opens it. */
async function keyPointWithNote(page: Page, note: string) {
  const title = `Pending removal ${Date.now()}`;
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\nThe essential passage should survive an immediate undo. Another sentence provides context.`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Another sentence provides context").waitFor();
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await select(page, "essential passage");
  await popup.waitFor();
  await popup.locator(".intent.card").click();
  await popup.getByLabel("Note").fill(note);
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  const saved = async () => ((await ore("show", id)) as { annotations: { id: string; intent: string; note?: string }[] }).annotations;
  await until("the Key point and its note are saved", async () => (await saved())[0]?.note === note);
  const open = async () => {
    const at = await pointAt(page, "essential passage");
    await page.mouse.click(at.x, at.y);
  };
  const slow = (ms: number | null) => page.evaluate((ms) => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = ms ? { annotate: ms } : undefined), ms);
  return { popup, saved, open, slow };
}

journey("highlight: a note changed elsewhere while its popup is open is kept when the popup closes", async (page) => {
  const { popup, saved, open } = await keyPointWithNote(page, "First thought.");
  const aid = (await saved())[0]!.id;
  const note = async () => (await saved())[0]?.note ?? "";
  const outside = async (text: string) => {
    await ore("annotate", aid, "--note", text);
    await awayAndBack(page);
    await settled(page);
  };
  // He typed, and the phone (or the /ore skill) corrected the note meanwhile: closing keeps both.
  await open();
  await popup.waitFor();
  await popup.getByLabel("Note").fill("My half thought");
  await outside("Corrected on the phone.");
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  await until("both notes are kept", async () => (await note()) === "Corrected on the phone.\n\nMy half thought");
  // He only looked: closing writes nothing over the newer note.
  await open();
  await popup.waitFor();
  await outside("Corrected again.");
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  if ((await note()) !== "Corrected again.") throw new Error(`a popup he never typed in wrote ${JSON.stringify(await note())}`);
});

journey("highlight: a note corrected in another window a moment ago is kept above what he typed, before the app has read it", async (page) => {
  // Real-use round 9: the round 8 fix compared against what the app had read, and it reads again only after ten
  // seconds away; a second window's correction inside that was still written over.
  const { popup, saved, open } = await keyPointWithNote(page, "First thought.");
  const aid = (await saved())[0]!.id;
  await open();
  await popup.waitFor();
  await popup.getByLabel("Note").fill("My half thought");
  await ore("annotate", aid, "--note", "Corrected in the other window.");
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  await until("both notes are kept", async () => (await saved())[0]?.note === "Corrected in the other window.\n\nMy half thought");
  await page.getByText("The note changed elsewhere while you typed. Both are kept.").first().waitFor();
  // The popup opens on what is saved.
  await open();
  await popup.waitFor();
  await until("the popup shows both", async () => (await popup.getByLabel("Note").inputValue()) === "Corrected in the other window.\n\nMy half thought");
  await page.keyboard.press("Escape");
});

journey("highlight: a note typed and never saved is saved when its source opens again, so Collected shows it", async (page) => {
  // Real-use round 8 (pocket3): the app closed with the popup open; the words waited in the popup alone, and
  // Collected showed the older note.
  const { popup, saved, open } = await keyPointWithNote(page, "Original saved note.");
  await open();
  await popup.waitFor();
  await popup.getByLabel("Note").fill("Original saved note. New unfinished thought.");
  await page.waitForTimeout(400); // the kept text is written a moment after the last key
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").filter({ hasText: "Pending removal" }).first().click();
  await page.locator(".doc").getByText("Another sentence provides context").waitFor();
  await until("the unfinished note is saved", async () => (await saved())[0]?.note === "Original saved note. New unfinished thought.");
});

// Review of #442 (F356): the held Undo of a slow removal ran its write once the removal was back,
// but a Redo pressed meanwhile ran at once, so the Undo's write landed last and the highlight came back on the page
// and in the library, while the history said it was removed.
journey("highlight: ⌘Z then ⇧⌘Z while its removal is being written leaves it removed (F356)", async (page) => {
  const { popup, saved, open, slow } = await keyPointWithNote(page, "Keep me.");
  await open();
  await popup.waitFor();
  await slow(1200);
  await highlightMenu(page, "essential passage", "Remove highlight");
  await page.waitForTimeout(100);
  await page.keyboard.press("Meta+z");
  await page.keyboard.press("Meta+Shift+z");
  await settled(page);
  await slow(null);
  const left = await saved();
  if (left.length) throw new Error(`⌘Z then ⇧⌘Z during the removal left ${JSON.stringify(left)} in the library`);
  await open();
  await page.waitForTimeout(400);
  if (await popup.isVisible()) throw new Error("⌘Z then ⇧⌘Z during the removal left the highlight on the page");
});

// Review of #442 (F356): two quick ⌘Z during a slow removal took back the note change before it at
// once, then the removal's held Undo landed and wrote back the note it had captured over it.
journey("highlight: two quick ⌘Z while its removal is being written bring it back with the note before (F356)", async (page) => {
  const { popup, saved, open, slow } = await keyPointWithNote(page, "First note.");
  await open();
  await popup.waitFor();
  await popup.getByLabel("Note").fill("Second note.");
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  await until("the second note is saved", async () => (await saved())[0]?.note === "Second note.");
  await open();
  await popup.waitFor();
  await slow(1200);
  await highlightMenu(page, "essential passage", "Remove highlight");
  await page.waitForTimeout(100);
  await page.keyboard.press("Meta+z");
  await page.keyboard.press("Meta+z");
  await settled(page);
  await slow(null);
  const l = await saved();
  if (l.length !== 1 || l[0]!.note !== "First note.") throw new Error(`two ⌘Z during the removal left ${JSON.stringify(l)}`);
});

journey("a highlight saved without a toast is still read out (Codex sweep 3, a11y)", async (page) => {
  await openSource(page, TESTING);
  // A passage no other journey highlights: on one already kept, the selection opens its note and "h" types there.
  await select(page, "check answers after each attempt");
  await page.keyboard.press("h");
  await until("the live region says it was highlighted", async () => (await page.locator(".toasts .sr-only").innerText()).trim() === "Highlighted");
  await page.keyboard.press("Meta+z");
});

journey("Collected: ⌘Z while a new key point is being written takes back that one, never the point before (Codex UX sweep 3)", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const add = async (t: string) => {
    await page.getByRole("button", { name: "Add a key point" }).click();
    await page.getByRole("textbox", { name: "Key point", exact: true }).fill(t);
    await page.keyboard.press("Enter");
  };
  const row = (t: string) => page.locator(".cp-row").filter({ hasText: t });
  await add("A baseline point to keep");
  await row("A baseline point to keep").waitFor();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await hold(page, "highlight");
  await add("A second point to take back");
  await until("its write is out", () => isHeld(page, "highlight"));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  const landed = answered(page, "highlight");
  await release(page, "highlight");
  await landed;
  await until("⌘Z took back the second point", async () => (await row("A second point to take back").count()) === 0);
  await Bun.sleep(500);
  if (!(await row("A baseline point to keep").count())) throw new Error("⌘Z took back the point before it");
  await page.keyboard.press("Meta+z"); // the baseline too, leaving the source as it was
  await until("the baseline is taken back", async () => (await row("A baseline point to keep").count()) === 0);
});

journey("highlight note: a click on the highlight in the instant its save lands opens it with the note he wrote, and closing it keeps the note", async (page) => {
  await openSource(page, TESTING);
  await hold(page, "highlight");
  await select(page, "Confidence matters as much as accuracy");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.type("Ask how sure before checking"); // typing with the popup open writes its note
  await page.keyboard.press("Enter");
  await until("the popup closed", async () => !(await page.getByRole("dialog", { name: "Highlight" }).count()));
  // A click on the passage as the save's answer comes in, before the page has drawn it.
  const at = await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf("Confidence matters");
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i + 3);
      r.setEnd(n, i + 4);
      const b = r.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }
    return null;
  });
  if (!at) throw new Error("the passage is not on the page");
  await page.evaluate((at) => {
    (window as unknown as { __ORE_AFTER: Record<string, () => void> }).__ORE_AFTER = {
      highlight: () => {
        getSelection()?.removeAllRanges();
        document.elementFromPoint(at.x, at.y)!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: at.x, clientY: at.y, button: 0, detail: 1 }));
      },
    };
  }, at);
  await release(page, "highlight");
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  await until("the popup opens with his note", async () => (await popup.getByLabel("Note").inputValue()) === "Ask how sure before checking");
  await page.keyboard.press("Escape");
  await loaded(page);
  const doc = (await ore("show", (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id, "--annotations")) as { annotations: { exact: string; note?: string }[] };
  const mine = doc.annotations.find((a) => a.exact.startsWith("Confidence matters"));
  if (mine?.note !== "Ask how sure before checking") throw new Error(`the note was lost: ${JSON.stringify(mine)}`);
});

// Before settle: it removes the highlight it makes.
journey("highlight: its colour arrives as dots that join (the vein), its ore flies to Collected, a Key point's gathers in the margin; none under reduced motion (D240)", async (page) => {
  await openSource(page, TESTING);
  const popup = page.getByRole("dialog", { name: "Highlight" });
  const moving = () => page.evaluate(() => document.querySelectorAll(".vein, .vein-ore, .collect-fly").length);
  const tinted = (name: string) => page.evaluate((name) => (CSS.highlights.get(name)?.size ?? 0), name);
  const before = await tinted("hl-keep");
  // Read in the page the moment the vein is drawn: a read from here a stalled runner made late found the vein
  // gone and its tint painted, and called that "painted under the vein" (F480).
  await page.evaluate((before) => {
    const w = window as unknown as { __vein?: { lines: number; tinted: boolean; ms: number } };
    delete w.__vein;
    const seen = new MutationObserver(() => {
      const lines = document.querySelectorAll(".vein.keep i");
      if (!lines.length) return;
      seen.disconnect();
      w.__vein = { lines: lines.length, tinted: (CSS.highlights.get("hl-keep")?.size ?? 0) !== before, ms: Number(lines[0]!.getAnimations()[0]?.effect?.getComputedTiming().duration ?? 0) };
    });
    seen.observe(document.body, { childList: true, subtree: true });
  }, before);
  await select(page, "Free recall, short-answer questions");
  // The dots are the tint while they sweep: the real one waits for them.
  await until("a vein over the new highlight", () => page.evaluate(() => "__vein" in window), 1000);
  const at = await page.evaluate(() => ({ ...(window as unknown as { __vein: { lines: number; tinted: boolean; ms: number } }).__vein, ore: document.querySelectorAll(".collect-fly.keep").length }));
  if (at.tinted) throw new Error("the tint was painted under the vein");
  // Unhurried (Tyler, 2026-11-25): the dots take a moment's time, not a panel's.
  if (at.ms < 500) throw new Error(`the vein swept in ${at.ms}ms: snappy again`);
  await popup.waitFor();
  await until("the ore lifts off toward Collected", async () => at.ore > 0 || (await page.locator(".collect-fly.keep").count()) > 0 || (await page.locator(".collected-chip.keep").count()) > 0, 400);
  await until("the vein has joined into the tint", async () => (await page.locator(".vein").count()) === 0 && (await tinted("hl-keep")) === before + 1, 2000);
  // A Key point: its ore gathers where the margin mark lands.
  await popup.locator(".intent.card").click();
  await until("the ore gathers in the margin", async () => (await page.locator(".vein-ore i").count()) > 0, 400);
  await page.locator(".mark-icon.card").first().waitFor();
  await until("nothing is left on the page", async () => (await moving()) === 0 && (await page.locator(".mark-icon.gather").count()) === 0, 4000);
  // Reduced motion: the highlight is simply there.
  const card = page.locator(".mark-icon.card").first();
  if (!(await popup.isVisible())) await card.click();
  await highlightMenu(page, "Free recall, short-answer questions", "Remove highlight");
  await page.waitForTimeout(500);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await select(page, "Free recall, short-answer questions");
  if (await moving()) throw new Error("the vein ran under reduced motion");
  await popup.waitFor();
  if ((await tinted("hl-keep")) !== before + 1) throw new Error("no tint under reduced motion");
  await page.emulateMedia({ reducedMotion: null });
  await highlightMenu(page, "Free recall, short-answer questions", "Remove highlight");
  await page.waitForTimeout(500); // the write lands before the next journey reads the library
});

/** Explain on a phrase, from its highlight's right-click menu. */
async function explain(page: Page, phrase: string) {
  await select(page, phrase);
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  await highlightMenu(page, phrase, "Explain");
  await page.getByRole("dialog", { name: `Explain ${phrase}` }).waitFor();
}

// After the question journeys: Learn this makes its term a question. On words no other journey highlights.
journey("explain: ↵ on a focused Retry, Key point or Later does what clicking it does", async (page) => {
  await openSource(page, AGENTS);
  const learning = page.getByRole("dialog", { name: /^Learn / });
  await explain(page, "subtasks");
  const ex = page.getByRole("dialog", { name: "Explain subtasks" });
  // The mock has no AI to explain with: Retry asks again.
  await ex.getByRole("button", { name: "Retry" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await until("focus stays in Explain", () => ex.evaluate((el) => el.contains(document.activeElement)));
  if (await learning.count()) throw new Error("↵ on Retry started Learn this");
  await ex.getByRole("button", { name: "Retry" }).waitFor();
  await ex.getByRole("button", { name: "Key point" }).focus();
  await page.keyboard.press("Enter");
  await ex.waitFor({ state: "detached" });
  if (await learning.count()) throw new Error("↵ on Key point started Learn this");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor(); // the card's note, as clicking Key point opens it
  await page.keyboard.press("Escape");
  await explain(page, "Parallelisation");
  await page.getByRole("dialog", { name: "Explain Parallelisation" }).getByRole("button", { name: "Learn this" }).click();
  const learn = page.getByRole("dialog", { name: "Learn Parallelisation" });
  await learn.getByRole("button", { name: "Retry" }).waitFor(); // no AI to find sources: nothing to read now
  await learn.getByRole("button", { name: "Later" }).focus();
  await page.keyboard.press("Enter");
  await learn.waitFor({ state: "detached" });
});

journey("explain: a term he looked up stays a plain highlight marked looked up, from the popup and from the key", async (page) => {
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const id = ((await ore(["ls"])) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  const looked = async (exact: string) => ((await ore(["show", id])) as { annotations: { exact: string; intent: string; looked_up?: boolean }[] }).annotations.find((a) => a.exact === exact);
  await openSource(page, AGENTS);
  await explain(page, "aggregates");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Explain aggregates" }).waitFor({ state: "detached" });
  await until("the popup's fresh highlight stays, marked looked up", async () => (await looked("aggregates"))?.looked_up === true);
  if ((await looked("aggregates"))?.intent !== "keep") throw new Error("a looked-up term is a plain highlight");
  // ⌃⌘D on a word under the pointer, with no highlight there: it becomes one.
  const word = page.locator(".doc p", { hasText: "Evaluator-optimiser" }).first();
  const box = await word.evaluate((el) => {
    const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent!.includes("feedback"))!;
    const r = document.createRange();
    const at = t.textContent!.indexOf("feedback");
    r.setStart(t, at);
    r.setEnd(t, at + "feedback".length);
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.keyboard.press("Control+Meta+d");
  await page.getByRole("dialog", { name: /^Explain feedback/ }).waitFor();
  await page.keyboard.press("Escape");
  await until("the word under the pointer is highlighted, marked looked up", async () => (await looked("feedback"))?.looked_up === true);
});

journey("explain: a reworded question whose save fails is saved by the next ↵, unchanged", async (page) => {
  const questions = async () => ((await ore("questions")) as { note?: string }[]).map((a) => a.note);
  await openSource(page, AGENTS);
  await explain(page, "synthesise");
  await page.getByRole("dialog", { name: "Explain synthesise" }).getByRole("button", { name: "Learn this" }).click();
  const learn = page.getByRole("dialog", { name: "Learn synthesise" });
  await learn.getByRole("button", { name: "Retry" }).waitFor(); // the question is saved
  const field = learn.getByLabel("Your question");
  const reworded = "How does a model synthesise results from workers?";
  await field.fill(reworded);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { annotate: "The library is read-only." }));
  await field.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  if ((await field.inputValue()) !== reworded) throw new Error("the failed rename lost his words");
  await until("the caret stays in the field, so Esc can't close over his words", () => field.evaluate((el) => el === document.activeElement));
  await field.press("Enter");
  await until("the next ↵ saves the same words", async () => (await questions()).includes(reworded));
  // On a fast save the dialog closes before the control sweep gets a quiet frame to read the question icon.
  await page.evaluate(() => (window as unknown as { __controlsCheck: () => Promise<string[]> }).__controlsCheck());
  await learn.getByRole("button", { name: "Later" }).click();
  await learn.waitFor({ state: "detached" });
});

journey("explain: Earlier says what the source said before, and its section goes to where the term first came up", async (page) => {
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const id = ((await ore(["ls"])) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const body = ((await ore(["show", id])) as { body: string }).body;
  const at = body.indexOf("rereading the same material");
  const path = /\/ore$/;
  await page.route(path, async (route) => {
    if (route.request().postDataJSON().args[0] !== "explain") return route.fallback();
    await route.fulfill({ json: { here: "Reading it again.", general: "Reading something again.", earlier: "It lost to a practice test.", first: { at, section: "What the testing effect is" }, ai: { vendor: "claude", model: "mock", prompt_version: "explain@2" } } });
  });
  try {
    await openSource(page, TESTING);
    await explain(page, "prefer rereading");
    const ex = page.getByRole("dialog", { name: "Explain prefer rereading" });
    await ex.getByText("It lost to a practice test.").waitFor();
    // F1263: the popup's parts stack in one column, each at the popup's left edge, never side by side.
    const lefts = await ex.evaluate((el) => [...el.children].map((c) => Math.round(c.getBoundingClientRect().left)));
    if (new Set(lefts).size !== 1) throw new Error(`Explain's parts sit side by side: ${lefts.join(", ")}`);
    // In the order he reads it: this paragraph, the source's own earlier words, then the word anywhere.
    const order = await ex.locator(".ex-sec").allInnerTexts();
    if (order.map((t) => t.split("\n")[0]!.replace(/in What.*/, "").trim()).join("|") !== "Here|Earlier|In general") throw new Error(`Explain's parts: ${order.join(" | ")}`);
    await ex.getByRole("button", { name: "in What the testing effect is" }).click();
    await ex.waitFor({ state: "detached" });
    await until("the place it first came up is lit", () => page.evaluate(() => CSS.highlights.has("hl-evidence-on")));
    const shown = await page.evaluate(() => {
      const r = [...CSS.highlights.get("hl-evidence-on")!][0] as Range;
      return r.toString();
    });
    if (!/^rereading/i.test(shown)) throw new Error(`lit "${shown}", not the first mention`);
  } finally {
    await page.unroute(path);
  }
});

journey("highlight: a drag from the text let go in the margin beside it still makes the highlight (sweep 5, F309)", async (page) => {
  await openSource(page, TESTING);
  const keeps = page.locator(".collected-chip.keep");
  const before = Number(await keeps.innerText());
  const at = await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector(".doc")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf("Multiple-choice works too");
      if (i < 0) continue;
      n.parentElement!.scrollIntoView({ block: "center" });
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const a = r.getBoundingClientRect();
      return { x: a.left + 1, y: a.top + a.height / 2 };
    }
    return null;
  });
  if (!at) throw new Error("the phrase is not in the reader");
  const box = (await page.locator(".reader-scroll").boundingBox())!;
  const col = (await page.locator(".page").boundingBox())!;
  const right = box.x + box.width - (col.x + col.width);
  if (right < 20) throw new Error("no margin right of the page to let go in");
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(col.x + col.width + right / 2, at.y, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await until("the Keep count goes up", async () => Number(await keeps.innerText()) === before + 1);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it back", async () => Number(await keeps.innerText()) === before);
});

journey("highlight: a drag that turns into a native text drag arms nothing for a later click (sweep 5 review)", async (page) => {
  await openSource(page, TESTING);
  const keeps = page.locator(".collected-chip.keep");
  const before = Number(await keeps.innerText());
  // A press on the text whose release never comes (a native drag took it over and ended in dragend).
  const at = (await page.locator(".page p").filter({ hasText: "Space the tests out" }).first().boundingBox())!;
  await page.locator(".page p").filter({ hasText: "Space the tests out" }).first().dispatchEvent("mousedown", { button: 0, clientX: at.x + 5, clientY: at.y + 5, bubbles: true });
  await page.evaluate(() => document.dispatchEvent(new DragEvent("dragend", { bubbles: true })));
  // Later: words selected some other way, and a click let go outside the page.
  await page.evaluate(() => {
    const p = [...document.querySelectorAll(".page p")].find((e) => e.textContent!.includes("Space the tests out"))!;
    const r = document.createRange();
    r.selectNodeContents(p.firstChild!);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    document.querySelector(".reader-scroll")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0, clientX: 5, clientY: 400 }));
  });
  await page.waitForTimeout(600);
  if (Number(await keeps.innerText()) !== before) throw new Error("an unrelated mouseup made a highlight");
  if (await page.getByRole("dialog", { name: "Highlight" }).isVisible()) throw new Error("a highlight popup opened");
});

journey("highlight menu: a right-click on a highlight has its tools (the popup keeps only its kinds and note), and Show on the page opens the Original tab with it lit on its PDF page", async (page) => {
  const made = (await ore("add", join(FIXTURES, "textbook.pdf"), "--no-enrich")) as { id: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
    // The side panel on the source note: the Original tab is out of sight, as Tyler had it.
    await page.evaluate(() => (localStorage.setItem("ore.sidetab", "note"), localStorage.removeItem("ore.mynotes")));
    await page.reload();
    await openSource(page, "Chapter 1: Learning");
    await select(page, "Practice spread over days");
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await popup.waitFor();
    if (await popup.locator("button.icon, .popup-tools").count()) throw new Error("the popup still holds tools");
    await page.keyboard.press("Enter");
    await popup.waitFor({ state: "detached" });
    // A right-click on plain text is the Mac's own (Look Up): no menu of ours.
    const plain = await pointAt(page, "crammed into one night");
    await page.mouse.click(plain.x, plain.y, { button: "right" });
    await page.waitForTimeout(300);
    if (await page.getByRole("menu").count()) throw new Error("plain text opened our menu");
    // On the highlight: its tools, in the order he reaches for them.
    const at = await pointAt(page, "Practice spread");
    await page.mouse.click(at.x, at.y, { button: "right" });
    const items = await page.getByRole("menuitem").allInnerTexts();
    const names = items.map((t) => t.replace(/\s+\S*[⌘⌫⇧⌃]\S*$/, "").trim());
    for (const want of ["Show on the page", "Copy with source", "Remove this from the text", "Remove highlight"]) if (!names.some((n) => n.startsWith(want))) throw new Error(`the menu lacks ${want}: ${names.join(" | ")}`);
    await page.getByRole("menuitem", { name: "Show on the page" }).click();
    const sheet = page.locator(".original canvas");
    await until("the Original tab is open", async () => (await page.getByRole("tab", { name: "Original" }).getAttribute("aria-selected")) === "true", 5000);
    await until("the highlight is lit on page 3", async () => (await sheet.getAttribute("data-page")) === "3" && (await page.locator(".original-lit").count()) > 0, 15000);
    await highlightMenu(page, "Practice spread over days", "Remove highlight");
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.evaluate(([tab, open]) => {
      tab ? localStorage.setItem("ore.sidetab", tab) : localStorage.removeItem("ore.sidetab");
      open ? localStorage.setItem("ore.mynotes", open) : localStorage.removeItem("ore.mynotes");
    }, before);
    await page.reload();
  }
});

const LINKED = "A page with a link in it";
for (const engine of ["chromium", "webkit"] as const)
  journey(`highlight: a drag that starts inside a link's text selects from there (F3, ${engine})`, async (page) => {
    if (engine === "chromium") {
      const dir = mkdtempSync(join(tmpdir(), "ore-f3-"));
      const file = join(dir, "linked.md");
      writeFileSync(file, `# ${LINKED}\n\nSpacing works best when you read [the long review of spaced practice](https://example.com/review) and then test yourself on it a week later, without notes.\n`);
      await ore("add", file, "--no-enrich");
      rmSync(dir, { recursive: true, force: true });
      await page.reload();
    }
    await openSource(page, LINKED);
    const link = page.locator(".doc a[href^='http']").first();
    await link.scrollIntoViewIfNeeded();
    const a = (await link.boundingBox())!;
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await page.mouse.move(a.x + a.width * 0.3, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width * 0.3 + 160, a.y + a.height / 2 + 30, { steps: 10 });
    await page.mouse.up();
    await until("the drag from the link opens Highlight", async () => popup.isVisible());
    await page.keyboard.press("Escape");
  }, engine);

journey("collected: the Highlights count opens Collected with his highlights showing, even with a folded group saved (F1000)", async (page) => {
  await openSource(page, TESTING);
  const keeps = page.locator(".collected-chip.keep");
  await page.evaluate(() => localStorage.setItem("ore.collected.shut", "keep"));
  await select(page, "Each successful retrieval changes the memory itself");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await page.keyboard.press("Enter");
  await keeps.waitFor();
  await keeps.click();
  await page.locator(".cp-kind", { hasText: "Highlights" }).waitFor();
  await until("the count he pressed shows its highlights", async () => (await keeps.getAttribute("aria-pressed")) === "true" && (await page.locator(".cp-row", { hasText: "Each successful retrieval" }).count()) === 1, 2000);
});

journey("keys: H on part of a highlight reselects it to the focused text, keeping its note, and ⌘Z puts it back (F111)", async (page) => {
  const title = `Reselect ${Date.now()}`;
  const first = "Spaced retrieval beats rereading for long-term memory.";
  const last = "Interleaving topics helps learners tell problems apart.";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\n${first}\n\n${last}`);
  await page.keyboard.press("Enter");
  const reader = page.locator(".reader-scroll");
  await reader.locator(".doc").getByText(last).waitFor();
  await until("the reader has the keys", () => reader.evaluate((el) => el === document.activeElement));
  const status = reader.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
  for (let n = 0; n < 8 && (await status.textContent()) !== last; n++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Shift+ArrowUp");
  await until("both paragraphs are focused", async () => (await status.textContent()) === `${first} ${last}`);
  await page.keyboard.press("h");
  const popup = page.getByRole("dialog", { name: "Highlight" });
  await popup.waitFor();
  await popup.getByLabel("Note").fill("why spacing works");
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "hidden" });
  await settled(page);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  const saved = async () => ((await ore("show", id)) as { annotations: { id: string; exact: string; note?: string }[] }).annotations;
  await until("the highlight over both is saved with its note", async () => (await saved())[0]?.note === "why spacing works" && (await saved())[0]!.exact.includes("Interleaving"));
  const made = (await saved())[0]!;
  // The focus is on the first paragraph now: H there takes the highlight in to it, the same highlight.
  await until("the first paragraph is focused", async () => (await status.textContent()) === first);
  await page.keyboard.press("h");
  await until("the highlight is reselected to the first paragraph", async () => {
    const l = await saved();
    return l.length === 1 && l[0]!.id === made.id && l[0]!.exact === first && l[0]!.note === "why spacing works";
  });
  await settled(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts it back over both", async () => (await saved())[0]?.exact.includes("Interleaving") === true);
});

journey("highlight: three marks on one passage keep their own words in the popup and Collected", async (page) => {
  const title = `One passage ${Date.now()}`;
  const phrase = "show the mistake first";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\nFor a useful demonstration, ${phrase}. The audience can then see why the tool matters.`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("For a useful demonstration").waitFor();
  // A prequestion result can push the passage down during selection or a popup click (F2176).
  // Wait for the result. A canned add reports that it skipped the job (F-new-highlight-prequestions).
  await until("the prequestions have their result", async () => (await page.locator(".preq").count()) > 0 && !(await page.locator(".preq .working").count()));
  const popup = page.getByRole("dialog", { name: "Highlight" });
  const marks = popup.locator('.intents [aria-pressed="true"]');
  const note = popup.getByRole("textbox", { name: "Note", exact: true });
  const question = popup.getByRole("textbox", { name: "Question", exact: true });
  const plan = popup.getByRole("textbox", { name: "Plan", exact: true });
  await select(page, phrase);
  await popup.waitFor();
  for (const key of ["2", "3", "4"]) await page.keyboard.press(key);
  await until("all three marks are on", async () => (await marks.count()) === 3);
  await page.keyboard.press("1");
  await until("one plain highlight, with a note field", async () => !(await marks.count()) && (await note.isVisible()) && !(await question.count()) && !(await plan.count()));
  for (const key of ["2", "3", "4"]) await page.keyboard.press(key);
  await page.keyboard.type("Edit my next demo");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.type("Which mistake?");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.type("Make the problem clear");
  await page.keyboard.press("Shift+Tab");
  if (!(await popup.locator(".intent.apply").evaluate((b) => b === document.activeElement))) throw new Error("a filled Note cannot tab back to its mark buttons");
  await page.keyboard.press("Space");
  await plan.waitFor({ state: "detached" });
  await popup.locator(".intent.apply").click();
  await plan.waitFor();
  const toggle = popup.getByRole("button", { name: "Try it", exact: true });
  await toggle.click();
  await plan.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "detached" });
  await settled(page);
  await select(page, phrase);
  await toggle.click();
  if ((await plan.inputValue()) !== "Edit my next demo" || (await question.inputValue()) !== "Which mistake?" || (await note.inputValue()) !== "Make the problem clear") throw new Error("toggling Try it or switching fields changed the words");
  await page.keyboard.press("Enter");
  await popup.waitFor({ state: "detached" });
  await settled(page);
  await page.getByRole("tab", { name: "Collected" }).click();
  for (const [kind, text] of [["card", "Make the problem clear"], ["question", "Which mistake?"], ["apply", "Edit my next demo"]] as const) {
    const row = page.locator(".cp-row, .qp-row").filter({ has: page.locator(`.cp-symbol.${kind}`) });
    await row.getByText(text, { exact: true }).first().waitFor();
  }
  await page.getByRole("button", { name: "Filter collected" }).click();
  await page.getByRole("textbox", { name: "Filter collected" }).fill("problem clear");
  await page.locator(".qp-row").getByText("Which mistake?", { exact: true }).waitFor();
  const source = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!;
  const { annotations } = (await ore("show", source.id)) as { annotations: { marks?: string[] }[] };
  if (annotations.length !== 1 || annotations[0]?.marks?.join() !== "card,question,apply") throw new Error(`saved highlights: ${JSON.stringify(annotations)}`);
});
