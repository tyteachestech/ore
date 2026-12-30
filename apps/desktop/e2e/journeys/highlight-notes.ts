import { type Page } from "playwright";
import { AGENTS, awayAndBack, highlightMenu, hold, journey, loaded, openSource, ore, pointAt, release, select, settled, TESTING, until } from "../harness";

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
  // A menu's pick runs once the menu has closed: under way when it says so, its write still out (F2456).
  await page.locator(".toast", { hasText: "Highlight removed" }).waitFor();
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
  // Esc the moment Explain is there, before the page has drawn it: it closes Explain, not the source (F2593).
  await page.evaluate(() => new MutationObserver((_, seen) => {
    if (!document.querySelector('[role=dialog][aria-label^="Explain "]')) return;
    seen.disconnect();
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    document.documentElement.dataset.escaped = "1";
  }).observe(document.body, { childList: true, subtree: true }));
  await select(page, "aggregates");
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await highlightMenu(page, "aggregates", "Explain");
  await page.locator("html[data-escaped]").waitFor({ state: "attached" });
  await page.getByRole("dialog", { name: "Explain aggregates" }).waitFor({ state: "detached" });
  if (!(await page.locator(".doc").count())) throw new Error("Esc on Explain left the source");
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
  const before = await questions();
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
  // Reworded on his iPhone meanwhile, which this screen has not read.
  const asked = ((await ore("questions")) as { id: string; note?: string }[]).find((a) => !before.includes(a.note))!;
  await ore("annotate", asked.id, "--field", "question", "--note", "What does synthesise mean here?");
  await field.press("Enter");
  await until("the next ↵ saves the same words", async () => (await questions()).includes(reworded));
  // On a fast save the dialog closes before the control sweep gets a quiet frame to read the question icon.
  await page.evaluate(() => (window as unknown as { __controlsCheck: () => Promise<string[]> }).__controlsCheck());
  await learn.getByRole("button", { name: "Later" }).click();
  await learn.waitFor({ state: "detached" });
  // ⌘Z takes back the rewording.
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings back the question the rewording replaced", async () => (await questions()).includes("What does synthesise mean here?"));
  await page.keyboard.press("Meta+z");
  // The step before asked it in words the iPhone has since replaced: that question is not this screen's to take away.
  await page.locator(".toast").filter({ hasText: "Left as it is" }).waitFor();
  if (!(await questions()).includes("What does synthesise mean here?")) throw new Error("⌘Z took away a question reworded on another device");
  await ore("annotate", asked.id, "--status", "deleted");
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
