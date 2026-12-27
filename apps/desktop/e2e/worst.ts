// What the Mac's and the iPhone's journeys on the `worst` library share (journeys/worst-reader, phone-worst-reader).
import type { Page } from "playwright";
import { until } from "./harness";

export const PAPER = "The effects of distributed practice";
export const box = async (page: Page, sel: string) => {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error(`${sel} is not on screen`);
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};
/** The date on the author's own line, after the names: they give way to it, and its dot never starts a line. */
export async function dateBesideNames(page: Page) {
  const by = await box(page, ".doc-head .by"), when = await box(page, ".doc-head .when");
  if (when.y > by.bottom || when.bottom < by.y || when.x < by.x + 100) throw new Error("the date is not beside the names: a line starts with its dot (F-new-byline-dot)");
}
/** The first passage in view and how far down it is, to tell that he is back where he was. */
const place = (page: Page) => page.evaluate(() => {
  const top = document.querySelector(".reader-scroll")!.getBoundingClientRect().top + 60;
  const p = [...document.querySelectorAll(".doc p, .doc h2")].find((e) => e.getBoundingClientRect().top >= top)!;
  return { words: p.textContent!.slice(0, 24), y: Math.round(p.getBoundingClientRect().top) };
});
const same = (a: { words: string; y: number }, b: { words: string; y: number }) => a.words === b.words && Math.abs(a.y - b.y) <= 2;
export const down = async (page: Page, y: number) => {
  await page.locator(".reader-scroll").evaluate((el, y) => void (el.scrollTop = y), y);
  await page.waitForTimeout(400);
};
/** Rename and Edit author from down the page: the field in view, and back where he was after `key`. */
export async function renameFrom(page: Page, open: () => Promise<void>, field: string, key: string) {
  const was = await place(page);
  await open();
  await page.locator(field).waitFor();
  await page.waitForTimeout(300);
  const f = await box(page, field), pane = await box(page, ".reader-scroll");
  if (f.y < pane.y || f.bottom > pane.bottom) throw new Error(`${field} opened at ${Math.round(f.y)}, outside the text's ${Math.round(pane.y)} to ${Math.round(pane.bottom)}: the next key replaces it unseen (F-new-rename-far)`);
  await page.keyboard.press(key);
  await page.locator(field).waitFor({ state: "detached" });
  await until(`${key} goes back to where he was`, async () => same(await place(page), was));
}
