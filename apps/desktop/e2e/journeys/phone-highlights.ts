import { join } from "node:path";
import { atRest, doubleTap, finger, journey, longPassages, PHONE_LIB, phoneSource, phoneWith, pointAt, slid, tap, TESTING, until } from "../harness";

journey("phone: a double tap highlights the paragraph and opens it, a heading and a highlight keep their taps (D224)", async (page) => {
  await phoneSource(page, TESTING);
  await page.waitForTimeout(400);
  const kept = () => page.evaluate(() => ["hl-keep", "hl-active"].flatMap((k) => [...(CSS.highlights.get(k) ?? [])].map((r) => r.toString())));
  const at = (phrase: string) => pointAt(page, phrase, ".phone-reader .doc");
  const twice = (p: { x: number; y: number }) => doubleTap(page, p.x, p.y);
  const before = (await kept()).length;
  const heading = await at("Why it works");
  await twice(heading);
  await page.waitForTimeout(600);
  if ((await kept()).length !== before) throw new Error(`a double tap on a heading highlighted ${JSON.stringify(await kept())}`);
  const p = await at("familiarity is easily");
  // As the ink's last stroke goes, its words have their tint: on a busy phone they stood bare until the next drawing.
  await page.evaluate(() => {
    const w = window as unknown as { __bare?: boolean }, tints = () => CSS.highlights.get("hl-keep")?.size ?? 0, before = tints();
    new MutationObserver((ms) => ms.some((m) => [...m.removedNodes].some((n) => (n as Element).className === "ink")) && (w.__bare = tints() <= before)).observe(document.body, { childList: true, subtree: true });
  });
  await twice(p);
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await until("the paragraph is highlighted", async () => (await kept()).some((t) => t.startsWith("Rereading, by contrast") && t.endsWith("weaker results.")));
  await until("the ink dries into the page's highlights with no bare moment", () => page.evaluate(() => (window as unknown as { __bare?: boolean }).__bare === false));
  const count = (await kept()).length;
  await twice(p);
  await page.waitForTimeout(600);
  if ((await kept()).length !== count) throw new Error("a double tap on a highlight stacked a second one");
}, "phone");

// Month rehearsal, 2026-12-26, science M4: a paper's paragraph is taller than the phone, and its popup opened two screens down.
journey("phone: a double tap on a paragraph taller than the screen opens its popup by the finger", async (page) => {
  const words = "A time dependency of the effects of sleep on memory formation was found in many studies of recall. ".repeat(20).trim();
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A long paragraph", body: `Before it.\n\n${words}\n\nAfter it.\n` })).dir, async () => {
    await phoneSource(page, "A long paragraph");
    await atRest(page.locator(".phone-full, .phone-shell"));
    await doubleTap(page, 180, 420);
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await popup.waitFor();
    await page.waitForTimeout(500);
    const box = (await popup.boundingBox())!;
    if (box.y < 420 || box.y > 460) throw new Error(`tapped at 420, the popup is at ${Math.round(box.y)}`);
  });
}, "phone");

journey("phone: Question pressed on and off leaves the popup of a paragraph that fills the screen where it stands", async (page) => {
  const words = "A time dependency of the effects of sleep on memory formation was found in many studies of recall. ".repeat(5).trim();
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A full paragraph", body: `Before it.\n\nAnd one more line.\n\n${words}\n\n${"After it, more to read. ".repeat(60)}\n` })).dir, async () => {
    await phoneSource(page, "A full paragraph");
    await atRest(page.locator(".phone-full, .phone-shell"));
    await doubleTap(page, 180, 500);
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await popup.waitFor();
    const question = popup.getByRole("button", { name: /^Question/ });
    const tops: number[] = [];
    for (let n = 0; n < 4; n++) {
      await atRest(popup);
      const top = await popup.evaluate((el) => {
        const bar = el.closest(".phone-source")!.querySelector(".phone-bar")!.getBoundingClientRect();
        const tools = el.closest(".reader")!.querySelector(".phone-tools")!.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        if (rect.bottom > tools.top + 1) throw new Error(`the popup ends at ${rect.bottom} behind the reading tools at ${tools.top}`);
        if (rect.top < bar.bottom - 1) throw new Error(`the popup at ${rect.top} is under the bar ending at ${bar.bottom}`);
        return Math.round(rect.top);
      });
      tops.push(top);
      await tap(page, question);
      await until("Question toggles without dismissing the popup", async () => await question.getAttribute("aria-pressed") === String(n % 2 === 0));
    }
    if (Math.max(...tops) - Math.min(...tops) > 60) throw new Error(`the popup's top as Question goes on and off: ${tops.join(", ")}`);
  });
}, "phone");

journey("phone: a selection handle held at the bottom of the screen turns the page after a moment and the selection runs on (Books)", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const md = longPassages("Passages on the phone");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "Passages on the phone", body: md.slice(md.indexOf("Passage 1 ")) })).dir, async () => {
    await phoneSource(page, "Passages on the phone");
    await page.locator(".phone-reader .doc p", { hasText: "Passage 40 " }).waitFor();
    await page.waitForTimeout(400);
    const pane = page.locator(".phone-reader .reader-scroll");
    const top = () => pane.evaluate((e) => e.scrollTop);
    const was = await top();
    // As iOS's handles move it: a word selected, then the selection's end dragged down to a word at the bottom of the screen.
    const start = await page.evaluate(() => {
      const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
      const ps = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")];
      const p = ps.find((p) => p.getBoundingClientRect().top > b.top + b.height / 2)!;
      const t = p.firstChild as Text;
      getSelection()!.setBaseAndExtent(t, 0, t, 7);
      return Number(p.textContent!.match(/Passage (\d+)/)![1]);
    });
    await page.waitForTimeout(150); // a change of its own: a new selection alone never turns the page
    // The word the handle is dragged to must be there to drag to: as the first phone journey of a CI shard, on a
    // phone build just started, nothing answered at that point yet and the drag below threw on null (F475).
    let under = "";
    await until("there is text at the foot of the reader to drag the handle to", async () => {
      under = await page.evaluate(() => {
        const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
        const end = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")].find((q) => q.getBoundingClientRect().bottom > b.bottom - 40);
        if (!end) return "no paragraph reaches the reader's foot";
        const [x, y] = [end.getBoundingClientRect().left + 20, Math.min(end.getBoundingClientRect().bottom, b.bottom) - 30];
        if (document.caretRangeFromPoint(x, y)) return "";
        const at = document.elementFromPoint(x, y);
        return `no text at ${Math.round(x)},${Math.round(y)} (window ${innerWidth}×${innerHeight}, reader ends at ${Math.round(b.bottom)}): ${at ? `${at.tagName}.${at.className}` : "nothing there"}`;
      });
      return !under;
    }, 5000).catch((e) => { throw new Error(`${(e as Error).message}: ${under}`); });
    const from = await page.evaluate((n) => {
      const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
      const ps = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")];
      const t = ps.find((p) => p.textContent!.startsWith(`Passage ${n} `))!.firstChild as Text;
      const end = ps.find((q) => q.getBoundingClientRect().bottom > b.bottom - 40)!;
      const x = end.getBoundingClientRect().left + 20;
      const y = Math.min(end.getBoundingClientRect().bottom, b.bottom) - 30;
      const c = document.caretRangeFromPoint(x, y);
      // No text under the point (F475, once on CI): say where it was and what was there.
      if (!c) throw new Error(`no text at ${Math.round(x)},${Math.round(y)}: window ${innerWidth}×${innerHeight}, pane ${Math.round(b.top)} to ${Math.round(b.bottom)}, paragraph ${Math.round(end.getBoundingClientRect().top)} to ${Math.round(end.getBoundingClientRect().bottom)}, on top there: ${document.elementFromPoint(x, y)?.className ?? "nothing"}`);
      // A button under the handle can also return a caret, but the selection must stay in the text.
      if (!end.closest(".doc")!.contains(c.startContainer))
        throw new Error(`the selection ends in ${document.elementFromPoint(x, y)?.outerHTML.slice(0, 100)} at ${x},${y}`);
      getSelection()!.setBaseAndExtent(t, 0, c.startContainer, c.startOffset);
      // When the page first moves, read frame by frame: the highlight bar comes up 300 ms in, and once moved the page then.
      const pane = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!;
      const [at, top] = [performance.now(), pane.scrollTop];
      (window as { moved?: Promise<number> }).moved = new Promise((done) => {
        const look = () => (pane.scrollTop !== top || performance.now() - at > 3000 ? done(performance.now() - at) : void requestAnimationFrame(look));
        look();
      });
      return { n, last: Number(end.textContent!.match(/Passage (\d+)/)![1]) };
    }, start);
    const moved = await page.evaluate(() => (window as { moved?: Promise<number> }).moved!);
    if (moved < 650) throw new Error(`the page moved ${Math.round(moved)} ms after the handle did, before any pause`);
    await until("held at the bottom, the page turns", async () => (await top()) > was + 300, 3000);
    await page.waitForTimeout(500);
    const sel = await page.evaluate(() => getSelection()!.toString());
    if (!sel.startsWith(`Passage ${from.n} `) || !sel.includes(`Passage ${from.last + 2} `)) throw new Error(`the selection didn't run on with the page: “${sel.slice(0, 60)}…${sel.slice(-60)}”`);
    // Its handle held still sends nothing, so it can't be told from a lifted finger: one turn per move, never a run to the end.
    const turned = await top();
    await page.waitForTimeout(1500);
    if ((await top()) !== turned) throw new Error("the page kept turning by itself after one turn, with no move of the handle");
  });
}, "phone");

journey("phone: the highlight bar waits for a long press to lift (F2374)", async (page) => {
  // A long press held a second on a word low on the screen: the bar came up under the finger still down, the lift
  // landed on the bar, and iOS ran the selection from the word back to the start of the text.
  await phoneSource(page, TESTING);
  await slid(page);
  await finger(page, "touchstart", 120, 600);
  await page.evaluate(() => {
    const t = document.createTreeWalker(document.querySelector(".phone-reader .doc p")!, NodeFilter.SHOW_TEXT).nextNode() as Text;
    getSelection()!.setBaseAndExtent(t, 0, t, t.data.indexOf(" "));
  });
  await page.waitForTimeout(800);
  const bar = page.locator(".touch-highlight");
  if (await bar.count()) throw new Error("the highlight bar came up under a finger still held down");
  await finger(page, "touchend", 120, 600);
  await bar.waitFor();
}, "phone");

journey("phone: Play from here over words he has highlighted plays and leaves that highlight; words only pointed at are not kept", async (page) => {
  await phoneSource(page, "Lecture 4");
  await slid(page);
  const pick = async (cue: number, words: number) => {
    await page.evaluate(([cue, words]) => {
      const p = [...document.querySelectorAll(".phone-reader .doc p")][cue]!;
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      let t = walk.nextNode() as Text;
      for (let n; (n = walk.nextNode() as Text); ) if (n.data.length > t.data.length) t = n;
      const from = t.data.search(/\p{L}/u);
      getSelection()!.setBaseAndExtent(t, from, t, from + t.data.slice(from).split(" ").slice(0, words).join(" ").length);
    }, [cue, words] as const);
    await tap(page, page.locator(".touch-highlight .keep"));
    await page.locator(".popup").waitFor();
  };
  const marks = () => page.evaluate(() => [...((CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("hl-keep") ?? [])].map((r) => r.toString().trim()));
  const play = page.locator(".popup").getByRole("button", { name: "Play from here" });
  const had = await marks();
  // Only pointed with: gone once it plays.
  await pick(1, 2);
  await tap(page, play);
  await page.locator(".popup").waitFor({ state: "detached" });
  await until("the words he pointed with are plain again", async () => (await marks()).length === had.length);
  // One he keeps, with a note.
  await pick(1, 2);
  await page.locator(".popup .field").fill("Try this tomorrow");
  await page.touchscreen.tap(195, 120);
  await page.locator(".popup").waitFor({ state: "detached" });
  await until("it is kept", async () => (await marks()).length === had.length + 1);
  const kept = (await marks()).sort().join(" | ");
  // Selected again past its end, and played before the save answers.
  await page.evaluate(() => {
    const out = Promise.withResolvers<void>();
    Object.assign(window, { __ORE_SLOW: { highlight: out.promise }, letHighlight: out.resolve });
  });
  await pick(1, 4);
  await tap(page, play);
  await page.locator(".popup").waitFor({ state: "detached" });
  await page.evaluate(() => (Object.assign(window, { __ORE_SLOW: {} }) as unknown as { letHighlight: () => void }).letHighlight());
  await page.waitForTimeout(800);
  const same = async (when: string) => {
    const left = (await marks()).sort().join(" | ");
    if (left !== kept) throw new Error(`${when}, the highlights were ${kept} and are ${left}`);
  };
  await same("played before the save answered");
  await pick(1, 4);
  await page.waitForTimeout(600);
  await tap(page, play);
  await page.locator(".popup").waitFor({ state: "detached" });
  await page.waitForTimeout(600);
  await same("played after it");
}, "phone");

journey("phone: lift offers settled words at once, but a moved handle still has to settle", async (page) => {
  await phoneSource(page, TESTING);
  await slid(page);
  const bar = page.locator(".touch-highlight");
  for (const move of [true, false]) {
    await finger(page, "touchstart", 120, 500);
    await page.evaluate(() => {
      const t = document.createTreeWalker(document.querySelector(".phone-reader .doc p")!, NodeFilter.SHOW_TEXT).nextNode()!;
      getSelection()!.setBaseAndExtent(t, 0, t, 4);
    });
    await page.waitForTimeout(550);
    if (move) await page.evaluate(() => getSelection()!.extend(getSelection()!.anchorNode!, 7));
    await finger(page, "touchend", 120, 500);
    await page.waitForTimeout(100);
    if (await bar.count() !== Number(!move)) throw new Error(move ? "bar appeared before the new words settled" : "lift started another wait");
    await bar.waitFor();
    await page.evaluate(() => getSelection()!.removeAllRanges());
    await bar.waitFor({ state: "detached" });
  }
}, "phone");

journey("phone: a word selected where the highlight bar shows is moved clear of it, its end handle too (F2374)", async (page) => {
  // A long press on a word low on the screen: the bar with the four kinds came up over the word and its handles,
  // so the selection couldn't be seen or changed, and a second press there made a highlight.
  await phoneSource(page, TESTING);
  const pane = page.locator(".phone-reader .reader-scroll");
  await slid(page);
  const was = await pane.evaluate((e) => e.scrollTop);
  // The system's selection, as a long press leaves it: the word 100 pt above the screen's foot, where the bar is drawn.
  const select = (up: number) => page.evaluate((up) => {
    const doc = document.querySelector(".phone-reader .doc")!;
    for (let y = innerHeight - up; y > innerHeight - up - 24; y -= 4) {
      for (let x = 40; x < innerWidth - 40; x += 20) {
        const c = document.caretRangeFromPoint(x, y);
        const t = c?.startContainer;
        if (!c || !(t instanceof Text) || !doc.contains(t)) continue;
        const from = t.data.lastIndexOf(" ", c.startOffset - 1) + 1;
        const to = t.data.indexOf(" ", c.startOffset) < 0 ? t.data.length : t.data.indexOf(" ", c.startOffset);
        if (to - from < 2) continue;
        getSelection()!.setBaseAndExtent(t, from, t, to);
        return getSelection()!.toString();
      }
    }
    return "";
  }, up);
  const word = await select(100);
  if (!word.trim()) throw new Error("no word under the bar's place to select");
  const bar = page.locator(".touch-highlight");
  await bar.waitFor();
  let gap = 0;
  await until("the selected word and its end handle sit above the bar", async () => {
    gap = await page.evaluate(() => {
      const rects = [...getSelection()!.getRangeAt(0).getClientRects()];
      return document.querySelector(".touch-highlight")!.getBoundingClientRect().top - rects[rects.length - 1]!.bottom;
    });
    return gap >= 20;
  }, 3000).catch(() => { throw new Error(`the bar covers the selection: its end is ${Math.round(-gap)} pt under the bar's top (20 pt above it leaves the handle free)`); });
  if (!(await bar.isVisible())) throw new Error("the bar went away as the page moved");
  if ((await page.evaluate(() => getSelection()!.toString())) !== word) throw new Error("the selection changed as the page moved");
  if ((await pane.evaluate((e) => e.scrollTop)) <= was) throw new Error("the page didn't move the word up");
  // Its end handle dragged down two lines, under the bar again: the page stays, or it would run on under his finger.
  let moved = -1;
  await until("the page has come to rest", async () => {
    const at = moved;
    moved = await pane.evaluate((e) => e.scrollTop);
    return at === moved;
  });
  await page.evaluate(() => {
    const sel = getSelection()!;
    const top = document.querySelector(".touch-highlight")!.getBoundingClientRect().top;
    const walk = document.createTreeWalker(document.querySelector(".phone-reader .doc")!, NodeFilter.SHOW_TEXT);
    walk.currentNode = sel.focusNode!;
    const r = document.createRange();
    for (let t = walk.currentNode as Text | null, from = sel.focusOffset; t; t = walk.nextNode() as Text | null, from = 0) {
      for (let i = from + 1; i <= t.data.length; i += 4) {
        r.setStart(t, i - 1);
        r.setEnd(t, i);
        const box = r.getClientRects()[0];
        if (box && box.width > 0 && box.bottom > top) return sel.setBaseAndExtent(sel.anchorNode!, sel.anchorOffset, t, i);
      }
    }
  });
  await bar.waitFor();
  await page.waitForTimeout(600);
  const under = await page.evaluate(() => [...getSelection()!.getRangeAt(0).getClientRects()].at(-1)!.bottom + 24 - document.querySelector(".touch-highlight")!.getBoundingClientRect().top);
  if (under <= 0) throw new Error("the dragged end isn't under the bar: this checks nothing");
  if ((await pane.evaluate((e) => e.scrollTop)) !== moved) throw new Error("the page moved under a handle he dragged");
  // A word higher up stays where it is.
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await bar.waitFor({ state: "detached" });
  const top = await pane.evaluate((e) => e.scrollTop);
  if (!(await select(Math.round(844 / 2))).trim()) throw new Error("no word mid-screen to select");
  await bar.waitFor();
  await page.waitForTimeout(600);
  if ((await pane.evaluate((e) => e.scrollTop)) !== top) throw new Error("the page moved under a selection the bar doesn't cover");
}, "phone");
