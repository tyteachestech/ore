import { join } from "node:path";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { updateItemMeta } from "../../../../packages/core/src/items";
import { duringReply, atRest, fadedEdges, AGENTS, awayAndBack, BRIDGE, hold, isHeld, itemFile, journey, LIB, loaded, openSource, ore, release, select, settled, TESTING, until, longPassages, textFile } from "../harness";
import { type Locator, type Page } from "playwright";

journey("reader width: a recording's transcript keeps about the column an article gets in a narrow pane (D207)", async (page) => {
  await page.setViewportSize({ width: 1180, height: 800 });
  const width = () => page.locator(".doc").evaluate((el) => el.getBoundingClientRect().width);
  await openSource(page, TESTING);
  const article = await width();
  await openSource(page, "Lecture 4");
  await page.locator(".page.video").waitFor();
  const transcript = await width();
  if (transcript < article - 20) throw new Error(`transcript column ${transcript}px, article ${article}px at the same window`);
});

journey("reader width: a line holds about 66 characters at any text size, in Charter or Geist (D207)", async (page) => {
  const para = "Spacing your practice over days instead of cramming it into one evening tends to produce memories that last longer, because each return to the material comes after some forgetting has begun, and the effort of pulling it back strengthens the trace more than an easy repeat would. ";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# Measure check\n\n${para.repeat(8)}`);
  await page.keyboard.press("Enter");
  const p = page.locator(".doc p").filter({ hasText: "Spacing your practice" }).first();
  await p.waitFor();
  // Mean characters per full line (the last line of the paragraph is left out).
  const perLine = () => p.evaluate((el) => {
    const n = el.firstChild!;
    const s = n.textContent ?? "";
    const r = document.createRange();
    const lines: number[] = [];
    let top: number | null = null, count = 0;
    for (let i = 0; i < s.length; i++) {
      r.setStart(n, i); r.setEnd(n, i + 1);
      const box = r.getClientRects()[0];
      if (!box) continue;
      const y = Math.round(box.top);
      if (top !== null && y !== top) { lines.push(count); count = 0; }
      top = y; count++;
    }
    return lines.reduce((a, b) => a + b, 0) / lines.length;
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  try {
    for (const font of ["charter", "geist"]) {
      for (const size of [14, 17, 22]) {
        await page.evaluate(([f, px]) => {
          document.documentElement.dataset.font = f as string;
          document.documentElement.style.setProperty("--read-size", `${px}px`);
        }, [font, size] as const);
        if (font === "geist") {
          // Geist ships with the app, so its count here is the count on the Mac.
          const chars = await perLine();
          if (chars < 60 || chars > 72) throw new Error(`${font} at ${size}px: ${chars.toFixed(1)} characters a line, want about 66`);
        } else {
          // Linux has no macOS Charter (its Bitstream twin sets narrower), so check the column is 31 of its em,
          // the width measured on the Mac to hold about 66.
          const em = await p.evaluate((el) => el.closest(".doc")!.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
          if (Math.abs(em - 31) > 0.2) throw new Error(`charter at ${size}px: column is ${em.toFixed(2)}em, want 31`);
        }
      }
    }
  } finally {
    await page.evaluate(() => {
      document.documentElement.dataset.font = "charter";
      document.documentElement.style.setProperty("--read-size", "17px");
    });
  }
});

journey("PDF footnote: its mark shows the note on hover, and bold stays bold", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(join(import.meta.dir, "../../../../packages/core/test/fixtures/intake/files/hazards.pdf"));
  await page.keyboard.press("Enter");
  const doc = page.locator(".doc");
  await doc.locator("strong", { hasText: "remember" }).waitFor();
  // The page's notes are under its shut Notes row (D386); the mark shows one without opening it.
  await doc.locator(".notes > .front-head").first().waitFor();
  await doc.locator("a.fn").first().hover();
  await page.locator(".tip.note").getByText("We are not suggesting that people are irrational").waitFor();
  await page.mouse.move(5, 5);
  await page.locator(".tip.note").waitFor({ state: "detached" });
});

journey("footnote: a long note's hover preview shows all of it (only a highlight note's is cut to six lines)", async (page) => {
  const note = "The note goes on at length, as a book's notes do, so the preview has to hold every line of it. ".repeat(9) + "The last words.";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# Notes at length\n\nA claim that needs a note.[^1] Then more text.\n\n[^1]: ${note}\n`);
  await page.keyboard.press("Enter");
  await page.locator(".doc a.fn").first().hover();
  const tip = page.locator(".tip.note");
  await tip.getByText("The last words.", { exact: false }).waitFor();
  const cut = await tip.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  if (cut) throw new Error("the footnote's preview is cut short");
});

journey("reimport twice, then ⌘Z twice: each Undo puts back the version its reimport replaced, with the removed highlight; a question whose passage went says so (F362, F364)", async (page) => {
  const KETTLE = "The copper kettle whistles before the water boils.";
  const ASKED = "Questions make learners examine the evidence carefully.";
  const nb = (md: string) => JSON.stringify({ cells: [{ cell_type: "markdown", metadata: {}, source: md }], metadata: {}, nbformat: 4, nbformat_minor: 5 });
  const V0 = `# Reimport undo study\n\n## First section\n\nA learner studies birds beside a quiet river.\n\n## Second section\n\n${KETTLE}\n\n${ASKED}\n\nThe last paragraph stays as it is.\n`;
  const file = join(mkdtempSync(join(tmpdir(), "ore-e2e-nb-")), "reimport-undo-study.ipynb");
  writeFileSync(file, nb(V0));
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(file);
  await page.keyboard.press("Enter");
  const doc = page.locator(".doc");
  await doc.getByText(KETTLE).waitFor();
  const item = ((await ore("ls")) as { id: string; title: string; dir: string }[]).find((i) => i.title === "Reimport undo study")!;
  const removed = await ore("highlight", item.id, "--exact", KETTLE, "--intent", "keep", "--note", "Keep this kettle note.") as { id: string };
  const question = await ore("highlight", item.id, "--exact", ASKED, "--intent", "question", "--note", "How strong is the evidence?") as { id: string };
  await ore("notes", item.id, `--set=[Kettle ↗](ore:item/${item.id}#highlight-${removed.id})\n\n[Kinds of evidence ↗](ore:item/${item.id}#highlight-${question.id})\n\n“${ASKED}”`);
  const kept = join(item.dir, "source.ipynb");
  const reimport = async (md: string, says?: string) => {
    writeFileSync(kept, nb(md));
    await page.getByRole("button", { name: "Source actions" }).first().click();
    await page.getByRole("menuitem", { name: "Reimport" }).click();
    if (says) await page.locator(".toast", { hasText: says }).waitFor();
    await settled(page);
  };
  await page.reload();
  await openSource(page, "Reimport undo study");
  const V1 = V0.replace(`${KETTLE}\n\n${ASKED}\n\n`, "");
  await reimport(V1, "1 highlight is no longer in it, so it was removed. A question’s passage is no longer in it; the question is kept");
  await reimport(V1.replace("## First section", "## Updated first section"));
  await doc.getByText("Updated first section").waitFor();

  // Following the saved links distinguishes a question that lost its passage from a removed highlight.
  await page.getByRole("tab", { name: "Source note" }).click();
  const note = page.locator(".mynotes-text .ProseMirror");
  await note.getByText("Kinds of evidence ↗").click();
  const missing = page.locator(".toast", { hasText: "Find the words and mark them again." });
  await missing.waitFor();
  const firstNotice = await missing.getAttribute("data-id");
  await note.getByText("Kettle ↗").click();
  await page.locator(".toast", { hasText: "highlight was removed" }).waitFor();

  // The question is kept, and the way to where it was asked says its passage is gone instead of doing nothing.
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.locator(".qp-row", { hasText: "How strong is the evidence?" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Show where it was asked" }).click();
  // This action must answer too, without stacking the same warning on top of its earlier copy.
  await missing.and(page.locator(`:not([data-id="${firstNotice}"])`)).waitFor();
  if ((await missing.count()) !== 1 || !(await missing.innerText()).includes("no longer in this source")) throw new Error("the missing passage left a stack of identical warnings");

  await doc.getByText("The last paragraph stays as it is.").click();
  await page.keyboard.press("Meta+z");
  await doc.getByText("First section", { exact: true }).waitFor();
  await settled(page);
  if (await doc.getByText(KETTLE).count()) throw new Error("the first ⌘Z went past the second reimport");
  await page.keyboard.press("Meta+z");
  await doc.getByText(KETTLE).waitFor();
  await settled(page);
  if (await doc.getByText("Updated first section").count()) throw new Error("the second ⌘Z brought back the newer version");
  const ann = ((await ore("show", item.id, "--annotations")) as { annotations: { exact: string; note?: string; status: string }[] }).annotations.find((a) => a.exact === KETTLE);
  if (ann?.status === "deleted" || ann?.note !== "Keep this kettle note.") throw new Error(`the removed highlight did not come back with its note: ${JSON.stringify(ann)}`);
  // Redo replays them in order.
  await page.keyboard.press("Meta+Shift+z");
  await until("⇧⌘Z takes the first reimport again", async () => !(await doc.getByText(KETTLE).count()) && (await doc.getByText("First section", { exact: true }).count()) === 1);
  await settled(page);
  await page.keyboard.press("Meta+Shift+z");
  await doc.getByText("Updated first section").waitFor();
  await settled(page);
});

journey("reimport while reading: the page stays on the sentence he was reading, though the text above it is now shorter", async (page) => {
  // A book three times as long above him as its new text: the place, a count of blocks, was chapters further on.
  const part = (n: number, words: number) => `## Part ${n}\n\n${Array.from({ length: 12 }, (_, i) => `Part ${n}, line ${i + 1}: ${"a little at a time ".repeat(words)}`).join("\n\n")}`;
  const nb = (words: number) => JSON.stringify({ cells: [{ cell_type: "markdown", metadata: {}, source: `# Reimport place study\n\n${Array.from({ length: 8 }, (_, i) => part(i + 1, i < 5 ? words : 40)).join("\n\n")}` }], metadata: {}, nbformat: 4, nbformat_minor: 5 });
  const file = join(mkdtempSync(join(tmpdir(), "ore-e2e-nb-")), "reimport-place-study.ipynb");
  writeFileSync(file, nb(60));
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(file);
  await page.keyboard.press("Enter");
  const line = page.locator(".doc p", { hasText: "Part 6, line 4:" });
  await line.waitFor({ state: "attached" });
  const top = () => line.evaluate((el) => el.getBoundingClientRect().top - el.closest(".reader-scroll")!.getBoundingClientRect().top);
  await line.evaluate((el) => {
    const scroll = el.closest(".reader-scroll")!;
    scroll.scrollTop = (scroll.scrollHeight * 6) / 8;
  });
  await until("the line comes to the top", async () => {
    await line.evaluate((el) => (el.closest(".reader-scroll")!.scrollTop += el.getBoundingClientRect().top - el.closest(".reader-scroll")!.getBoundingClientRect().top + 20));
    await page.waitForTimeout(300);
    return Math.abs((await top()) + 20) < 3;
  });
  const item = ((await ore("ls")) as { title: string; dir: string }[]).find((i) => i.title === "Reimport place study")!;
  writeFileSync(join(item.dir, "source.ipynb"), nb(15));
  await page.getByRole("button", { name: "Source actions" }).first().click();
  await page.getByRole("menuitem", { name: "Reimport" }).click();
  await page.locator(".toast", { hasText: "Reimported" }).waitFor();
  await until("the same line is at the top", async () => (await line.count()) === 1 && Math.abs((await top()) + 20) < 3);
});

journey("reader: the outline opens after a short rest, and ⌘[ after an outline jump goes back to where he was, ⌘] to the jump again, before leaving the source", async (page) => {
  const part = (n: number) => `## Part ${n}\n\n` + `Part ${n} says one thing at length, so the source runs long enough to scroll. `.repeat(12);
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# A long read in parts\n\n${Array.from({ length: 10 }, (_, i) => part(i + 1)).join("\n\n")}`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Part 1 says one thing").first().waitFor();
  await page.waitForTimeout(500);
  const top = () => page.evaluate(() => Math.round(document.querySelector(".reader-scroll")?.scrollTop ?? -1000));
  const from = await top();
  const shown = () => page.locator(".outline-panel").evaluate((el) => getComputedStyle(el).opacity === "1");
  await page.locator("nav.outline").hover();
  if (await shown()) throw new Error("a passing pointer opened the outline at once; it waits a moment first");
  await until("resting on the outline opens it", shown);
  await page.locator(".outline-panel button").filter({ hasText: "Part 9" }).click();
  await until("the outline jumps", async () => (await top()) > from + 400);
  const jumped = await top();
  // The panel lies over the right of the text: with it still up, a press on the words he jumped to lands on it.
  await until("picking a section puts the outline away, the pointer still over it", async () => !(await shown()));
  await page.mouse.move(640, 400);
  await page.keyboard.press("Meta+BracketLeft");
  await until("⌘[ goes back to where he was", async () => Math.abs((await top()) - from) < 4);
  if (!(await page.locator(".doc").isVisible())) throw new Error("⌘[ left the source");
  await page.keyboard.press("Meta+BracketRight");
  await until("⌘] goes to the jump again", async () => Math.abs((await top()) - jumped) < 4);
  await page.keyboard.press("Meta+BracketLeft");
  await page.keyboard.press("Meta+BracketLeft");
  await until("then ⌘[ leaves the source, as before", async () => !(await page.locator(".doc").isVisible()));
});

journey("reader: after a jump or a long scroll a chip goes back to where he was, by a click or ⌘[; it goes once he is back himself (D375)", async (page) => {
  const part = (n: number) => `## Part ${n}\n\n` + `Part ${n} says one thing at length, so the source runs long enough to scroll. `.repeat(12);
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# A long trip in parts\n\n${Array.from({ length: 40 }, (_, i) => part(i + 1)).join("\n\n")}`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Part 1 says one thing").first().waitFor();
  await page.waitForTimeout(500);
  const top = () => page.evaluate(() => Math.round(document.querySelector(".reader-scroll")?.scrollTop ?? -1000));
  const chip = page.locator(".way-back");
  const section = async (n: number) => {
    await page.locator("nav.outline").hover();
    // Open, and scrolled to where he is: that comes before the first frame that shows it.
    await page.locator(".outline.open").waitFor();
    await page.evaluate(() => new Promise((shown) => requestAnimationFrame(() => requestAnimationFrame(shown))));
    // Pressed as long as a hand presses: a far section, scrolled to in the list, lost its click in that time (F2492).
    await page.locator(".outline-panel button").filter({ hasText: new RegExp(`Part ${n}$`) }).click({ delay: 80 });
    await page.mouse.move(420, 300); // over the text, clear of the outline
    await page.waitForTimeout(400);
  };
  /** Reading: a short scroll, then a pause. WebKit, the app's engine, glides a wheel's scroll over about 400 ms, so
   *  a shorter pause ran the scrolls together into one steady move, which at that pace is skimming, not reading. */
  const read = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(900);
    }
  };
  await page.mouse.move(420, 300); // over the text, clear of the outline
  await read(3);
  // Where he is once the page has stopped: on a busy runner the last wheel was still landing when this was read,
  // so the chip rightly went back to 919 and the journey had noted 900 (F2172).
  let from = await top();
  await until("the page rests after reading down", async () => {
    await page.waitForTimeout(150);
    const now = await top();
    const still = now === from;
    from = now;
    return still;
  });
  if (from < 600) throw new Error(`reading on scrolled to ${from}`);
  if (await chip.count()) throw new Error("reading down the page brought up Back to where you were");
  // His place is a passage, not a distance (F444): the words at the top of the view and how far they sit from it.
  const passage = () => page.evaluate(() => {
    const view = document.querySelector(".reader-scroll")!.getBoundingClientRect().top;
    for (const el of document.querySelectorAll(".doc h1, .doc h2, .doc p")) {
      const r = el.getBoundingClientRect();
      if (r.height && r.bottom > view) return { words: el.textContent!.slice(0, 40), at: Math.round(r.top - view) };
    }
    return { words: "", at: 0 };
  });
  const left = await passage();
  const atPassage = (place: typeof left) => async () => {
    const now = await passage();
    return now.words === place.words && Math.abs(now.at - place.at) < 4;
  };
  const isBack = atPassage(left);

  // Report what moved and by how much on a timeout (F2264).
  const checkPassage = (what: string, place: typeof left, ms?: number) =>
    until(what, atPassage(place), ms).catch(async (e) => {
      throw new Error(`${(e as Error).message}: ${JSON.stringify(place)} became ${JSON.stringify(await passage())}`);
    });

  // A line can come or go above the text on the very press that takes him away, before ResizeObserver.
  const reflowOnClick = (border: string) => page.evaluate((border) => document.addEventListener("click", () => {
    document.querySelector<HTMLElement>(".doc-head")!.style.borderTop = border;
  }, { capture: true, once: true }), border);
  await reflowOnClick("19px solid transparent");
  // Two stops are one trip: the chip goes back to where it started.
  await section(38);
  await chip.waitFor();
  // The chip's coming leaves the empty toasts box alone (F961): it is marked to stand above the chip only while it holds a toast.
  await page.locator(".toast").first().waitFor({ state: "detached" });
  if (await page.locator(".toasts[data-over-chip]").count()) throw new Error("the toasts' box was marked for the chip with no toast in it");
  await page.evaluate(() => {
    const t = document.createElement("div");
    t.className = "toast";
    document.querySelector(".toasts")!.append(t);
    window.dispatchEvent(new CustomEvent("ore:way-back", { detail: true }));
  });
  const lifted = await page.locator(".toasts").evaluate((el) => [el.hasAttribute("data-over-chip"), getComputedStyle(el).translate]);
  await page.evaluate(() => document.querySelector(".toasts > div.toast:last-child")!.remove());
  if (!lifted[0] || lifted[1] === "none") throw new Error(`a toast with the chip up does not stand above it (${lifted})`);
  await section(30);
  // The page is busy just after the press, so it hears late that it scrolled back (a loaded Mac, CI): still no trip of his (F2486).
  await page.evaluate(() => addEventListener("click", () => { for (const end = performance.now() + 400; performance.now() < end; ); }, { once: true }));
  const far = await passage();
  await reflowOnClick("");
  await chip.click();
  // Says where it ended up when it does not: the timeout alone could not tell a page that never moved from one
  // put back a few lines off (F2172).
  await until("the chip goes back to where he was", isBack).catch(async (e) => {
    throw new Error(`${(e as Error).message}: the page is at ${await top()} (${JSON.stringify(await passage())}), he left ${from} (${JSON.stringify(left)}), the chip is ${(await chip.count()) ? "still up" : "gone"}`);
  });
  await until("and is gone", async () => !(await chip.count()));
  await page.waitForTimeout(500);
  if (await chip.count()) throw new Error("the scroll back brought the chip up again");
  // The source's head above the text changes height (a line in the byline comes or goes as the library is read
  // again): the passage at the top stays put, as it does for a picture loading in the text (F2236).
  const still = await passage();
  await page.evaluate(() => void (document.querySelector<HTMLElement>(".doc-head")!.style.paddingTop = "19px"));
  await checkPassage("the passage holds still as the head grows", still, 2000);
  await page.evaluate(() => void (document.querySelector<HTMLElement>(".doc-head")!.style.paddingTop = ""));
  await checkPassage("and as it shrinks back", still, 2000);

  // ⌘] goes to where he had got to, and ⌘[ is the chip's key.
  await page.keyboard.press("Meta+BracketRight");
  await chip.waitFor();
  await checkPassage("⌘] goes back to the passage he left by the chip", far);
  await page.keyboard.press("Meta+BracketLeft");
  await until("⌘[ goes back to where he was", isBack);
  if (!(await page.locator(".doc").isVisible())) throw new Error("⌘[ left the source");
  await until("and the chip is gone", async () => !(await chip.count()));
  // Off again before the page, busy, has come to rest where the chip put it: that is where he goes back to.
  await page.keyboard.press("Meta+BracketRight");
  await chip.waitFor();
  await page.waitForTimeout(400);
  await chip.evaluate((el: HTMLElement) => {
    el.click();
    for (const end = performance.now() + 400; performance.now() < end; );
    document.querySelector(".reader-scroll")!.scrollTop += 6000;
  });
  await chip.click();
  await until("a flick right after going back goes back there too", isBack);

  // A long scroll in one move is a trip too; scrolling back himself ends it. It is a move of its own once the page has
  // heard no scroll for a while: counted from here, a return heard late ran into it.
  await page.evaluate(() => new Promise<void>((quiet) => {
    let t = setTimeout(quiet, 500);
    document.querySelector(".reader-scroll")!.addEventListener("scroll", () => (clearTimeout(t), (t = setTimeout(quiet, 500))));
  }));
  await page.mouse.move(420, 300);
  await page.mouse.wheel(0, 6000);
  await chip.waitFor();
  await page.waitForTimeout(500);
  // A wheel over the chip scrolls the text under it.
  await chip.hover();
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -2000);
    await page.waitForTimeout(60);
  }
  await until(`back there himself, the chip goes (at ${await top()}, from ${from})`, async () => !(await chip.count()));
});

// F944: a toast at the foot of the window took the wheel, and the text under it stayed put until it went.
journey("a wheel or two-finger scroll over a toast scrolls the text under it, and the toast's button still takes a click (F944)", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# Under a toast\n\n${Array.from({ length: 30 }, (_, i) => `## Part ${i + 1}\n\n` + "A part long enough that the source scrolls. ".repeat(12)).join("\n\n")}`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("A part long enough").first().waitFor();
  await page.locator(".toast").first().waitFor({ state: "detached" });
  // A toast of its own, so none times out under the pointer: the wheel is the box's, whatever toast is in it.
  await page.evaluate(() => {
    const t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = '<span class="toast-body"><span class="toast-msg">Archived</span></span><button class="toast-undo">Undo</button>';
    t.querySelector("button")!.addEventListener("click", () => ((window as unknown as { __pressed?: boolean }).__pressed = true));
    document.querySelector(".toasts")!.append(t);
  });
  const top = () => page.evaluate(() => Math.round(document.querySelector(".reader-scroll")?.scrollTop ?? -1000));
  try {
    const box = (await page.locator(".toast", { hasText: "Archived" }).boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    const from = await top();
    await page.mouse.wheel(0, 400);
    await until("the text under the toast scrolls", async () => (await top()) > from + 100, 2000);
    await page.mouse.wheel(0, -200);
    await until("and back up", async () => (await top()) < from + 400, 2000);
    await page.locator(".toast", { hasText: "Archived" }).getByRole("button", { name: "Undo" }).click();
    if (!(await page.evaluate(() => (window as unknown as { __pressed?: boolean }).__pressed))) throw new Error("the toast's Undo took no click");
  } finally {
    await page.evaluate(() => document.querySelectorAll(".toasts > .toast").forEach((t) => t.textContent?.startsWith("Archived") && t.remove()));
  }
});

journey("figure zoom: a click opens a figure to fill the window and keys don't reach the page behind; Esc, a click or a scroll puts it back (D144)", async (page) => {
  await openSource(page, AGENTS);
  const fig = page.locator(".doc img").first();
  await fig.scrollIntoViewIfNeeded();
  const small = (await fig.boundingBox())!;
  const zoom = page.locator(".figure-zoom");
  const big = page.locator(".figure-zoom.open img");
  const shut = () => until("it is put back", async () => !(await zoom.count()) && (await fig.evaluate((i) => getComputedStyle(i).visibility)) === "visible");
  await fig.click();
  await big.waitFor();
  await until("the figure grows to fill the window", async () => ((await big.boundingBox())?.width ?? 0) > small.width * 1.3);
  // Keys stay with the figure: the page behind doesn't scroll, and Esc puts it back at once.
  const top = await page.locator(".reader-scroll").evaluate((el) => el.scrollTop);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await shut();
  if ((await page.locator(".reader-scroll").evaluate((el) => el.scrollTop)) !== top) throw new Error("keys pressed over the figure scrolled the page behind");
  if (!(await page.locator(".doc").isVisible())) throw new Error("Esc left the source as well as the figure");
  // A click on it puts it back, and so does a scroll.
  await fig.click();
  await big.waitFor();
  await page.waitForTimeout(300);
  await zoom.click();
  await shut();
  await fig.click();
  await big.waitFor();
  await page.mouse.wheel(0, 200);
  await shut();
  if ((await page.locator(".reader-scroll").evaluate((el) => el.scrollTop)) !== top) throw new Error("the scroll that put the figure back moved the page too");
  // A scroll in the very frame it starts to grow (F103): it had not moved yet, so no transition
  // ran back and nothing ever closed it; it sat unseen over the page.
  await page.evaluate(() => {
    new MutationObserver((_, o) => {
      if (!document.querySelector(".figure-zoom.open")) return;
      o.disconnect();
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 200, cancelable: true }));
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
  });
  await fig.click();
  await shut();
});

journey("figure zoom: a picture that links to its own larger file opens large on a click; one that links to a page follows the link (D423)", async (page) => {
  // Tyler, 2026-12-13: a forum's or a blog's picture is a link to its bigger copy, and the click left for the browser.
  await openSource(page, AGENTS);
  const fig = page.locator(".doc img").first();
  await fig.scrollIntoViewIfNeeded();
  const zoom = page.locator(".figure-zoom");
  type W = { __TAURI_INTERNALS__: { invoke: (cmd: string, args?: { url?: string }) => Promise<unknown> }; __invoke?: W["__TAURI_INTERNALS__"]["invoke"]; __opened?: (string | undefined)[] };
  await page.evaluate(() => {
    const w = window as unknown as W;
    const invoke = (w.__invoke = w.__TAURI_INTERNALS__.invoke);
    w.__opened = [];
    w.__TAURI_INTERNALS__.invoke = (cmd, args) => (cmd.includes("opener") ? (w.__opened!.push(args?.url), Promise.resolve()) : invoke(cmd, args));
  });
  const left = () => page.evaluate(() => (window as unknown as W).__opened!.length);
  // The picture as a page writes it: inside a link, alone.
  const wrap = (href: string) => fig.evaluate((img, href) => {
    const a = img.closest("a") ?? document.createElement("a");
    if (!a.isConnected) (img.replaceWith(a), a.append(img));
    a.setAttribute("href", href);
  }, href);
  try {
    await wrap("https://example.org/uploads/original/curve-full.png?v=2");
    await fig.click();
    await page.locator(".figure-zoom.open img").waitFor();
    if (await left()) throw new Error("the click opened the large view and followed the link as well");
    await page.keyboard.press("Escape");
    await until("it is put back", async () => !(await zoom.count()));
    // A picture that leads to a page is a link he follows.
    await wrap("https://example.org/lesson-two");
    await fig.click();
    await until("the link is followed", async () => (await left()) > 0);
    if (await zoom.count()) throw new Error("a picture that links to a page opened large; the link wins there");
    // A wiki's page about the file ends like a picture, and is a page all the same.
    await wrap("https://en.wikipedia.org/wiki/File:Forgetting_curve.png");
    await fig.click();
    await until("the wiki's file page is followed", async () => (await left()) > 1);
    if (await zoom.count()) throw new Error("a picture that links to a wiki's file page opened large; the link wins there");
    // Enter on the link (the keys and VoiceOver click the link, not the picture) opens it large as a click does.
    await wrap("https://example.org/uploads/original/curve-full.png");
    await fig.evaluate((img) => (img.parentElement as HTMLElement).click());
    await page.locator(".figure-zoom.open img").waitFor();
    if ((await left()) > 2) throw new Error("Enter on the picture's link followed it to the browser");
    await page.keyboard.press("Escape");
    await until("it is put back again", async () => !(await zoom.count()));
  } finally {
    await fig.evaluate((img) => void (img.parentElement?.tagName === "A" && img.parentElement.replaceWith(img)));
    await page.evaluate(() => void ((window as unknown as W).__TAURI_INTERNALS__.invoke = (window as unknown as W).__invoke!));
  }
});

journey("figure cards: a drag over a zoomed figure draws a box, what's under it makes a Fact card that hides it, Undo takes it back (D166)", async (page) => {
  await openSource(page, AGENTS);
  const fig = page.locator(".doc img").first();
  await fig.scrollIntoViewIfNeeded();
  await fig.click();
  const big = page.locator(".figure-zoom.open img");
  await big.waitFor();
  // Grown in: measured while it still grows, the drag lands off the figure's own points (F882).
  await atRest(big);
  const b = (await big.boundingBox())!;
  // A plain click still puts it back; a drag draws a box instead.
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.4, { steps: 6 });
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.5, { steps: 6 });
  await page.mouse.up();
  const field = page.getByRole("textbox", { name: "What’s under the box" });
  await field.waitFor();
  if (!(await page.locator(".figure-zoom").count())) throw new Error("the drag put the figure back");
  // Keys typed there go to the field, not the page or the zoom.
  await field.pressSequentially("Router j");
  if ((await field.inputValue()) !== "Router j") throw new Error(`typed: ${await field.inputValue()}`);
  await field.press("Backspace");
  await field.press("Backspace");
  await field.press("Enter");
  await page.getByText("Exercise made").waitFor();
  const saved = page.locator(".figure-box.saved");
  await saved.first().waitFor();
  const id = ((await ore("cards", "--state", "draft")) as { id: string; answer: string; figure?: object }[]).find((c) => c.figure && c.answer === "Router")?.id;
  if (!id) throw new Error("no figure card was made");
  const card = (await ore("card", "show", id, "--review")) as { kind: string; figure: { src: string; box: number[] }; figure_file: string };
  if (card.kind !== "card" || card.figure.src !== "assets/patterns.svg" || !card.figure_file.endsWith("assets/patterns.svg")) throw new Error(JSON.stringify(card));
  const [x, y, w, h] = card.figure.box;
  if (Math.abs(x! - 0.2) > 0.02 || Math.abs(y! - 0.3) > 0.02 || Math.abs(w! - 0.2) > 0.02 || Math.abs(h! - 0.2) > 0.02) throw new Error(`box ${card.figure.box}`);
  // An edit in review hands back the card with its figure, so the figure stays on screen.
  if (!((await ore("card", "set", id, "--answer", "Routing")) as { figure_file?: string }).figure_file) throw new Error("editing a figure card lost its figure");
  // Esc with no box open puts the figure back; Undo takes the card back.
  await page.keyboard.press("Escape");
  await page.locator(".figure-zoom").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Undo" }).click();
  await until("Undo retires the card", async () => ((await ore("card", "show", id)) as { state: string }).state === "retired");
});

journey("hidden source keeps Show the source in the accessibility tree (F118)", async (page) => {
  await openSource(page, TESTING);
  const reader = page.locator(".reader");
  await page.getByRole("button", { name: "Hide the source", exact: true }).click();
  const hidden = await reader.ariaSnapshot();
  if (!hidden.includes('button "Show the source"')) throw new Error("Show the source is missing from the accessibility tree");
  if (hidden.includes(TESTING)) throw new Error("the hidden source's title is still in the accessibility tree");
  const show = page.getByRole("button", { name: "Show the source", exact: true });
  await show.focus();
  await page.keyboard.press("Enter");
  await until("showing the source restores its accessible text", async () => (await reader.ariaSnapshot()).includes(TESTING));
  await page.getByRole("button", { name: "Hide the source", exact: true }).waitFor();
});

journey("hidden source: one blur spreads from the eye over the whole page, his highlights stay under it, and it draws back (D361)", async (page) => {
  await openSource(page, TESTING);
  const veil = () =>
    page.evaluate(() => {
      const v = document.querySelector<HTMLElement>(".hide-veil")!, cs = getComputedStyle(v);
      const eye = document.querySelector('button[aria-label="Hide the source"], button[aria-label="Show the source"]')!.getBoundingClientRect(), box = v.getBoundingClientRect();
      const scroll = document.querySelector(".reader-scroll")!.getBoundingClientRect();
      return {
        at: cs.getPropertyValue("--veil").trim(),
        // Drawn at all: on Tyler's Mac the blur stayed over the whole page with the mask at 0% (F914).
        drawn: cs.visibility === "visible" && !/circle\(0px/.test(cs.clipPath),
        blur: cs.backdropFilter || cs.getPropertyValue("-webkit-backdrop-filter"),
        fromEye: Math.abs(parseFloat(v.style.getPropertyValue("--veil-x")) - (eye.left + eye.width / 2 - box.left)) < 1,
        covers: box.left <= scroll.left && box.top <= scroll.top && box.right >= scroll.right && box.bottom >= scroll.bottom,
        marks: [...CSS.highlights.keys()].filter((k) => /^hl-(keep|card|question|apply)$/.test(k)).length,
      };
    });
  const before = await veil();
  if (before.at !== "0%" || before.drawn || !before.marks) throw new Error(`before hiding: ${JSON.stringify(before)}`);
  await page.getByRole("button", { name: "Hide the source", exact: true }).click();
  await until("the blur covers the page", async () => (await veil()).at === "118%");
  const hidden = await veil();
  if (!/blur\(/.test(hidden.blur) || !hidden.fromEye || !hidden.covers) throw new Error(`hidden: ${JSON.stringify(hidden)}`);
  if (hidden.marks !== before.marks) throw new Error(`his highlights should stay under the blur: ${hidden.marks} of ${before.marks}`);
  await page.getByRole("button", { name: "Show the source", exact: true }).click();
  await until("the blur draws back", async () => (await veil()).at === "0%");
  await until("and is gone, not left over the text", async () => !(await veil()).drawn);
  // ⌥H the same, both ways.
  await page.keyboard.press("Alt+KeyH");
  await until("⌥H hides", async () => (await veil()).drawn);
  await page.keyboard.press("Alt+KeyH");
  await until("⌥H shows the text again", async () => !(await veil()).drawn && (await veil()).at === "0%");
});

journey("tables: a heading's button covers its column, a click or Enter shows a cell, right-click on a covered one makes an exercise of it and Undo takes it back (D200)", async (page) => {
  const made = (await (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# Sampling settings\n\nHow the draw is made.\n\n| Setting | What it changes | Range |\n|---|---|---|\n| Temperature | How flat the odds are | 0 to 1.5 |\n| Top-p | How much of the tail stays | 0.8 to 1 |\n| Top-k | How many words stay | 20 to 100 |\n\nChange one at a time." }) })).json()) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Sampling settings");
    const table = page.locator(".doc table");
    const covered = table.locator("td.covered");
    const head = table.locator("th").nth(2);
    await head.hover();
    await head.getByRole("button", { name: "Cover this column" }).click();
    await until("the column's three cells are covered", async () => (await covered.count()) === 3);
    if ((await table.locator("tbody tr").first().locator("td").nth(2).evaluate((td) => getComputedStyle(td).color)) !== "rgba(0, 0, 0, 0)") throw new Error("a covered cell still shows its text");
    // A click shows one cell; Enter shows the one the keyboard is on.
    await covered.first().click();
    await until("a click shows that cell", async () => (await covered.count()) === 2);
    await covered.first().focus();
    await page.keyboard.press("Enter");
    await until("Enter shows the focused cell", async () => (await covered.count()) === 1);
    // The text under a cover is still there for a highlight after the table.
    await select(page, "Change one at a time");
    await page.locator(".popup").waitFor();
    await page.keyboard.press("Escape");
    // The heading's button shows what is left.
    await head.getByRole("button", { name: "Show this column" }).click();
    await until("the button shows the rest", async () => (await covered.count()) === 0);
    // Right-click a covered cell: an exercise that asks the cell by its row and column.
    await head.hover();
    await head.getByRole("button", { name: "Cover this column" }).click();
    await covered.nth(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Make an exercise of this cell" }).click();
    await page.locator(".toast", { hasText: "Exercise made" }).waitFor();
    const cards = async () => ((await ore("cards", `--item=${made.id}`)) as { question: string; answer: string; state: string }[]).filter((c) => c.state !== "retired");
    await until("the exercise asks the cell", async () => (await cards()).some((c) => c.question === "Top-p · Range?" && c.answer === "0.8 to 1"));
    await page.locator(".toast", { hasText: "Exercise made" }).getByRole("button", { name: "Undo" }).click();
    await until("Undo retires it", async () => (await cards()).length === 0);
    // The row's own name makes no exercise: it is the question's half.
    await table.locator("th").first().hover();
    await table.locator("th").first().getByRole("button", { name: "Cover this column" }).click();
    await table.locator("tbody td.covered").first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Show", exact: true }).waitFor();
    if (await page.getByRole("menuitem", { name: "Make an exercise of this cell" }).count()) throw new Error("the row's own name offers an exercise");
    await page.keyboard.press("Escape");
    // A cell he has not covered offers the exercise too, with no words selected (real-use round 3: he had to
    // find out that covering the column comes first).
    // A slow save says it is working (real-use round 20: nothing showed for two seconds).
    const open = table.locator("tbody tr").first().locator("td").nth(1);
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { card: 2000 }));
    await open.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Make an exercise of this cell" }).click();
    await page.locator(".toast", { hasText: "Making the exercise…" }).waitFor({ timeout: 1500 });
    await page.evaluate(() => delete (window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW);
    await page.locator(".toast", { hasText: "Exercise made" }).waitFor();
    await until("the open cell's exercise asks it", async () => (await cards()).some((c) => c.question === "Temperature · What it changes?"));
    await page.locator(".toast", { hasText: "Exercise made" }).getByRole("button", { name: "Undo" }).click();
    await until("Undo retires it", async () => (await cards()).length === 0);
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("tables: a value in a row with no name of its own offers to cover its column, never an exercise it can't make (real-use round 16)", async (page) => {
  const made = (await (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# Grouped observations\n\nThe blank Site cells continue the site above.\n\n| Site | Month | Flow |\n|---|---|---|\n| North reach | January | 12 cubic metres per second |\n| | February | 18 cubic metres per second |\n\nMeasured at noon." }) })).json()) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Grouped observations");
    const rows = page.locator(".doc table tbody tr");
    await rows.nth(1).locator("td").nth(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Cover this column" }).waitFor();
    if (await page.getByRole("menuitem", { name: "Make an exercise of this cell" }).count()) throw new Error("a row with no name offers an exercise that has no question");
    await page.keyboard.press("Escape");
    // The named row above still does.
    await rows.nth(0).locator("td").nth(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Make an exercise of this cell" }).waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("tables: a narrow heading's cover button sits beside its text on hover, never over it (F119)", async (page) => {
  // "Term" is its column's widest content, so the column is no wider than the word.
  const made = (await (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# Narrow headings\n\nA short glossary.\n\n| Term | Meaning |\n|---|---|\n| a | The first letter of the alphabet |\n| b | The second letter of the alphabet |\n\nThat is all." }) })).json()) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Narrow headings");
    const head = page.locator(".doc table th").first();
    await head.hover();
    const button = head.getByRole("button", { name: "Cover this column" });
    await until("the button shows on hover", async () => (await button.evaluate((b) => getComputedStyle(b).opacity)) === "1");
    const { text, btn } = await head.evaluate((th) => {
      const r = document.createRange();
      r.selectNodeContents(th.firstChild!);
      const t = r.getBoundingClientRect();
      const b = th.querySelector(".col-cover")!.getBoundingClientRect();
      return { text: { left: t.left, right: t.right }, btn: { left: b.left, right: b.right } };
    });
    if (text.right > btn.left) throw new Error(`the button (from ${btn.left.toFixed(1)}px) covers the heading's text (to ${text.right.toFixed(1)}px)`);
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("reader: a drag over a long book's first page while the rest is still loading is highlighted, not dropped (Codex sweep 4)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-long-"));
  const file = join(dir, "long.md");
  const para = (c: number, i: number) => `Paragraph ${i} of chapter ${c} says that spacing practice over days beats cramming it into one night, and that recall beats rereading. `.repeat(6);
  writeFileSync(file, `# A very long book to load\n\nRetrieval first is the opening line of this book.\n\n${Array.from({ length: 60 }, (_, c) => `## Chapter ${c + 1}\n\n${Array.from({ length: 40 }, (_, i) => para(c + 1, i)).join("\n\n")}`).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "A very long book to load");
    await page.locator(".doc p", { hasText: "Retrieval first" }).waitFor();
    await select(page, "Retrieval first is the opening line");
    const chapters = await page.locator(".doc h2").count();
    if (chapters >= 60) throw new Error("the whole book had loaded before the drag: nothing was tested");
    await page.locator(".popup").waitFor({ timeout: 15000 });
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("reader: a long book lays out only the text near him; Find, a highlight far off and the place he left still land on their passage (F930)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-slabs-"));
  const file = join(dir, "slabs.md");
  const para = (c: number, i: number) => `Paragraph ${i} of chapter ${c} says that spacing practice over days beats cramming it into one night. `.repeat(6);
  const code = "~~~~\n~~~\n## A line of code\n~~~\n~~~~\n\n#### A fourth level\n\n";
  writeFileSync(file, `# A long book in slabs\n\nThe opening line of the long book, [on to the fiftieth](#chapter-50).\n\n${Array.from({ length: 60 }, (_, c) => `## Chapter ${c + 1}${c === 1 ? ". Efficiency through change of pitch" : ""}\n\n${c === 49 ? code + "Only chapter fifty holds the word quokkaberry in a sentence of its own.\n\n" : ""}${Array.from({ length: 10 }, (_, i) => para(c + 1, i)).join("\n\n")}`).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  const inView = (text: string) => page.locator(".doc p", { hasText: text }).first().evaluate((el) => {
    const r = el.getBoundingClientRect(), v = el.closest(".reader-scroll")!.getBoundingClientRect();
    return r.height > 0 && r.top >= v.top && r.bottom <= v.bottom;
  });
  const slabs = () => page.evaluate(() => ({ all: document.querySelectorAll(".doc > .slab").length, away: document.querySelectorAll(".doc > .slab.away").length }));
  try {
    await page.reload();
    await openSource(page, "A long book in slabs");
    await page.locator(".reader-scroll[data-whole]").waitFor();
    const open = await slabs();
    if (open.all < 20 || open.all - open.away > 6) throw new Error(`the whole book is laid out: ${open.all - open.away} of ${open.all} slabs`);
    // Find sees the parked text, and its match is laid out as it goes there.
    await page.keyboard.press("Meta+f");
    await page.getByLabel(/^Find in/).fill("quokkaberry");
    await page.locator(".find-count", { hasText: "1/1" }).waitFor();
    await until("Find brings its match in a parked slab into view", () => inView("quokkaberry"));
    await page.keyboard.press("Escape");
    // A highlight there, then away to the top: its slab is parked again, the highlight kept. The outline goes
    // back to its chapter, and the tint is there again.
    await select(page, "Only chapter fifty holds the word quokkaberry");
    await page.locator(".popup").waitFor();
    await page.keyboard.press("Enter"); // keeps it (Esc would drop a fresh one)
    // His highlight's range, and whether it has a place on the page (its tint is drawn there).
    const tinted = () => page.evaluate(() => [...CSS.highlights.values()].flatMap((h) => [...h]).map((a) => {
      const r = document.createRange();
      r.setStart(a.startContainer, a.startOffset);
      r.setEnd(a.endContainer, a.endOffset);
      return r;
    }).filter((r) => r.toString().includes("quokkaberry")).map((r) => r.getClientRects().length > 0));
    await until("the highlight is tinted", async () => (await tinted()).includes(true));
    await page.locator(".reader-scroll").evaluate((el) => (el.scrollTop = 0));
    await until("the slab he left far behind is parked", () => page.locator(".doc p", { hasText: "quokkaberry" }).first().evaluate((el) => !!el.closest(".slab.away")));
    if ((await page.locator(".doc").evaluate((el) => (el as HTMLElement).innerText.includes("quokkaberry")))) throw new Error("a parked slab's text is on the page");
    if (!(await tinted()).length) throw new Error("the highlight was dropped when its slab was parked");
    await page.locator("nav.outline").hover();
    // Two chapters that differ in their last word read the same, cut at one width (F2899).
    if (await page.locator(".outline-panel button", { hasText: "change of pitch" }).evaluate((b) => b.scrollWidth > b.clientWidth)) throw new Error("the outline cuts a chapter's name short with room beside it");
    await page.locator(".outline-panel button").filter({ hasText: /^Chapter 50$/ }).click();
    await until("the outline brings a parked chapter into view", () => inView("quokkaberry"));
    await until("the highlight is tinted again", async () => (await tinted()).includes(true));
    await page.mouse.move(640, 400);
    // The place he left: the book opens on it again.
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, "A long book in slabs");
    await until("the book opens where he left it", () => inView("quokkaberry"));
    // A copy of a selection that runs over parked text takes all of it, and what he reads stays where it is.
    await page.locator(".reader-scroll[data-whole]").waitFor();
    const copied = await page.evaluate(() => {
      getSelection()!.selectAllChildren(document.querySelector("article.doc")!);
      const before = getSelection()!.toString().includes("The opening line of the long book");
      document.querySelector("article.doc")!.dispatchEvent(new ClipboardEvent("copy", { bubbles: true }));
      const s = getSelection()!.toString();
      getSelection()!.removeAllRanges();
      return { before, start: s.includes("The opening line of the long book"), end: s.includes("Paragraph 9 of chapter 60") };
    });
    if (copied.before) throw new Error("the text far above is laid out: this copy checks nothing");
    if (!copied.start || !copied.end) throw new Error(`a copy across parked text left some out: ${JSON.stringify(copied)}`);
    await until("the copy's slabs are parked again, his passage still in view", async () => (await slabs()).away > 10 && (await inView("quokkaberry")));
    // Back at the very top, then away: it opens at the top, not at the older place further down.
    await page.locator(".reader-scroll").evaluate((el) => (el.scrollTop = 0));
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, "A long book in slabs");
    await page.locator(".reader-scroll[data-whole]").waitFor();
    const top = await page.locator(".reader-scroll").evaluate((el) => el.scrollTop);
    if (top > 5) throw new Error(`left at the top, the book opened ${top}px down at an older place`);
    // While the rest of the book is still being drawn behind what he reads (held here), the outline is whole, a
    // jump into text not drawn yet draws it first, and his highlight there has its tint (F948).
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = true));
    await openSource(page, "A long book in slabs");
    const undrawn = () => page.evaluate(() => document.querySelectorAll(".doc > .slab:not([data-full])").length);
    await page.locator("nav.outline").hover();
    await page.locator(".outline-panel button", { hasText: /^Chapter 50$/ }).waitFor();
    if (await page.locator(".outline-panel button", { hasText: /A line of code|A fourth level/ }).count()) throw new Error("the undrawn outline showed a code example or a fourth-level heading");
    await page.locator(".outline-panel button").filter({ hasText: /^Chapter 50$/ }).click();
    await until("the outline goes to a chapter not drawn yet", () => inView("quokkaberry"));
    await until("the highlight there is tinted before the book is whole", async () => (await tinted()).includes(true));
    if ((await undrawn()) < 10) throw new Error(`the book was whole already (${await undrawn()} slabs not drawn): this checked nothing`);
    await page.mouse.move(640, 400);
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false));
    await until("the rest of the book is drawn", async () => (await undrawn()) === 0);
    await page.locator(".reader-scroll[data-whole]").waitFor();
    if (!(await inView("quokkaberry"))) throw new Error("the page moved off his passage when the book became whole");
    if ((await tinted()).filter(Boolean).length !== 1) throw new Error(`the highlight has ${(await tinted()).length} tints once the book is whole`);
    // The jump made before the book was whole still has its way back, to the top he came from.
    await page.locator(".way-back").click();
    await until("Back to where you were goes to the top he jumped from", async () => (await page.locator(".reader-scroll").evaluate((el) => el.scrollTop)) < 50);
    // A link into text not drawn yet goes there when the book is whole: the click did nothing (F2893).
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = true));
    await openSource(page, "A long book in slabs");
    await page.locator(".doc a", { hasText: "on to the fiftieth" }).click();
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false));
    await until("the link goes to its chapter once the book is whole", () => inView("quokkaberry").catch(() => false));
    await page.locator(".way-back").click();
    // Unless he went elsewhere meanwhile, by the outline or by Find.
    for (const by of ["Find", "the outline"]) {
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: /^All sources/ }).click();
      await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = true));
      await openSource(page, "A long book in slabs");
      await page.locator(".doc a", { hasText: "on to the fiftieth" }).click();
      if (by === "Find") {
        await page.keyboard.press("Meta+f");
        await page.getByLabel(/^Find in/).fill("opening line");
        await page.locator(".find-count", { hasText: "1/1" }).waitFor();
        await page.keyboard.press("Escape");
      } else {
        await page.locator("nav.outline").hover();
        await page.locator(".outline-panel button").filter({ hasText: /^Chapter 3$/ }).click();
        await page.mouse.move(640, 400);
      }
      await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false));
      await page.locator(".reader-scroll[data-whole]").waitFor();
      await page.waitForTimeout(400);
      if (await inView("quokkaberry").catch(() => false)) throw new Error(`a link clicked earlier took him away from the place he chose since by ${by}`);
    }
    await page.locator(".way-back").click();
    // Find for words in text not drawn yet: it goes to the match when its text arrives, without another key.
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = true));
    await openSource(page, "A long book in slabs");
    await page.locator(".doc .slab[data-full]").first().waitFor();
    await page.keyboard.press("Meta+f");
    await page.getByLabel(/^Find in/).fill("quokkaberry");
    await page.waitForTimeout(300);
    if (await inView("quokkaberry").catch(() => false)) throw new Error("the match was drawn already: this checked nothing");
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false));
    await until("Find goes to the match once its text is drawn", () => inView("quokkaberry").catch(() => false));
    await page.keyboard.press("Escape");
  } finally {
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false)).catch(() => {});
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("reader: Arabic and Hebrew read right to left, their list numbers on the right, beside English left to right (Codex sweep 4)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-rtl-"));
  const file = join(dir, "rtl.md");
  writeFileSync(file, "# دروس قصيرة — Lessons 2026\n\nالتكرار المتباعد يساعد على التذكر مع Ore 2026 كل يوم.\n\n1. الدرس الأول\n2. הלימוד השני\n\n> اقتباس قصير من الكتاب.\n\nA line in English stays left to right.\n");
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "دروس قصيرة");
    const dirOf = (sel: string, text: string) => page.locator(sel, { hasText: text }).first().evaluate((e) => getComputedStyle(e).direction);
    await page.locator(".doc p", { hasText: "التكرار" }).waitFor();
    if ((await dirOf(".doc p", "التكرار")) !== "rtl") throw new Error("an Arabic paragraph reads left to right");
    if ((await dirOf(".doc ol", "الدرس")) !== "rtl") throw new Error("an Arabic list keeps its numbers on the left");
    if ((await dirOf(".doc li", "הלימוד")) !== "rtl") throw new Error("a Hebrew list item reads left to right");
    if ((await dirOf(".doc blockquote", "اقتباس")) !== "rtl") throw new Error("an Arabic quote keeps its rule on the left");
    if ((await dirOf(".doc p", "English")) !== "ltr") throw new Error("English beside them turned right to left");
    // The title too, by its first letter, its English words still left to right inside it (real-use round 8).
    if ((await dirOf(".doc-head h1", "دروس")) !== "rtl") throw new Error("an Arabic title reads left to right");
    // And in ⌘K, where its row is found by that title (real-use round 9).
    await page.keyboard.press("Meta+k");
    await page.keyboard.type("دروس");
    await page.locator("[cmdk-item] .palette-title", { hasText: "دروس" }).first().waitFor();
    if ((await dirOf("[cmdk-item] .palette-title", "دروس")) !== "rtl") throw new Error("an Arabic title in ⌘K reads left to right");
    // Esc empties the box, then closes it.
    await until("⌘K closes", async () => {
      if (!(await page.getByRole("dialog", { name: "Command palette" }).count())) return true;
      await page.keyboard.press("Escape");
      return false;
    });
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, TESTING);
    if ((await page.locator(".doc-head h1").first().evaluate((e) => getComputedStyle(e).direction)) !== "ltr") throw new Error("an English title turned right to left");
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("a huge source mounts in small steps, so no one batch freezes the page while the rest comes in (Codex sweep 3, hostile)", async (page) => {
  const title = "A very long source";
  const para = (i: number) => `Paragraph ${i}: spacing your practice over days beats cramming it into one evening, because each return comes after some forgetting.`;
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: `# ${title}\n\n${Array.from({ length: 12000 }, (_, i) => para(i + 1)).join("\n\n")}\n\nTHE-LAST-LINE` }) }).then((r) => r.json())) as { id: string };
  try {
    await page.reload();
    // Counted, not timed: the paragraphs each render adds to the page. Doubling each batch made the last one mount half
    // the source at once, seconds frozen on a 20 MB one; a batch stays about 200 KB however long the source is.
    await page.evaluate(() => {
      const w = window as unknown as { __most: number };
      w.__most = 0;
      new MutationObserver((ms) => {
        const added = ms.reduce((n, m) => n + (m.target instanceof Element && m.target.matches(".doc, .doc *") ? m.addedNodes.length : 0), 0);
        w.__most = Math.max(w.__most, added);
      }).observe(document.body, { childList: true, subtree: true });
    });
    await openSource(page, title);
    await page.waitForFunction(() => document.querySelector(".doc")?.lastElementChild?.textContent?.includes("THE-LAST-LINE"), null, { timeout: 60000, polling: 250 });
    const most = await page.evaluate(() => (window as unknown as { __most: number }).__most);
    if (most > 4000) throw new Error(`one batch put ${most} paragraphs of the 12,000 on the page at once`);
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("reader: a chapter's recall ends with Done and Back to the source as well as ⌘↵ and Esc, and ⌘Z takes it back (Codex UX sweep 7)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-chapters-"));
  const file = join(dir, "chapters.md");
  const para = (c: number, i: number) => `Paragraph ${i} of part ${c} says that spacing practice over days beats cramming it into one night, and that recall beats rereading. `.repeat(3);
  writeFileSync(file, `# A book in two chapters\n\n${[1, 2].map((c) => `<!-- chapter ${c} -->\n\n## Part ${c}\n\n${Array.from({ length: 14 }, (_, i) => para(c, i)).join("\n\n")}`).join("\n\n")}\n\n<!-- chapter 3 -->\n\nThanks for reading.\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  // A note of earlier chapters' recalls, longer than the panel: the feedback was out of sight under it (month rehearsal, book M34).
  await ore("notes", made.id, `--set=${Array.from({ length: 30 }, (_, i) => `Earlier line ${i + 1}.`).join("\n\n")}`);
  const recalls = async () => ((await ore("show", made.id)) as { chapter_recalls?: { n: number }[] }).chapter_recalls ?? [];
  try {
    await page.reload();
    await openSource(page, "A book in two chapters");
    // Undo can reach the file before it reaches the page. Until then the first sign belongs to chapter 2.
    const sign = page.getByRole("button", { name: /Recall this chapter/ }).and(page.locator('[data-spot="chapter:1"]'));
    await sign.scrollIntoViewIfNeeded();
    // It ends the chapter above and stands clear of the next one's title: it sat against it (month rehearsal).
    const clear = async () => {
      const s = (await sign.boundingBox())!;
      const next = (await page.locator(".doc h2").filter({ hasText: "Part 2" }).boundingBox())!;
      return Math.round(next.y - (s.y + s.height));
    };
    await until("the sign stands clear of the next chapter's title", async () => (await clear()) >= 16);
    // Back to the source: the source comes back, nothing is recorded.
    await sign.click();
    // Its prompts stand in view at the note's top, with Done under them, though the note is longer than the panel: they
    // opened under its last line, and nothing seemed to happen (month rehearsal, book M38). The same with the note put away.
    const prompts = async (when: string) => {
      const at = () => page.evaluate(() => {
        const pane = document.querySelector(".mynotes-text")!.getBoundingClientRect();
        const done = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith("Done"))?.getBoundingClientRect();
        return { pane: [pane.top, pane.bottom], ghosts: [...document.querySelectorAll(".note-editor .ghost")].map((g) => Math.round(g.getBoundingClientRect().bottom)), done: done && [done.top, done.bottom], high: innerHeight };
      });
      const ok = (x: Awaited<ReturnType<typeof at>>) => x.ghosts.length === 3 && x.ghosts.every((y) => y > x.pane[0]! && y < x.pane[1]!) && x.ghosts[0]! < x.pane[0]! + 160 && !!x.done && x.done[1]! <= x.high;
      await until(`the prompts are in view ${when}`, async () => ok(await at())).catch(async (e: Error) => { throw new Error(`${e.message}: ${JSON.stringify(await at())}`); });
      await page.waitForTimeout(700); // and stay there: the note's own scroll is put back as it opens
      if (!ok(await at())) throw new Error(`the prompts left the view ${when}: ${JSON.stringify(await at())}`);
    };
    await prompts("with the note open");
    const back = page.getByRole("button", { name: "Back to the source" });
    await back.click();
    await sign.waitFor();
    if (await page.locator(".mynotes-text").isVisible()) await page.keyboard.press("n");
    await page.locator(".mynotes-text").waitFor({ state: "hidden" });
    await sign.waitFor();
    if ((await recalls()).length) throw new Error("Back to the source recorded the recall");
    // Done: recorded, then ⌘Z offers the chapter again.
    await sign.click();
    await prompts("with the note put away");
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: `${process.env.ORE_E2E_SHOT}.png` });
    await page.keyboard.type("Spacing beats cramming; recall beats rereading.");
    // ↵ moves to the next prompt; his answers stacked under the first (month rehearsal).
    await page.keyboard.press("Enter");
    await page.keyboard.type("A night of cramming.");
    const answers = await page.locator(".note-editor .ghost").allInnerTexts();
    if (answers.map((a) => a.trim()).join("|") !== "Spacing beats cramming; recall beats rereading.|A night of cramming.|") throw new Error(`↵ did not go to the next prompt: ${JSON.stringify(answers)}`);
    // A busy page tells of a scroll late: the note then went back to its place from before, the feedback out of sight.
    await page.evaluate(() => addEventListener("scroll", ((window as unknown as { __late: (e: Event) => void }).__late = (e) => e.stopImmediatePropagation()), true));
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await until("Done recorded the chapter's recall", async () => (await recalls()).some((r) => r.n === 1));
    await page.getByText("You left out that recall beats rereading.").waitFor();
    await page.waitForTimeout(500); // the note is drawn again with the recall in it
    if (!(await page.locator(".chapter-fb").evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight && el.getBoundingClientRect().top >= 0))) throw new Error("the feedback on the recall is out of sight");
    await page.evaluate(() => removeEventListener("scroll", (window as unknown as { __late: (e: Event) => void }).__late, true));
    await page.locator(".doc").click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await until("⌘Z took the recall back", async () => !(await recalls()).some((r) => r.n === 1));
    await sign.waitFor();
    // Taken back while its feedback is on the way, then recalled again: the new recall gets feedback of its own. It was
    // handed the first one's, which is refused once the recall changed.
    await page.evaluate(() => void ((window as unknown as { __ORE_HOLD: Record<string, unknown[]> }).__ORE_HOLD = { recall: [1, "manual"] })); // the save, then its feedback
    await sign.click();
    await page.keyboard.type("Spacing.");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await until("the first feedback is on its way", () => isHeld(page, "recall"));
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await until("⌘Z took the second recall back", async () => !(await recalls()).some((r) => r.n === 1));
    await sign.click();
    await page.keyboard.type("Spacing beats cramming.");
    // He writes on in his note while the recall is being saved: its reply put the note back as it was before those words.
    const field = page.locator(".mynotes-text .ProseMirror");
    await duringReply(page, "recall", () => page.getByRole("button", { name: "Done", exact: true }).click(), async () => {
      await field.getByText("Earlier line 30.").click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Typed meanwhile.");
    });
    await page.getByText("You left out that recall beats rereading.").waitFor();
    await page.waitForTimeout(1000); // the reply's text is shown, and a save has gone
    const meanwhile = { note: (await field.innerText()).includes("Typed meanwhile."), file: ((await ore("notes", made.id)) as { text: string }).text.includes("Typed meanwhile.") };
    if (!meanwhile.note || !meanwhile.file) throw new Error(`words typed while the recall was saved are gone: ${JSON.stringify(meanwhile)}`);
    const savedChapters = (await recalls()).map((r) => r.n);
    if (savedChapters.length !== 1 || savedChapters[0] !== 1) throw new Error(`after Undo he recalled chapter 1 again, found ${JSON.stringify(savedChapters)}`);
    if (await sign.isVisible()) throw new Error("Done still offers chapter 1 for recall");
    await release(page, "recall");
    // Written on the phone, or Ore closed before the feedback came: the Mac asks for it as he opens the source, and
    // leaves his note where he left it (month rehearsal, book M33 and M47).
    await page.locator(".mynotes-text").hover();
    await page.mouse.wheel(0, -5000); // his own scroll: one the page makes as the note is drawn again isn't kept
    await until("the note's place is kept", () => page.evaluate((id) => localStorage.getItem(`ore.sourcenote.scroll.${id}`) === "0", made.id));
    await ore("recall", made.id, "--chapter=1", "--heading=Part 1", "--text=Spacing beats cramming.");
    await page.reload();
    await openSource(page, "A book in two chapters");
    await page.getByText("You left out that recall beats rereading.").waitFor();
    // The feedback can arrive before the note. An empty editor leaves it at the top even with no scroll.
    await field.getByText("Earlier line 30.").waitFor();
    const quiet = page.locator(".chapter-fb");
    await atRest(quiet);
    if (!(await quiet.evaluate((el) => el.getBoundingClientRect().top >= innerHeight && el.closest(".mynotes-text")!.scrollTop === 0))) throw new Error("the feedback he did not ask for moved his note");
    // The panel is one recall's: feedback that comes once he has closed it, or started another, stays out of it.
    await ore("recall", made.id, "--chapter=1", "--undo");
    await ore("recall", made.id, "--chapter=1", "--heading=Part 1", "--text=Spacing.");
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.evaluate(() => void ((window as unknown as { __ORE_HOLD: Record<string, unknown[]> }).__ORE_HOLD = { recall: ["manual"] }));
    await openSource(page, "A book in two chapters");
    await until("the feedback is on its way", () => isHeld(page, "recall"));
    // Not by the pointer: the note is still going back to its place, and the button moves with it.
    await page.getByRole("button", { name: "Dismiss the feedback" }).evaluate((b: HTMLElement) => b.click());
    await page.locator(".chapter-fb").waitFor({ state: "detached" });
    await release(page, "recall");
    await until("the feedback came", async () => !(await isHeld(page, "recall")));
    await page.waitForTimeout(300);
    if (await page.locator(".chapter-fb").count()) throw new Error("feedback that came after he closed its panel opened it again");
    // Opened another day, it is still there to read, until he dismisses it (month rehearsal, mind M38).
    // The journeys' AI saves nothing. Put its answer on the right recall under the library lock:
    // a write already reading the source could put it back without a hand-edited reply (F2964).
    const feedback = { feedback: "Yesterday's reply.", missed: [], ai: { vendor: "claude", model: "m", prompt_version: "1" } };
    const answer = (n: number) => updateItemMeta({ root: LIB }, made.id, (m) => ({
      ...m, chapter_recalls: m.chapter_recalls?.map((c) => c.n === n ? { ...c, feedback } : c),
    }));
    await answer(1);
    await page.reload();
    await openSource(page, "A book in two chapters");
    await page.getByText("Yesterday's reply.").waitFor();
    await page.getByRole("button", { name: "Dismiss the feedback" }).click();
    // The × is a small one, and what it took was gone for good (F2896).
    await page.locator(".toast", { hasText: "Feedback dismissed" }).getByRole("button", { name: /^Undo/ }).click();
    await page.getByText("Yesterday's reply.").waitFor();
    if (await page.evaluate((id) => localStorage.getItem(`ore.recall-dismissed.${id}`), made.id)) throw new Error("Undo left the feedback dismissed for the next time he opens the source");
    await page.getByRole("button", { name: "Dismiss the feedback" }).click();
    await page.reload();
    await openSource(page, "A book in two chapters");
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await page.waitForTimeout(500);
    if (await page.locator(".chapter-fb").count()) throw new Error("the feedback he dismissed is back");
    // The reply to an older chapter's recall, dismissed after it, doesn't bring it back.
    const older = { n: 2, text: "Cramming fades.", at: "2020-01-01T00:00:00Z" };
    await updateItemMeta({ root: LIB }, made.id, (m) => ({ ...m, chapter_recalls: [older, ...(m.chapter_recalls ?? [])] }));
    await page.reload();
    await openSource(page, "A book in two chapters");
    await page.getByText("You left out that recall beats rereading.").waitFor();
    await page.getByRole("button", { name: "Dismiss the feedback" }).click();
    await answer(2);
    await page.reload();
    await openSource(page, "A book in two chapters");
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await page.waitForTimeout(500);
    if (await page.locator(".chapter-fb").count()) throw new Error("dismissing an older chapter's feedback brought the newest back");
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

journey("outline: Tab after the source's head opens it on the current heading, ↓ and Enter jump, Esc goes back to the text and keeps the source", async (page) => {
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText.trim() ?? "");
  await openSource(page, AGENTS);
  await page.locator(".preq-head").focus();
  await page.keyboard.press("Tab");
  await until("Tab lands on the outline's first heading", async () => (await focused()) === "Workflows and agents");
  await until("the outline shows", async () => (await page.locator(".outline-panel").evaluate((el) => getComputedStyle(el).opacity)) === "1");
  await page.keyboard.press("ArrowDown");
  await until("↓ moves to the next heading", async () => (await focused()) === "Patterns");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await until("⇧Tab back comes to the heading the arrows left it on", async () => (await focused()) === "Patterns");
  const before = await page.locator(".reader-scroll").evaluate((el) => el.scrollTop);
  await page.keyboard.press("Enter");
  await until("Enter jumps there and hands the text the focus", () => page.locator(".reader-scroll").evaluate((el, before) => el === document.activeElement && el.scrollTop > before, before));
  await page.locator(".outline-panel button").first().focus();
  await page.keyboard.press("Escape");
  await until("Esc goes back to the text", () => page.evaluate(() => document.activeElement?.classList.contains("reader-scroll") === true));
  if (!(await page.locator(".doc-head").filter({ hasText: AGENTS }).count())) throw new Error("Esc on the outline left the source");
});

journey("a long source still being drawn leaves the keys in the source note he clicked into (F396)", async (page) => {
  // Drawn in slices, a long text is ready a second or more after it opens; that moment took the keys to the reader,
  // so what he typed in the note next (a ⇧Home on CI) went to the source instead.
  const title = "A long text drawn in slices";
  const body = Array.from({ length: 20000 }, (_, i) => `Paragraph ${i + 1} of a long text about spacing and retrieval, drawn a slice at a time.`).join("\n\n");
  const made = (await (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: `# ${title}\n\n${body}\n\nThe last paragraph.` }) })).json()) as { id: string };
  // F1318: keep the last slice pending until the first keystrokes reach the note.
  const holdDraw = (hold: boolean) => page.evaluate((hold) => { (window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = hold; }, hold);
  try {
    await page.reload();
    await holdDraw(true);
    await openSource(page, title);
    const pm = page.locator(".mynotes .note-editor .ProseMirror").first();
    await pm.click();
    if (await page.locator(".reader .doc").getByText("The last paragraph.").count()) throw new Error("the text was drawn whole before the click: no slice was left to draw");
    await page.keyboard.type("Spacing");
    await holdDraw(false);
    await page.locator(".reader .doc").getByText("The last paragraph.").waitFor({ state: "attached", timeout: 30_000 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (!(await pm.evaluate((el) => el.contains(document.activeElement)))) throw new Error("the text being ready took the keys out of the note");
    await page.keyboard.type(" works");
    await until("the note has what he typed", async () => ((await ore("notes", made.id)) as { text: string }).text.includes("Spacing works"));
  } finally {
    await holdDraw(false).catch(() => {});
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^All sources/ }).click();
    await loaded(page);
    await ore("archive", made.id).catch(() => {});
  }
});

journey("opening a source: its title stands at once where it will stay, the panel's place held, while the text is read; a relaunch shows the sidebar whole (D299, F300)", async (page) => {
  type Slow = { __ORE_SLOW?: Record<string, number> };
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row").filter({ hasText: TESTING }).first();
  await row.waitFor();
  await page.evaluate(() => ((window as Slow).__ORE_SLOW = { show: 1500 }));
  await row.click();
  const early = page.locator(".reader .doc-opening h1");
  await early.waitFor({ timeout: 1000 });
  if ((await early.innerText()) !== TESTING) throw new Error("the title is not drawn while the source opens");
  const before = (await early.boundingBox())!;
  await page.locator(".reader .doc").waitFor();
  await page.evaluate(() => delete (window as Slow).__ORE_SLOW);
  const after = (await page.locator(".reader .doc-head h1").boundingBox())!;
  if (Math.abs(before.x - after.x) > 1 || Math.abs(before.y - after.y) > 1) throw new Error(`the title moved as the text arrived: ${before.x},${before.y} to ${after.x},${after.y}`);
  // A relaunch: the skills haven't answered, and the sidebar already shows them with their icons. The answer is held
  // until the check, not slowed by a time, so a slow runner's first draw can't outlast it.
  // Held before it reaches the bridge (F394): a hold on the answer only starts once the bridge has
  // answered, and on a slow runner the sidebar was drawn before that, so the check found nothing held.
  await page.addInitScript(() => ((window as unknown as { __ORE_HOLD?: Record<string, string[]> }).__ORE_HOLD = { skills: ["manual"] }));
  await page.reload();
  await page.locator(".sidebar .side-main .mark").first().waitFor();
  await page.locator(".sidebar .side-item").filter({ hasText: "Learning" }).first().waitFor();
  const held = await page.evaluate(() => (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD);
  if (!held.includes("skills")) throw new Error("the skills answered before the sidebar was checked");
  await release(page, "skills");
});

journey("a source that fails to open says why and offers Try again, which opens it once the cause is gone (F299)", async (page) => {
  type Fail = { __ORE_FAIL?: Record<string, string> };
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row").filter({ hasText: TESTING }).first();
  await row.waitFor();
  await page.evaluate(() => ((window as Fail).__ORE_FAIL = { show: "The library is busy." }));
  await row.click();
  const alert = page.locator(".reader [role=alert]").filter({ hasText: "The library is busy." });
  await alert.waitFor();
  if (!await alert.evaluate((box) => box.contains(document.activeElement))) throw new Error("The failed source left the keyboard on the page.");
  await page.evaluate(() => ((window as Fail).__ORE_FAIL = {}));
  await page.locator(".reader").getByRole("button", { name: "Try again" }).click();
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor();
});

journey("code in a source: its parts are coloured without rewrapping the text, Copy puts the code on the clipboard, and a highlight across it still lands (D300)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-code-"));
  const file = join(dir, "code.md");
  const code = 'def area(r):\n    # circle\n    return 3.14 * r, "ok"';
  writeFileSync(file, `# Code that is coloured\n\nA function follows this line.\n\n\`\`\`python\n${code}\n\`\`\`\n\nAnd text after it.\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Code that is coloured");
    const block = page.locator(".doc pre.code-block");
    await block.waitFor();
    await until("each kind of part has its ranges", () => page.evaluate(() => ["keyword", "name", "comment", "number", "string"].every((k) => (CSS.highlights.get(`code-${k}`)?.size ?? 0) > 0)));
    if ((await block.locator("code").evaluate((el) => el.childNodes.length)) !== 1) throw new Error("the code's text was rewrapped: highlights and Find are Ranges on that one text node");
    if ((await block.getAttribute("data-lang")) !== "python") throw new Error("the block does not name its language");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await block.hover();
    await block.getByRole("button", { name: "Copy code" }).click();
    await until("the code is on the clipboard", async () => (await page.evaluate(() => navigator.clipboard.readText())) === code);
    await select(page, "return 3.14");
    await page.locator(".popup").waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Meta+z");
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}, "chromium"); // Chromium: Playwright can grant the clipboard only there

journey("a long table keeps its header row in view down it and its first column across it, inside its own box (D305)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-table-"));
  const file = join(dir, "table.md");
  const cols = ["Element", "Symbol", "Number", "Mass", "Group", "Period", "Block", "Discovered", "Named for"];
  const rows = Array.from({ length: 60 }, (_, i) => `| Element ${i + 1} | E${i + 1} | ${i + 1} | ${(i * 2.1).toFixed(1)} | ${(i % 18) + 1} | ${(i % 7) + 1} | s | ${1700 + i} | a long reason for its name, number ${i + 1} |`);
  writeFileSync(file, `# A long table of elements\n\nSixty rows follow.\n\n| ${cols.join(" | ")} |\n|${cols.map(() => "---").join("|")}|\n${rows.join("\n")}\n\nAnd text after it.\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.reload();
    await openSource(page, "A long table of elements");
    const table = page.locator(".doc table");
    await table.waitFor();
    const box = (await table.boundingBox())!;
    if (box.height > 700 * 0.7 + 2) throw new Error(`the table is ${box.height}px tall in a 700px window: it should scroll in its own box`);
    await table.evaluate((t) => { t.scrollTop = 900; t.scrollLeft = 300; });
    await until("the header row stays at the table's top", async () => {
      const head = (await table.locator("thead th").nth(3).boundingBox())!;
      return Math.abs(head.y - box.y) <= 1;
    });
    const first = (await table.locator("tbody tr").nth(30).locator("td").first().boundingBox())!;
    if (Math.abs(first.x - box.x) > 1) throw new Error(`the first column moved off the left edge: ${first.x} vs ${box.x}`);
    // What is drawn at the header's place is the header, not a row scrolled under it.
    const over = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest("th, td")?.tagName, [box.x + 260, box.y + 8]);
    if (over !== "TH") throw new Error(`under the header's place is a ${over}`);
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("reader: a source with pictures above his place reopens on the passage he left, though the pictures have not loaded again (F444)", async (page) => {
  // Six tall pictures, then a long text: far below them a picture is not loaded until he scrolls back near it.
  const picture = (n: number) => `![Figure ${n}](https://pictures.test/figure-${n}.svg)`;
  await page.route("https://pictures.test/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="700"><rect width="600" height="700" fill="#345"/></svg>` }));
  const dir = mkdtempSync(join(tmpdir(), "ore-place-"));
  const file = join(dir, "pictures.md");
  writeFileSync(file, `# Pictures above the place\n\n${Array.from({ length: 6 }, (_, i) => picture(i + 1)).join("\n\n")}\n\n${Array.from({ length: 120 }, (_, i) => `Passage ${i + 1} goes on about recall and spacing, long enough to wrap across a couple of lines of the reading column.`).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Pictures above the place");
    await until("the pictures at the top have loaded", () => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".doc img")].filter((i) => i.naturalHeight > 0).length >= 2));
    const passage = page.locator(".doc p", { hasText: "Passage 100 " });
    const offset = () => passage.evaluate((p) => Math.round(p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    await passage.evaluate((p) => {
      const pane = document.querySelector<HTMLElement>(".reader-scroll")!;
      pane.scrollTop += p.getBoundingClientRect().top - pane.getBoundingClientRect().top - 20;
    });
    await page.waitForTimeout(600); // the place is saved a moment after the scroll ends
    const was = await offset();
    // The app opened again: no picture is in memory, so the text is drawn before any of them has a height.
    await page.reload();
    await openSource(page, "Pictures above the place");
    await until(`Passage 100 is back at the top (${was}px down)`, async () => Math.abs((await offset()) - was) <= 4).catch(async (e: Error) => {
      // F2267: where it stood instead, and what had a height by then.
      const seen = await page.evaluate(() => {
        const pane = document.querySelector<HTMLElement>(".reader-scroll")!;
        const top = (el: Element | null) => (el ? Math.round(el.getBoundingClientRect().top - pane.getBoundingClientRect().top) : null);
        const imgs = [...document.querySelectorAll<HTMLImageElement>(".doc img")];
        return { scrollTop: Math.round(pane.scrollTop), pane: pane.clientHeight, page: pane.scrollHeight, doc: top(document.querySelector(".doc")), loaded: imgs.filter((i) => i.naturalHeight > 0).length, heights: imgs.map((i) => Math.round(i.getBoundingClientRect().height)) };
      });
      throw new Error(`${e.message}; it stood ${await offset()}px down: ${JSON.stringify(seen)}`);
    });
    // And it stays there as he scrolls up into pictures that load late.
    await page.locator(".reader-scroll").evaluate((e) => e.scrollBy(0, -200));
    await page.waitForTimeout(400);
    if (Math.abs((await offset()) - (was + 200)) > 6) throw new Error(`after scrolling up 200px, Passage 100 is ${await offset()}px down, not ${was + 200}`);
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    await page.unroute("https://pictures.test/**");
  }
});

journey("reader: a section picked from the outline stays under the top while the pictures above it load", async (page) => {
  // Far enough down that no picture is asked for before the jump, and none has a height until it lands.
  await page.route("https://pictures.test/**", async (r) => {
    await new Promise((ok) => setTimeout(ok, 300));
    await r.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="700"><rect width="600" height="700" fill="#345"/></svg>` });
  });
  const dir = mkdtempSync(join(tmpdir(), "ore-land-"));
  const file = join(dir, "pictures.md");
  const passages = (from: string, many = 80) => Array.from({ length: many }, (_, i) => `${from} ${i + 1} goes on about recall and spacing, long enough to wrap across a couple of lines of the reading column.`).join("\n\n");
  writeFileSync(file, `# Pictures above a section\n\n## The first part\n\n${passages("Passage")}\n\nThe glyphs: ${Array.from({ length: 6 }, (_, n) => `![Glyph ${n}](https://pictures.test/glyph-${n}.svg)`).join(" and ")}\n\n## The second part\n\n${passages("Later", 800)}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Pictures above a section");
    const loaded = () => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".doc img")].filter((i) => i.naturalHeight > 0).length);
    if (await loaded()) throw new Error("the pictures were loaded before the jump: this checks nothing");
    await page.locator("nav.outline").hover();
    await page.locator(".outline-panel button").filter({ hasText: "The second part" }).click();
    await until("the pictures above it load", async () => (await loaded()) === 6);
    await page.waitForTimeout(300);
    const down = await page.locator(".doc h2", { hasText: "The second part" }).evaluate((h) => Math.round(h.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    if (down < 0 || down > 120) throw new Error(`the section he picked stands ${down}px down the page`);
    // A highlight found by ⌘K opened from cold, the pictures loading while the rest of the text is still being drawn.
    await ore("highlight", made.id, "--exact", "Later 9 goes on about recall and spacing", "--intent", "keep");
    await page.reload();
    await page.locator(".side-item").first().waitFor();
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = true));
    await page.keyboard.press("Meta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.locator("input").fill("Later 9 goes on about recall");
    await palette.getByRole("button", { name: /matches, show all$/ }).click();
    await palette.locator(".palette-hit.under").click(); // the highlight, under the match in the text
    await until("the pictures above the result load", async () => (await loaded()) === 6);
    await page.waitForTimeout(300);
    if (await page.locator(".reader-scroll[data-whole]").count()) throw new Error("the text was whole before the pictures loaded: this checks nothing");
    const at = () => page.locator(".doc p", { hasText: /^Later 9 / }).evaluate((x) => Math.round(x.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    if ((await at()) < 0 || (await at()) > 500) throw new Error(`the words he searched for stand ${await at()}px down the page`);
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = false));
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await page.waitForTimeout(300);
    if ((await at()) < 0 || (await at()) > 500) throw new Error(`once the text was whole, the words he searched for stand ${await at()}px down the page`);
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    await page.unroute("https://pictures.test/**");
  }
});

// A picture above his place can take its height at any moment: before the page's own hold is set up, or between a frame's
// layout and the page being told of it. Here the text above him grows a little every few milliseconds, so it falls in all
// of them; first in a slab of the text drawn with his passage, then in one drawn after it, which moves the page by itself.
journey("reader: his passage holds still while the text above it keeps growing as the source opens (F2264, F2267)", async (page) => {
  const dir = mkdtempSync(join(tmpdir(), "ore-place-"));
  const file = join(dir, "growing.md");
  writeFileSync(file, `# Growing above the place\n\n${Array.from({ length: 300 }, (_, i) => `Passage ${i + 1} goes on about recall and spacing, long enough to wrap across a couple of lines of the reading column.`).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Growing above the place");
    for (const n of [90, 120]) {
      const passage = page.locator(".doc p", { hasText: `Passage ${n} ` });
      const offset = () => passage.evaluate((p) => (p.getClientRects().length ? Math.round(p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top) : 9999));
      await until(`Passage ${n} is near the top`, async () => {
        await passage.evaluate((p) => {
          const pane = document.querySelector<HTMLElement>(".reader-scroll")!;
          // Out of the page until he is near it (slabs.ts): down a view at a time.
          pane.scrollTop += p.getClientRects().length ? p.getBoundingClientRect().top - pane.getBoundingClientRect().top - 20 : pane.clientHeight;
        });
        return Math.abs((await offset()) - 20) < 4;
      });
      await page.waitForTimeout(600); // the place is saved a moment after the scroll ends
      const was = await offset();
      await page.reload();
      await page.evaluate(() => {
        let px = 0;
        const timer = setInterval(() => {
          const first = document.querySelector<HTMLElement>(".reader-scroll .slab p");
          if (!first) return;
          first.style.paddingTop = `${(px += 10)}px`;
          if (px < 1500) return;
          clearInterval(timer);
          requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.grown = "1")));
        }, 7);
      });
      await openSource(page, "Growing above the place");
      await page.locator("html[data-grown]").waitFor({ state: "attached" });
      if (Math.abs((await offset()) - was) > 4) throw new Error(`Passage ${n} went from ${was}px to ${await offset()}px down`);
    }
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
});

journey("reader: bigger and smaller text keep the passage he is on where it is, near a source's start", async (page) => {
  // The page is put back for the new size, and that scroll was then taken for his and made a second time (review of #917).
  const made = (await ore("add", await textFile("sizes.md", longPassages("Passages at two sizes")), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, "Passages at two sizes");
    const passage = page.locator(".doc p", { hasText: "Passage 6 " });
    const down = () => passage.evaluate((p) => Math.round(p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    await passage.evaluate((p) => void (document.querySelector(".reader-scroll")!.scrollTop += p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top - 2));
    await page.waitForTimeout(300);
    const was = await down();
    for (const key of ["Meta+Equal", "Meta+Minus"]) {
      const size = () => passage.evaluate((p) => getComputedStyle(p).fontSize);
      const before = await size();
      await page.keyboard.press(key);
      await until("the text changes size", async () => (await size()) !== before);
      await page.waitForTimeout(300); // what a late second move would take
      if (Math.abs((await down()) - was) > 3) throw new Error(`${key} moved his passage from ${was}px to ${await down()}px down`);
    }
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

/** Three pictures come before passage `pictures` of `count`, he is on passage `at` (by way of the passages `by`), and
 *  they get their height. A scroll event comes with it, before the page has been measured again, as WebKit's own did:
 *  the place taken then was the one the pictures had already pushed down. `near`: he is under two screens down, so
 *  he made no trip, and the way-back chip stays down (in steps with pauses, a slow machine heard two as one, F2491). */
async function picturesComeLate(page: Page, title: string, count: number, pictures: number, at: number, by: number[] = [], near = false) {
  await page.route("https://pictures.test/**", (r) =>
    r.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="700"><rect width="600" height="700" fill="#345"/></svg>` }));
  const dir = mkdtempSync(join(tmpdir(), "ore-late-"));
  const file = join(dir, "late.md");
  const blocks = Array.from({ length: count }, (_, i) => `Passage ${i + 1} goes on about recall and spacing, long enough to fill a line of the page.`);
  blocks.splice(pictures - 1, 0, ...[1, 2, 3].map((n) => `![Figure ${n}](https://pictures.test/late-${n}.svg)`));
  writeFileSync(file, `# ${title}\n\n${blocks.join("\n\n")}`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await openSource(page, title);
    const passage = (n: number) => page.locator(".doc p", { hasText: `Passage ${n} ` });
    const offset = () => passage(at).evaluate((p) => Math.round(p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    await passage(at).waitFor({ state: "attached" });
    await page.locator(".reader-scroll").evaluate((pane: HTMLElement) => {
      pane.style.overflowAnchor = "none"; // as WebKit, which has no scroll anchoring
      for (const img of pane.querySelectorAll<HTMLImageElement>(".doc img")) (img.loading = "eager"), (img.style.display = "none");
    });
    await until("the pictures are in", () => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".doc img")].filter((i) => i.naturalHeight > 0).length === 3));
    for (const n of [...by, at]) {
      await passage(n).evaluate((p) => {
        const pane = document.querySelector<HTMLElement>(".reader-scroll")!;
        const box = (p.closest(".slab.away") ?? p).getBoundingClientRect(); // parked: its slab first
        // Heard, not only made: until then the Reader still holds the place before it. (No scroll at all when he is there.)
        const heard = new Promise<void>((done) => (pane.addEventListener("scroll", () => done(), { once: true }), setTimeout(done, 2000)));
        pane.scrollTop += box.top - pane.getBoundingClientRect().top - 20;
        return heard;
      });
      await page.waitForTimeout(400);
    }
    const was = await offset();
    if (Math.abs(was - 20) > 4) throw new Error(`Passage ${at} is ${was}px down before the pictures have a height, not 20`);
    if (near && (await page.locator(".way-back").count())) throw new Error("going to a passage under two screens down brought up Back to where you were");
    await page.locator(".reader-scroll").evaluate((pane, near) => {
      // The chip coming up, if only for a moment.
      const up = () => !!document.querySelector(".way-back");
      if (near) new MutationObserver(() => up() && (document.documentElement.dataset.flashed = "1")).observe(document.body, { childList: true, subtree: true });
      for (const img of pane.querySelectorAll<HTMLImageElement>(".doc img")) img.style.display = "";
      pane.dispatchEvent(new Event("scroll"));
    }, near);
    await page.waitForTimeout(300);
    if (Math.abs((await offset()) - was) > 4) throw new Error(`Passage ${at} was ${was}px down, and is ${await offset()}px down once the pictures above it loaded`);
    if (await page.locator("html[data-flashed]").count()) throw new Error("the pictures pushing the page brought up Back to where you were");
  } finally {
    await ore("archive", made.id).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    await page.unroute("https://pictures.test/**");
  }
}

journey("reader: a picture above his place that loads as the page scrolls never moves the passage he is on (F2267)", (page) => picturesComeLate(page, "Pictures that come late", 80, 1, 15, [], true));

journey("reader: nor in a long text, where the same scroll parks text around him (F2267)", (page) => picturesComeLate(page, "Pictures that come late in a long text", 1200, 600, 623, [660, 660]));

// F902
journey("Reader: keyboard passage selection exposes the named reader and the selected text (run 7)", async (page) => {
  const title = "Passage selection";
  const first = "Retrieval strengthens memory.";
  const last = "Space out retrieval over several days.";
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\n${first}\n\n${last}`);
  await page.keyboard.press("Enter");
  const reader = page.locator(".reader-scroll");
  await reader.locator(".doc").getByText(last).waitFor();
  await until("the reader has the keys", () => reader.evaluate((el) => el === document.activeElement));
  const before = await reader.ariaSnapshot();
  for (let n = 0; n < 4; n++) await page.keyboard.press("ArrowDown");
  await reader.locator(".focus-box").waitFor();
  const status = reader.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
  await until("the single passage is announced", async () => (await status.textContent()) === last);
  const single = await reader.ariaSnapshot();
  await page.keyboard.press("Shift+ArrowUp");
  await until("the extended passage is announced", async () => (await status.textContent()) === `${first} ${last}`);
  const extended = await reader.ariaSnapshot();
  if (before === single || single === extended) throw new Error("The accessibility snapshot did not change with the keyboard selection");
  if (!single.includes(`region "${title}"`)) throw new Error("The reader has no accessible name");
  if (!single.includes(`status: ${last}`) || !extended.includes(`status: ${first} ${last}`)) {
    throw new Error(`The accessibility snapshot has the wrong selection:\n${single}\n${extended}`);
  }
  // A render for an unrelated control must not read the selected blocks again.
  const paragraph = reader.locator(".doc p").filter({ hasText: /Space out retrieval over several days\.|Changed DOM text/ });
  await paragraph.evaluate((el) => { el.firstChild!.textContent = "Changed DOM text"; });
  try {
    await page.keyboard.press("Meta+f");
    await page.getByRole("textbox", { name: "Find in source" }).waitFor();
    if (!(await reader.ariaSnapshot()).includes(`status: ${first} ${last}`)) {
      throw new Error("Opening Find changed the passage announcement");
    }
    await page.keyboard.press("Escape");
  } finally {
    await paragraph.evaluate((el, text) => { el.firstChild!.textContent = text; }, last);
  }
  await page.keyboard.press("Escape");
  await until("Escape clears the announcement", async () => (await status.textContent()) === "");
}, "webkit");

journey("reader: leaving a source straight after a jump keeps the place he jumped to, not the one before (F1026)", async (page) => {
  const part = (n: number) => `## Leg ${n}\n\n` + `Leg ${n} says one thing at length, so the source runs long enough to scroll. `.repeat(12);
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# A quick way out\n\n${Array.from({ length: 40 }, (_, i) => part(i + 1)).join("\n\n")}`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Leg 1 says one thing").first().waitFor();
  await page.waitForTimeout(500);
  const top = () => page.evaluate(() => Math.round(document.querySelector(".reader-scroll")?.scrollTop ?? -1000));
  // He reads far down and rests there: that place is saved.
  await page.evaluate(() => { document.querySelector(".reader-scroll")!.scrollTop = 9000; });
  await page.waitForTimeout(600);
  // Then he goes back up and leaves at once, inside the wait before a place is saved.
  const left = await page.evaluate(() => {
    const el = document.querySelector(".reader-scroll")!;
    el.scrollTop = 3000;
    el.dispatchEvent(new Event("scroll"));
    (Array.from(document.querySelectorAll("button")).find((b) => /^All sources/.test(b.textContent ?? "")) as HTMLElement).click();
    return 3000;
  });
  await page.locator(".doc-head").waitFor({ state: "detached" });
  await openSource(page, "A quick way out");
  await until("he comes back to where he left", async () => Math.abs((await top()) - left) < 200).catch(async () => {
    throw new Error(`he left at ${left} and came back at ${await top()}`);
  });
});

journey("reader: the app going away straight after a jump keeps the place he jumped to, not the one before (real-use round 11)", async (page) => {
  // F1026 kept it when he left through the app; a quit or reload inside the same wait ran no cleanup, and a Find
  // jump 140 pages on was forgotten.
  await openSource(page, "A quick way out");
  const top = () => page.evaluate(() => Math.round(document.querySelector(".reader-scroll")?.scrollTop ?? -1000));
  await page.evaluate(() => { document.querySelector(".reader-scroll")!.scrollTop = 9000; });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const el = document.querySelector(".reader-scroll")!;
    el.scrollTop = 5000;
    el.dispatchEvent(new Event("scroll"));
    location.reload();
  });
  await page.waitForLoadState("domcontentloaded");
  await page.getByRole("button", { name: /^All sources/ }).waitFor();
  await openSource(page, "A quick way out");
  await until("he comes back to where he was when the app went", async () => Math.abs((await top()) - 5000) < 200).catch(async () => {
    throw new Error(`the app went away at 5000 and he came back at ${await top()}`);
  });
});

journey("reader: on the Light reading page, every line of text in the source pane can be read: Finish, the way-back chip, what floats over the page (real-use round 6)", async (page) => {
  await page.evaluate(() => localStorage.setItem("ore.page", "light"));
  try {
    await page.reload();
    const part = (n: number) => `## Part ${n}\n\n` + `Part ${n} says one thing at length, so the source runs long enough to scroll. `.repeat(12);
    await page.getByRole("button", { name: "+ Add" }).click();
    await page.getByLabel("Link, file path or text").fill(`# A light trip in parts\n\n${Array.from({ length: 40 }, (_, i) => part(i + 1)).join("\n\n").replace("## Part 30\n\nPart 30 says one thing", "## Part 30\n\nPart 30 says one thing[^1]")}\n\n[^1]: A note under the page, shown over it.\n`);
    await page.keyboard.press("Enter");
    await page.locator(".doc").getByText("Part 1 says one thing").first().waitFor();
    await page.waitForTimeout(500);
    // The chip that leads back after a jump.
    await page.locator("nav.outline").hover();
    await page.locator(".outline-panel button").filter({ hasText: /Part 30$/ }).click();
    await page.mouse.move(420, 300);
    await page.locator(".way-back").waitFor();
    // A footnote's preview, over the page.
    await page.locator(".doc a.fn").first().hover();
    await page.locator(".reader-pane .tip.note").getByText("A note under the page").waitFor();
    const low = await page.locator(".reader-pane").evaluate((pane) => {
      const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
      const rgba = (color: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const lum = (c: number[]) => c.slice(0, 3).reduce((v, x, i) => {
        const s = x / 255;
        return v + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!;
      }, 0);
      const out: string[] = [];
      for (const el of pane.querySelectorAll<HTMLElement>("*")) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!own || !r.width || !r.height || cs.visibility === "hidden" || +cs.opacity === 0 || (el as HTMLButtonElement).disabled) continue;
        let bg = [255, 255, 255];
        const layers: number[][] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.unshift(rgba(getComputedStyle(e).backgroundColor));
        for (const l of layers) bg = bg.map((v, i) => (l[i]! * l[3]!) / 255 + v * (1 - l[3]! / 255));
        const a = lum(rgba(cs.color)), b = lum(bg);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < 3) out.push(`${el.className || el.tagName} "${el.textContent!.trim().slice(0, 24)}" ${ratio.toFixed(2)}`);
      }
      return out;
    });
    if (low.length) throw new Error(`text on the Light page under 3:1: ${JSON.stringify(low.slice(0, 12))}`);
  } finally {
    await page.evaluate(() => localStorage.removeItem("ore.page"));
    await page.reload();
  }
});

journey("reader: an open source whose doc.md is broken outside Ore says so, keeps its text, and reads again once mended", async (page) => {
  const title = `Field notes ${Date.now()}`;
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# ${title}\n\nA passage he is in the middle of reading. Another sentence follows it.`);
  await page.keyboard.press("Enter");
  const text = page.locator(".doc").getByText("A passage he is in the middle of reading");
  await text.waitFor();
  await settled(page);
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
  const year = readdirSync(join(LIB, "items")).filter((y) => /^\d{4}$/.test(y)).find((y) => readdirSync(join(LIB, "items", y)).some((d) => d.endsWith(id)))!;
  const doc = join(LIB, "items", year, readdirSync(join(LIB, "items", year)).find((d) => d.endsWith(id))!, "doc.md");
  const good = readFileSync(doc, "utf8");
  const said = page.locator(".toast", { hasText: "doc.md can’t be read" });
  try {
    writeFileSync(doc, good.replace(/^title: .*$/m, 'title: "Unclosed title'));
    await awayAndBack(page);
    await said.waitFor();
    await text.waitFor();
    // Said once, not on every look away and back.
    await awayAndBack(page);
    await settled(page);
    if ((await said.count()) > 1) throw new Error("the same unreadable file was said twice");
    writeFileSync(doc, good.replace(/^title: .*$/m, `title: ${title} mended`));
    await awayAndBack(page);
    await page.locator(".doc-head").filter({ hasText: `${title} mended` }).waitFor();
  } finally {
    writeFileSync(doc, good);
  }
});

// F1705
journey("the app reopens in the source whose note he was writing, and on Home once he has left it (real-use round 19)", async (page) => {
  // A relaunch mid-note opened Home: his words were saved, but he had to find the source again to go on (D58 amended, Tyler 2026-12-01).
  const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id;
  const note = async () => ((await ore("notes", id)) as { text?: string }).text ?? "";
  const was = await note();
  try {
    await openSource(page, AGENTS);
    await page.locator(".mynotes .note-editor .ProseMirror").first().click();
    await page.keyboard.type("Back where I was. ");
    await until("the note is saved", async () => (await note()).includes("Back where I was."));
    // Last launch's list predates the source being written in. Its absence
    // there must not close the Reader while the full list is still loading.
    const others = ((await ore("ls")) as { id: string }[]).filter((row) => row.id !== id);
    const path = /\/ore$/;
    let showCurrent!: () => void;
    const current = new Promise<void>((resolve) => { showCurrent = resolve; });
    let preview!: () => void;
    const last = new Promise<void>((resolve) => { preview = resolve; });
    await page.route(path, async (route) => {
      const args = route.request().postDataJSON().args as string[];
      if (args[0] === "ls" && args.includes("--cached")) {
        await route.fulfill({ json: { items: others, unavailable: [] } });
        return preview();
      }
      if (args[0] === "show" && args[1] === id) await last;
      if (args[0] === "ls" && args.includes("--all")) await current;
      return route.fallback();
    });
    try {
      await page.reload();
      await page.locator(".doc-head, .home-today").first().waitFor();
      if (await page.locator(".home-today").isVisible()) throw new Error("a stale preview closed the source being written in");
      await page.locator(".mynotes .note-editor").getByText("Back where I was.").first().waitFor();
    } finally {
      preview();
      showCurrent();
      await page.unroute(path);
    }
    // A source he only read, or one he left, is not reopened: the app opens on Home.
    await page.keyboard.press("Escape");
    await page.locator(".doc-head").waitFor({ state: "detached" });
    await page.reload();
    await page.locator(".home-today").waitFor();
    if (await page.locator(".doc-head").count()) throw new Error("the app reopened a source he had left");
    await openSource(page, AGENTS);
    await page.reload();
    await page.locator(".home-today").waitFor();
    if (await page.locator(".doc-head").count()) throw new Error("the app reopened a source he was only reading");
  } finally {
    await ore("notes", id, `--set=${was}`);
  }
});

journey("⌘K finds the menu bar's Toggle Note while reading, and it opens or closes the note (F1207)", async (page) => {
  await openSource(page, TESTING);
  const shown = () => page.locator(".mynotes").isVisible();
  const before = await shown();
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("Toggle Note");
  await page.locator("[cmdk-item]", { hasText: /^Toggle note/i }).first().waitFor();
  await page.keyboard.press("Enter");
  await until("Toggle Note from ⌘K flips the note", async () => (await shown()) !== before);
});

journey("coming back after a week: the source asks where he stopped, ↵ shows the last pages' recap, Esc reads on, and it asks once", async (page) => {
  const ore = (args: string[]) => page.evaluate((args) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke("ore", { args }), args);
  const id = ((await ore(["ls"])) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const weekAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
  let comeback: string | undefined;
  const asked: string[][] = [];
  const path = /\/ore$/;
  await page.route(path, async (route) => {
    const args = route.request().postDataJSON().args as string[];
    if (args[0] === "recap") {
      asked.push(args);
      await new Promise((ok) => setTimeout(ok, 400));
      return route.fulfill({ json: { recap: "Rereading feels fluent but tests win.", ai: { vendor: "claude", model: "mock", prompt_version: "recap@1" } } });
    }
    if (args[0] !== "show" || args[1] !== id || !comeback) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), opened_at: comeback, status: "reading" } });
  });
  try {
    // He read to the end, then stood further up: the last pages are those before where the page opens, not the furthest read.
    await openSource(page, TESTING);
    const last = (key: string) => page.evaluate((k) => Number(localStorage.getItem(k)), `ore.${key}.${id}`);
    await page.locator(".reader-scroll").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await until("he has read to the end", async () => (await last("pos")) === 1);
    await page.locator(".reader-scroll").evaluate((el) => (el.scrollTop = 100));
    await until("his place is further up", async () => (await last("pos")) < 0.5);
    comeback = weekAgo;
    await page.keyboard.press("Escape");
    await openSource(page, TESTING);
    const box = page.getByRole("dialog", { name: "Where you stopped" });
    await box.waitFor();
    const field = box.getByRole("textbox", { name: "Where you stopped" });
    await until("the question has the keys", () => field.evaluate((el) => el === document.activeElement));
    await page.keyboard.type("Tests beat rereading");
    await page.keyboard.press("Enter");
    await box.getByText("Reading your last pages…").waitFor();
    await box.getByText("Rereading feels fluent but tests win.").waitFor();
    await box.getByText("Tests beat rereading").waitFor(); // his own try stays above it, to compare
    const to = Number(/^--to=(\d+)$/.exec(asked[0]?.[2] ?? "")?.[1]);
    if (asked.length !== 1 || !(to < (await last("read")) - 300)) throw new Error(`recap asked as ${JSON.stringify(asked)}, read to ${await last("read")}`);
    await page.keyboard.press("Escape");
    await box.waitFor({ state: "detached" });
    await until("the reader has the keys again", () => page.locator(".reader-scroll").evaluate((el) => el === document.activeElement));
  } finally {
    await page.unroute(path);
  }
  // Opened today, it reads on without asking.
  await page.keyboard.press("Escape");
  await openSource(page, TESTING);
  await page.waitForTimeout(600);
  if (await page.getByRole("dialog", { name: "Where you stopped" }).count()) throw new Error("it asked again the same day");
});

journey("coming back after a week: the question stands at the window's foot at the text's end, shows its whole recap, and goes once he reads on or goes off through the source", async (page) => {
  // Month rehearsal, thinker M13 and M17, maker M19.
  const title = "A long source left for a week";
  const file = await textFile("left.md", `# ${title}\n\n${Array.from({ length: 30 }, (_, i) => `## Part ${i + 1}\n\n${`Part ${i + 1} says one thing at length, so it fills a few lines of the page. `.repeat(8)}`).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  const doc = itemFile(LIB, "a-long-source-left-for-a-week", "doc.md");
  const path = /\/ore$/;
  await page.route(path, (route) => ((route.request().postDataJSON().args as string[])[0] === "recap" ? route.fulfill({ json: { recap: "Each part said one thing, and the last one said it again. ".repeat(9), ai: { vendor: "claude", model: "mock", prompt_version: "recap@1" } } }) : route.fallback()));
  const scroll = page.locator(".reader-scroll"), box = page.getByRole("dialog", { name: "Where you stopped" });
  /** Reads to `at`, leaves, and opens it ten days later. */
  const comeBack = async (at: number, stopped?: number) => {
    await openSource(page, title);
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await scroll.evaluate((el, at) => (el.scrollTop = el.scrollHeight * at), at);
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await settled(page);
    writeFileSync(doc, readFileSync(doc, "utf8").replace(/opened_at: .*/, `opened_at: ${new Date(Date.now() - 10 * 86_400_000).toISOString()}`));
    if (stopped) await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [`ore.stopped.${made.id}`, String(stopped)]);
    await openSource(page, title);
    await box.waitFor();
  };
  const readOn = async (screens: number) => {
    for (let i = 0; i < screens * 4; i++) await scroll.evaluate((el) => (el.scrollTop += el.clientHeight / 4)), await page.waitForTimeout(350);
  };
  try {
    await page.reload();
    await comeBack(1);
    await box.getByRole("button", { name: "Remind me" }).click();
    const recap = box.getByText("Each part said one thing");
    await recap.waitFor();
    if (await recap.evaluate((p) => p.scrollHeight > p.clientHeight + 1)) throw new Error("the recap is cut");
    const foot = await box.evaluate((el) => document.querySelector(".reader-scroll")!.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom);
    if (foot > 40) throw new Error(`at the text's end the question stands ${Math.round(foot)} px above the window's foot`);
    await page.keyboard.press("Escape");
    await comeBack(0.2);
    await readOn(0.5);
    if (!(await box.count())) throw new Error("the question went after half a screen");
    await readOn(1);
    await until("he reads on and the question is gone", async () => !(await box.count()));
    // Stopped on the iPhone, whose screen ends far above this window's: opening it here is no reading on.
    await comeBack(0.5, 700);
    await page.waitForTimeout(800);
    if (!(await box.count())) throw new Error("the question went as the source opened");
    await page.keyboard.press("Escape");
    await comeBack(0.3);
    // Check the first frame with a way back, even when both are on screen for just one render.
    await scroll.evaluate((el) => {
      new MutationObserver((_, o) => {
        if (!el.querySelector(".way-back")) return;
        o.disconnect();
        if (el.querySelector(".comeback")) el.dataset.overlap = "yes";
      }).observe(el, { subtree: true, childList: true });
      el.scrollTop += el.clientHeight * 5;
    });
    const back = page.getByRole("button", { name: "Back to where you were" });
    await back.waitFor();
    if (await scroll.getAttribute("data-overlap") || await box.count()) throw new Error("the question is still there beside the way back");
    await back.click();
    await back.waitFor({ state: "detached" });
    if (await box.count()) throw new Error("going back brought the question back too");
  } finally {
    await page.unroute(path);
    await settled(page);
    await ore("archive", made.id);
  }
});

// F1633, F1681
journey("Reader: a source that became available while away opens when the library answers again", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: object }).__ORE_FAIL = { show: "The library is busy." }));
  await page.locator(".row").filter({ hasText: TESTING }).first().click();
  const alert = page.locator(".reader [role=alert]").filter({ hasText: "The library is busy." });
  await alert.waitFor();
  if (!await alert.evaluate((box) => box.contains(document.activeElement))) throw new Error("The failed source left the keyboard on the page.");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: object }).__ORE_FAIL = {}));
  await hold(page, "show", 4);
  await awayAndBack(page);
  await until("Reader requested the document again", () => isHeld(page, "show"));
  await release(page, "show");
  await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor({ timeout: 3500 });
  if (await page.locator(".reader [role=alert]").count()) throw new Error("the old error still covers the article");
});

journey("reader: a passage looked up, by a link in the text or in search, leaves his reading place where he read, until he reads on there", async (page) => {
  const part = (n: number) => `## ${n === 39 ? "39. References" : `Part ${n}`}${n === 30 ? " $$x \\to y$$" : ""}\n\n${n === 1 ? "[Begin reading](#part-2)\n\n" : ""}${n < 8 ? "The proof is in [the references](#39-references).\n\n" : ""}` + `Part ${n} says one thing at length, so the source runs long enough to scroll. `.repeat(12);
  const file = await textFile("look.md", `# A long source to look things up in\n\n${Array.from({ length: 40 }, (_, i) => part(i + 1)).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  await ore("highlight", made.id, "--exact", "Part 30 says one thing at length", "--intent", "keep");
  const title = "A long source to look things up in";
  /** The part at the top of the page. */
  const at = () => page.evaluate(() => {
    const view = document.querySelector(".reader-scroll")!.getBoundingClientRect().top;
    const h = [...document.querySelectorAll<HTMLElement>(".doc h2")].filter((x) => { const r = x.getBoundingClientRect(); return r.height > 0 && r.top < view + 120; }).at(-1); // parked text has no height
    return Number(h?.textContent?.match(/\d+/)?.[0] ?? 0);
  });
  const again = async () => {
    await page.waitForTimeout(700); // a place is saved a moment after the scroll ends
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, title);
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await page.waitForTimeout(300);
    return at();
  };
  const lookUp = async (what: "highlight" | "text") => {
    await page.keyboard.press("Meta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.locator("input").fill("Part 30 says one thing at length");
    const found = palette.getByRole("option", { name: new RegExp(title) });
    await (what === "text" ? found.first() : found.last()).click(); // the highlight comes under the match in the text
    await until(`the ${what} he looked up is in view`, async () => (await at()) >= 29);
    await page.keyboard.press("Escape");
  };
  try {
    await page.reload();
    await openSource(page, title);
    await page.locator(".reader-scroll[data-whole]").waitFor();
    // A link from a contents page is where he goes to read, not a look-up.
    await page.locator(".doc a", { hasText: "Begin reading" }).click();
    await until("Begin reading goes to its part", async () => (await at()) === 2);
    if ((await again()) !== 2) throw new Error(`he began reading at part 2 by a link, and it opened again at part ${await at()}`);
    await page.mouse.move(420, 300);
    while ((await at()) < 3) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(900);
    }
    const read = await at();
    await page.waitForTimeout(700);
    await page.locator(".doc a", { hasText: "the references" }).nth(read - 1).click();
    await until("the link goes to its part", async () => (await at()) >= 38);
    // Back and forward to it again: still a look-up.
    await page.keyboard.press("Meta+[");
    await until("⌘[ goes back", async () => (await at()) === read);
    await page.keyboard.press("Meta+]");
    await until("⌘] goes to the link's part again", async () => (await at()) >= 38);
    if ((await again()) !== read) throw new Error(`he read to part ${read}, followed a link, and it opened again at part ${await at()}`);
    for (const what of ["highlight", "text"] as const) {
      await lookUp(what);
      if ((await again()) !== read) throw new Error(`he read to part ${read}, looked up a ${what === "text" ? "passage" : what}, and it opened again at part ${await at()}`);
    }
    // Collected sets a formula in the heading over his marks: it stood there as raw TeX, "Critique \\to Revision" (papers M42).
    await page.getByRole("tab", { name: "Collected" }).click();
    await page.locator(".cp-section h3", { hasText: "Part 30" }).locator(".katex").waitFor();
    // And the outline says it once: it read "x→yx \\to yx→y".
    const line = await page.locator(".outline-panel button", { hasText: "Part 30" }).textContent();
    if (line !== "Part 30 x→y") throw new Error(`the outline's line for a heading with a formula reads: ${line}`);
    await lookUp("highlight");
    await page.mouse.move(420, 300);
    for (let i = 0; i < 9; i++) {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(900);
    }
    if ((await again()) < 30) throw new Error(`he read on from what he looked up, and it opened again at part ${await at()}`);
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});

// Month rehearsal, 2026-12-25: a formula, a line of code or a table wider than the column stopped at its edge and read as a whole, wrong one.
journey("Reader: a formula, a line of code and a table wider than the column fade at the edge that hides more, and a short one doesn't", async (page) => {
  const row = (cell: (i: number) => string) => `|${Array.from({ length: 14 }, (_, i) => ` ${cell(i)} |`).join("")}`;
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(`# Wide formulas\n\nThe first is long.\n\n$$\np(y|x) = ${Array.from({ length: 14 }, (_, i) => `p_{${i}}(y_{${i}}|x, z)`).join(" + ")}\n$$\n\nThe second is short.\n\n$$\n\\begin{equation}\na + b \\tag{3}\n\\end{equation}\n$$\n\nCode does the same.\n\n\`\`\`python\nax.scatter(${Array.from({ length: 20 }, (_, i) => `data${i}`).join(", ")}, facecolor='C0', edgecolor='k')\nplt.show()\n\`\`\`\n\n${row((i) => `Measure ${i + 1}`)}\n${row(() => "---")}\n${row((i) => `value ${i}`)}\n\nThis table is narrow.\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n$$\n\\begin{align} a &= b \\\\ c &= d \\end{align}\n$$\n\nThat is all.`);
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("That is all.").waitFor();
  const formula = page.locator(".doc .katex-display");
  const scrollTo = (box: Locator, part: number) => box.evaluate((el, part) => { el.scrollLeft = (el.scrollWidth - el.clientWidth) * part; }, part);
  const code = page.locator(".doc pre.code-block > code");
  // Past the middle too: the right edge was cut clean there, 90 px of code still to come (month rehearsal, course M29).
  for (const box of [formula.first(), code]) for (const [part, fades] of [[0, "right"], [0.7, "left right"], [1, "left"]] as const) {
    await scrollTo(box, part);
    await until(`${part * 100}% along, it fades on the ${fades}`, async () => (await fadedEdges(page, box)) === fades);
  }
  if ((await fadedEdges(page, formula.nth(1))) !== "none") throw new Error("a formula that fits is faded");
  // The language's name lay over a long line of code (course M26).
  const nameEnds = await page.locator(".doc pre.code-block").evaluate((el) => { const name = getComputedStyle(el, "::after"); return parseFloat(name.top) + parseFloat(name.height); });
  if (nameEnds > 0) throw new Error(`the language's name lies ${nameEnds}px into the code's box`);
  // Copy too: it came up on the end of the first line, and a drag to that end let go on the button (coder M9).
  await code.hover();
  const under = await code.evaluate((el) => {
    const { right, top } = el.getBoundingClientRect();
    return document.elementFromPoint(right - 4, top + 8)?.closest("code, button")?.tagName;
  });
  if (under !== "CODE") throw new Error(`at the end of the code's first line the pointer is on a ${under}`);
  // A highlight's tint is as wide as its formula, and its number stays at the edge: the number was drawn over the formula.
  const clear = await formula.nth(1).evaluate((el) => {
    el.querySelector(".katex")!.setAttribute("data-tint", "hl-keep");
    const right = Math.max(...[...el.querySelectorAll(".base, .katex-base")].filter((b) => !b.closest(".tag, .katex-tag")).map((b) => b.getBoundingClientRect().right));
    return el.querySelector(".tag, .katex-tag")!.getBoundingClientRect().left - right;
  });
  if (!(clear > 20)) throw new Error(`the number of a highlighted formula stands ${clear}px after it`);
  // Lines set together get no number the text doesn't have: on the iPhone it lay over the formula (F2892).
  if (await formula.nth(2).locator(".eqn-num").first().evaluate((el) => getComputedStyle(el, "::before").content !== "none")) throw new Error("a formula of two lines is numbered");
  // A wide table fades until its last column shows: it was unseen.
  const table = page.locator(".doc table");
  for (const [part, fades] of [[0, "right"], [0.7, "right"], [1, "none"]] as const) {
    await table.first().evaluate((el, part) => { el.scrollLeft = (el.scrollWidth - el.clientWidth) * part; }, part);
    await until(`the wide table ${part * 100}% along, its faded edge: ${fades}`, async () => (await fadedEdges(page, table.first())) === fades);
  }
  await page.locator(".toast").waitFor({ state: "detached" }); // it lies by the narrow table's foot
  if ((await fadedEdges(page, table.nth(1))) !== "none") throw new Error("a table that fits is faded");
});
