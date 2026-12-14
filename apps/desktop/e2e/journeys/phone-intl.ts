// The iPhone's screens on the `intl` library (see intl.ts): at 390 pt a long word or a name with no spaces has
// far less room, so each list, source, skill and exercise is opened with those on it.
import { SKILLS, TITLES } from "../../scripts/mock/intl-text";
import { journey, layout, phoneSource, tap } from "../harness";

journey("phone, other languages: Today and the drawer hold every name inside the screen", async (page) => {
  await page.locator(".home").waitFor();
  await layout(page, "phone-today");
  await page.locator(".home").evaluate((h) => h.scrollTo(0, h.scrollHeight));
  await layout(page, "phone-today-foot");
  await tap(page, page.getByRole("button", { name: "Open menu" }));
  await page.locator(".phone-drawer button").filter({ hasText: "Sources" }).waitFor();
  await layout(page, "phone-drawer");
  await tap(page, page.locator(".phone-drawer button").filter({ hasText: "Sources" }));
  await page.locator(".phone-sources button").first().waitFor();
  await layout(page, "phone-sources");
}, "phone");

for (const [key, title] of Object.entries(TITLES)) {
  journey(`phone, other languages: the ${key} source opens with its text inside the screen`, async (page) => {
    await phoneSource(page, title.slice(0, 30));
    await layout(page, `phone-source-${key}`);
    await page.locator(".phone-reader .reader-scroll").evaluate((s) => s.scrollTo(0, s.scrollHeight));
    await layout(page, `phone-source-${key}-foot`);
  }, "phone");
}

for (const [key, name] of Object.entries(SKILLS)) {
  journey(`phone, other languages: the ${key} skill's page holds its name and its note`, async (page) => {
    await tap(page, page.getByRole("button", { name: "Open menu" }));
    await tap(page, page.locator(".phone-drawer button").filter({ hasText: name.slice(0, 20) }).first());
    await page.locator(".skill-hero").filter({ hasText: name.slice(0, 20) }).waitFor();
    await layout(page, `phone-skill-${key}`);
  }, "phone");
}

journey("phone, other languages: a review of every due exercise keeps each question and answer inside the screen", async (page) => {
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  await layout(page, "phone-review-pick");
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  for (let i = 0; i < 16; i++) {
    const sure = page.getByRole("radio", { name: "Think so" });
    await sure.or(page.locator(".phone-full .review-end")).first().waitFor();
    if (!(await sure.count())) break;
    await layout(page, `phone-review-${i}-question`);
    await tap(page, page.getByRole("button", { name: "No idea" }));
    const good = page.getByRole("button", { name: "Good", exact: true });
    await good.waitFor();
    await layout(page, `phone-review-${i}-answer`);
    await tap(page, page.getByRole("button", { name: "Again", exact: true }).or(page.getByRole("button", { name: /^Again/ })).first());
    await page.waitForTimeout(500);
  }
  await layout(page, "phone-review-end");
}, "phone");
