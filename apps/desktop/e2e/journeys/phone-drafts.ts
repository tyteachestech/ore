import { join } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { itemFile, journey, macChanges, pasteInto, phoneReaderReady, phoneSource, settled, tap, TESTING, until, tapFact, phoneTab, skillSheet } from "../harness";

const RICH_TEXT = "Spacing in practice\nSpread reviews out\nMix the kinds\nconst gap = days(3);";

const RICH_HTML = "<h2>Spacing in practice</h2><ul><li>Spread reviews out</li><li>Mix the kinds</li></ul><pre><code>const gap = days(3);</code></pre>";

journey("phone: a rich paste left in Add keeps its headings, list and code when it is added later (F553)", async (page) => {
  // Codex test of #519 (UX-2, E1): a sheet closed and opened again kept the words but not the paste's HTML.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await pasteInto(page.locator(".add-link .field"), RICH_TEXT, RICH_HTML);
  await page.keyboard.press("Escape");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").press("Enter");
  const doc = page.locator(".phone-reader .doc").first();
  await doc.locator("li").filter({ hasText: "Mix the kinds" }).waitFor();
  await doc.locator("pre").filter({ hasText: "const gap" }).waitFor();
}, "phone");

journey("phone: text typed in Add and never sent is there after the app reopens", async (page) => {
  // Real-use round 8 (pocket3): iOS ended the app with Add open, and a long paste was gone.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const field = page.locator(".add-link .field");
  await field.fill("# Pocket interruption check\n\nA paragraph he has not added yet.");
  await page.waitForTimeout(400); // the kept text is written a moment after the last key
  await page.reload();
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await until("Add opens on what he had typed", async () => (await field.inputValue()).startsWith("# Pocket interruption check"));
  // Cleared, it is gone for good.
  await field.fill("");
  await page.keyboard.press("Escape");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.waitForTimeout(400);
  await page.reload();
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await field.waitFor();
  if (await field.inputValue()) throw new Error(`a cleared Add came back with ${JSON.stringify(await field.inputValue())}`);
  await page.keyboard.press("Escape");
}, "phone");

journey("phone: a half-typed Explain answer and a Finish recall survive a relaunch", async (page) => {
  // iOS kills a web view in the background; what he typed lived only in the page's memory.
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const field = page.locator(".phone-full textarea:visible");
  /** Rates Fact exercises Good until an Explain one comes up. */
  const toExplain = async () => {
    for (let i = 0; ; i++) {
      await page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }).waitFor();
      if (await field.count()) return;
      if (i > 10) throw new Error("no Explain exercise came up");
      await tapFact(page);
      await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
      await Bun.sleep(300);
    }
  };
  await toExplain();
  await tap(page, field);
  await page.keyboard.type("Rereading feels fluent, so it seems learned");
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }));
  await page.reload();
  // The session starts again with what is left, in its own order: the answer waits with its exercise.
  await toExplain();
  await until("the answer comes back after a relaunch", async () => (await field.inputValue().catch(() => "")) === "Rereading feels fluent, so it seems learned");
  await until("and how sure he said he was", async () => (await page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }).getAttribute("aria-checked").catch(() => null)) === "true");
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  await tap(page, page.locator(".review-end button").filter({ hasText: /^Done/ }));
  await page.locator(".phone-full").waitFor({ state: "detached" });

  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  const recall = page.getByPlaceholder("In your own words…");
  await tap(page, recall);
  await page.keyboard.type("Testing beats rereading after a delay");
  await page.reload();
  await until("the recall comes back after a relaunch", async () => (await recall.inputValue().catch(() => "")) === "Testing beats rereading after a delay");
}, "phone");

const cardFile = (lib: string, text: string) => join(lib, "cards", readdirSync(join(lib, "cards")).find((f) => f.endsWith(".md") && readFileSync(join(lib, "cards", f), "utf8").includes(text))!);

journey("phone: a kept draft goes when the Mac changes what it answered, and nothing is kept before he types", async (page) => {
  // Kept drafts outlived their questions: Finish kept one (with a copy of the questions) the moment it opened, and
  // after the Mac changed the questions the phone showed and sent answers against the old ones.
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  const recall = page.getByPlaceholder("In your own words…");
  await recall.waitFor();
  await Bun.sleep(800);
  const kept = () => page.evaluate(() => localStorage.getItem("ore.finish-drafts") ?? "");
  if ((await kept()).length > 4) throw new Error(`Finish kept a draft before he typed: ${(await kept()).slice(0, 80)}`);
  await tap(page, recall);
  await page.keyboard.type("Testing beats rereading");
  await Bun.sleep(800);
  await macChanges((lib) => itemFile(lib, "the-testing-effect", "doc.md"), "Why does rereading feel effective even when it isn't?", "Why does rereading feel so convincing?", async () => {
    await page.reload();
    await recall.waitFor();
    await until("the old recall is gone with the old questions", async () => (await recall.inputValue()) === "");
  });
  await until("the kept draft for the old questions is gone", async () => !(await kept()).includes("rereading feel effective"));

  // Review: an Explain answer typed for a question the Mac has since changed.
  await page.evaluate(() => localStorage.clear());
  await page.goto(page.url().split("#")[0]!);
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const field = page.locator(".phone-full textarea:visible");
  const toExplain = async () => {
    for (let i = 0; ; i++) {
      await page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }).waitFor();
      if (await field.count()) return;
      if (i > 10) throw new Error("no Explain exercise came up");
      await tapFact(page);
      await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
      await Bun.sleep(300);
    }
  };
  await toExplain();
  await tap(page, field);
  await page.keyboard.type("Rereading feels fluent");
  await Bun.sleep(800);
  await macChanges((lib) => cardFile(lib, "illusion of competence"), "Explain why rereading creates an illusion of competence.", "Explain why rereading misleads learners.", async () => {
    await page.reload();
    await toExplain();
    await page.getByText("Explain why rereading misleads learners.").first().waitFor();
    if ((await field.inputValue()) !== "") throw new Error("the answer typed for the old question came back under the new one");
  });
}, "phone");

journey("phone: a relaunch once Finish has marked the source Done never opens Finish again", async (page) => {
  // The phone kept "Finish open" through the closing moment: a relaunch then opened Recall for a source already Done.
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  await tap(page, page.getByRole("button", { name: "Just mark done" }));
  await page.locator(".quiz-foot button").filter({ hasText: /^Done/ }).waitFor();
  await settled(page); // Done is in the page's store: sooner, the reload drops it and the source is still To read
  await page.reload();
  await page.getByRole("button", { name: "Start review" }).waitFor(); // he is done with it: Today
  await Bun.sleep(500);
  if (await page.getByPlaceholder("In your own words…").count()) throw new Error("the relaunch opened Finish's Recall for a source already Done");
  // The list hears of Done before Finish has saved its line, and he leaves in the second of "Source finished": still Today.
  await phoneSource(page, "A very long title about the neuroscience of habit formation and why cue-routine-reward loops are harder to break than to build");
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  await tap(page, page.getByRole("button", { name: "Skip", exact: true }));
  await tap(page, page.locator("#quiz-use"));
  await page.keyboard.type("Plan next week with it");
  await page.evaluate(() => Object.assign(window, { __ORE_SLOW: { notes: 1500 } }));
  await tap(page, page.locator(".quiz-foot button").filter({ hasText: /^Done/ }));
  await page.locator(".quiz-done.moment").waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Start review" }).waitFor();
}, "phone");

journey("phone: Finish's closing card keeps its unsaved line through a failed save and a relaunch; Done recorded drops the recall", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  // A recall whose save fails, and he marks the source done without it.
  await tap(page, page.getByPlaceholder("In your own words…"));
  await page.keyboard.type("A recall he chose not to save");
  await until("what he typed is kept", async () => (await page.evaluate(() => localStorage.getItem("ore.finish-drafts") ?? "")).includes("chose not to save"));
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { recall: "The disk is full." }));
  await tap(page, page.getByRole("button", { name: "Continue" }));
  await tap(page, page.getByRole("button", { name: "Mark done without saving" }));
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  // Done is recorded: the recall he left unsaved is not kept to come back next time.
  await page.locator("#quiz-use").waitFor();
  await until("the dropped recall is no longer kept", async () => !(await page.evaluate(() => localStorage.getItem("ore.finish-drafts") ?? "")).includes("chose not to save"));
  // The closing card's own line, whose save fails: Finish stays open with it, and so does a relaunch.
  await tap(page, page.locator("#quiz-use"));
  await page.keyboard.type("Use it before every exam");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { notes: "The disk is full." }));
  await tap(page, page.locator(".quiz-foot button").filter({ hasText: /^Done/ }));
  await page.getByText("The disk is full.").first().waitFor();
  await Bun.sleep(500);
  await page.reload();
  await until("the relaunch comes back to the closing card with its line", async () => (await page.locator("#quiz-use").inputValue().catch(() => "")) === "Use it before every exam");
}, "phone");

journey("phone: a half-typed answer to What do you already know? survives a relaunch", async (page) => {
  await phoneSource(page, TESTING);
  const field = page.locator(".preq-input");
  if (!(await field.count())) await tap(page, page.locator(".preq-head"));
  await tap(page, field);
  await page.keyboard.type("Retrieval changes what I can remember");
  await Bun.sleep(500);
  await page.reload();
  await phoneReaderReady(page);
  await until("the answer comes back after a relaunch", async () => (await field.inputValue().catch(() => "")) === "Retrieval changes what I can remember");
}, "phone");

journey("phone: a link typed into Add a link and left with a tap outside is there when it opens again (Codex UX sweep, D342)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://example.com/learning-on-the-bus");
  await page.mouse.click(195, 40); // the dimmed page above the sheet
  await page.locator(".add-link").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const v = await page.locator(".add-link .field").inputValue();
  if (v !== "https://example.com/learning-on-the-bus") throw new Error(`the link he typed is gone: "${v}"`);
  await page.keyboard.press("Escape");
  // Kept for where it was typed: a skill's own Add a link (which files it there) opens empty.
  await page.locator(".add-link").waitFor({ state: "detached" });
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Sources");
  await tap(page, page.getByRole("button", { name: "Add a source to Learning" }));
  const there = await page.locator(".add-link .field").inputValue();
  if (there) throw new Error(`a link typed on Today came back on a skill's page, to be filed there: "${there}"`);
  await page.keyboard.press("Escape");
}, "phone");

journey("phone: a plan line whose save fails as he goes Back opens on his words again (Codex UX sweep 5)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await tap(page, page.locator(".phone-skill .forge-door"));
  await tap(page, page.getByRole("button", { name: "Add something to try" }));
  await page.getByLabel("I’ll…").fill("Explain one idea");
  await page.getByLabel("When…").fill("On the bus");
  await tap(page, page.locator(".forge-add").getByRole("button", { name: "Add", exact: true }));
  await tap(page, page.locator(".phone-skill .forge-open").filter({ hasText: "Explain one idea" }).first());
  const when = page.locator(".plan-line", { hasText: /^When/ }).locator("textarea");
  await when.fill("After I board the train");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { try: "disk full" }));
  try {
    await tap(page, page.locator(".phone-full .phone-back").first());
    await page.locator(".phone-skill .forge-open").first().waitFor();
    await Bun.sleep(400);
  } finally {
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  }
  await tap(page, page.locator(".phone-skill .forge-open").filter({ hasText: "Explain one idea" }).first());
  const v = await page.locator(".plan-line", { hasText: /^When/ }).locator("textarea").inputValue();
  if (v !== "After I board the train") throw new Error(`the correction is gone: When reads "${v}"`);
}, "phone");
