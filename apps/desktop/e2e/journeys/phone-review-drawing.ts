import type { Locator, Page } from "playwright";
import type { CardFull, DrawingAttempt } from "../../src/ore";
import { doubleTap, fits44, journey, keyboardUp, settled, slid, tap, until } from "../harness";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const mode = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const board = (page: Page) => page.getByRole("application", { name: "Draw your answer" });

async function start(page: Page) {
  await tap(page, button(page, "Start review"));
  await tap(page, page.locator(".review-pick").getByRole("button", { name: "Start review" }));
  await page.getByRole("textbox", { name: "Your answer" }).waitFor();
  await slid(page);
}

// The phone's own library, including writes since it last loaded, lives in this page.
const phone = <T,>(page: Page, ...args: string[]) => page.evaluate(async (args) => {
  const core = await import("/src/phone/core.ts" as string) as typeof import("../../src/phone/core");
  return core.run<T>(args, null);
}, args);

journey("phone: a drawn label above the keyboard, a typed answer and one rating come back together on Undo", async (page) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--type", String(28 / 17));
    document.documentElement.style.setProperty("--bold", "1");
    Object.assign(window, { __ORE_FAIL: { grade: "A drawing cannot be graded." } });
  });
  await start(page);
  const id = (await page.locator(".review-card").getAttribute("data-id"))!;
  const history = async () => (await phone<CardFull>(page, "card", "show", id, "--review")).history!.reviews;
  const before = await history();
  const answer = page.getByRole("textbox", { name: "Your answer" });
  await tap(page, answer);
  await page.keyboard.type("It rises.");
  await tap(page, mode(page, "Draw"));
  await tap(page, button(page, "Label"));
  // F-new-phone-review-label-tap. A label near the bottom right was just 36 pt high.
  const b = (await board(page).boundingBox())!;
  await page.touchscreen.tap(b.x + b.width - 4, b.y + b.height - 4);
  const label = page.getByRole("textbox", { name: "Diagram label" });
  await label.waitFor();
  await fits44(page, ".answer-drawing-board input", "Diagram label");
  await keyboardUp(page, 290);
  await until("the whole label stays between Review’s header and the keyboard", () => label.evaluate((field) => {
    const r = field.getBoundingClientRect();
    return document.activeElement === field && r.top >= document.querySelector(".review-head")!.getBoundingClientRect().bottom - 1 && r.bottom <= visualViewport!.height + 1;
  }));
  await page.keyboard.type("Rise");
  await page.keyboard.press("Enter");
  await keyboardUp(page, 0);
  await tap(page, mode(page, "Text"));
  if (await answer.inputValue() !== "It rises.") throw new Error("Switching inputs lost his text");
  await tap(page, button(page, "Compare"));
  const compared = async () => {
    await page.getByRole("img", { name: "Your drawing, Rise" }).waitFor();
    if (await page.locator(".quiz-yours").innerText() !== "It rises." || await page.locator(".review-rate .suggested, .review-grade-failed, .review-grading").count())
      throw new Error("A mixed answer lost its text or got a grade");
  };
  await compared();
  await tap(page, button(page, "Good"));
  await button(page, "Undo last rating").waitFor();
  await settled(page);
  const after = await history();
  const saved = after.find((r) => !before.some((old) => old.ts === r.ts));
  if (!saved?.drawing || saved.rating !== 3 || after.length !== before.length + 1) throw new Error("Expected one self-rated drawing");
  const attempt = await phone<DrawingAttempt>(page, "review", id, "--show-drawing", saved.ts, "--line", saved.drawing);
  const [mark] = attempt.drawing.marks;
  if (attempt.answer !== "It rises." || attempt.drawing.marks.length !== 1 || mark?.kind !== "label" || mark.text !== "Rise")
    throw new Error("The stored answer differs from what he compared");
  await tap(page, button(page, "Undo last rating"));
  await compared();
  await settled(page);
  if ((await history()).some((r) => r.ts === saved.ts)) throw new Error("Undo left the rating in his library");
}, "phone");

journey("phone: a second tap on Draw, Compare or Good cannot press the control that replaced it", async (page) => {
  await start(page);
  const twice = async (target: Locator) => {
    await target.scrollIntoViewIfNeeded();
    const r = (await target.boundingBox())!;
    await doubleTap(page, r.x + r.width / 2, r.y + r.height / 2);
  };
  const current = () => page.locator(".review-card").getAttribute("data-id");
  const first = await current();
  // Each new control appears under the same fingertip at 390 × 844.
  await twice(mode(page, "Draw"));
  await board(page).waitFor();
  if (await button(page, "Undo drawing").isEnabled()) throw new Error("The second tap on Draw made a dot");
  await tap(page, board(page));
  await twice(button(page, "Compare"));
  await settled(page);
  if (await current() !== first || !(await button(page, "Good").isVisible())) throw new Error("The second tap on Compare rated the answer");
  await twice(button(page, "Good"));
  await until("the next exercise", async () => await current() !== first);
  await settled(page);
  if (!(await mode(page, "Text").isVisible())) throw new Error("The second tap on Good revealed the next answer");
}, "phone");
