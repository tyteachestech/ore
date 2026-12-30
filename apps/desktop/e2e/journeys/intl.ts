// The Mac's screens on the `intl` library (scripts/mock/seed-intl.ts): the seed, with sources, skills, notes and
// exercises in Arabic, Hebrew, Chinese, Japanese, Thai, Hindi and emoji, words wider than any column, a podcast
// episode and a photographed page. Each journey reaches a screen with those on it, so the every-control sweep
// (e2e/controls.ts) sees them there, and `layout` (harness.ts) looks for what such text breaks.
import { LONG_WORD, SKILLS, TITLES } from "../../scripts/mock/intl-text";
import { journey, layout, reveal, startReview } from "../harness";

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
