import { join } from "node:path";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { journey, longPassages, openSource, ore, textFile, until } from "../harness";
import type { Page } from "playwright";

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

journey("reader: bigger text while a long text is still being drawn keeps the passage he is on where it is", async (page) => {
  const passages = Array.from({ length: 2500 }, (_, i) => `Passage ${i + 1} goes on about recall and spacing, long enough to wrap across a couple of lines of the reading column at any size.`).join("\n\n");
  const made = (await ore("add", await textFile("early-size.md", `# A size while it opens\n\n${passages}\n`), "--no-enrich")) as { id: string };
  const holdDraw = (hold: boolean) => page.evaluate((hold) => void ((window as unknown as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW = hold), hold);
  try {
    await page.reload();
    await holdDraw(true);
    await openSource(page, "A size while it opens");
    const passage = page.locator(".doc p", { hasText: /^Passage 50 / });
    await passage.waitFor({ state: "attached" });
    const down = () => passage.evaluate((p) => Math.round(p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top));
    await passage.evaluate((p) => void (document.querySelector(".reader-scroll")!.scrollTop += p.getBoundingClientRect().top - document.querySelector(".reader-scroll")!.getBoundingClientRect().top - 2));
    await page.waitForTimeout(300);
    const was = await down(), still = async (when: string) => {
      await page.waitForTimeout(300);
      if (Math.abs((await down()) - was) > 3) throw new Error(`${when}, his passage went from ${was}px to ${await down()}px down`);
    };
    for (let i = 0; i < 2; i++) await page.keyboard.press("Meta+Equal");
    await still("two sizes bigger");
    if (await page.locator(".reader-scroll[data-whole]").count()) throw new Error("the text was whole before the size changed: this checks nothing");
    await holdDraw(false);
    await page.locator(".reader-scroll[data-whole]").waitFor();
    await still("once the text was whole");
  } finally {
    await holdDraw(false).catch(() => {});
    for (let i = 0; i < 2; i++) await page.keyboard.press("Meta+Minus");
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
