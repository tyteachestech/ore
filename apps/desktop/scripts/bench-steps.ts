import type { Page } from "playwright";

/** Use the page's interaction timeout (30 s on desktop, 60 s on phone).
 *  The driver reports the step and any calls still open if this fails. */
export async function waitForQuiet(page: Page) {
  try {
    await page.waitForFunction(() => {
      const b = (window as any).__bench;
      return b.inflight === 0 && performance.now() - b.last > 300;
    }, undefined, { polling: 50 });
  } catch (e) {
    if (!(e instanceof Error) || e.name !== "TimeoutError") throw e;
    throw new Error("Ore did not settle. Expected 300 ms without long tasks and all commands finished.", { cause: e });
  }
}

/** Review starts at zero. Check the number saved after timing so the check
 *  adds no work to the sample and a short queue cannot pass as five ratings. */
export async function rateFive<T>(page: Page, action: "click" | "tap", measure: (page: Page, act: () => Promise<void>) => Promise<T>) {
  const question = page.locator(".review-q");
  const sample = await measure(page, async () => {
    for (let i = 0; i < 5; i++) {
      if (!(await question.isVisible())) {
        // There can be a gap between questions while the next one loads.
        await question.or(page.locator(".review-end, .review .err")).first().waitFor();
        if (!(await question.isVisible())) break;
      }
      const noIdea = page.getByRole("button", { name: "No idea" });
      const none = await noIdea.isVisible();
      await (none ? noIdea : page.getByRole("radio", { name: "Think so" }).first())[action]();
      // Good after No idea can require confirmation. Hard takes one press (F67).
      await page.getByRole("button", { name: none ? "Hard" : "Good", exact: true })[action]();
      // The seed repeats questions. Wait for the rating buttons to leave.
      await page.getByRole("button", { name: "Good", exact: true }).waitFor({ state: "detached" });
    }
  });
  const done = await page.locator(".review").getAttribute("data-done");
  if (done !== "5") throw new Error(`Review saved ${done ?? "an unknown number"} of 5 ratings. Check the queue in the benchmark library.`);
  return sample;
}
