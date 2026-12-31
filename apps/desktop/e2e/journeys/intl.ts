// The Mac's screens on the `intl` library (scripts/mock/seed-intl.ts): the seed, with sources, skills, notes and
// exercises in Arabic, Hebrew, Chinese, Japanese, Thai, Hindi and emoji, words wider than any column, a podcast
// episode and a photographed page. Each journey reaches a screen with those on it, so the every-control sweep
// (e2e/controls.ts) sees them there, and `layout` (harness.ts) looks for what such text breaks.
import { LONG_WORD, SKILLS, TITLES } from "../../scripts/mock/intl-text";
import { journey, layout, reveal, startReview, until } from "../harness";

journey("other languages: Home, the sidebar and All sources hold every name inside the window", async (page) => {
  await page.locator(".home-path").waitFor();
  await layout(page, "mac-home");
  await page.getByRole("button", { name: /^All sources/ }).click();
  for (const t of Object.values(TITLES)) await page.locator("main .row").filter({ hasText: t.slice(0, 30) }).first().waitFor();
  await layout(page, "mac-all-sources");
});

for (const [key, title] of Object.entries(TITLES)) {
  journey(`other languages: the ${key} source opens with its text inside the column`, async (page) => {
    // On its title: the middle of a row this wide is a skill chip, which opens the skill picker.
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator("main .row").filter({ hasText: title.slice(0, 30) }).first().locator(".row-main > :first-child").click({ position: { x: 20, y: 8 } });
    await page.locator(".doc-head").filter({ hasText: title.slice(0, 30) }).waitFor();
    await layout(page, `mac-source-${key}`);
    if (key === "arabic" || key === "hebrew") {
      const dir = await page.locator(".doc p").first().evaluate((p) => getComputedStyle(p).direction);
      if (dir !== "rtl") throw new Error(`the ${key} source's first paragraph runs ${dir}`);
      // A table's columns run the way its words do: the first one on the right.
      const cols = await page.locator(".doc table").evaluateAll((ts) => ts.map((t) => getComputedStyle(t).direction));
      if (cols.some((d) => d !== "rtl")) throw new Error(`the ${key} source's table has its columns ${cols}`);
    }
    if (key === "arabic") {
      // The open highlight's handles stand at the letters it starts and ends on: here it starts on the right, and its
      // last letter carries a vowel mark, which has no width.
      const para = page.locator(".doc p").filter({ hasText: "ممارسة الاسترجاع" }).first();
      await para.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const letter = (i: number) => para.evaluate((el, i) => {
        const r = new Range();
        r.setStart(el.firstChild!, i);
        r.setEnd(el.firstChild!, i + 1);
        const { left, right, top, height } = r.getBoundingClientRect();
        return { left, right, y: top + height / 2 };
      }, i);
      const hit = await letter(3);
      await page.mouse.click((hit.left + hit.right) / 2, hit.y);
      const start = page.locator(".grab-edge.start"), end = page.locator(".grab-edge.end");
      await start.waitFor();
      const words = (await start.getAttribute("aria-valuetext"))!;
      const mid = async (l: typeof start) => { const b = (await l.boundingBox())!; return b.x + b.width / 2; };
      const off = [(await mid(start)) - (await letter(0)).right, (await mid(end)) - (await letter(words.length - 2)).left];
      if (off.some((d) => Math.abs(d) > 3)) throw new Error(`the highlight's handles stand ${off.map(Math.round)} px from its first and last letters`);
      await page.keyboard.press("Escape");
      // Find brings a match past the edge of a table's box into sight.
      const last = page.locator(".doc table tr:last-child td:last-child").first();
      const wide = await last.evaluate((td) => {
        const box = td.closest("table")!;
        box.style.width = "120px"; // narrower than its columns, so it scrolls sideways
        return box.scrollWidth > box.clientWidth + 40;
      });
      if (!wide) throw new Error("the table doesn't scroll sideways, so this checks nothing");
      await page.keyboard.press("Meta+f");
      // The middle one too: its row opens with an English word, but the table runs right to left, so nothing is pinned.
      for (const cell of [last, page.locator(".doc table tr:last-child td:nth-child(2)").first()]) {
        await page.getByLabel(/^Find in /).fill((await cell.innerText()).trim());
        await until("the cell's match is inside the table's box", () => cell.evaluate((td) => {
          const box = td.closest("table")!.getBoundingClientRect(), r = td.getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1;
        }));
      }
    }
    if (key === "japanese") {
      // Left to right, a table's first column stays put over the rest: Find's match never hides under it.
      const row = page.locator(".doc table tbody tr").first(), cell = (i: number) => row.locator("td").nth(i);
      const wide = await row.evaluate((tr) => {
        const box = tr.closest("table")!;
        for (const td of tr.children) (td as HTMLElement).style.minWidth = "150px";
        box.style.width = "320px";
        return box.scrollWidth > box.clientWidth + 100;
      });
      if (!wide) throw new Error("the table doesn't scroll sideways, so this checks nothing");
      await page.keyboard.press("Meta+f");
      const last = (await row.locator("td").count()) - 1;
      for (const i of [last, 1]) {
        await page.getByLabel(/^Find in /).fill((await cell(i).innerText()).trim());
        await until(`column ${i + 1}'s match shows beside the pinned column`, () => cell(i).evaluate((td) => {
          const box = td.closest("table")!.getBoundingClientRect(), pin = td.parentElement!.firstElementChild!.getBoundingClientRect();
          const words = new Range();
          words.selectNodeContents(td);
          const r = words.getBoundingClientRect();
          return r.left >= pin.right - 1 && r.left < box.right;
        }));
      }
    }
  });
}

for (const [key, name] of Object.entries(SKILLS)) {
  journey(`other languages: the ${key} skill's page holds its name and its note`, async (page) => {
    await page.locator(".sidebar .side-main").filter({ hasText: name.slice(0, 20) }).first().click();
    await page.locator(".desk-bar").filter({ hasText: name.slice(0, 20) }).waitFor();
    await layout(page, `mac-skill-${key}`);
  });
}

journey("other languages: a review of every due exercise keeps each question and answer inside its card", async (page) => {
  await page.locator(".home-path").waitFor();
  await startReview(page, null);
  for (let i = 0; i < 14; i++) {
    await layout(page, `mac-review-${i}-question`);
    await reveal(page);
    await layout(page, `mac-review-${i}-answer`);
    const good = page.getByRole("button", { name: "Good", exact: true });
    await good.click();
    // Until the rating is saved this question stays, and it could read as the next one (CI on #1003).
    await good.waitFor({ state: "detached" });
    const done = page.getByRole("button", { name: "Done", exact: true });
    await page.waitForTimeout(400);
    await page.locator(".review-q").or(done).first().waitFor();
    if (await done.count()) break;
  }
  await layout(page, "mac-review-end");
});

journey("other languages: ⌘K finds a source by a word in its own script", async (page) => {
  await page.locator(".home-path").waitFor();
  for (const q of ["الاختبار", "测试效应", LONG_WORD.slice(0, 20), "🧪"]) {
    await page.keyboard.press("Meta+k");
    await page.keyboard.type(q);
    await page.locator("[cmdk-item]").first().waitFor();
    await page.waitForTimeout(400);
    await layout(page, `mac-palette-${q.codePointAt(0)}`);
    await page.keyboard.press("Escape"); // clears what he typed
    await page.keyboard.press("Escape");
    await page.locator("[cmdk-item]").first().waitFor({ state: "detached" });
  }
});
