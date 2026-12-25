import { join } from "node:path";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { type Page } from "playwright";
import { AGENTS, BRIDGE, composing, duringReply, journey, loaded, noteSaved, openSource, ore, settled, TESTING, until } from "../harness";

journey("diagram: opens in a sheet centred over the window, ⇧⌘↵ gives it the full window and back, a click outside closes it, and a new one stays linked when its note closes under it", async (page) => {
  await openSource(page, AGENTS);
  const note = page.locator(".note-editor [contenteditable=true]").first();
  // Typed into the reader instead, "/diagram" would run its keys (A archives the source).
  await until("the note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  const sheet = page.locator(".diagram-scrim:not(.full) .diagram");
  await sheet.waitFor().catch(async (e) => {
    // Say where it went instead: a toast's error, or the screen it landed on.
    const seen = await page.evaluate(() => [...document.querySelectorAll("[role=status], [role=alert], .toast")].map((n) => n.textContent).join(" | "));
    throw new Error(`no diagram sheet (full window: ${await page.locator(".diagram-scrim.full").count()}, reader: ${await page.locator(".doc").count()}, says: ${seen || "nothing"}): ${(e as Error).message}`);
  });
  // The window's shape, 15% of it showing on every side (Tyler 2026-11-09).
  const vw = page.viewportSize()!;
  const r = (await sheet.boundingBox())!;
  const near = (a: number, b: number) => Math.abs(a - b) <= 2;
  if (!(near(r.x, vw.width * 0.15) && near(r.y, vw.height * 0.15) && near(r.width, vw.width * 0.7) && near(r.height, vw.height * 0.7)))
    throw new Error(`the sheet is ${JSON.stringify(r)} in a ${vw.width}×${vw.height} window`);
  const canvas = await sheet.locator(".draw").boundingBox();
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas!.x + 160, canvas!.y + 200);
  await page.mouse.down();
  await page.mouse.move(canvas!.x + 320, canvas!.y + 280, { steps: 5 });
  await page.mouse.up();
  await until("the note links it once it is saved", () => page.locator(".note-editor .note-diagram").count().then((n) => n === 1), 6000);
  // The note closes under it (the source closes, a quit): it still saves, and the link stays.
  await page.getByRole("tab", { name: "Collected" }).dispatchEvent("mousedown");
  await until("the drawing goes with its note", async () => (await page.locator(".diagram").count()) === 0);
  await page.getByRole("tab", { name: "Source note" }).click();
  await until("the link is still in the note", async () => (await page.locator(".note-editor .note-diagram-view > svg").count()) === 1);
  // A press whose drawing is redrawn before the release (the save landing) still opens it (F2210).
  const at = (await page.locator(".note-editor .note-diagram").boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.evaluate(() => {
    const v = document.querySelector(".note-editor .note-diagram-view")!;
    v.innerHTML = v.innerHTML;
  });
  await page.mouse.up();
  await sheet.waitFor();
  // A press whose preview is pushed out from under the pointer before the release (the previews above it
  // drawn as their reads land, after the app opens again) still opens it (F2214).
  await page.keyboard.press("Escape");
  await until("Esc closes it", async () => (await page.locator(".diagram").count()) === 0);
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.evaluate(() => void (document.querySelector<HTMLElement>(".note-editor .note-diagram")!.style.marginTop = `${innerHeight}px`));
  await page.mouse.up();
  await page.evaluate(() => void (document.querySelector<HTMLElement>(".note-editor .note-diagram")!.style.marginTop = ""));
  await sheet.waitFor({ timeout: 3000 });
  await until("the sheet takes the keys", () => page.evaluate(() => !!document.activeElement?.closest(".diagram")));
  await page.keyboard.press("Shift+Meta+Enter");
  const full = page.locator(".diagram-scrim.full .diagram");
  await full.waitFor();
  const f = (await full.boundingBox())!;
  if (!(near(f.x, 0) && near(f.width, vw.width) && near(f.y + f.height, vw.height))) throw new Error(`full window is ${JSON.stringify(f)}`);
  await page.keyboard.press("Shift+Meta+Enter");
  await sheet.waitFor();
  // Key down in the same frame as the click. WebKit can leave focus on the sheet until the next frame.
  const expand = page.getByRole("button", { name: "Full window" });
  const pos = (await expand.boundingBox())!;
  await page.mouse.move(pos.x + pos.width / 2, pos.y + pos.height / 2);
  // The sheet owns the keys even while the drawing is on its way. Check every stop in both
  // directions. A timer can bring focus back to the name after it has already left the window.
  const tabRound = async () => {
    const stops = sheet.locator(".diagram-name, .diagram-head button:enabled, .draw, .draw-tool:enabled");
    const n = await stops.count();
    await sheet.locator(".diagram-done").focus();
    const start = await stops.evaluateAll((els) => els.findIndex((el) => el === document.activeElement));
    if (start < 0) throw new Error("Done did not take focus");
    for (const dir of [1, -1]) {
      const key = dir === 1 ? "Tab" : "Shift+Tab";
      for (let i = 1; i <= n; i++) {
        await page.keyboard.press(key);
        const missed = await stops.nth((start + dir * i + n) % n).evaluate((el) =>
          document.hasFocus() && el === document.activeElement ? null : [el.outerHTML.slice(0, 100), document.activeElement?.outerHTML.slice(0, 100)]);
        if (missed) throw new Error(`${key} should reach ${missed[0]}, got ${missed[1]}`);
      }
    }
  };
  const name = sheet.locator(".diagram-name");
  await settled(page); // Let the previous preview finish before holding the next one.
  // Hold every reply. Closing refreshes the preview, whose cached read can otherwise
  // put the drawing straight back on screen before the next click.
  await duringReply(page, "diagram", async () => {
    await page.clock.install();
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(new Date(now + 100));
    try {
      await page.mouse.down();
      await page.mouse.up();
      await until("a click expands the sheet", async () => !!(await full.count()));
      await page.keyboard.press("Escape");
      await until("Esc immediately after a click closes the full window", async () => (await page.locator(".diagram").count()) === 0);
    } finally {
      await page.clock.resume();
    }
    await page.locator(".note-editor .note-diagram").click();
  }, async () => {
    await sheet.locator(".diagram-opening").waitFor();
    if (!(await sheet.evaluate((el) => el.contains(document.activeElement)))) throw new Error("Keys stayed behind the opening diagram");
    // ⇧⌘↵ on Done must expand the opening sheet too, without activating the button.
    await page.keyboard.press("Shift+Meta+Enter");
    await full.waitFor();
    await page.keyboard.press("Shift+Meta+Enter");
    await sheet.waitFor();
    await tabRound();
    await page.keyboard.press("Tab");
    await name.fill("part"); // Finish typing once the canvas arrives.
  });
  await sheet.locator(".draw").waitFor();
  await page.keyboard.type("ial");
  if ((await name.inputValue()) !== "partial") throw new Error(`Loading interrupted a rename at ${await name.inputValue()}`);
  await page.keyboard.press("Escape");
  await tabRound();
  // A right-click outside leaves it open.
  await page.mouse.click(vw.width * 0.05, vw.height * 0.9, { button: "right" });
  await Bun.sleep(200);
  if (!(await sheet.count())) throw new Error("a right-click outside closed it");
  await page.keyboard.press("Escape").catch(() => {});
  if (!(await sheet.count())) await page.locator(".note-editor .note-diagram").click();
  await sheet.waitFor();
  await page.mouse.click(vw.width * 0.05, vw.height * 0.9);
  await until("a click outside closes it", async () => (await page.locator(".diagram").count()) === 0);
  if (!(await page.locator(".doc").count())) throw new Error("the click outside reached the reader");
  // Its preview's right-click menu opens it, and takes it out of the note; ⌘Z puts it back.
  await page.locator(".note-editor .note-diagram").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open diagram" }).click();
  await sheet.waitFor();
  // The drawing loads, then takes the keys (a slow runner's Esc can land before it has them).
  await until("the opened drawing takes the keys", () => page.evaluate(() => !!document.activeElement?.closest(".diagram .draw")));
  await page.keyboard.press("Escape");
  await until("Esc closes it again", async () => (await page.locator(".diagram").count()) === 0);
  await page.locator(".note-editor .note-diagram").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove from note" }).click();
  await until("it leaves the note", async () => (await page.locator(".note-editor .note-diagram").count()) === 0);
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z puts it back", async () => (await page.locator(".note-editor .note-diagram").count()) === 1);
  // The preview is a small board: a drag pans it and doesn't open it, ⌘-scroll zooms, the fit button
  // brings it all back, and the edges resize it, kept in the note across a reload.
  const board = page.locator(".note-editor .note-diagram");
  await board.locator(".note-diagram-view > svg").waitFor();
  await board.scrollIntoViewIfNeeded();
  let b = (await board.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 20, { steps: 6 });
  await page.mouse.up();
  const shown = () => board.locator(".note-diagram-view").evaluate((e) => (e as HTMLElement).style.transform);
  await until("a drag pans the board", async () => (await shown()).includes("translate(60px, 20px)"));
  await Bun.sleep(200);
  if (await page.locator(".diagram").count()) throw new Error("a drag on the preview opened the diagram");
  await page.keyboard.down("ControlOrMeta");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("ControlOrMeta");
  await until("⌘-scroll zooms it", async () => /scale\((?!1\))/.test(await shown()));
  await board.locator(".note-diagram-fit").click();
  await until("the fit button brings it all back", async () => (await shown()) === "");
  if (await page.locator(".diagram").count()) throw new Error("the fit button opened the diagram");
  b = (await board.boundingBox())!;
  await page.mouse.move(b.x + b.width - 3, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 103, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(b.x + 40, b.y + b.height - 3);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + b.height + 117, { steps: 5 });
  await page.mouse.up();
  const size = async () => ((r) => [Math.round(r!.width), Math.round(r!.height)])(await board.boundingBox());
  const want = [Math.round(b.width - 100), Math.round(b.height + 120)];
  await until(`the edges resize it to ${want}`, async () => (await size()).join() === want.join());
  if (await page.locator(".diagram").count()) throw new Error("resizing opened the diagram");
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z takes the height back", async () => (await size()).join() === [want[0], Math.round(b.height)].join());
  await page.keyboard.press("Shift+ControlOrMeta+z");
  await until("⇧⌘Z puts it again", async () => (await size()).join() === want.join());
  await Bun.sleep(1500); // the note saves
  await page.reload();
  await openSource(page, AGENTS);
  await page.locator(".note-editor .note-diagram-view > svg").waitFor();
  await until("the size is kept in the note", async () => (await size()).join() === want.join());
});

/** Opens a source he has finished, from All sources' Done view. */
async function openDone(page: Page, title: string) {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("tab", { name: "Done" }).click();
  await page.locator(".row").filter({ hasText: title }).first().click();
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
}

/** Opens a new diagram from the note's / menu, in its sheet over the source, and draws a box in it. */
async function drawNew(page: Page, before?: () => Promise<void>) {
  const note = page.locator(".note-editor [contenteditable=true]").first();
  // On its first line: lower down may be a diagram already, which a click opens.
  await until("the note takes the caret", async () => (await note.click({ position: { x: 8, y: 8 } }), await note.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  const sheet = page.locator(".diagram");
  await sheet.waitFor();
  await before?.();
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas.x + 60, canvas.y + 120);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 200, canvas.y + 200, { steps: 5 });
  await page.mouse.up();
}

journey("diagram: a new one left before its first save comes back is linked once, and one whose save fails is kept with Try again or let go with its ×", async (page) => {
  type W = { __ORE_SLOW?: object; __ORE_FAIL?: object };
  await openDone(page, "The Story Spine"); // no journey above draws here (the last one in this file does, after)
  const drawings = page.locator(".note-editor .note-diagram-view > svg");
  // The first save is slow, and the note closes under the drawing right after (the source closes, a
  // quit; the sheet covers the tabs, so the tab is pressed from code).
  await drawNew(page, () => page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = { diagram: 1500 })));
  await page.getByRole("tab", { name: "Collected" }).dispatchEvent("mousedown");
  await page.getByRole("tab", { name: "Source note" }).click();
  await until("the note links the drawing once its save is back", async () => (await drawings.count()) === 1, 8000);
  await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = undefined));
  // The next one's save fails: it is kept, and Try again saves and links it.
  await drawNew(page, () => page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { diagram: "The disk is full." })));
  await page.getByRole("tab", { name: "Collected" }).dispatchEvent("mousedown");
  const alert = page.locator(".toast[role=alert]").filter({ hasText: "The disk is full." });
  await alert.waitFor();
  await Bun.sleep(9000); // past an error toast's 8 s: this one is the only way back to the drawing
  if (!(await alert.getByRole("button", { name: "Try again" }).count())) throw new Error("the toast holding the unsaved drawing went away");
  await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
  await alert.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("tab", { name: "Source note" }).click();
  await until("Try again saves and links it", async () => (await drawings.count()) === 2, 8000);
  await Bun.sleep(1200); // the note saves
  // A third one's save fails too, and he lets it go: its × closes the toast, and the drawing is gone.
  await drawNew(page, () => page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { diagram: "The disk is still full." })));
  await page.getByRole("tab", { name: "Collected" }).dispatchEvent("mousedown");
  const third = page.locator(".toast[role=alert]").filter({ hasText: "The disk is still full." });
  await third.waitFor();
  await third.getByRole("button", { name: "Dismiss" }).click();
  await until("its × closes the toast", async () => (await third.count()) === 0);
  await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = {}));
  await page.getByRole("tab", { name: "Source note" }).click();
  await page.reload();
  await openDone(page, "The Story Spine");
  await until("both are linked once each after a reload", async () => (await drawings.count()) === 2 && (await page.locator(".note-editor .note-diagram").count()) === 2);
});

journey("diagram: ⌘Z on a rename takes the file back with the link, ⇧⌘Z renames it again, and a reload keeps it", async (page) => {
  await openDone(page, "Notes on spaced repetition scheduling"); // no other journey draws here
  await drawNew(page);
  const board = page.locator(".note-editor .note-diagram");
  await until("the note links it once it is saved", async () => (await board.count()) === 1, 6000);
  const name = (await page.locator(".diagram-name").inputValue())!;
  await page.locator(".diagram-name").fill("not-this-name");
  await composing(page.locator(".diagram-name"));
  await page.keyboard.press("Escape"); // throws the edit away, never renames (D211)
  await until("Esc keeps the old name", async () => (await page.locator(".diagram-name").inputValue()) === name);
  await page.waitForTimeout(300);
  if ((await board.getAttribute("aria-label")) !== `Diagram ${name}, Enter or click opens it`) throw new Error("Esc renamed the diagram");
  await page.locator(".diagram-name").fill("spacing-map");
  await page.keyboard.press("Enter");
  const shows = (n: string) => async () => (await board.getAttribute("aria-label")) === `Diagram ${n}, Enter or click opens it` && (await board.locator(".note-diagram-view > svg").count()) === 1;
  await until("the link follows the rename", shows("spacing-map"));
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z puts the old name back, and the drawing with it", shows(name));
  await page.keyboard.press("Shift+ControlOrMeta+z");
  await until("⇧⌘Z renames it again, drawing and all", shows("spacing-map"));
  await Bun.sleep(1500); // the note saves
  await page.reload();
  await openDone(page, "Notes on spaced repetition scheduling");
  await until("a reload shows the same drawing under its new name", shows("spacing-map"));
  // A diagram can outlive its preview cache. Finish renaming while the saved drawing
  // and its preview are still on their way, before the editor knows it has a file.
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title.startsWith("Notes on spaced repetition scheduling"))!.id;
  const revision = async (n: string) => ((await ore("diagram", item, n)) as { rev: string | null }).rev;
  const before = await revision("spacing-map");
  await board.click();
  const sheet = page.locator(".diagram");
  await sheet.locator(".draw").waitFor();
  await settled(page);
  const field = sheet.locator(".diagram-name");
  await duringReply(page, "diagram", async () => {
    await sheet.locator(".diagram-done").click();
    await sheet.waitFor({ state: "detached" });
    await page.locator(".reader-scroll").focus(); // read the article, then click the preview
    await board.click();
  }, async () => {
    await sheet.locator(".diagram-opening").waitFor();
    await field.fill("Spacing after load");
    await field.press("Enter");
  });
  await sheet.locator(".draw").waitFor();
  await until("the committed name is applied", async () => (await field.inputValue()) === "spacing-after-load");
  if (!before || (await revision("spacing-map")) !== null || (await revision("spacing-after-load")) !== before)
    throw new Error("The name changed in the field without moving the saved drawing");
  await sheet.locator(".diagram-done").click();
  await sheet.waitFor({ state: "detached" });
  await until("the note links the drawing under the committed name", shows("spacing-after-load"));
  if (!(await page.locator(".note-editor [contenteditable=true]").first().evaluate((el) => el === document.activeElement)))
    throw new Error("Done left Undo outside the note that holds the renamed diagram");
  await page.keyboard.press("ControlOrMeta+z");
  await until("⌘Z takes back a rename entered while loading", shows("spacing-map"));
  await page.keyboard.press("Shift+ControlOrMeta+z");
  await until("⇧⌘Z puts the same drawing back under the new name", shows("spacing-after-load"));
  await noteSaved(page);
  await page.reload();
  await openDone(page, "Notes on spaced repetition scheduling");
  await until("the renamed drawing survives a reload", shows("spacing-after-load"));
});

journey("diagram: S styles at the pointer, keys stay on the canvas, Space never sticks, and Esc closes only the drawing", async (page) => {
  // The note is put back as it was: the drawing it leaves fills the note's middle, where the journeys after it click
  // to type (F158, F295 opened the drawing instead once this file ran on its own library).
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const { text: was } = (await ore("notes", item)) as { text: string };
  try {
    await openSource(page, TESTING); // no other journey draws here, so the diagram starts empty
    const note = page.locator(".note-editor [contenteditable=true]").first();
    await until("the note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
    await page.keyboard.press("Meta+ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/diagram");
    await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
    await page.keyboard.press("Enter");
    const draw = page.locator(".diagram .draw");
    await draw.focus();
    await page.keyboard.press("Shift+Meta+Enter");
    await page.locator(".diagram-scrim.full").waitFor();
    await draw.focus();
    const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
    await page.keyboard.press("r");
    await page.mouse.click(c.x + 500, c.y + 300);
    await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
    await page.locator(".draw-text").waitFor();
    // An empty label shows only the caret, no prompt text (Tyler 2026-11-07).
    if (await page.locator(".draw-text").getAttribute("placeholder")) throw new Error("a new label shows placeholder text");
    await page.keyboard.type("Memory");
    await page.keyboard.press("Enter");
    const boxes = () => page.locator(".diagram .draw-canvas > g rect").count();
    await until("the box is drawn", async () => (await boxes()) === 1);
    // A drawn box goes back to Select, as in Excalidraw (Tyler 2026-11-11); each tool shows its key against its icon.
    const boxTool = page.locator(".draw-tools").getByRole("button", { name: "Box" });
    const selectTool = page.locator(".draw-tools").getByRole("button", { name: "Select" });
    await until("drawing a box goes back to Select", async () => (await selectTool.getAttribute("aria-pressed")) === "true");
    if ((await boxTool.locator(".draw-key").textContent()) !== "R") throw new Error("the Box tool doesn't show its key");
    // S opens the style picker by the pointer; its keys restyle the selection and Esc closes only it.
    const rect = page.locator(".diagram .draw-canvas > g rect").first();
    await page.mouse.move(c.x + 640, c.y + 420);
    // A tap is a tap even when the app is busy as he presses it: here it is busy 400 ms before the key-up is read, as a
    // busy CI runner was, and a key-up read late counted as a hold that closed the picker (F2202).
    await page.evaluate(() => {
      const stall = (e: KeyboardEvent) => {
        if (e.key !== "s") return;
        removeEventListener("keyup", stall, true);
        const until = performance.now() + 400;
        while (performance.now() < until);
      };
      addEventListener("keyup", stall, true);
    });
    await page.keyboard.press("s");
    const quick = page.locator(".draw-quick");
    await quick.waitFor();
    await page.waitForTimeout(200);
    if (!(await quick.count())) throw new Error("a tap of S, read late, closed the picker it opened as a hold does");
    const qb = (await quick.boundingBox())!;
    if (Math.hypot(qb.x - (c.x + 640), qb.y + qb.height - (c.y + 420)) > 60) throw new Error(`the picker opened at ${qb.x},${qb.y}, not by the pointer`);
    await page.keyboard.press("2");
    await page.keyboard.press("Shift+4");
    await page.keyboard.press("e");
    await until("1–5, ⇧1–5 and Q W E restyle the box", async () => (await rect.getAttribute("stroke")) !== "#f2f1ec" && (await rect.getAttribute("fill")) !== "none" && (await rect.getAttribute("stroke-width")) === "4");
    await page.keyboard.press("Escape");
    await until("Esc closes the picker, the box stays picked", async () => (await quick.count()) === 0 && (await page.locator(".diagram .sr-only[aria-live]").textContent()) === "Selected: Memory");
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes back the last change", async () => (await rect.getAttribute("stroke-width")) === "2");
    // Held down, S closes its picker as it is let go (Blender's pie).
    await page.keyboard.down("s");
    await quick.waitFor();
    await page.waitForTimeout(450);
    await page.keyboard.up("s");
    await until("a held S closes its picker on release", async () => (await quick.count()) === 0);
    // Picking a colour by click must not take the keys away from the drawing (Excalidraw).
    await page.keyboard.press("s");
    await quick.locator(".draw-swatch").nth(1).click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");
    await until("Backspace after a swatch click still deletes the box", async () => (await boxes()) === 0);
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings it back", async () => (await boxes()) === 1);
    // Z X C set the line in the picker (dashed for a weak link); a custom colour is one undo step and hands the keys back.
    await page.keyboard.press("s");
    await page.keyboard.press("x");
    await until("X makes the line dashed", async () => !!(await rect.getAttribute("stroke-dasharray")));
    const before = await rect.getAttribute("stroke");
    await quick.locator(".draw-custom").first().click();
    const hex = page.locator(".draw-colour input");
    await until("the custom colour picker takes the caret", async () => hex.evaluate((e) => e === document.activeElement));
    await hex.fill("7048e8");
    await until("a typed hex restyles the box as the canvas shows it", async () => (await rect.getAttribute("stroke")) === "#af8dff");
    await page.keyboard.press("Escape");
    await until("Esc closes only the colour picker", async () => (await page.locator(".draw-colour").count()) === 0 && (await page.locator(".diagram").count()) === 1);
    await until("the custom swatch shows the colour in use", async () => (await quick.locator(".draw-custom").first().getAttribute("aria-pressed")) === "true");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+z");
    await until("⌘Z takes the whole custom colour back in one step", async () => (await rect.getAttribute("stroke")) === before);
    // With several selected, a click on one of them picks just that one (Figma, Excalidraw).
    await page.mouse.click(c.x + 500, c.y + 300);
    await page.keyboard.press("Meta+d");
    await page.keyboard.press("Meta+a");
    const selected = () => page.locator(".diagram .sr-only[aria-live]").textContent();
    await until("⌘A picks both", async () => (await selected())?.includes("Memory, Memory") ?? false);
    await page.mouse.click(c.x + 500, c.y + 300);
    await until("a click on one of them picks it alone", async () => (await selected()) === "Selected: Memory");
    // Space held while focus leaves (the name field, another app) must not leave the canvas panning.
    await page.keyboard.down(" ");
    await page.locator(".diagram-name").focus();
    await page.keyboard.up(" ");
    await page.keyboard.press("Escape");
    await draw.focus();
    await until("the canvas is not stuck panning", async () => !(await draw.evaluate((e) => e.classList.contains("panning"))));
    await page.locator(".note-editor .note-diagram").waitFor({ timeout: 6000 }); // autosaved, so Esc has nothing to write
    await page.keyboard.press("Escape"); // clears the selection
    await page.keyboard.press("Escape"); // Done
    await until("Esc closes the drawing", async () => (await page.locator(".diagram").count()) === 0);
    await Bun.sleep(300);
    if (!(await page.locator(".doc").count())) throw new Error("Esc closed the source as well as the drawing");
  } finally {
    // Off the note first, so no save of its own lands after this one; a journey that failed with the drawing open stays there.
    await page.getByRole("button", { name: /^All sources/ }).click({ timeout: 2000 }).then(() => loaded(page), () => {});
    await ore("notes", item, `--set=${was}`);
  }
});

journey("diagram: editing picks the whole label, a run of nudges is one undo step, undo re-selects, and a one-click arrow dropped with Esc leaves the Select tool", async (page) => {
  await openSource(page, "A very long title about the neuroscience"); // no other journey draws here, so the note's click lands on text, not a diagram
  const note = page.locator(".note-editor [contenteditable=true]").first();
  await until("the note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  await page.keyboard.press("Shift+Meta+Enter");
  await page.locator(".diagram-scrim.full").waitFor();
  await draw.focus();
  const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
  await page.keyboard.press("r");
  await page.mouse.click(c.x + 500, c.y + 300);
  await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
  await page.locator(".draw-text").waitFor();
  await page.keyboard.type("Memory");
  await page.keyboard.press("Enter");
  const summary = () => page.locator("#draw-summary").textContent();
  const selected = () => page.locator(".diagram .sr-only[aria-live]").textContent();
  await until("the box is labelled", async () => (await summary()) === "Memory");
  // Enter on the box opens its label with all of it selected, so typing replaces it (Excalidraw, Figma).
  await page.keyboard.press("Enter");
  const range = await page.locator(".draw-text").evaluate((t: HTMLTextAreaElement) => [t.selectionStart, t.selectionEnd]);
  if (range[0] !== 0 || range[1] !== 6) throw new Error(`editing selected ${range[0]}–${range[1]} of "Memory", not all of it`);
  await page.keyboard.type("Sleep");
  await page.keyboard.press("Enter");
  await until("typing replaced the label", async () => (await summary()) === "Sleep");
  // Five nudges, one ⌘Z: back where it started (Figma).
  const rect = page.locator(".diagram .draw-canvas > g rect");
  const x0 = Number(await rect.getAttribute("x"));
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await until("the box moved 5", async () => Number(await rect.getAttribute("x")) === x0 + 5);
  await page.keyboard.press("Meta+z");
  await until("one ⌘Z takes back the whole run", async () => Number(await rect.getAttribute("x")) === x0);
  // ⌘Z after a delete brings the box back selected, so the next key acts on it.
  await page.keyboard.press("Backspace");
  await until("Backspace deletes it", async () => (await rect.count()) === 0);
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings it back selected", async () => (await rect.count()) === 1 && (await selected()) === "Selected: Sleep");
  // An arrow started with a click and dropped with Esc leaves no arrow and the Select tool, as a finished one does.
  await page.keyboard.press("Escape");
  await page.keyboard.press("a");
  await page.mouse.click(c.x + 900, c.y + 600);
  await page.keyboard.press("Escape");
  const tool = () => page.locator(".draw-tool[aria-pressed=true]").first().getAttribute("aria-label");
  await until("the dropped arrow is gone", async () => (await page.locator(".diagram .draw-canvas > g path").count()) === 0);
  await until("the tool is Select again", async () => (await tool()) === "Select");
  // In the picker, A D F set which way a selected arrow points: one-way, both ways, no heads.
  await page.keyboard.press("a");
  await page.mouse.move(c.x + 900, c.y + 600);
  await page.mouse.down();
  await page.mouse.move(c.x + 1000, c.y + 600, { steps: 5 });
  await page.mouse.up();
  const paths = () => page.locator(".diagram .draw-canvas > g path").count();
  await until("the arrow is drawn", async () => (await paths()) > 0);
  const oneWay = await paths();
  await page.keyboard.press("s");
  await page.locator(".draw-quick").waitFor();
  await page.keyboard.press("d");
  await until("D gives it a head at both ends", async () => (await paths()) === oneWay + 1);
  await page.keyboard.press("f");
  await until("F takes both heads off", async () => (await paths()) === oneWay - 1);
  await page.keyboard.press("a");
  await until("A makes it one-way again", async () => (await paths()) === oneWay);
  await page.keyboard.press("Escape");
});

journey("diagram: a drawn box is left selected under Select, a tool key picks that tool, Enter labels it, the right-click menu cuts, copies and pastes, and a line near level lands level", async (page) => {
  await openSource(page, TESTING);
  const note = page.locator(".note-editor [contenteditable=true]").first();
  // An earlier journey's drawing can still be open, or open as the source loads: Done closes it first.
  await until("the note takes the caret", async () => {
    if (await page.locator(".diagram").count()) await page.locator(".diagram-done").click();
    // On the first line's words, not the middle of the note, where a diagram's preview would take the click.
    await note.locator("p", { hasText: /\w/ }).first().click({ timeout: 1000 }).catch(() => {});
    return !(await page.locator(".diagram").count()) && (await note.evaluate((e) => e.contains(document.activeElement)));
  });
  // A new line after a paragraph of words: either end of the note may already be a diagram another journey drew.
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
  const rects = page.locator(".diagram .draw-canvas > g rect");
  const tool = () => page.locator(".draw-tool[aria-pressed=true]").first().getAttribute("aria-label");
  // Drag a box: it is left selected with its handles, as in Excalidraw and tldraw, and a tool's key picks that tool
  // instead of typing into a label (Tyler 2026-12-12: R, a box, then O gave a box labelled "o"). Enter labels it.
  await page.keyboard.press("r");
  await page.mouse.move(c.x + 200, c.y + 150);
  await page.mouse.down();
  await page.mouse.move(c.x + 260, c.y + 190, { steps: 4 });
  await page.mouse.move(c.x + 340, c.y + 230, { steps: 4 });
  await page.mouse.up();
  await until("the drawn box is selected, its handles and + showing", async () => (await page.locator(".diagram .draw-plus").count()) > 0);
  if (await page.locator(".draw-text").count()) throw new Error("drawing a box opened its label");
  await page.keyboard.press("o");
  await until("O picks the ellipse", async () => (await tool()) === "Ellipse");
  if ((await page.locator(".diagram .draw-canvas > g text").allTextContents()).join("")) throw new Error("O typed into the box's label");
  await page.keyboard.press("v");
  await page.mouse.click(c.x + 270, c.y + 190);
  await page.keyboard.press("Enter");
  await page.locator(".draw-text").waitFor();
  await page.keyboard.type("Concept");
  await page.keyboard.press("Enter");
  await until("the box is labelled", async () => (await page.locator(".diagram .draw-canvas > g text").allTextContents()).join("").includes("Concept"));
  await until("the tool is Select", async () => (await tool()) === "Select");
  // A click on the box picks it; it never draws a second one over it. (Its label opened clear of the style panel,
  // which may have panned the view: the box is found where it is now.)
  await page.keyboard.press("Escape");
  const bx = (await rects.first().boundingBox())!;
  const on = { x: bx.x + 12, y: bx.y + 12 };
  await page.mouse.click(on.x, on.y);
  await until("the click selects the box", async () => (await page.locator(".diagram .sr-only[aria-live]").textContent()) === "Selected: Concept");
  // The labelled box's style panel (its longest: label rows too) shows with no setting and no S, as Excalidraw's does, and ends above the zoom bar.
  const panel = (await page.locator(".diagram .draw-style").boundingBox().catch(() => null));
  if (!panel) throw new Error("the selected box shows no style panel");
  const zoomBar = (await page.locator(".diagram .draw-zoom").boundingBox())!;
  if (panel.y + panel.height > zoomBar.y) throw new Error(`the style panel runs under the zoom bar: ends ${panel.y + panel.height}, bar at ${zoomBar.y}`);
  if ((await rects.count()) !== 1) throw new Error(`a click on the drawn box made ${await rects.count()} boxes`);
  // Right-click: Copy, then Paste on empty canvas makes a second box; Cut takes one away.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.mouse.click(on.x, on.y, { button: "right" });
  await page.getByRole("menuitem", { name: /^Copy\b(?! style| as)/ }).click();
  await until("Copy puts the box on the clipboard", async () => (await page.evaluate(() => navigator.clipboard.readText())).includes("excalidraw/clipboard"));
  await page.mouse.click(c.x + 700, c.y + 500, { button: "right" });
  await page.getByRole("menuitem", { name: /^Paste\b(?! style)/ }).click();
  await until("Paste makes a copy", async () => (await rects.count()) === 2);
  await page.mouse.click(on.x, on.y, { button: "right" });
  await page.getByRole("menuitem", { name: /^Cut\b/ }).click();
  await until("Cut takes the box away", async () => (await rects.count()) === 1);
  // A line drawn 2° off level lands level, with a guide through it while the drag lasts (Tyler 2026-11-11); ⌘ draws it as is.
  const lines = page.locator(".diagram .draw-canvas > g path");
  const lineAt = async (dy: number, mod?: string) => {
    const n = await lines.count();
    await page.keyboard.press("l");
    if (mod) await page.keyboard.down(mod);
    await page.mouse.move(c.x + 200, c.y + 400);
    await page.mouse.down();
    await page.mouse.move(c.x + 300, c.y + 400 + dy / 2, { steps: 4 });
    await page.mouse.move(c.x + 400, c.y + 400 + dy, { steps: 4 });
    const guide = await page.locator(".draw-angle-guide").count();
    await page.mouse.up();
    if (mod) await page.keyboard.up(mod);
    await until("the line is drawn", async () => (await lines.count()) > n);
    if (await page.locator(".draw-angle-guide").count()) throw new Error("the angle guide stayed after the drag");
    const ys = [...((await lines.last().getAttribute("d")) ?? "").matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => Number(m[2]));
    return { guide, flat: ys.length >= 2 && Math.abs(ys[0]! - ys.at(-1)!) < 0.01 };
  };
  const snapped = await lineAt(7);
  if (!snapped.guide || !snapped.flat) throw new Error(`a line 2° off level: guide ${snapped.guide}, level ${snapped.flat}`);
  const free = await lineAt(7, "Meta");
  if (free.guide || free.flat) throw new Error("⌘ still snapped the line level");
  const steep = await lineAt(40);
  if (steep.guide || steep.flat) throw new Error("a line 11° off level was snapped");
  // A double-click on a selected arrow's middle opens its label, as in Excalidraw; it no longer adds a bend there.
  await page.keyboard.press("a");
  await page.mouse.move(c.x + 560, c.y + 100);
  await page.mouse.down();
  await page.mouse.move(c.x + 710, c.y + 100, { steps: 4 });
  await page.mouse.move(c.x + 860, c.y + 100, { steps: 4 });
  await page.mouse.up();
  await until("the arrow is drawn and selected", async () => (await tool()) === "Select");
  await page.mouse.dblclick(c.x + 710, c.y + 100);
  await page.locator(".draw-text").waitFor({ timeout: 2000 }).catch(() => { throw new Error("a double-click on the arrow's middle opened no label"); });
  await page.keyboard.type("strengthens");
  await page.keyboard.press("Enter");
  await until("the arrow is labelled", async () => (await page.locator(".diagram .draw-canvas > g text").allTextContents()).join("").includes("strengthens"));
}, "chromium"); // Chromium: Playwright can grant the clipboard only there

journey("diagram: a selected box's + makes the next linked node, and an elbow's middle drags and stays", async (page) => {
  await openSource(page, TESTING);
  const note = page.locator(".note-editor [contenteditable=true]").first();
  await until("the note takes the caret", async () => {
    if (await page.locator(".diagram").count()) await page.locator(".diagram-done").click();
    await note.locator("p", { hasText: /\w/ }).first().click({ timeout: 1000 }).catch(() => {});
    return !(await page.locator(".diagram").count()) && (await note.evaluate((e) => e.contains(document.activeElement)));
  });
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".diagram .draw").focus();
  const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
  const summary = () => page.locator(".diagram .sr-only[aria-live]").textContent();
  await page.keyboard.press("r");
  await page.mouse.click(c.x + 200, c.y + 150);
  await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
  await page.keyboard.type("Memory");
  await page.keyboard.press("Enter");
  // The + on the right of the selected box makes a linked node there, its label open (FigJam's quick create, Tyler 2026-11-11).
  const plus = page.locator('.draw-plus[data-dir="right"]');
  await plus.waitFor();
  const pb = (await plus.boundingBox())!;
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.locator(".draw-text").waitFor();
  await page.keyboard.type("Sleep");
  await page.keyboard.press("Enter");
  await until("Sleep is linked from Memory", async () => (await page.locator(".diagram .draw-canvas > g text").allTextContents()).join(" ").includes("Sleep") && (await page.locator(".diagram .draw-canvas > g path").count()) >= 1);
  if (await page.locator('.draw-plus[data-dir="left"]').count()) throw new Error("a + sits on the side the link arrives on");
  // A box drawn just under Sleep: Sleep's lower + would sit on it and take its click, so it isn't shown (Codex sweep 3).
  const sleepBox = (await page.locator(".diagram .draw-canvas > g rect").nth(1).boundingBox())!;
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  await page.mouse.click(sleepBox.x + sleepBox.width / 2, sleepBox.y + sleepBox.height + 50);
  await page.keyboard.press("Escape");
  await page.mouse.click(sleepBox.x + 10, sleepBox.y + 10);
  await until("Sleep is selected again", async () => (await summary()) === "Selected: Sleep");
  if (await page.locator('.draw-plus[data-dir="down"]').count()) throw new Error("a + sits on the box under it");
  await page.mouse.click(sleepBox.x + sleepBox.width / 2, sleepBox.y + sleepBox.height + 50);
  await page.keyboard.press("Backspace");
  await page.mouse.click(sleepBox.x + 10, sleepBox.y + 10);
  // Move Sleep down, make the link an elbow, and drag its middle segment: it stays where it was put.
  for (let i = 0; i < 6; i++) await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Escape");
  const link = page.locator(".diagram .draw-canvas > g path").first();
  const lb = (await link.boundingBox())!;
  await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
  // The style panel shows for the picked link, as Excalidraw's does (Tyler 2026-12-12).
  await page.locator(".draw-style").getByRole("button", { name: "Elbow" }).click();
  const handle = page.locator(".draw-elbow-handle");
  await handle.waitFor();
  const hb = (await handle.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 - 20, hb.y + hb.height / 2, { steps: 4 });
  await page.mouse.move(hb.x + hb.width / 2 - 40, hb.y + hb.height / 2, { steps: 4 });
  await page.mouse.up();
  const moved = (await handle.boundingBox())!;
  if (Math.abs(moved.x - (hb.x - 40)) > 3) throw new Error(`the elbow's middle went back: ${hb.x} → ${moved.x}`);
});

journey("diagram: align and space from keys and the picker, drags snap to edges and equal gaps (⌘ off), and a node goes with its links", async (page) => {
  await openSource(page, "A very long title about the neuroscience");
  // The editing journey leaves a diagram at the note's end: open it if the preview has rendered, else make one.
  await page.locator(".note-editor [contenteditable=true]").first().waitFor();
  const drawn = page.locator(".note-editor .note-diagram").first();
  if (await drawn.waitFor({ timeout: 1500 }).then(() => true, () => false)) await drawn.click();
  else {
    const note = page.locator(".note-editor [contenteditable=true]").first();
    await until("the note takes the caret", async () => (await note.click(), await note.evaluate((e) => e.contains(document.activeElement))));
    await page.keyboard.press("Meta+ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/diagram");
    await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
    await page.keyboard.press("Enter");
  }
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  if (!(await page.locator(".diagram-scrim.full").count())) await page.keyboard.press("Shift+Meta+Enter");
  await page.locator(".diagram-scrim.full").waitFor();
  await draw.focus();
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Meta+Digit0");
  const c = (await page.locator(".diagram .draw-canvas").boundingBox())!;
  const rects = page.locator(".diagram .draw-canvas > g rect");
  const box = async (x: number, y: number, label: string) => {
    await page.keyboard.press("r");
    await page.mouse.click(c.x + x, c.y + y);
    await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
    await page.locator(".draw-text").waitFor();
    await page.keyboard.type(label);
    await page.keyboard.press("Enter");
  };
  const drag = async (x1: number, y1: number, x2: number, y2: number, mod?: string) => {
    if (mod) await page.keyboard.down(mod);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x1 + 4, y1 + 4);
    await page.mouse.move(x2, y2, { steps: 10 });
  };
  const drop = async (mod?: string) => {
    await page.mouse.up();
    if (mod) await page.keyboard.up(mod);
  };
  const attr = async (i: number, a: string) => Number(await rects.nth(i).getAttribute(a));
  await box(300, 300, "A");
  await box(600, 420, "B");
  await until("two boxes", async () => (await rects.count()) === 2);
  // ⌥V and ⌥H align centres (Excalidraw's keys); the Align row in the picker does the same by click.
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Alt+v");
  await until("⌥V aligns the centres vertically", async () => (await attr(0, "y")) === (await attr(1, "y")));
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it back", async () => (await attr(0, "y")) !== (await attr(1, "y")));
  await page.keyboard.press("s");
  const quick = page.locator(".draw-quick");
  await quick.waitFor();
  await quick.getByRole("button", { name: "Align top" }).click();
  await until("Align top in the picker lines up the tops", async () => (await attr(0, "y")) === (await attr(1, "y")));
  if (await quick.getByRole("button", { name: "Space evenly across" }).count()) throw new Error("Space evenly shows with only two picked");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // Three in a row: ⌥⇧H spaces them evenly.
  await box(1000, 300, "C");
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Alt+Shift+h");
  const xs = async () => (await Promise.all([0, 1, 2].map((i) => attr(i, "x")))).sort((p, q) => p - q);
  await until("⌥⇧H spaces the gaps evenly", async () => { const v = await xs(); return Math.abs(v[1]! - v[0]! - (v[2]! - v[1]!)) < 1; });
  await page.keyboard.press("Escape");
  // A drag that stops a few pixels from another box's edge snaps to it, with a guide while it does; ⌘ holds it off.
  const b = (await rects.nth(1).boundingBox())!;
  const cBox = (await rects.nth(2).boundingBox())!;
  const dx = b.x + 4 - cBox.x; // C's left edge 4 px right of B's
  await drag(cBox.x + 40, cBox.y + 40, cBox.x + 40 + dx, cBox.y + 40 + 200);
  await until("a guide shows while snapped", async () => (await page.locator(".draw-overlay line[stroke='var(--accent)']").count()) > 0);
  await drop();
  await until("C snapped to B's left edge", async () => (await attr(2, "x")) === (await attr(1, "x")));
  await page.keyboard.press("Meta+z");
  await drag(cBox.x + 40, cBox.y + 40, cBox.x + 40 + dx, cBox.y + 40 + 200, "Meta");
  await drop("Meta");
  await until("⌘ keeps it where it was dropped", async () => Math.abs((await attr(2, "x")) - (await attr(1, "x")) - 4) < 1);
  await page.keyboard.press("Meta+z");
  // Dragged on past B at about the gap between A and B, C takes that gap exactly, with the two spans shown.
  const a = (await rects.nth(0).boundingBox())!;
  const gap = (await attr(1, "x")) - ((await attr(0, "x")) + 160); // in scene units (a bounding box adds the stroke)
  const want = b.x + b.width + gap;
  await drag(cBox.x + 40, cBox.y + 40, cBox.x + 40 + (want + 3 - cBox.x), cBox.y + 40);
  await until("two gap spans show", async () => (await page.locator(".draw-overlay path[stroke='var(--accent)']").count()) === 2);
  await drop();
  await until("C sits the same gap after B", async () => Math.abs((await attr(2, "x")) - ((await attr(1, "x")) + 160 + gap)) < 0.5);
  // Copy style carries the label's size (Tyler 4b): B's label made large, then pasted onto A.
  await page.mouse.click(b.x + 40, b.y + 40);
  await page.keyboard.press("s");
  await quick.getByRole("button", { name: "More" }).click();
  await quick.getByRole("button", { name: "Large", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+Meta+c");
  await page.mouse.click(a.x + 40, a.y + 40);
  await page.keyboard.press("Alt+Meta+v");
  await until("A's label takes B's size", async () => (await page.locator(".diagram .draw-canvas > g text").first().getAttribute("font-size")) === "28");
  // A labelled box stops at its longest word (1a): C's label wraps after "Retrieval", never inside it.
  const cc = (await rects.nth(2).boundingBox())!;
  await page.mouse.click(cc.x + 40, cc.y + 40);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Retrieval practice");
  await page.keyboard.press("Enter");
  await drag(cc.x + cc.width + 3, cc.y + cc.height / 2, cc.x + 20, cc.y + cc.height / 2);
  await drop();
  await until("the box stays as wide as its longest word", async () => { const w = await attr(2, "width"); return w > 90 && w < 150; });
  const bb = (await rects.nth(1).boundingBox())!;
  // A node made with Tab and left with nothing on it or its link goes with the link (3b); a deleted node takes its links (2b).
  const summary = () => page.locator("#draw-summary").textContent();
  const before = await summary();
  await page.keyboard.press("Tab");
  await page.locator(".draw-text").waitFor();
  await page.mouse.click(c.x + 1100, c.y + 700);
  await until("the empty node and its link are gone", async () => (await summary()) === before);
  await page.keyboard.press("a");
  await drag(a.x + 40, a.y + 40, (await rects.nth(1).boundingBox())!.x + 40, bb.y + 40);
  await drop();
  await until("an arrow joins A to B", async () => (await summary())?.includes("→") ?? false);
  await page.mouse.click(a.x + 40, a.y + 40);
  await page.keyboard.press("Backspace");
  await until("deleting A takes the arrow with it", async () => !(await summary())?.includes("→") && (await rects.count()) === 2);
});

journey("diagram: a new one named before its first save, then drawn at once, is saved under that name and its link opens it (F990)", async (page) => {
  await openDone(page, "The Story Spine");
  // The check that the name is free is slow, as on a busy Mac: the drawing's first save comes meanwhile.
  await page.route(/\/ore$/, async (route) => {
    const args = JSON.parse(route.request().postData() ?? "{}").args as string[] | undefined;
    if (args?.[0] === "diagram" && args.at(-1) === "story-shape") await new Promise((ok) => setTimeout(ok, 1200));
    await route.fallback();
  });
  try {
    await drawNew(page, async () => {
      await page.locator(".diagram-name").fill("story-shape");
      await page.keyboard.press("Enter");
    });
    await page.waitForTimeout(1600);
  } finally {
    await page.unroute(/\/ore$/);
  }
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  // The note has other diagrams by now: this one is found by its name.
  const board = page.locator('.note-editor .note-diagram[aria-label="Diagram story-shape, Enter or click opens it"]');
  await until("the note links it by its name, with the drawing", async () => (await board.locator(".note-diagram-view > svg").count()) === 1, 6000);
  await Bun.sleep(1500); // the note saves
  await page.reload();
  await openDone(page, "The Story Spine");
  await until("a reload still shows the drawing under its name", async () => (await board.locator(".note-diagram-view > svg").count()) === 1, 6000);
});

journey("diagram: a diagram block copied from one note and pasted into another brings its drawing, never an empty one (F991)", async (page) => {
  // Story Spine's note holds story-shape, drawn by the journey above.
  await openDone(page, "The Story Spine");
  const board = page.locator('.note-editor .note-diagram[aria-label="Diagram story-shape, Enter or click opens it"]');
  await until("the drawing shows", async () => (await board.locator(".note-diagram-view > svg").count()) === 1, 6000);
  await board.hover();
  await page.locator(".block-handle").getByRole("button", { name: "Block actions" }).click();
  await page.keyboard.press("Escape"); // the block stays picked, for the keys
  const copied = await page.locator(".note-editor .ProseMirror").first().evaluate((el) => {
    const dt = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }));
    return { text: dt.getData("text/plain"), html: dt.getData("text/html") };
  });
  if (!copied.html.includes("story-shape")) throw new Error(`the copy holds no diagram: ${copied.html.slice(0, 200)}`);
  await openDone(page, "Notes on spaced repetition scheduling");
  const pm = page.locator(".note-editor .ProseMirror").first();
  // Focused, not clicked: this note holds a diagram of its own, and in CI's layout a click on its text opened that.
  await pm.evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await until("the note has the caret", () => pm.evaluate((e) => e.contains(document.activeElement) || e === document.activeElement));
  await pm.evaluate((el, c) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", c.text);
    dt.setData("text/html", c.html);
    // On the editor itself: in WebKit the caret's node can be outside it a moment after the click, and a paste
    // there goes to the page, which adds it as a source.
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, copied);
  // The preview reads the file beside this note: the drawing shows only once it is copied here, under its own name.
  const pasted = page.locator('.note-editor .note-diagram[aria-label="Diagram story-shape, Enter or click opens it"]');
  await until("the pasted block shows the drawing, not an empty one", async () => (await pasted.locator(".note-diagram-view > svg").count()) === 1, 6000);
});

journey("note: a whole note copied into another brings its picture and its drawing, also when the app was reopened in between (real-use round 11)", async (page) => {
  const list = (await ore("ls")) as { id: string; title: string }[];
  const from = list.find((i) => i.title === "The Story Spine")!.id;
  const to = list.find((i) => i.title.startsWith("Notes on spaced repetition scheduling"))!.id;
  // Story Spine's note gets a drawing and a picture.
  const scene = JSON.stringify({ type: "excalidraw", version: 2, elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width: 160, height: 70 }], appState: {}, files: {} });
  const set = await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["diagram", from, "round-eleven", "--set", "--json"], stdin: scene }) });
  if (!set.ok) throw new Error(await set.text());
  await ore("diagram", from, "round-eleven", "--link");
  const file = join(mkdtempSync(join(tmpdir(), "ore-copy-")), "Round eleven.png");
  writeFileSync(file, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  const src = ((await ore("notes", from, "--attach", file)) as { attached: string }).attached;
  await ore("notes", from, "--append", `![](${src})`, "--heading", "Pictures");
  // The note it goes into has a picture of its own under the same file name: another picture (real-use round 12).
  const own = join(mkdtempSync(join(tmpdir(), "ore-copy-")), "Round eleven.png");
  writeFileSync(own, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
  const kept = ((await ore("notes", to, "--attach", own)) as { attached: string }).attached;
  await ore("notes", to, "--append", `![](${kept})`, "--heading", "Its own picture");
  await openDone(page, "The Story Spine");
  const pm = page.locator(".note-editor .ProseMirror").first();
  await until("the picture shows", async () => (await pm.locator("img.note-image").count()) >= 1, 6000);
  await pm.evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  const copied = await pm.evaluate((el) => {
    const dt = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }));
    return { text: dt.getData("text/plain"), html: dt.getData("text/html") };
  });
  if (!copied.html.includes("round-eleven") || !copied.html.includes(src)) throw new Error(`the copy holds no diagram or no picture: ${copied.html.slice(0, 300)}`);
  // The clipboard outlives the app: quit, reopen, paste.
  await page.reload();
  await loaded(page);
  await openDone(page, "Notes on spaced repetition scheduling");
  const note = page.locator(".note-editor .ProseMirror").first();
  await note.evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await until("the note has the caret", () => note.evaluate((e) => e.contains(document.activeElement) || e === document.activeElement));
  const paste = () => note.evaluate((el, c) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", c.text);
    dt.setData("text/html", c.html);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, copied);
  // A picture that can't be copied (the disk, offline): nothing is pasted, or its link would show this note's own
  // picture of the same file name (real-use round 13). Pasted again, it goes in.
  const before = await note.evaluate((el) => el.querySelectorAll("img").length);
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { notes: "Attachment disk unavailable" }));
  await paste();
  await page.locator(".toast").filter({ hasText: "Nothing was pasted" }).waitFor({ timeout: 5000 });
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  if ((await note.evaluate((el) => el.querySelectorAll("img").length)) !== before) throw new Error("a paste whose picture could not be copied still went in");
  await note.evaluate((el) => (el as HTMLElement).focus());
  await paste();
  const drawn = page.locator('.note-editor .note-diagram[aria-label="Diagram round-eleven, Enter or click opens it"]');
  await until("the pasted drawing shows, not an empty one", async () => (await drawn.locator(".note-diagram-view > svg").count()) === 1, 8000);
  // Every picture the saved note links is a file beside it.
  const missing = async () => {
    const n = (await ore("notes", to)) as { text: string; dir: string };
    const links = [...n.text.matchAll(/!\[[^\]]*\]\((images\/[^)\s]+)\)/g)].map((m) => m[1]!);
    return links.length ? links.filter((l) => !existsSync(join(n.dir, decodeURI(l)))).join(" ") : "no picture linked yet";
  };
  await until("the pasted picture's file is beside the note it was pasted into", async () => (await missing()) === "", 8000).catch(async () => { throw new Error(`pictures linked with no file: ${await missing()}`); });
  const pictures = async () => [...((await ore("notes", to)) as { text: string }).text.matchAll(/!\[[^\]]*\]\((images\/[^)\s]+)\)/g)].map((m) => m[1]!).sort().join(" ");
  await until("its own picture keeps its link, and the pasted one has a name of its own", async () => (await pictures()) === [kept, kept.replace(".png", "-2.png")].sort().join(" "), 8000).catch(async () => { throw new Error(`the note links ${await pictures()}`); });
  await until("the pasted picture shows", () => note.evaluate((el) => [...el.querySelectorAll<HTMLImageElement>("img.note-image")].every((i) => i.naturalWidth > 0)), 6000);
});

journey("diagram: a big map copied and pasted lands at once, not after seconds (F992)", async (page) => {
  await openDone(page, "The Story Spine");
  await drawNew(page);
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  // 208 boxes in a tree, as the tester's map: each line a link.
  const links = Array.from({ length: 207 }, (_, i) => `N${Math.floor(i / 3)} -> N${i + 1}`).join("\n");
  const fire = (kind: "copy" | "paste", text = "") =>
    page.evaluate(([k, t]) => {
      const dt = new DataTransfer();
      if (t) dt.setData("text/plain", t);
      document.dispatchEvent(new ClipboardEvent(k, { clipboardData: dt, bubbles: true, cancelable: true }));
      return dt.getData("text/plain");
    }, [kind, text] as const);
  const shapes = () => page.locator(".diagram .draw-canvas > g > *").count();
  await fire("paste", links);
  await until("the map is drawn", async () => (await shapes()) > 400, 15000);
  const before = await shapes();
  await draw.focus();
  await page.keyboard.press("Meta+a");
  const copied = await fire("copy");
  if (copied.length < 10000) throw new Error("the copy holds no map");
  // Timed in the page: from the paste to the frame after it, when the copies are on screen.
  const ms = await page.evaluate(async (t) => {
    const at = performance.now();
    const dt = new DataTransfer();
    dt.setData("text/plain", t);
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return performance.now() - at;
  }, copied);
  await until("the copies are drawn", async () => (await shapes()) > before * 1.8, 20000);
  if (ms > 2000) throw new Error(`pasting ${before} drawn shapes took ${Math.round(ms)} ms`);
  await page.keyboard.press("Escape");
});

journey("diagram: a new one renamed, closed and its note's panel left at once keeps its link on the renamed file (F1016)", async (page) => {
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  // The rename is slow, as on a busy Mac: Done and the panel's tab come before it lands.
  await page.route(/\/ore$/, async (route) => {
    const args = JSON.parse(route.request().postData() ?? "{}").args as string[] | undefined;
    if (args?.[0] === "diagram" && args.includes("--rename")) await new Promise((ok) => setTimeout(ok, 1500));
    await route.fallback();
  });
  try {
    await drawNew(page);
    await page.locator(".diagram-name").fill("left-at-once");
    await page.keyboard.press("Enter");
    await page.getByRole("tab", { name: "Collected" }).dispatchEvent("mousedown");
    await until("the drawing goes with its note", async () => (await page.locator(".diagram").count()) === 0);
    await Bun.sleep(4000);
  } finally {
    await page.unroute(/\/ore$/);
  }
  const note = ((await ore("notes", item)) as { text: string }).text;
  if (!note.includes("diagrams/left-at-once.excalidraw")) throw new Error(`the note's file should link the renamed drawing: ${note.slice(-300)}`);
  await page.reload();
  await openDone(page, "The Story Spine");
  await page.getByRole("tab", { name: "Source note" }).click();
  const board = page.locator('.note-editor .note-diagram[aria-label="Diagram left-at-once, Enter or click opens it"]');
  await until("after a reload the note shows the drawing under its new name", async () => (await board.locator(".note-diagram-view > svg").count()) === 1, 6000);
});

journey("diagram: a paste while a drawing is open goes into the drawing only, never into the note under it (F1015)", async (page) => {
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const draw = page.locator(".diagram .draw");
  await draw.focus();
  const name = await page.locator(".diagram-name").inputValue();
  const copied = await page.evaluate(() => {
    const dt = new DataTransfer();
    document.querySelector(".diagram .draw")!.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }));
    return dt.getData("text/plain");
  });
  if (!copied.includes("excalidraw/clipboard")) throw new Error(`the copy holds no box: ${copied.slice(0, 120)}`);
  // WebKit sends a paste to where the selection is, and that is still the note he opened the drawing from.
  await page.locator(".note-editor .ProseMirror").first().evaluate((el, text) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, copied);
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  await Bun.sleep(1500); // the note saves
  const note = ((await ore("notes", item)) as { text: string }).text;
  if (note.includes("excalidraw/clipboard")) throw new Error("the copied boxes were written into the note as text");
  const boxes = ((await ore("diagram", item, name)) as { scene: { elements: { type: string }[] } }).scene.elements.filter((e) => e.type === "rectangle").length;
  if (boxes !== 2) throw new Error(`the drawing should hold the box and its pasted copy, has ${boxes}`);
});

journey("diagram: boxes whose save failed are still in the drawing after the app is opened again, and are saved then (F1014)", async (page) => {
  type W = { __ORE_FAIL?: object };
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const name = await page.locator(".diagram-name").inputValue();
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  const board = page.locator(`.note-editor .note-diagram[aria-label="Diagram ${name}, Enter or click opens it"]`);
  await until("the note shows it", async () => (await board.locator(".note-diagram-view > svg").count()) === 1, 6000);
  await Bun.sleep(1500); // the note saves
  const boxes = async () => ((await ore("diagram", item, name)) as { scene: { elements: { type: string }[] } }).scene.elements.filter((e) => e.type === "rectangle").length;
  // He comes back to it and the disk is full: the second box is not saved, and the app is quit before Retry.
  await board.click();
  const sheet = page.locator(".diagram");
  await sheet.waitFor();
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  const box = async (x: number) => {
    await sheet.locator(".draw").focus();
    await page.keyboard.press("r");
    await page.mouse.move(canvas.x + x, canvas.y + 240);
    await page.mouse.down();
    await page.mouse.move(canvas.x + x + 90, canvas.y + 320, { steps: 5 });
    await page.mouse.up();
  };
  // One box saves in this sitting first: the kept boxes are told from the file as this sitting wrote it.
  await box(260);
  await until("the second box is saved", async () => (await boxes()) === 2, 8000);
  await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { diagram: "The disk is full." }));
  await box(400);
  await sheet.locator(".diagram-failed").waitFor({ timeout: 6000 });
  if ((await boxes()) !== 2) throw new Error("the failed save should have written nothing");
  await page.reload(); // the fault goes with the page
  await openDone(page, "The Story Spine");
  // The note's other previews are drawn as their reads land and push this one down: pressed before they all
  // have, the press can land where it was, not where it is (F2257).
  await until("every preview in the note is drawn", () => page.evaluate(() => {
    const all = [...document.querySelectorAll(".note-editor .note-diagram")];
    return all.length > 0 && all.every((d) => d.querySelector(".note-diagram-view > svg"));
  }), 8000);
  await board.click();
  await sheet.waitFor();
  await until("the box is saved now", async () => (await boxes()) === 3, 8000);
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  await page.reload();
  if ((await boxes()) !== 3) throw new Error("the drawing should keep every box");
});

journey("diagram: Done says Saving while a slow save lands, and a drawing opened again still undoes what was drawn before it closed (F1019, F1017)", async (page) => {
  type W = { __ORE_SLOW?: object };
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const name = await page.locator(".diagram-name").inputValue();
  const sheet = page.locator(".diagram");
  await Bun.sleep(1600); // the first save
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas.x + 260, canvas.y + 240);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 380, canvas.y + 320, { steps: 5 });
  await page.mouse.up();
  await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = { diagram: 2500 }));
  await page.locator(".diagram-done").click();
  await until("Done says it is saving", async () => /Saving/.test((await page.locator(".diagram-done").textContent().catch(() => "")) ?? ""), 1500);
  await until("then it closes", async () => (await sheet.count()) === 0, 6000);
  await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = undefined));
  const boxes = async () => ((await ore("diagram", item, name)) as { scene: { elements: { type: string }[] } }).scene.elements.filter((e) => e.type === "rectangle").length;
  if ((await boxes()) !== 2) throw new Error("both boxes should be saved");
  // He checks the source, changes his mind and opens it again: ⌘Z still takes the second box back.
  await page.locator(`.note-editor .note-diagram[aria-label="Diagram ${name}, Enter or click opens it"]`).click();
  await sheet.waitFor();
  await until("Undo is still offered", async () => await sheet.getByRole("button", { name: "Undo" }).isEnabled(), 3000);
  await sheet.locator(".draw").focus();
  await page.keyboard.press("Meta+z");
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await sheet.count()) === 0, 6000);
  if ((await boxes()) !== 1) throw new Error(`⌘Z after reopening should take the second box back, the file holds ${await boxes()}`);
});

journey("diagram: after its name is committed or cancelled the drawing takes the keys again, so R picks Box and Esc closes it (real-use round 10)", async (page) => {
  await openDone(page, "The Story Spine");
  await drawNew(page);
  const sheet = page.locator(".diagram");
  await Bun.sleep(1600); // the first save
  await sheet.getByRole("button", { name: "Select" }).first().click();
  const name = sheet.locator(".diagram-name");
  await name.click();
  await name.fill("keys after a name");
  await page.keyboard.press("Enter");
  await until("the rename lands", async () => (await name.inputValue()) === "keys-after-a-name", 4000);
  await Bun.sleep(300);
  await page.keyboard.press("r");
  await until("R picks Box after Enter in the name", async () => (await sheet.locator('.draw-tool[aria-label^="Box"], .draw-tool[aria-label^="Rectangle"]').first().getAttribute("aria-pressed")) === "true", 2000);
  // A slow rename that lands after he has gone on leaves the keys where he took them: it moved them to the drawing
  // mid-label, and the rest of his words ran as shortcuts (real-use round 14).
  await sheet.getByRole("button", { name: "Select" }).first().click();
  await name.click();
  await name.fill("slow to land");
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW: Record<string, number> }).__ORE_SLOW = { diagram: 900 }));
  await page.keyboard.press("Enter");
  await sheet.getByRole("button", { name: "Select" }).first().focus();
  await until("the slow rename lands", async () => (await name.inputValue()) === "slow-to-land", 5000);
  await page.evaluate(() => ((window as unknown as { __ORE_SLOW: Record<string, number> }).__ORE_SLOW = {}));
  await Bun.sleep(300);
  if (!(await sheet.getByRole("button", { name: "Select" }).first().evaluate((b) => b === document.activeElement))) throw new Error("the rename landing took the keys from where he had gone");
  // Esc in the name throws the edit away and gives the keys back too: the next Esc closes the diagram.
  await sheet.getByRole("button", { name: "Select" }).first().click();
  await name.click();
  await name.fill("thrown away");
  await page.keyboard.press("Escape");
  if ((await name.inputValue()) !== "slow-to-land") throw new Error("Esc should keep the old name");
  await page.keyboard.press("Escape");
  await until("Esc closes the diagram", async () => (await sheet.count()) === 0, 6000);
});

journey("diagram: after Tab on a box the field says its words label the link, and the next one says they name the box (real-use round 10)", async (page) => {
  await openDone(page, "The Story Spine");
  await drawNew(page);
  const sheet = page.locator(".diagram");
  await sheet.locator(".draw").focus();
  const c = (await sheet.locator(".draw-canvas").boundingBox())!;
  await page.keyboard.press("r");
  await page.mouse.click(c.x + 200, c.y + 150);
  await page.keyboard.press("Enter"); // a drawn shape is left selected: Enter labels it
  await page.keyboard.type("Memory");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const field = sheet.locator(".draw-text");
  await until("the link's field says what it is", async () => (await field.getAttribute("placeholder").catch(() => null)) === "Link label, ↵ to skip");
  const box = (await field.boundingBox())!;
  const need = await field.evaluate((e) => e.scrollWidth);
  if (need > Math.ceil(box.width) + 1) throw new Error(`the cue is cut: it needs ${need}px of ${box.width}`);
  await page.keyboard.press("Enter");
  await until("the box's field says what it is", async () => (await field.getAttribute("placeholder").catch(() => null)) === "Idea");
  await page.keyboard.type("Recall");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await sheet.locator(".diagram-done").click();
});

journey("diagram: a drawing saved elsewhere while it is open here keeps both sets of changes, and says so (real-use round 10)", async (page) => {
  // Two windows on one diagram: the second to save wrote its whole scene over the first one's additions.
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const name = await page.locator(".diagram-name").inputValue();
  const sheet = page.locator(".diagram");
  await Bun.sleep(1600); // the first save
  // The other window adds an ellipse and saves, as it would: on the file it opened.
  const there = (await ore("diagram", item, name)) as { rev: string; scene: { elements: { id: string; type: string }[] } };
  const box = there.scene.elements.find((e) => e.type === "rectangle")!;
  const scene = { ...there.scene, elements: [...there.scene.elements, { ...box, id: "from-the-other-window", type: "ellipse", x: 900, y: 600 }] };
  const sent = await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["diagram", item, name, "--set", "--rev", there.rev, "--json"], stdin: JSON.stringify(scene) }) });
  if (!sent.ok) throw new Error(`the other window's save failed: ${await sent.text()}`);
  // He draws a second box here, in a window that never saw the ellipse.
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas.x + 260, canvas.y + 240);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 380, canvas.y + 320, { steps: 5 });
  await page.mouse.up();
  const kinds = async () => ((await ore("diagram", item, name)) as { scene: { elements: { type: string }[] } }).scene.elements.map((e) => e.type).sort().join(" ");
  await until("the file holds both windows' shapes", async () => (await kinds()) === "ellipse rectangle rectangle", 8000).catch(async () => { throw new Error(`the file holds ${await kinds()}`); });
  await page.locator(".toast").filter({ hasText: "Both sets of changes are kept" }).waitFor();
  // ⌘Z still takes back his own last change, the second box, and keeps what the other window drew (real-use round 11).
  await sheet.locator(".draw").focus();
  await until("Undo is still offered after the merge", async () => await sheet.getByRole("button", { name: "Undo" }).isEnabled(), 3000);
  await page.keyboard.press("Meta+z");
  await until("⌘Z took his box back and kept the ellipse", async () => (await kinds()) === "ellipse rectangle", 8000).catch(async () => { throw new Error(`after ⌘Z the file holds ${await kinds()}`); });
  await page.keyboard.press("Shift+Meta+z");
  // What he sees is what is saved, and the next change builds on it.
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await sheet.count()) === 0, 6000);
  if ((await kinds()) !== "ellipse rectangle rectangle") throw new Error(`after Done the file holds ${await kinds()}`);
});

journey("diagram: a drawing renamed elsewhere while it is open here is followed: what he draws next is saved in the renamed file, never an unlinked one (real-use round 11)", async (page) => {
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const name = await page.locator(".diagram-name").inputValue();
  const sheet = page.locator(".diagram");
  // The note may link drawings of the journeys above too.
  const links = async () => (((await ore("notes", item)) as { text: string }).text.match(/diagrams\/[a-z0-9-]+/g) ?? []).map((l) => l.slice(9)).filter((l) => l === name || l === "renamed-elsewhere").join(" ");
  await until("the drawing and the note's link to it are saved", async () => (await links()) === name && !!((await ore("diagram", item, name)) as { scene: unknown }).scene, 8000);
  // The other window renames it, link and all.
  await ore("diagram", item, name, "--rename", "renamed-elsewhere");
  await ore("diagram", item, "renamed-elsewhere", "--link", "--was", name);
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas.x + 260, canvas.y + 240);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 380, canvas.y + 320, { steps: 5 });
  await page.mouse.up();
  const boxes = async (n: string) => ((await ore("diagram", item, n)) as { scene: { elements: { type: string }[] } | null }).scene?.elements.filter((e) => e.type === "rectangle").length ?? -1;
  await until("his new box is saved in the renamed file", async () => (await boxes("renamed-elsewhere")) === 2, 8000).catch(async () => { throw new Error(`the renamed file holds ${await boxes("renamed-elsewhere")} boxes, a file under the old name ${await boxes(name)}`); });
  if ((await boxes(name)) !== -1) throw new Error("a file came back under the old name, which no note links");
  // The note read again with its new link may have closed the sheet; still open, it shows the new name.
  if (await sheet.count()) {
    const shown = await page.locator(".diagram-name").inputValue({ timeout: 1000 }).catch(() => "renamed-elsewhere");
    if (shown !== "renamed-elsewhere") throw new Error(`the sheet still shows ${shown}`);
    await page.locator(".diagram-done").click({ timeout: 1000 }).catch(() => {});
  }
  await until("the sheet is closed", async () => (await sheet.count()) === 0, 6000);
  if ((await boxes("renamed-elsewhere")) !== 2 || (await boxes(name)) !== -1) throw new Error("closing it moved the drawing");
  await until("the note links the renamed file once, and the old name no more", async () => (await links()) === "renamed-elsewhere", 6000).catch(async () => { throw new Error(`the note links: ${await links()}`); });
});

journey("diagram: a saved drawing he emptied and closed still undoes the clearing when opened again", async (page) => {
  // Real-use round 9 (historian): ⌘A, Delete, Done left a 0-element file and, opened again, no Undo: the history
  // of a drawing closed empty was dropped, which was meant for a new one never drawn in.
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const name = await page.locator(".diagram-name").inputValue();
  const sheet = page.locator(".diagram");
  await Bun.sleep(1600); // the first save
  const done = async () => {
    await page.locator(".diagram-done").click();
    await until("Done closes it", async () => (await sheet.count()) === 0, 6000);
  };
  const open = async () => {
    await page.locator(`.note-editor .note-diagram[aria-label="Diagram ${name}, Enter or click opens it"]`).click();
    await sheet.waitFor();
    await sheet.locator(".draw").focus();
  };
  const shapes = async () => ((await ore("diagram", item, name)) as { scene: { elements: unknown[] } }).scene.elements.length;
  await done();
  const had = await shapes();
  if (!had) throw new Error("the new drawing should have been saved with its box");
  await open();
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Delete");
  await done();
  if (await shapes()) throw new Error(`the emptied drawing still holds ${await shapes()}`);
  await open();
  await until("Undo is still offered on the emptied drawing", async () => await sheet.getByRole("button", { name: "Undo" }).isEnabled(), 3000);
  await page.keyboard.press("Meta+z");
  await done();
  if ((await shapes()) !== had) throw new Error(`⌘Z after reopening should bring the ${had} back, the file holds ${await shapes()}`);
});

journey("diagram: in a drawing just made, a box whose save failed is still there after the app is opened again, and is saved then (real-use round 5)", async (page) => {
  type W = { __ORE_FAIL?: object };
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  await drawNew(page);
  const sheet = page.locator(".diagram");
  const name = await page.locator(".diagram-name").inputValue();
  const boxes = async () => ((await ore("diagram", item, name).catch(() => null)) as { scene?: { elements: { type: string }[] } } | null)?.scene?.elements.filter((e) => e.type === "rectangle").length ?? 0;
  // Its first save lands, and it stays open: never closed and opened again, as F1014's drawing was.
  await until("the first box is saved", async () => (await boxes()) === 1, 8000);
  await Bun.sleep(1500); // the note saves its link
  await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { diagram: "The disk is full." }));
  const canvas = (await sheet.locator(".draw").boundingBox())!;
  await sheet.locator(".draw").focus();
  await page.keyboard.press("r");
  await page.mouse.move(canvas.x + 400, canvas.y + 240);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 490, canvas.y + 320, { steps: 5 });
  await page.mouse.up();
  await sheet.locator(".diagram-failed").waitFor({ timeout: 6000 });
  await page.waitForTimeout(600);
  if ((await boxes()) !== 1) throw new Error("the failed save should have written nothing");
  await page.reload(); // the fault goes with the page
  await openDone(page, "The Story Spine");
  await page.locator(`.note-editor .note-diagram[aria-label="Diagram ${name}, Enter or click opens it"]`).click();
  await sheet.waitFor();
  await until("the second box is back and saved now", async () => (await boxes()) === 2, 8000);
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
});

journey("diagram: a paste while a new drawing is still opening is not written into the note under it, and the sheet says it is opening (real-use round 6)", async (page) => {
  await openDone(page, "The Story Spine");
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === "The Story Spine")!.id;
  const note = page.locator(".note-editor [contenteditable=true]").first();
  await until("the note takes the caret", async () => (await note.click({ position: { x: 8, y: 8 } }), await note.evaluate((e) => e.contains(document.activeElement))));
  await page.keyboard.press("Meta+ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/diagram");
  await page.locator(".note-menu-row.on").filter({ hasText: "Diagram" }).waitFor();
  await page.evaluate(() => void ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { diagram: 1500 }));
  await page.keyboard.press("Enter");
  const sheet = page.locator(".diagram");
  await sheet.waitFor();
  if (await sheet.locator(".draw").count()) throw new Error("the canvas is up before its file was read");
  await sheet.getByText("Opening…").waitFor();
  const stopped = await page.locator(".note-editor .ProseMirror").first().evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", '{"type":"excalidraw/clipboard","elements":[]}');
    const e = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  });
  await sheet.locator(".draw").waitFor();
  await page.evaluate(() => void delete (window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW);
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  await Bun.sleep(1500); // the note saves
  const text = ((await ore("notes", item)) as { text: string }).text;
  if (!stopped || text.includes("excalidraw/clipboard")) throw new Error("the paste went into the note under the opening drawing");
});

journey("diagram: its preview in a note is a Tab stop that says Enter opens it, and Enter does (F1197)", async (page) => {
  await openDone(page, "The Story Spine");
  const board = page.locator(".note-editor .note-diagram").first();
  if (!(await board.count())) {
    await drawNew(page);
    await page.locator(".diagram-done").click();
    await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  }
  await board.waitFor();
  if ((await board.getAttribute("tabindex")) !== "0") throw new Error("the diagram's preview is out of the Tab order");
  if (!/Enter/.test((await board.getAttribute("aria-label")) ?? "")) throw new Error("nothing says Enter opens the diagram");
  await board.focus();
  await page.keyboard.press("Enter");
  await until("Enter on the preview opens the diagram", async () => (await page.locator(".diagram").count()) === 1);
  await page.locator(".diagram-done").click();
  await until("Done closes it", async () => (await page.locator(".diagram").count()) === 0);
  if (!(await board.evaluate((el) => el === document.activeElement))) throw new Error("Done lost the preview that had the keyboard");
});
