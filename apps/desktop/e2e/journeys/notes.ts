import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { AGENTS, editorAwake, FIXTURES, journey, loaded, noteSaved, openSource, ore, hold, isHeld, unhold, select, TESTING, until } from "../harness";

journey("notebook: a cell's output is folded until he opens it, a click or Enter shows it, and a highlight on the text around it still lands (D199)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "numpy.ipynb"), "--no-enrich")) as { id: string };
  try {
  await page.reload();
  await openSource(page, "Introducing NumPy");
  const fold = page.locator(".doc .output-fold");
  const out = page.locator(".doc pre.output");
  await fold.waitFor();
  if (await out.isVisible()) throw new Error("the output shows before he has guessed it");
  if (!(await page.locator(".doc pre").first().innerText()).includes("np.arange(3) * 2")) throw new Error("the cell's code is not shown");
  // The hidden output is still the text the highlights are placed in: one after it lands where he dragged.
  await select(page, "Shapes stretch to match");
  await page.locator(".popup").waitFor();
  await page.keyboard.press("Escape");
  await fold.focus();
  await page.keyboard.press("Enter");
  await out.waitFor();
  if (!(await out.innerText()).includes("array([0, 2, 4])")) throw new Error(`the output reads “${await out.innerText()}”`);
  if (await fold.count()) throw new Error("the row stays after the output is shown");
  // The row he pressed Enter on is gone: focus goes to the output it showed, never to nothing.
  await until("focus is on the output it showed", () => page.evaluate(() => document.activeElement?.matches("pre.output") ?? false));
  // An article's plain text block is not an output.
  await openSource(page, AGENTS);
  if (await page.locator(".doc .output-fold").count()) throw new Error("an article got a folded output");
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("notes: a click on the empty space under a note puts the caret on a new line at its end (Notion), in the source note and the skill note", async (page) => {
  const typedAtEnd = async (scope: string, line: string) =>
    until(`${scope}: the line lands on a line of its own at the end of the note`, () =>
      page.locator(`${scope} .ProseMirror`).evaluate((pm, l) => pm.lastElementChild?.textContent === l, line));
  await openSource(page, AGENTS);
  if (!(await page.locator(".mynotes").count())) await page.keyboard.press("n");
  await page.locator(".mynotes .ProseMirror").waitFor();
  const panel = page.locator(".mynotes-text");
  const box = (await panel.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 30);
  const a = `Clicked below the source note (${Date.now() % 100000})`;
  await page.keyboard.type(a);
  await typedAtEnd(".mynotes", a);
  // Under a line of words too: a line of its own, not the end of that one (it was).
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 30);
  const a2 = `And below that (${Date.now() % 100000})`;
  await page.keyboard.type(a2);
  await typedAtEnd(".mynotes", a2);
  // Beside a line, in the panel's left margin: the caret at that line, no new line at the end (code review).
  const pm = page.locator(".mynotes .ProseMirror");
  const blocks = await pm.evaluate((el) => el.childElementCount);
  const first = (await pm.locator(":scope > *").first().boundingBox())!;
  await page.mouse.click(box.x + 4, first.y + Math.min(first.height / 2, 10));
  await until("the caret is in the first line", () => pm.evaluate((el) => !!el.firstElementChild?.contains(getSelection()!.anchorNode)));
  if ((await pm.evaluate((el) => el.childElementCount)) !== blocks) throw new Error("a press beside a line added a line at the end");
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".skill-note .ProseMirror").waitFor();
  // The note is the page (D437): at the page's end, the space under the note's last line.
  await page.locator(".skill-page").evaluate((el) => void (el.scrollTop = el.scrollHeight));
  await page.waitForTimeout(100);
  const end = (await page.locator(".skill-note .ProseMirror").boundingBox())!;
  await page.mouse.click(end.x + end.width / 2, end.y + end.height + 24);
  const b = `Clicked below the skill note (${Date.now() % 100000})`;
  await page.keyboard.type(b);
  await typedAtEnd(".skill-note", b);
});

journey("notes: the selection bar's Turn into opens its list and turns the paragraph into a heading (WebKit)", async (page) => {
  // Codex UX sweep 15: the list's focus counted as leaving the note, so the bar and its list closed at once.
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const pm = page.locator(".skill-note .ProseMirror");
  await pm.waitFor();
  await pm.click();
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  const line = `Turned into a heading (${Date.now() % 100000})`;
  await page.keyboard.type(line);
  await pm.locator("p", { hasText: line }).click({ clickCount: 3 });
  const turn = page.locator(".sel-bar").getByRole("button", { name: "Turn into" });
  await turn.waitFor();
  await turn.click();
  const h2 = page.locator(".menu-list").getByRole("menuitem", { name: "Heading 2", exact: true });
  await until("Turn into's list stays open", async () => (await h2.count()) === 1 && (await h2.isVisible()));
  await h2.click();
  await until("the line is a heading", async () => (await pm.locator("h2", { hasText: line }).count()) === 1);
}, "webkit");

journey("note: / makes a toggle heading and @ writes a date; both are still there after a reload", async (page) => {
  const d = new Date(Date.now() + 864e5);
  const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await openSource(page, AGENTS);
  await page.locator(".note-editor [contenteditable=true]").first().click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/toggleheading2");
  await page.locator(".note-menu-row.on", { hasText: "Toggle heading 2" }).waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Why agents");
  await page.keyboard.press("Enter"); // into the toggle's first line
  await page.keyboard.type("Plan first, @tom");
  await page.locator(".note-menu-row.on", { hasText: "Tomorrow" }).waitFor();
  await page.keyboard.press("Enter");
  const kept = async () =>
    (await page.locator('.note-editor .toggle[data-level="2"] .toggle-summary', { hasText: "Why agents" }).isVisible()) &&
    (await page.locator(".note-editor .toggle p", { hasText: `Plan first, ${tomorrow}` }).isVisible());
  await until("a toggle heading with the date under it", kept);
  await noteSaved(page);
  await page.reload();
  await openSource(page, AGENTS);
  await until("both survive a reload", kept);
});

journey("note: a toggle he closed is still closed after a reload, and open again once he opens it (real-use rounds 8 to 13); in a skill note too (F1170)", async (page) => {
  // Which toggle of a title, and one moved past its namesake, are folds.test.ts's (F1171, F1181); this is the real
  // caret and reload, in a source's note and in a skill note, which names itself for its folds.
  const toggle = page.locator(".note-editor .toggle", { hasText: "Why agents" });
  const was = ((await ore("notes", "--skill", "teaching")) as { text: string }).text;
  await ore("notes", "--skill", "teaching", "--set", "<details><summary>Example</summary>\n\nExplain spacing to a colleague.\n\n</details>\n");
  const skillToggle = page.locator(".skill-note .note-editor .toggle");
  const openSkill = async () => {
    await page.locator(".sidebar .side-item", { hasText: "Teaching" }).first().click();
    await skillToggle.waitFor();
    await page.waitForTimeout(300);
  };
  const closed = async (t: typeof toggle) => (await t.getAttribute("class"))?.includes("closed") === true;
  try {
    await page.reload(); // the skill note's new text, read fresh
    await openSource(page, AGENTS);
    await toggle.locator(".toggle-caret").click();
    await until("it closes", () => closed(toggle));
    // skill note: a toggle he closed is still closed after a reload
    await openSkill();
    await skillToggle.locator(".toggle-caret").click();
    await until("the skill note's closes", () => closed(skillToggle));
    await page.reload();
    await openSkill();
    await until("the skill note's is still closed", () => closed(skillToggle));
    await openSource(page, AGENTS);
    await toggle.waitFor();
    await page.waitForTimeout(300);
    await until("it is still closed", () => closed(toggle));
    await toggle.locator(".toggle-caret").click();
    await until("it opens", async () => !(await closed(toggle)));
    await page.reload();
    await openSource(page, AGENTS);
    await toggle.locator("p", { hasText: "Plan first" }).waitFor();
  } finally {
    await ore("notes", "--skill", "teaching", "--set", was);
    await page.evaluate(() => localStorage.removeItem("ore.note-folds"));
  }
});

journey("note shortcuts as in Notion: # in a numbered item makes a heading; Markdown pasted into the note comes in as blocks and adds no source", async (page) => {
  const html = () => page.locator(".note-editor .ProseMirror").innerHTML();
  await openSource(page, AGENTS);
  await page.locator(".note-editor [contenteditable=true]").first().click();
  // From an empty note: ⌘A twice takes every block, Backspace clears them (other journeys write here).
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => !(await page.locator(".note-editor .ProseMirror").innerText()).trim());
  await page.keyboard.type("1. What is AI?");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The Foundations");
  // Line start and end as each platform's text fields take them: on a Mac, Home and End scroll and leave the caret.
  const mac = process.platform === "darwin";
  await page.keyboard.press(mac ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.type("# ");
  await until("the item is a heading", async () => /<h1[^>]*>The Foundations/.test(await html()));
  // A key sent within a frame of the last can beat the editor's own redraw; a hand never does.
  await page.waitForTimeout(100);
  await page.keyboard.press(mac ? "Meta+ArrowRight" : "End");
  await page.waitForTimeout(100);
  await page.keyboard.press("Enter");
  // A paste as the Mac gives it, without the clipboard permission a real one needs here: its target is
  // the line the caret is on, which the paste replaces.
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "## Pasted\n\n- one\n- two");
    const at = getSelection()!.anchorNode!;
    (at instanceof Element ? at : at.parentElement!).dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await until("the paste is blocks", async () => /<h2[^>]*>Pasted<\/h2>/.test(await html()) && /<li[^>]*><p>one<\/p>/.test(await html()));
  await page.waitForTimeout(400);
  if (await page.locator(".toast", { hasText: "Added" }).count()) throw new Error("the paste also added a source");
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
});

journey("note: pasted text that names a source as he would type it, [[Title]], is a link to it (real-use rounds 9 to 13)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  const was = ((await ore("notes", id)) as { text: string }).text;
  try {
    await pm.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await pm.evaluate((el, title) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", `Compare with [[${title.toLowerCase()}]] and [[No Source Called This]].`);
      const at = getSelection()!.anchorNode!;
      (at instanceof Element ? at : (at.parentElement ?? el)).dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, TESTING);
    const target = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
    await until("the title is a link, in the source's own capitals, and the other stays as pasted", async () => {
      const text = ((await ore("notes", id)) as { text: string }).text;
      return text.includes(`[${TESTING}](ore:item/${target})`) && text.includes("No Source Called This") && !text.includes(`ore:item/${target}) and [No Source`);
    });
    // In a code block the same words stay as pasted: code holds no link.
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("```");
    await page.keyboard.press("Enter");
    await pm.locator("pre").last().waitFor();
    await pm.evaluate((el, title) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", `see [[${title}]]`);
      const at = getSelection()!.anchorNode!;
      (at instanceof Element ? at : (at.parentElement ?? el)).dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, TESTING);
    await until("the code keeps its brackets", async () => ((await ore("notes", id)) as { text: string }).text.includes(`see [[${TESTING}]]`));
  } finally {
    await ore("notes", id, "--set", was).catch(() => {});
  }
});

journey("note images: a pasted screenshot and an image dropped from Finder go into the note, not the library, and ⌘Z takes one out", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  // A 1×1 PNG on the clipboard, as ⌃⇧⌘4 leaves a screenshot: no text with it.
  await pm.evaluate((el) => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([png], "image.png", { type: "image/png" }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await until("the screenshot is in the note", async () => (await pm.locator('img.note-image[src*="pasted"]').count()) === 1);
  // From Finder the app hears the drop (Tauri) and hands the note its paths.
  const file = join(mkdtempSync(join(tmpdir(), "ore-drop-")), "Whiteboard.png");
  writeFileSync(file, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  const box = (await pm.locator("p").first().boundingBox())!;
  const at = { x: box.x + 20, y: box.y + 2 };
  await page.locator(".note-editor").first().evaluate((el, at) => el.dispatchEvent(new CustomEvent("ore-image-drag", { detail: at })), at);
  await page.locator(".note-editor .block-drop").waitFor();
  await page.locator(".note-editor").first().evaluate((el, d) => el.dispatchEvent(new CustomEvent("ore-image-drop", { detail: d })), { paths: [file], ...at });
  await until("the dropped image is in the note, above the first line", async () => (await pm.locator('img.note-image[src*="whiteboard"]').count()) === 1);
  if (await page.locator(".note-editor .block-drop").count()) throw new Error("the drop line stayed");
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z takes the dropped one out", async () => (await pm.locator('img.note-image[src*="whiteboard"]').count()) === 0);
  if (await page.locator(".toast", { hasText: "Added" }).count()) throw new Error("an image was added as a source");
});

journey("note equations: /equation opens a TeX field that draws as he types; ↵ closes it and it is still drawn after a reload", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  // A fresh note: after the toggle journey, ⌘End lands inside the toggle (its heading or the start of its body),
  // so the equation went into a heading, or before the body's words, and the line never ended in " here".
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("Area grows as /equation", { delay: 20 });
  await page.locator(".note-menu-row.on", { hasText: "Inline equation" }).waitFor();
  await page.keyboard.press("Enter");
  await page.getByLabel("Equation (TeX)").waitFor();
  await page.keyboard.type("\\pi r^2");
  await until("it draws as he types", async () => (await pm.locator(".note-math .katex annotation").last().textContent()) === "\\pi r^2");
  await page.keyboard.press("Enter");
  await page.keyboard.type(" here");
  // The line's text, not its last DOM node: under load the typed words can land as more than one text node.
  await until("the field closes and he types after it", async () => !(await page.getByLabel("Equation (TeX)").count()) && / here$/.test((await pm.locator("p", { has: page.locator(".note-math") }).last().textContent()) ?? ""));
  await noteSaved(page);
  await page.reload();
  await openSource(page, AGENTS);
  await until("still drawn after a reload", async () => (await pm.locator(".note-math .katex annotation").last().textContent().catch(() => "")) === "\\pi r^2");
});

journey("note keys as in Notion: /h1 finds Heading 1, a / closed with Esc opens again, ⌘K links the selected words (Esc goes back to them, a press outside doesn't), ⌘↵ closes a toggle", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  const rows = async () => (await page.locator(".note-menu-row").allInnerTexts()).map((r) => r.split("\n")[0]);
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/h1", { delay: 20 });
  await until("/h1 offers Heading 1 alone", async () => (await rows()).join() === "Heading 1");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/", { delay: 20 });
  await until("a new / opens the menu again", async () => (await rows()).length > 5);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("Read the guide", { delay: 10 });
  // The words selected to the line's start and ⌘K in the same moment, as a quick hand does: ⌘K reads the
  // selection the note has when the key lands, never one a frame behind.
  await page.evaluate(() => {
    const t = document.querySelector(".note-editor .ProseMirror p")!.firstChild!;
    getSelection()!.setBaseAndExtent(t, t.textContent!.length, t, 0);
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: true, bubbles: true, cancelable: true }));
  });
  await page.getByPlaceholder("Paste a link").waitFor();
  // Esc closes it with focus back on the words (Notion), so ⌘K asks again at once.
  await page.keyboard.press("Escape");
  await until("Esc puts focus back in the note, on the words", async () => (await page.getByPlaceholder("Paste a link").count()) === 0 && (await page.evaluate(() => !!document.activeElement?.closest(".note-editor") && document.getSelection()?.toString().trim() === "Read the guide")));
  // A press outside closes it and leaves focus where it landed: the note doesn't pull it back. The title bar takes
  // no focus, as a button doesn't in WebKit, so focus falls to the page and must stay there.
  await page.keyboard.press("Meta+k");
  await page.getByPlaceholder("Paste a link").waitFor();
  await page.locator(".titlebar").click({ position: { x: 400, y: 5 } });
  await until("a press outside closes the link field", async () => (await page.getByPlaceholder("Paste a link").count()) === 0);
  await page.waitForTimeout(200);
  if (await page.evaluate(() => !!document.activeElement?.closest(".note-editor"))) throw new Error("a press outside the link field put focus back in the note");
  await pm.getByText("Read the guide").click();
  // The line's end, then select to its start, by this Mac's keys or Linux's (on the Mac, Home and End scroll).
  const mac = process.platform === "darwin";
  await page.keyboard.press(mac ? "Meta+ArrowRight" : "End");
  await page.keyboard.press(mac ? "Meta+Shift+ArrowLeft" : "Shift+Home");
  if ((await page.evaluate(() => String(getSelection()))) !== "Read the guide") throw new Error("the words aren't selected");
  await page.keyboard.press("Meta+k"); // at once: ⌘K reads the selection the note has as the key lands
  await page.getByPlaceholder("Paste a link").waitFor();
  await page.keyboard.type("example.com/guide");
  await page.keyboard.press("Enter");
  await until("the words link to it", async () => (await pm.locator('a[href="https://example.com/guide"]').innerText().catch(() => "")) === "Read the guide");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("> Why", { delay: 20 });
  await page.keyboard.press("Enter");
  await page.keyboard.type("Because", { delay: 10 });
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(150);
  await page.keyboard.press("ControlOrMeta+Enter");
  await until("the toggle closes", async () => (await page.locator(".note-editor .toggle.closed").count()) === 1);
  await page.keyboard.press("ControlOrMeta+Enter");
  await until("and opens", async () => (await page.locator(".note-editor .toggle.closed").count()) === 0);
});

journey("note / menu at the bottom of a long note: it opens above the line, inside the window; in a short window its list scrolls (Notion)", async (page) => {
  const menu = page.locator(".note-menu");
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // resize and scroll land on the next frame
  const inside = async (what: string, box = menu) => {
    const b = (await box.boundingBox())!;
    const v = page.viewportSize()!;
    if (b.y < 0 || b.x < 0 || b.y + b.height > v.height + 0.5 || b.x + b.width > v.width + 0.5) throw new Error(`${what}: it runs out of the ${v.width}×${v.height} window at ${JSON.stringify(b)}`);
  };
  // The caret's line: WebKit gives a collapsed range on an empty line no box, so its block's is read instead.
  const caretBox = () =>
    page.evaluate(() => {
      const r = getSelection()!.getRangeAt(0);
      const b = r.getClientRects()[0] ?? (r.startContainer instanceof Element ? r.startContainer : r.startContainer.parentElement!).getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, left: b.left };
    });
  const onInMenu = async (what: string) => {
    const on = page.locator(".note-menu-row.on");
    const [m, r] = [(await menu.boundingBox())!, (await on.boundingBox())!];
    if (r.y < m.y - 0.5 || r.y + r.height > m.y + m.height + 0.5) throw new Error(`${what}: the highlighted row (${await on.innerText()}) is scrolled out of the menu`);
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await openSource(page, AGENTS);
  await page.locator(".note-editor [contenteditable=true]").first().click();
  await editorAwake(page);
  // To the end of the note: ⌘↓ on the Mac (⌘End is not a Mac key), Ctrl+End elsewhere.
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
  for (let i = 0; i < 40; i++) await page.keyboard.press("Enter");
  const atEnd = await page.evaluate(() => document.querySelector(".note-editor .ProseMirror")!.lastElementChild!.contains(getSelection()!.anchorNode));
  if (!atEnd) throw new Error("the caret is not on the note's last line");
  await page.keyboard.type("/");
  await menu.waitFor();
  await inside("at the bottom of the note");
  const caret = (await caretBox()).top;
  if ((await menu.boundingBox())!.y > caret) throw new Error("with no room under the line the menu should open above it");
  // Narrowing the list keeps it inside and by the line; a row is still a click away.
  await page.keyboard.type("quo");
  await inside("narrowed to Quote");
  await menu.locator(".note-menu-row", { hasText: "Quote" }).click();
  await page.locator(".note-editor blockquote").last().waitFor();
  // A short window, the line high in the note's panel: the full list is taller than the room under it,
  // so it is capped and scrolls; ↑ from the first row goes to the last, which scrolls into view.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.setViewportSize({ width: 1280, height: 500 });
  await frames();
  for (let i = 0; i < 16; i++) await page.keyboard.press("ArrowUp"); // up the empty lines, with the note's end below
  await page.evaluate((top) => {
    let pane = document.querySelector(".note-editor")!.parentElement;
    while (pane && !/auto|scroll/.test(getComputedStyle(pane).overflowY)) pane = pane.parentElement;
    pane!.scrollTop += top - 140;
  }, (await caretBox()).top);
  await page.keyboard.type("/");
  await menu.waitFor();
  await inside("in a 500px window");
  if (!(await menu.evaluate((el) => el.scrollHeight > el.clientHeight))) throw new Error("in a short window the list should scroll inside the menu");
  await page.keyboard.press("ArrowUp");
  await onInMenu("↑ to the last row");
  // The window shrinks while it is open: still inside, and the late row its smaller cap hides is scrolled back to.
  await page.setViewportSize({ width: 1280, height: 420 });
  await frames();
  await inside("after the window shrinks");
  await onInMenu("after the window shrinks");
  // Its line scrolled out of the note's panel: the menu goes with it rather than hang at the window's
  // edge; typing still filters it, and it is back by the line when the line is.
  const line = await caretBox().then((r) => ({ y: r.top }));
  // The wheel turns over the note beside the menu: over the menu it would scroll the menu's own list.
  const beside = (await menu.boundingBox())!;
  await page.mouse.move(beside.x + beside.width + 30, line.y + 120);
  await page.mouse.wheel(0, 300);
  await frames();
  await frames();
  if (await menu.isVisible()) throw new Error("the menu still shows with its line scrolled out of view");
  await page.keyboard.type("div");
  await page.mouse.wheel(0, -300);
  await frames();
  await frames();
  await menu.waitFor();
  await inside("its line scrolled back");
  if ((await page.locator(".note-menu-row").allInnerTexts()).map((r) => r.split("\n")[0]).join() !== "Divider") throw new Error("typing while it was hidden did not filter it");
  // Read once the scroll has come to rest: WebKit's wheel is still moving the note a frame or two after the menu shows.
  let where = "";
  await until("the menu is back by its line", async () => {
    const back = await caretBox();
    const mb = (await menu.boundingBox())!;
    where = `${mb.y}..${mb.y + mb.height}, line ${back.top}..${back.bottom}`;
    return Math.abs(mb.y - back.bottom) <= 8 || Math.abs(mb.y + mb.height - back.top) <= 8;
  }).catch((e) => { throw new Error(`${(e as Error).message} (menu ${where})`); });
  await page.keyboard.press("Escape");
  // The format bar on words at the right edge of the window stays inside it, and again when the window narrows.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.keyboard.press("Enter");
  await page.keyboard.type("Read the guide to building agents", { delay: 5 });
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Shift+ArrowLeft" : "Shift+Home"); // to the line's start (⇧Home is to the note's start on the Mac)
  const bar = page.locator(".sel-bar");
  await bar.waitFor();
  await inside("the format bar", bar);
  await page.setViewportSize({ width: 1000, height: 900 });
  await frames();
  await inside("the format bar after the window narrows", bar);
  // And when the side panel is dragged narrower under it.
  const edge = (await page.getByRole("separator", { name: "Resize the side panel" }).boundingBox())!;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 200);
  await page.mouse.down();
  await page.mouse.move(edge.x + 120, edge.y + 200, { steps: 6 });
  await page.mouse.up();
  await frames();
  if (!(await bar.isVisible())) throw new Error("the format bar closed when the panel was resized");
  await inside("the format bar after the panel narrows", bar);
});

journey("note tables: / makes one, Tab adds a row, the column grip deletes a column and drags one first, + adds a row; kept after a reload; widen and back", async (page) => {
  const cells = () => page.locator(".note-editor .note-table tr").evaluateAll((rs) => rs.map((r) => [...r.children].map((c) => c.textContent ?? "")));
  await openSource(page, AGENTS);
  await page.locator(".note-editor [contenteditable=true]").first().click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/table");
  await page.locator(".note-menu-row.on", { hasText: "Table" }).waitFor();
  await page.keyboard.press("Enter");
  await until("a 3 by 3 table", async () => (await cells()).length === 3 && (await cells())[0]!.length === 3);
  // Header, then the two rows, cell by cell; Tab in the last cell makes a fourth row.
  for (const t of ["Tool", "Use", "Cost", "Search", "Find", "Low", "Code", "Run", "High"]) {
    await page.keyboard.type(t);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.type("Memory");
  await until("Tab in the last cell added a row", async () => JSON.stringify(await cells()) === JSON.stringify([["Tool", "Use", "Cost"], ["Search", "Find", "Low"], ["Code", "Run", "High"], ["Memory", "", ""]]));
  await page.locator(".note-editor .note-table th", { hasText: "Use" }).hover();
  await page.locator(".table-grip.cols").click();
  await page.getByRole("menuitem", { name: "Delete column" }).click();
  await until("the column is gone", async () => (await cells())[0]!.join() === "Tool,Cost");
  // The grip drags too (drag.ts resizeDrag, F193): Cost before Tool, past the 4 px click slop.
  await page.locator(".note-editor .note-table th", { hasText: "Cost" }).hover();
  const grip = (await page.locator(".table-grip.cols").boundingBox())!;
  const tool = (await page.locator(".note-editor .note-table th", { hasText: "Tool" }).boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(tool.x + 4, tool.y + tool.height / 2, { steps: 6 });
  await page.mouse.up();
  await until("the column moved first", async () => (await cells())[0]!.join() === "Cost,Tool");
  // The table grows while the pointer rests on it (a cell that wraps, a diagram drawn late): the + stays under it.
  await page.locator(".note-editor .note-table td", { hasText: "Memory" }).click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" that lasts".repeat(30));
  await until("the + is under the grown table", async () => {
    const [t, add] = [await page.locator(".note-editor .note-table table").boundingBox(), await page.locator(".table-add.rows").boundingBox()];
    return !!t && !!add && add.y >= t.y + t.height - 1;
  });
  await page.locator(".note-editor .note-table td", { hasText: "Memory" }).click({ clickCount: 3 });
  await page.keyboard.insertText("Memory");
  await until("the cell is short again", async () => (await cells())[3]!.join() === ",Memory");
  await page.locator(".note-editor .note-table td", { hasText: "Memory" }).hover();
  await page.locator(".table-add.rows").click();
  await until("+ added a row", async () => (await cells()).length === 5);
  await noteSaved(page);
  await page.reload();
  await openSource(page, AGENTS);
  await until("the table survives a reload", async () => (await cells()).length === 5 && (await cells())[3]!.join() === ",Memory");
  // The skill page's side panel button leaves the note alone on the page, and back; ⌥⌘S does the same.
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const side = page.locator(".skill-rail");
  await side.waitFor();
  await page.getByRole("button", { name: "Hide side panel" }).click();
  await until("the side column hides", async () => !(await side.isVisible()));
  await page.getByRole("button", { name: "Show side panel" }).click();
  await until("and comes back", () => side.isVisible());
  await page.keyboard.press("Alt+Meta+s");
  await until("⌥⌘S hides it", async () => !(await side.isVisible()));
  await page.keyboard.press("Alt+Meta+s");
  await until("and shows it again", () => side.isVisible());
});

journey("skill note: Esc selects the block, a second Esc leaves the note so the page's keys work", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  const pm = page.locator(".skill-note .note-editor .ProseMirror");
  await pm.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A line to leave");
  await page.waitForTimeout(100);
  await page.keyboard.press("Escape");
  await until("Esc selects the block", async () => (await page.locator(".skill-note .block-sel").count()) === 1);
  await page.keyboard.press("Escape");
  await until("the second Esc leaves the note", async () => !(await pm.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("ControlOrMeta+z");
});

journey("a note's mail link opens Mail, a heading link goes to its heading, and any other link says why it does nothing (Codex sweep 3, hostile)", async (page) => {
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const { text: was } = (await ore("notes", item)) as { text: string };
  const filler = Array.from({ length: 60 }, (_, i) => `Filler line ${i + 1}.`).join("\n\n");
  await ore("notes", item, `--set=[Mail link](mailto:tyler@example.com) [Heading link](#far-heading) [Relative link](beside.md)\n\n${filler}\n\n## Far heading\n\nThe end.\n`);
  try {
    await openSource(page, TESTING);
    await page.getByRole("tab", { name: "Source note" }).click();
    const note = page.locator(".mynotes .ProseMirror");
    await note.getByText("Mail link").click();
    await until("the mail link goes to Mail", async () => ((await page.evaluate(() => (window as { __ORE_OPENED?: string[] }).__ORE_OPENED)) ?? []).includes("mailto:tyler@example.com"));
    await note.getByText("Heading link").click();
    const far = note.getByRole("heading", { name: "Far heading" });
    await until("the heading link scrolls to its heading", async () => {
      const [h, box] = await Promise.all([far.boundingBox(), note.evaluate((el) => el.closest(".mynotes")!.getBoundingClientRect().toJSON() as DOMRect)]);
      return !!h && h.y >= box.y - 1 && h.y < box.y + box.height;
    });
    await note.getByText("Relative link").click();
    await page.locator(".toast", { hasText: "“beside.md” isn’t one of those" }).waitFor();
  } finally {
    await ore("notes", item, `--set=${was}`);
  }
});

journey("Linked from: a linking skill renamed from the sidebar shows its new name at once, and its ⌘Z the old one (Codex sweep 5)", async (page) => {
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<{ text: string }> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const was = (await ore(["notes", "--skill=habits"])).text;
  await ore(["notes", "--skill=habits", `--set=${was}\n\nSee [Learning](ore:skill/learning) for the plan${", and the day it starts".repeat(12)}.`]);
  try {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    const from = page.locator(".linked-from .backlink .from");
    const named = async (name: string) => (await from.allInnerTexts()).some((t) => t.startsWith(`${name} notes`));
    await from.filter({ hasText: /^Habits notes/ }).waitFor();
    // Over a line cut short, only the card of what it's from: the whole line lay over the card (month rehearsal, food M29).
    // Off it and back at once (or the row moved from under the pointer and back, as the page settles): it still opens.
    const line = page.locator(".linked-from .backlink", { hasText: "Habits notes" }).locator(".line");
    await line.hover();
    await page.mouse.move(2, 2);
    await line.hover();
    await page.locator(".peek").waitFor();
    await page.waitForTimeout(500); // the whole line's own delay
    if (await page.locator(".full-text").count()) throw new Error("the whole line lies over the card of the note it's from");
    await page.mouse.move(2, 2);
    await page.locator(".sidebar .side-item", { hasText: /^Habits$/ }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Edit skill…" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit skill Habits" });
    await dialog.getByLabel("Rename Habits").fill("Habit loops");
    await dialog.getByLabel("Rename Habits").press("Enter");
    await dialog.waitFor({ state: "detached" });
    await page.locator(".sidebar .side-item", { hasText: "Habit loops" }).first().waitFor();
    await until("Linked from names the skill by its new name", () => named("Habit loops"));
    await page.keyboard.press("Meta+z");
    await page.locator(".sidebar .side-item", { hasText: /^Habits$/ }).first().waitFor();
    await until("and by its old one after ⌘Z", () => named("Habits"));
  } finally {
    await ore(["notes", "--skill=habits", `--set=${was}`]);
  }
});

journey("skill note: coming back to a long note puts it where he left it", async (page) => {
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<{ text: string }> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const was = (await ore(["notes", "--skill=learning"])).text;
  await ore(["notes", "--skill=learning", `--set=${Array.from({ length: 80 }, (_, i) => `Line ${i + 1} of a long note.`).join("\n\n")}`]);
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.locator(".skill-note .ProseMirror").waitFor();
  // The note is the page (D437): the page is what scrolls.
  const col = page.locator(".skill-page");
  await page.getByText("Line 80 of a long note.").waitFor();
  await col.evaluate((el) => (el.scrollTop = 900));
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByText("Line 80 of a long note.").waitFor();
  await until("the note is where he left it", async () => Math.abs((await col.evaluate((el) => el.scrollTop)) - 900) <= 1);
  await ore(["notes", "--skill=learning", `--set=${was}`]);
});

journey("source note: Collected, the docked tutor and another source each come back to the same scroll and caret", async (page) => {
  const STORY = "A very long title about the neuroscience of habit formation";
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const id = ((await ore(["ls"])) as { id: string; title: string }[]).find((i) => i.title.startsWith(STORY))!.id;
  await ore(["notes", id, `--set=${Array.from({ length: 80 }, (_, i) => `Line ${i + 1} of a long note.`).join("\n\n")}`]);
  await openSource(page, STORY);
  const side = page.locator(".mynotes");
  if (!(await side.count())) await page.keyboard.press("n");
  const panel = page.locator(".mynotes-text");
  await page.getByText("Line 80 of a long note.").waitFor();
  await panel.evaluate((el) => (el.scrollTop = 900));
  await page.waitForTimeout(100);
  // The caret in the middle of line 40, as he left it mid-sentence.
  const line = page.locator(".note-editor p", { hasText: /^Line 40 of a long note\.$/ });
  const box = (await line.boundingBox())!;
  await page.mouse.click(box.x + 30, box.y + box.height / 2);
  await page.waitForTimeout(100);
  const top = await panel.evaluate((el) => el.scrollTop);
  // Where the caret is once the note has focus; focused as Tab would, if the page kept it.
  const caret = async () => {
    await page.evaluate(() => document.activeElement?.closest(".note-editor") || document.querySelector<HTMLElement>(".mynotes .ProseMirror")?.focus());
    await page.waitForTimeout(50);
    return page.evaluate(() => `${getSelection()!.anchorNode?.textContent}@${getSelection()!.anchorOffset}`);
  };
  const at = await caret();
  if (!at.startsWith("Line 40 of a long note.@")) throw new Error(`the caret didn't land in line 40: ${at}`);
  const back = async (when: string) => {
    await page.getByText("Line 80 of a long note.").waitFor();
    await until(`the note is scrolled where he left it ${when}`, async () => Math.abs((await panel.evaluate((el) => el.scrollTop)) - top) <= 1);
    await until(`the caret is where he left it ${when}`, async () => (await caret()) === at);
  };
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.getByRole("tab", { name: "Source note" }).click();
  await back("after Collected");
  await page.keyboard.press("Meta+j");
  const tutor = page.getByRole("complementary", { name: "Tutor" });
  await tutor.getByRole("button", { name: "Dock to the side" }).click();
  await until("docked, the side panel steps aside", async () => (await side.count()) === 0);
  await page.keyboard.press("Meta+j");
  await back("after the docked tutor");
  await page.keyboard.press("Meta+j");
  await tutor.getByRole("button", { name: "Float over the page" }).click();
  await page.getByRole("textbox", { name: "Message the tutor" }).focus();
  await page.keyboard.press("Escape");
  await until("the tutor closes", async () => (await tutor.count()) === 0);
  await openSource(page, TESTING);
  await openSource(page, STORY);
  await page.getByText("Line 80 of a long note.").waitFor();
  await until("the note is scrolled where he left it after another source", async () => Math.abs((await panel.evaluate((el) => el.scrollTop)) - top) <= 1);
  await back("after another source");
  await ore(["notes", id, "--set="]);
});

journey("note blocks: drag one by its ⋮⋮ handle, it stays moved after a reload; Turn into, then ⌘Z", async (page) => {
  const items = () => page.locator(".note-editor li").allInnerTexts();
  const grip = async (text: string) => {
    const box = (await page.locator(".note-editor li").filter({ hasText: text }).boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    const g = page.locator(".block-grip");
    await g.waitFor();
    const at = (await g.boundingBox())!;
    // On the way left to it, over the bullets and the gutter, the handle stays on this item (it jumped to the list's first).
    await page.mouse.move(at.x + 10, at.y + 12, { steps: 12 });
    if ((await g.boundingBox())?.y !== at.y) throw new Error(`the handle left “${text}” on the way to it`);
    return { g: at, box };
  };
  await openSource(page, TESTING);
  const { g } = await grip("Confidence + correction");
  const above = (await page.locator(".note-editor li").filter({ hasText: "Effortful" }).boundingBox())!;
  await page.mouse.move(g.x + 10, g.y + 12);
  await page.mouse.down();
  await page.mouse.move(above.x + 20, above.y + 2, { steps: 8 });
  await page.locator(".block-drop").waitFor();
  await page.mouse.up();
  await until("the dragged item is first", async () => (await items())[0]?.startsWith("Confidence") ?? false);
  await noteSaved(page);
  await page.reload();
  await openSource(page, TESTING);
  await until("the order survives a reload", async () => (await items())[0]?.startsWith("Confidence") ?? false);
  await grip("Effortful");
  await page.locator(".block-grip").click();
  await page.locator(".menu-item", { hasText: "Turn into" }).hover();
  // Each block type draws its icon, as Notion's Turn into does (Tyler 2026-11-13).
  const kinds = page.locator(".menu-sub [role=menuitemcheckbox]");
  await kinds.first().waitFor();
  const drawn = await page.locator(".menu-sub [role=menuitemcheckbox] > svg[data-icon]").count();
  if (drawn !== (await kinds.count())) throw new Error(`Turn into: ${drawn} of ${await kinds.count()} block types have an icon`);
  if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
  await page.getByRole("menuitemcheckbox", { name: "Heading 3", exact: true }).dispatchEvent("click");
  await until("it became a heading", () => page.locator(".note-editor h3", { hasText: "Effortful" }).isVisible());
  await page.keyboard.press("ControlOrMeta+z"); // the editor's own undo: ⌘ on the Mac, Ctrl where CI runs
  await until("⌘Z takes it back", async () => (await items()).some((t) => t.startsWith("Effortful")));
});

journey("note blocks: a line in a toggle has its own ⋮⋮; held at the pane's foot the note scrolls under the drag; ⌥ as it drops leaves a copy; /red and the ⋮⋮'s Color colour a line", async (page) => {
  const STORY = "A very long title about the neuroscience of habit formation";
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const id = ((await ore(["ls"])) as { id: string; title: string }[]).find((i) => i.title.startsWith(STORY))!.id;
  const lines = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of a long note.`).join("\n\n");
  await ore(["notes", id, `--set=<details><summary>Why</summary>\n\nInside one.\n\nInside two.\n\n</details>\n\n${lines}`]);
  await openSource(page, STORY);
  if (!(await page.locator(".mynotes").count())) await page.keyboard.press("n");
  const panel = page.locator(".mynotes-text");
  await page.getByText("Line 60 of a long note.").waitFor();
  // The pointer on the second line of the toggle's body: the ⋮⋮ is that line's, not the toggle's (it was).
  const two = page.locator(".note-editor .toggle p", { hasText: "Inside two." });
  const box = (await two.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  const g = page.locator(".block-grip");
  await g.waitFor();
  await until("the ⋮⋮ sits beside the line in the toggle", async () => {
    const at = (await g.boundingBox())!;
    return at.y + at.height / 2 > box.y && at.y + at.height / 2 < box.y + box.height;
  });
  const at = (await g.boundingBox())!;
  await page.mouse.move(at.x + 10, at.y + 12, { steps: 6 });
  await page.mouse.down();
  const foot = (await panel.boundingBox())!;
  await page.mouse.move(at.x + 40, foot.y + foot.height - 8, { steps: 8 });
  await page.locator(".block-drop").waitFor();
  await until("held at the foot, the note scrolls on", async () => (await panel.evaluate((el) => el.scrollTop)) > 300);
  await page.mouse.move(at.x + 40, foot.y + foot.height / 2, { steps: 4 });
  await page.keyboard.down("Alt");
  await page.mouse.up();
  await page.keyboard.up("Alt");
  const copies = page.locator(".note-editor p", { hasText: /^Inside two\.$/ });
  await until("⌥ left a copy where it dropped, the line still in the toggle", async () => (await copies.count()) === 2 && (await page.locator(".note-editor .toggle p", { hasText: /^Inside two\.$/ }).count()) === 1);
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z takes the copy back", async () => (await copies.count()) === 1);
  // /red paints the line it is typed in (Notion), found first for its name.
  await page.locator(".note-editor p", { hasText: /^Line 2 of a long note\.$/ }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" /red", { delay: 20 });
  await page.locator(".note-menu-row.on", { hasText: "Red text" }).waitFor();
  await page.keyboard.press("Enter");
  await until("the line is red, the /red gone", async () => (await page.locator('.note-editor .text-color[data-color="red"]').innerText().catch(() => "")).trim() === "Line 2 of a long note.");
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z takes the colour back", async () => (await page.locator(".note-editor .text-color").count()) === 0);
  // The ⋮⋮'s Color: each colour as text and as a background, a swatch each (Notion's block menu).
  const three = (await page.locator(".note-editor p", { hasText: /^Line 3 of a long note\.$/ }).boundingBox())!;
  await page.mouse.move(three.x + 30, three.y + three.height / 2);
  const g3 = (await g.boundingBox())!;
  await page.mouse.move(g3.x + 10, g3.y + 12, { steps: 4 });
  await g.click();
  await page.locator(".menu-item", { hasText: "Color" }).hover();
  const swatches = page.locator(".menu-sub [role=menuitemcheckbox] .menu-swatch");
  await until("Color lists text and background colours, a swatch each", async () => (await swatches.count()) === 20);
  if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
  await page.getByRole("menuitemcheckbox", { name: "Blue background", exact: true }).dispatchEvent("click");
  await until("the line has a blue background", async () => (await page.locator('.note-editor mark[data-color="blue"]').innerText().catch(() => "")) === "Line 3 of a long note.");
  await ore(["notes", id, "--set="]);
});

journey("note drag to select: a drag down the gutter boxes the blocks it passes, a drag through text into the next block selects both, a drag along one line stays text", async (page) => {
  const picked = () => page.locator(".note-editor .block-sel").allInnerTexts();
  await openSource(page, AGENTS);
  const note = page.locator(".note-editor [contenteditable=true]").first();
  // On a line's words: the note's top left corner is the caret of the toggle the journeys above leave first,
  // which folds it and leaves the keys where they were (CI's WebKit).
  await until("the note takes the caret", async () => (await note.locator("p").first().click(), await note.evaluate((e) => e.contains(document.activeElement))));
  // From an empty note (⌘A twice takes every block): left as the journeys above leave it, the note ends inside a
  // toggle in WebKit and after a table in Chromium, and lines typed inside a toggle have no gutter (F943).
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => !(await page.locator(".note-editor .ProseMirror").innerText()).trim());
  for (const line of ["Drag one here", "Drag two here", "Drag three here"]) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
  const box = async (text: string) => (await page.locator(".note-editor p", { hasText: text }).boundingBox())!;
  const [one, two, three] = [await box("Drag one"), await box("Drag two"), await box("Drag three")];
  // From the gutter left of the note, straight down (Tyler's clip, 2026-11-10: nothing happened).
  await page.mouse.move(one.x - 12, one.y + 4);
  await page.mouse.down();
  await page.mouse.move(one.x - 10, two.y + two.height / 2, { steps: 6 });
  await page.locator(".marquee").waitFor();
  await until("the box selects the two blocks it passes", async () => (await picked()).join() === "Drag one here,Drag two here");
  await page.mouse.move(one.x - 10, three.y + three.height / 2, { steps: 4 });
  await page.mouse.up();
  await until("and the third, once it reaches it; the box goes on release", async () => (await picked()).length === 3 && (await page.locator(".marquee").count()) === 0);
  await page.locator(".note-editor p", { hasText: "Drag three" }).click();
  await until("a click lets go", async () => (await picked()).length === 0);
  // Through text: words first, whole blocks from the next block on.
  await page.mouse.move(one.x + 30, one.y + one.height / 2);
  await page.mouse.down();
  await page.mouse.move(one.x + 70, one.y + one.height / 2 + 2, { steps: 4 });
  if ((await picked()).length) throw new Error("a drag along one line selected its block");
  await page.mouse.move(one.x + 70, two.y + two.height / 2, { steps: 6 });
  await until("into the next block, both are selected", async () => (await picked()).join() === "Drag one here,Drag two here");
  await page.mouse.up();
  await page.waitForTimeout(300); // the browser's own text selection must not take over after the release
  if ((await picked()).length !== 2 || (await page.locator(".sel-bar").count())) throw new Error("the blocks did not stay selected after the drag");
  await page.keyboard.press("Backspace");
  await until("Backspace takes both out", async () => (await page.locator(".note-editor p", { hasText: /Drag (one|two)/ }).count()) === 0);
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z brings them back", async () => (await page.locator(".note-editor p", { hasText: /Drag (one|two)/ }).count()) === 2);
  // Leave the note as it was.
  await page.locator(".note-editor p", { hasText: "Drag three" }).click();
  await page.waitForTimeout(100);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");
  await until("the three lines are selected", async () => (await picked()).length === 3);
  await page.keyboard.press("Backspace");
  await until("and gone", async () => (await page.locator(".note-editor p", { hasText: "Drag" }).count()) === 0);
});

journey("note block selection: Esc selects a block, ⇧↓ takes in the list, the ⋮⋮ drags both, Backspace and ⌘Z", async (page) => {
  const tops = () => page.locator(".note-editor .ProseMirror > *").evaluateAll((els) => els.map((e) => e.tagName));
  const picked = () => page.locator(".note-editor .block-sel").count();
  await openSource(page, TESTING);
  await page.locator(".note-editor p", { hasText: "learning event" }).click();
  await until("the caret is on the line", () => page.evaluate(() => !!getSelection()?.anchorNode?.parentElement?.closest(".note-editor p")?.textContent?.includes("learning event")));
  await page.waitForTimeout(100); // the editor takes the click's caret a moment after the browser shows it
  await page.keyboard.press("Escape");
  await until("Esc selects the line's block", async () => (await picked()) === 1);
  // The ⋮⋮ sits clear of the selection's tint, not half on it (Tyler's screenshot, 2026-12-09: on a numbered item).
  const clear = async (text: string) => {
    const b = (await page.locator(".note-editor :is(p, li)", { hasText: text }).first().boundingBox())!;
    await page.mouse.move(b.x + 30, b.y + 8);
    const g = (await page.locator(".block-grip").boundingBox())!;
    const tint = await page.locator(".note-editor .block-sel").evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().left + parseFloat(getComputedStyle(e, "::after").left))));
    if (g.x + g.width > tint) throw new Error(`the ⋮⋮ beside “${text}” reaches ${g.x + g.width - tint}px onto the selection's tint`);
  };
  await clear("learning event");
  await page.keyboard.press("Shift+ArrowDown");
  await until("⇧↓ takes in the list after it", async () => (await picked()) === 2);
  await clear(await page.locator(".note-editor .block-sel li").first().innerText());
  // Its handle drags both, above the heading.
  const p = (await page.locator(".note-editor p", { hasText: "learning event" }).boundingBox())!;
  await page.mouse.move(p.x + 30, p.y + 8);
  const grip = page.locator(".block-grip");
  // The ⋮⋮ is drawn beside the paragraph a moment after the pointer gets there; pressed where it was, by the list, it was missed (F2454).
  await until("the ⋮⋮ is beside the paragraph", async () => Math.abs(((await grip.boundingBox())?.y ?? -999) - p.y) < p.height);
  const g = (await grip.boundingBox())!;
  const top = (await page.locator(".note-editor h2").boundingBox())!;
  await page.mouse.move(g.x + 10, g.y + 12);
  await page.mouse.down();
  await page.mouse.move(top.x + 20, top.y + 2, { steps: 8 });
  await page.locator(".block-drop").waitFor();
  await page.mouse.up();
  await until("both moved above the heading, still selected", async () => (await tops()).join() === "P,UL,H2" && (await picked()) === 2);
  await page.waitForTimeout(600); // apart from the drag, so ⌘Z takes back only this
  await page.keyboard.press("Backspace");
  await until("Backspace takes both out", async () => (await tops()).join() === "H2");
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z brings them back, still selected", async () => (await tops()).join() === "P,UL,H2" && (await picked()) === 2);
  await page.locator(".note-editor h2").click();
  await until("the caret is on the heading", () => page.evaluate(() => !!getSelection()?.anchorNode?.parentElement?.closest(".note-editor h2")));
  await page.waitForTimeout(100);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await until("the second Esc lets go and leaves the note, not the source", async () => (await picked()) === 0 && !(await page.locator(".note-editor .ProseMirror").evaluate((e) => e.contains(document.activeElement))));
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
});

journey("note: words selected, or a caret clicked, just as it takes focus stay when Ore is busy (F2261)", async (page) => {
  await openSource(page, TESTING);
  const line = page.locator(".note-editor p", { hasText: "learning event" });
  await line.waitFor();
  await loaded(page);
  // `to`: how far past the words' start he selects, or 0 for a click after the first word.
  const late = (to: number) => line.evaluate(async (el, to) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = w.nextNode() as Text;
    while (!n.data.includes("learning event")) n = w.nextNode() as Text;
    const i = n.data.indexOf("learning event");
    const at = getSelection()!;
    const note = el.closest<HTMLElement>(".ProseMirror")!;
    note.blur();
    await new Promise((r) => setTimeout(r, 100));
    // Due with the editor's own timer after focus, and first: the page is busy until both are late.
    setTimeout(() => {
      if (to) return at.setBaseAndExtent(n, i, n, i + to);
      el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      at.collapse(n, i + 8);
      el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    }, 20);
    note.focus();
    at.collapse(n, i);
    await new Promise((r) => setTimeout(r, 5));
    for (const end = performance.now() + 40; performance.now() < end; );
    await new Promise((r) => setTimeout(r, 100));
    return [String(at), at.focusOffset - i] as const;
  }, to);
  const [words] = await late(14);
  if (words !== "learning event") throw new Error(`selected ${JSON.stringify(words)}, not the words he picked`);
  const [, caret] = await late(0);
  if (caret !== 8) throw new Error(`the caret he clicked after "learning" is ${caret} letters in`);
});

journey("note format bar: select words, highlight them blue from the bar, and it is still there after a reload", async (page) => {
  await openSource(page, TESTING);
  await page.locator(".note-editor p", { hasText: "learning event" }).waitFor();
  // Measured once the page has loaded and the words hold still: a note filled by the journeys above can rewrap as
  // its pictures or a scrollbar come in, and a drag measured before that, or aimed at one box round words on two
  // lines, ends at the end of a line with only "learning " selected (F2233).
  await loaded(page);
  const words = () => page.evaluate(() => {
    const el = [...document.querySelectorAll(".note-editor p")].find((e) => e.textContent!.includes("learning event"))!;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
      const i = n.data.indexOf("learning event");
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 14);
      // From the first line's start to the last line's end: the words may wrap onto two lines.
      const qs = [...r.getClientRects()].filter((q) => q.width > 0);
      const [a, b] = [qs[0]!, qs[qs.length - 1]!];
      return { x1: a.left + 1, y1: a.top + a.height / 2, x2: b.right - 1, y2: b.top + b.height / 2 };
    }
    return null;
  });
  let box: Awaited<ReturnType<typeof words>> = null;
  await until("the words hold still on one line", async () => {
    const a = await words();
    await page.waitForTimeout(150);
    box = await words();
    return !!a && !!box && JSON.stringify(a) === JSON.stringify(box);
  });
  // The words are selected in one step, as a double-click or ⌘⇧→ would: a click puts the caret in the note, then the
  // page's own selection is set round the words and the editor reads it. A selection made piece by piece came up short
  // on CI in WebKit three times (a drag to "learning " and to "learning ev", fourteen ⇧→ to "learning even", F2233):
  // the editor dropped the last step of it. That is its own open row; this journey is about the bar.
  await page.mouse.click(box!.x1, box!.y1);
  await editorAwake(page);
  await page.evaluate(() => {
    const el = [...document.querySelectorAll(".note-editor p")].find((e) => e.textContent!.includes("learning event"))!;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
      const i = n.data.indexOf("learning event");
      if (i >= 0) return getSelection()!.setBaseAndExtent(n, i, n, i + 14);
    }
  });
  await until("the words are selected", async () => (await page.evaluate(() => String(getSelection()))) === "learning event");
  await page.locator(".sel-bar").waitFor();
  await page.locator(".sel-bar button[aria-label=Colour]").click();
  await page.getByRole("button", { name: "Highlight: Blue" }).click();
  const marked = () => page.locator('.note-editor mark[data-color="blue"]', { hasText: "learning event" }).isVisible();
  // Once failed on CI in WebKit with only "learning " selected: say what was selected and marked (F943).
  await until("the words are highlighted", marked).catch(async () => { throw new Error(`no blue mark on "learning event": selected “${await page.evaluate(() => String(getSelection()))}”, marks ${JSON.stringify(await page.locator(".note-editor mark").evaluateAll((ms) => ms.map((m) => `${m.getAttribute("data-color")}:${m.textContent}`)))}`); });
  await noteSaved(page);
  await page.reload();
  await openSource(page, TESTING);
  await until("the highlight survives a reload", marked);
});

journey("typing with an input method: Enter that picks a word neither sends an answer nor ends a diagram label", async (page) => {
  const composingEnter = (el: Element) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", isComposing: true, bubbles: true, cancelable: true }));
  // WKWebView's commit Enter: keyCode 229, isComposing false.
  const imeEnter = (el: Element) => {
    const e = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
    Object.defineProperty(e, "keyCode", { get: () => 229 });
    el.dispatchEvent(e);
  };
  // A question of its own, so nothing that ran before changes what it finds.
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const head = page.locator(".cp-tools");
  const ask = "Does this work in kana?";
  await head.getByRole("button", { name: "Ask a question" }).click();
  const fresh = page.getByLabel("New question");
  await fresh.fill(ask);
  await fresh.evaluate(composingEnter);
  await fresh.evaluate(imeEnter);
  await page.waitForTimeout(300);
  if ((await page.locator(".qp-line", { hasText: ask }).count()) || !(await fresh.isVisible())) throw new Error("a composing Enter added the question");
  await page.keyboard.press("Enter");
  const line = page.locator(".qp-line", { hasText: ask });
  await line.waitFor();
  await line.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Answer…" }).click();
  const box = page.getByLabel(`Your answer to ${ask}`);
  await box.fill("たぶん");
  await box.evaluate(composingEnter);
  await box.evaluate(imeEnter);
  await page.waitForTimeout(300);
  if ((await box.inputValue()) !== "たぶん" || (await page.getByRole("button", { name: "Edit: たぶん" }).count())) throw new Error("a composing Enter sent the answer");
  await box.fill("");
  await page.keyboard.press("Escape");
  // A source of its own to draw in, so its note is empty.
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill("# Words in other scripts\n\nA short page to draw beside.");
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("A short page to draw beside.").waitFor();
  if (!(await page.locator(".mynotes").count())) await page.keyboard.press("n");
  await page.getByRole("tab", { name: "Source note" }).click();
  const note = page.locator(".note-editor [contenteditable=true]").first();
  await until("the note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
  await page.keyboard.press("r");
  await page.mouse.click(c.x + 150, c.y + 150);
  await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
  const label = page.locator(".draw-text");
  await label.waitFor();
  await page.keyboard.type("記憶");
  await label.evaluate(composingEnter);
  await label.evaluate(imeEnter);
  await page.waitForTimeout(300);
  if (!(await label.isVisible())) throw new Error("a composing Enter ended the label");
  await page.keyboard.press("Enter");
  await label.waitFor({ state: "detached" });
});

journey("source note: after leaving, ⌘Z takes back the note's edits, not the source added before (F157)", async (page) => {
  const title = `Source with a note ${Date.now()}`;
  await page.reload();
  await page.locator(".side-item").first().waitFor(); // ⌘N before the app is up after a reload goes nowhere (F499)
  await page.keyboard.press("Meta+n");
  await page.getByRole("textbox", { name: "Link, file path or text" }).fill(`# ${title}\n\nThis source must survive undoing its note.`);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  await until("the import has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  const source = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === title)!;
  const note = async () => ((await ore("notes", source.id)) as { text: string }).text.trim();
  try {
    await page.getByRole("tab", { name: "Source note" }).click();
    const editor = page.getByRole("textbox", { name: "Source note", exact: true });
    await editor.click();
    await page.keyboard.type("Words I typed and then left.");
    await until("the note autosaves", async () => (await note()) === "Words I typed and then left.", 5000);
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.locator(".home").waitFor();
    await until("leaving has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes back the note's edits", async () => (await note()) === "");
    const archived = await ore("ls", "--archived") as { id: string }[];
    if (archived.some((i) => i.id === source.id)) throw new Error("⌘Z archived the source instead of taking back its note");
    await page.keyboard.press("Meta+Shift+z");
    await until("⇧⌘Z puts them back", async () => (await note()) === "Words I typed and then left.");
  } finally {
    await ore("archive", source.id);
  }
});

journey("⌘K from a source's note: the next source opens with the keys in its reader, not its note (F158)", async (page) => {
  await page.keyboard.press("Meta+k");
  await page.keyboard.type(TESTING);
  await page.getByRole("option", { name: new RegExp(TESTING.slice(0, 20)) }).first().waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
  await page.getByRole("tab", { name: "Source note" }).click();
  const editor = page.getByRole("textbox", { name: "Source note", exact: true });
  await editor.click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+k");
  await page.keyboard.type(AGENTS);
  await page.getByRole("option", { name: new RegExp(AGENTS) }).first().waitFor();
  // The Mac opens the next source's note within the editor's 500 ms handoff (a remount of the same note keeps
  // its caret); the mock is slower, so its clock stands still until the new note is there.
  await page.evaluate(() => {
    const real = performance.now.bind(performance);
    const at = real();
    const w = window as unknown as { __thaw: () => void };
    let still = true;
    performance.now = () => (still ? at : real());
    w.__thaw = () => void (still = false);
  });
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
  await page.locator(".note-editor .ProseMirror").waitFor();
  await page.waitForTimeout(300);
  await page.evaluate(() => (window as unknown as { __thaw: () => void }).__thaw());
  const item = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === AGENTS)!;
  const before = ((await ore("notes", item.id)) as { text: string }).text;
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    seen.push(String(await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a?.getAttribute("aria-label") ?? a?.className ?? a?.tagName; })));
    await page.waitForTimeout(200);
  }
  if (seen.includes("Source note")) throw new Error(`the keys went to the new source's note: ${seen.join(", ")}`);
  await page.keyboard.press("]");
  await page.waitForTimeout(1200);
  const after = ((await ore("notes", item.id)) as { text: string }).text;
  if (after !== before) throw new Error(`a reader key was typed into the note: ${JSON.stringify(after)}`);
}, "webkit");

journey("notes: closing the note pane keeps pending words (F143)", async (page) => {
  // A remounted note waiting for its pending save is the hook's: notes-hook.test.ts, "coming back to a note while its saves are in flight".
  await openSource(page, AGENTS);
  const editor = page.getByRole("textbox", { name: "Source note", exact: true });
  await editor.fill("Words written just before closing the note pane.");
  await page.getByRole("tab", { name: "Collected", exact: true }).click();
  await page.getByRole("tab", { name: "Source note", exact: true }).click();
  await until("closing the pane keeps the last words", async () => (await editor.innerText()).includes("Words written just before closing"));
});

journey("source note: the format bar shows whole in the side panel, reaching over the page when the panel is narrower than it (F295)", async (page) => {
  // The note is put back as it was whatever happens here: a later journey searches its words (F336), and a ⌘Z
  // takes back only the last run of typing, which on a slow runner was not all of it (CI, F395).
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const { text: was } = (await ore("notes", item)) as { text: string };
  try {
    await openSource(page, TESTING);
    const pm = page.locator(".mynotes .note-editor .ProseMirror").first();
    await pm.click();
    await page.keyboard.press("Meta+a");
    await page.keyboard.type("## Recall beats rereading every time");
    // The line is a heading first: a Shift+Home pressed while "## " was still being turned into one selected
    // nothing on a slow runner, and the bar never came (master red after #508, F529).
    await pm.locator("h2", { hasText: "Recall beats rereading every time" }).waitFor();
    const bar = page.locator(".sel-bar");
    await until("the bar shows for the selected line", async () => {
      if (await bar.isVisible()) return true;
      await page.keyboard.press("End");
      await page.keyboard.press("Shift+Home");
      return bar.isVisible();
    });
    await until("every part of the bar is in sight", () => bar.evaluate((el) => {
      const b = el.getBoundingClientRect();
      if (b.left < 0 || b.right > innerWidth) return false;
      // What is drawn at the bar's two ends is the bar itself, not a panel over it.
      return [b.left + 3, b.right - 3].every((x) => el.contains(document.elementFromPoint(x, b.top + b.height / 2)));
    }));
  } finally {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^All sources/ }).click();
    await loaded(page);
    await ore("notes", item, `--set=${was}`);
  }
});

journey("note / menu: its blocks sit under Text, Toggles, Insert and Link with a picture each, it is never taller than ten rows, and a search lists matches flat (D303)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  const menu = page.locator(".note-menu");
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/", { delay: 20 });
  await menu.waitFor();
  const heads = await menu.locator(".note-menu-head").allInnerTexts();
  if (heads.join() !== "Text,Toggles,Insert,Link") throw new Error(`the groups are ${heads.join()}`);
  const bare = await menu.locator(".note-menu-row").evaluateAll((rows) => rows.filter((r) => !r.querySelector("svg")).map((r) => r.textContent));
  if (bare.length) throw new Error(`no picture on ${bare.join(", ")}`);
  const size = await menu.evaluate((el) => ({ shown: el.getBoundingClientRect().height, all: el.scrollHeight }));
  if (size.shown > 345 || size.all <= size.shown) throw new Error(`the menu is ${size.shown}px tall over ${size.all}px of rows: it should stop at 344 and scroll`);
  // The arrows keep the highlighted block in sight as the list scrolls under it.
  for (let i = 0; i < 15; i++) await page.keyboard.press("ArrowDown");
  await until("the highlighted block is inside the menu", () => menu.evaluate((el) => {
    const on = el.querySelector(".note-menu-row.on")?.getBoundingClientRect(), box = el.getBoundingClientRect();
    return !!on && on.top >= box.top - 1 && on.bottom <= box.bottom + 1;
  }));
  await page.keyboard.type("div", { delay: 20 });
  await until("a search lists its matches with no group names", async () => (await menu.locator(".note-menu-head").count()) === 0 && (await menu.locator(".note-menu-row").count()) === 1);
  await page.keyboard.press("Escape");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
});

journey("note: /to-do keeps the block menu open on To-do list, and Enter makes one (F435)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  await page.keyboard.type("/to-do", { delay: 20 });
  await page.locator(".note-menu-row.on", { hasText: "To-do list" }).waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Buy chalk");
  await until("a to-do with no slash left", async () => (await pm.locator("li", { hasText: "Buy chalk" }).count()) === 1 && !/\/to/.test((await pm.textContent()) ?? ""));
  // A word with a mark that no block answers is prose again.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("in /usr-local", { delay: 20 });
  await until("no menu once nothing answers", async () => (await page.locator(".note-menu").count()) === 0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
});

journey("note: ↓ at the end of a code block that ends the note makes a line under it (F434)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  await page.keyboard.type("/code", { delay: 20 });
  await page.locator(".note-menu-row.on", { hasText: "Code" }).waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.type("x = 1");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("after");
  await until("the words land under the block", async () => (await pm.locator("pre").textContent())?.trim() === "x = 1" && (await pm.locator("p", { hasText: "after" }).count()) === 1);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
});

journey("source note: a new table fits the side panel, its three columns whole (F440)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  await page.keyboard.type("/table");
  await page.locator(".note-menu-row.on", { hasText: "Table" }).waitFor();
  await page.keyboard.press("Enter");
  const box = page.locator(".note-editor .note-table");
  await box.waitFor();
  const over = await box.evaluate((e) => e.scrollWidth - e.clientWidth);
  if (over > 1) throw new Error(`the new table is ${over}px wider than the panel`);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
});

journey("note table: its controls let go when the table is deleted under them, and the / menu scrolling after throws nothing (F650)", async (page) => {
  const thrown: string[] = [];
  const onError = (e: Error) => void thrown.push(e.message);
  page.on("pageerror", onError);
  try {
  const pm = page.locator(".note-editor .ProseMirror").first();
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  // Two lines, then a table, so the table sits well into the note.
  await page.keyboard.type("A first line of the note.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/table");
  await page.locator(".note-menu-row.on", { hasText: "Table" }).waitFor();
  await page.keyboard.press("Enter");
  const cell = page.locator(".note-editor .note-table td, .note-editor .note-table th").first();
  await cell.waitFor();
  // The pointer rests on a cell: the table's + and ⋮⋮ show, holding where the table is.
  await cell.hover();
  await page.locator(".table-ctl").first().waitFor();
  // The table goes from under them (the pointer has not moved), and the / menu's list scrolls inside the note.
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  // A press on a control still drawn over the empty note lets go of them instead of asking for the table.
  const bar = page.locator(".table-ctl button").first();
  if (await bar.count()) await bar.click({ force: true }).catch(() => {});
  await page.keyboard.type("/", { delay: 20 });
  await page.locator(".note-menu").waitFor();
  for (let i = 0; i < 15; i++) await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  } finally {
    page.off("pageerror", onError);
  }
  if (thrown.length) throw new Error(`the page threw: ${thrown[0]}`);
  if (await page.locator(".table-ctl").count()) throw new Error("the table's controls still show with no table");
});

journey("note table: a right-click on a cell adds a row and deletes a column, and on words he selected keeps the Mac's own menu (real-use rounds 8 to 13)", async (page) => {
  const pm = page.locator(".note-editor .ProseMirror").first();
  const size = async () => `${await pm.locator(".note-table tr").count()}x${await pm.locator(".note-table tr").first().locator("th, td").count()}`;
  await openSource(page, AGENTS);
  await pm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await until("the note is empty", async () => ((await pm.textContent()) ?? "").trim() === "");
  await page.keyboard.type("/table");
  await page.locator(".note-menu-row.on", { hasText: "Table" }).waitFor();
  await page.keyboard.press("Enter");
  await pm.locator(".note-table td").first().waitFor();
  const was = await size();
  const [r, c] = was.split("x").map(Number) as [number, number];
  await page.keyboard.type("alpha");
  await pm.locator(".note-table td").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Insert row below" }).click();
  await until("a row more", async () => (await size()) === `${r + 1}x${c}`);
  await pm.locator(".note-table td").nth(1).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete column" }).click();
  await until("a column fewer", async () => (await size()) === `${r + 1}x${c - 1}`);
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z brings the column back", async () => (await size()) === `${r + 1}x${c}`);
  // Words he selected in a cell: the right-click is for them (Copy, Look Up), so ours stays away.
  const word = pm.locator(".note-table :is(td, th)", { hasText: "alpha" }).first();
  await word.dblclick({ position: { x: 26, y: 18 } });
  await until("the word is selected", () => page.evaluate(() => String(getSelection()) === "alpha"));
  await word.click({ button: "right" });
  await page.waitForTimeout(300);
  if (await page.getByRole("menuitem", { name: "Insert row below" }).count()) throw new Error("the table's menu opened over selected words");
});

journey("source note: a save that fails offers Try again, and pressing it saves his words without leaving the note (F999)", async (page) => {
  type W = { __ORE_FAIL?: object };
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  const { text: was } = (await ore("notes", item)) as { text: string };
  await openSource(page, AGENTS);
  await page.getByRole("tab", { name: "Source note" }).click();
  const note = page.getByRole("textbox", { name: "Source note", exact: true });
  await until("the note takes the caret", async () => (await note.click({ position: { x: 8, y: 8 } }), await note.evaluate((e) => e.contains(document.activeElement))));
  try {
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { notes: "The disk is full." }));
    await page.keyboard.press("Meta+ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Kept through a failed save.");
    const toast = page.locator(".toast").filter({ hasText: "Notes not saved: The disk is full." });
    await toast.last().waitFor();
    // It keeps failing as he types on: one toast, not one a pause.
    await page.keyboard.type(" And more.");
    await page.waitForTimeout(1500);
    if ((await toast.count()) !== 1) throw new Error(`${await toast.count()} toasts say the note isn't saved`);
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
    await toast.getByRole("button", { name: "Try again" }).click();
    await until("his words are in the note's file", async () => ((await ore("notes", item)) as { text: string }).text.includes("Kept through a failed save. And more."), 6000);
    await toast.waitFor({ state: "detached" });
    // A failure he does not answer: the next save that lands takes its toast away.
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { notes: "The disk is full." }));
    await note.click({ position: { x: 8, y: 8 } });
    await page.keyboard.press("Meta+ArrowDown");
    await page.keyboard.type(" Third.");
    await toast.waitFor();
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
    await page.keyboard.type(" Fourth.");
    await toast.waitFor({ state: "detached" });
    await until("the later words are in the file too", async () => ((await ore("notes", item)) as { text: string }).text.includes("Third. Fourth."), 6000);
  } finally {
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
    await page.keyboard.press("Escape");
    await ore("notes", item, `--set=${was}`);
  }
});

journey("source note: with the note still open, ⌘Z after archiving brings the source back and keeps what he wrote in the note (real-use round 5)", async (page) => {
  const title = `Archived with its note open ${Date.now()}`;
  await page.reload();
  await page.locator(".side-item").first().waitFor();
  await page.keyboard.press("Meta+n");
  await page.getByRole("textbox", { name: "Link, file path or text" }).fill(`# ${title}\n\nThis source is archived while its note is open.`);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  await until("the import has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
  const source = (await ore("ls") as { id: string; title: string }[]).find((i) => i.title === title)!;
  const note = async () => ((await ore("notes", source.id)) as { text: string }).text.trim();
  const archived = async () => (await ore("ls", "--archived") as { id: string }[]).some((i) => i.id === source.id);
  try {
    await page.getByRole("tab", { name: "Source note" }).click();
    await page.getByRole("textbox", { name: "Source note", exact: true }).click();
    await page.keyboard.type("Explain the gap before checking.");
    await until("the note autosaves", async () => (await note()) === "Explain the gap before checking.", 5000);
    // Back to the page's keys, the note left open beside it.
    await until("Esc leaves the note for the reader", async () => (await page.keyboard.press("Escape"), page.evaluate(() => !!document.activeElement?.closest(".reader-scroll"))));
    await page.keyboard.press("Meta+Shift+a");
    await until("the source is archived", archived);
    await until("the archive has settled", () => page.evaluate(() => !(window as unknown as { __ORE_PENDING: number }).__ORE_PENDING));
    await page.keyboard.press("Meta+z");
    await until("the first ⌘Z brings the source back", async () => !(await archived()), 6000);
    if ((await note()) !== "Explain the gap before checking.") throw new Error(`the first ⌘Z took the note's words instead: "${await note()}"`);
    await page.keyboard.press("Meta+z");
    await until("the next ⌘Z takes back the note's words", async () => (await note()) === "");
  } finally {
    await ore("archive", source.id).catch(() => {});
  }
});

journey("source note: N pressed while the note is still loading puts the caret in it once it is there (real-use round 5)", async (page) => {
  await page.reload();
  await openSource(page, TESTING);
  const editor = page.locator(".note-editor [contenteditable=true]").first();
  await page.locator(".note-editor").waitFor({ timeout: 3000 }).catch(() => {});
  if (await page.locator(".note-editor").count()) await page.keyboard.press("n");
  await until("the note is shut", async () => (await page.locator(".note-editor").count()) === 0);
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.locator(".home").waitFor();
  try {
    await hold(page, "notes");
    await openSource(page, TESTING);
    await page.keyboard.press("c");
    const tab = page.getByRole("tab", { name: "Collected" });
    await tab.focus();
    await until("the note is still loading from Collected", () => isHeld(page, "notes"));
    await page.keyboard.press("n");
    await page.locator(".mynotes-text .note-editor:empty").waitFor({ state: "attached" });
    await unhold(page, "notes");
    await editor.waitFor();
    await until("the caret is in the note once it has loaded", () => editor.evaluate((e) => e.contains(document.activeElement)), 4000);
  } finally {
    await unhold(page, "notes");
    if (!(await page.locator(".note-editor").count())) await page.keyboard.press("n");
  }
});
