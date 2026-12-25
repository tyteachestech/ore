import type { Locator } from "playwright";
import { matchQuestion, openLibrary } from "../../../../packages/core/src/index";
import { BRIDGE, failNext, FIXTURES, hold, isHeld, journey, LIB, loaded, openSource, ore, select, settled, TESTING, unhold, until } from "../harness";

journey("skill page Questions: each row is one Tab stop then its ⋯, and ↑ ↓ move between rows", async (page) => {
  await page.getByRole("button", { name: /^Learning/ }).first().click();
  // Once the page has what it asked for: Trying now, above Questions, grows a line when his tries land, and a press
  // on + that began before it was let go 19 px above the button, so no click came and no field (F2258).
  await loaded(page);
  for (const q of ["Does spacing help with skills, not just facts?", "How long should a quiz gap be?"]) {
    await page.getByRole("button", { name: "Add a question" }).first().click();
    await page.getByLabel("New question").fill(q);
    await page.keyboard.press("Enter");
    await page.locator(".question-quote", { hasText: q }).waitFor();
  }
  const rows = page.locator(".skill-col .question-quote");
  if ((await rows.count()) < 2) throw new Error("fewer than two questions");
  await rows.first().focus();
  await page.keyboard.press("Tab");
  const tabbed = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  if (tabbed !== "Question actions") throw new Error(`Tab from a question landed on ${tabbed}, not its ⋯`);
  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  if (!(await rows.nth(1).evaluate((b) => b === document.activeElement))) throw new Error("↓ didn't move to the next question");
  await page.keyboard.press("ArrowUp");
  if (!(await rows.first().evaluate((b) => b === document.activeElement))) throw new Error("↑ didn't move back");
});

journey("answer pieces: one click rewrites a piece in place, ⌘Z puts the old words back; emptied, it goes with Undo", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Answer…" }).click();
  const box = page.getByLabel("Your answer to Does this hold for kids?");
  await box.fill("Mostly yes.");
  await page.keyboard.press("Enter");
  const piece = page.getByRole("button", { name: "Edit: Mostly yes." });
  await piece.click();
  const edit = page.getByLabel("Edit this part of your answer");
  await edit.fill("Yes, from about age 8.");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Edit: Yes, from about age 8." }).waitFor();
  await until("focus is back on the piece", () => page.getByRole("button", { name: "Edit: Yes, from about age 8." }).evaluate((el) => el === document.activeElement));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await piece.waitFor();
  await piece.click();
  await edit.fill("");
  await page.keyboard.press("Enter");
  await until("emptied, it goes", async () => (await piece.count()) === 0);
  await until("focus goes on to the answer field", () => page.evaluate(() => !!document.activeElement?.matches(".qa-box .field:not(.qa-piece-edit)")));
  await page.locator(".toast").filter({ hasText: "Removed from your answer" }).getByRole("button", { name: "Undo" }).click();
  await piece.waitFor();
  // Leave the question as the seed had it.
  await piece.click();
  await edit.fill("");
  await page.keyboard.press("Enter");
  await until("the piece is gone again", async () => (await piece.count()) === 0);
  await page.waitForTimeout(300);
});

// Review of #442 (F357): a piece's Redo ran `rewrite` from the render that removed it, whose answer
// list had only the piece's old ts; after Undo gave it a new one, a Redo that failed put `undefined` in the list.
journey("answer pieces: Undo of a removed piece, then a Redo that fails, keeps the piece (F357)", async (page) => {
  type Q = { id: string; note?: string; answers: { ts: string; text: string }[] };
  const kids = async () => ((await ore("questions", "--skill=learning")) as Q[]).find((x) => x.note === "Does this hold for kids?")!;
  const fail = (why: string | null) => page.evaluate((why) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = why ? { answer: why } : {}), why);
  try {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Answer…" }).click();
    await page.getByLabel("Your answer to Does this hold for kids?").fill("Mostly yes.");
    await page.keyboard.press("Enter");
    const piece = page.getByRole("button", { name: "Edit: Mostly yes." });
    await piece.click();
    await page.getByLabel("Edit this part of your answer").fill("");
    await page.keyboard.press("Enter");
    await until("emptied, it goes", async () => (await piece.count()) === 0);
    await page.locator(".toast").filter({ hasText: "Removed from your answer" }).getByRole("button", { name: "Undo" }).click();
    await piece.waitFor();
    await settled(page);
    await fail("offline");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+Shift+z");
    await settled(page);
    await page.locator(".toast").filter({ hasText: "offline" }).first().waitFor();
    if (!(await piece.isVisible())) throw new Error("a failed Redo of the piece's removal lost the piece or the answer box");
  } finally {
    await fail(null);
    const k = await kids();
    for (const c of k.answers) await ore("answer", k.id, `--remove=${c.ts}`); // leave it as the seed had it
  }
});

// CI met this on master (F357's journey, shard 2/5): the questions read again after the removal landed
// answered after the Undo had put the piece back, and showed the answer without it.
journey("answer pieces: Undo of a removed piece keeps it when the read after the removal answers late (F476)", async (page) => {
  type Q = { id: string; note?: string; answers: { ts: string; text: string }[] };
  const kids = async () => ((await ore("questions", "--skill=learning")) as Q[]).find((x) => x.note === "Does this hold for kids?")!;
  const slow = (ms: number | null) => page.evaluate((ms) => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = ms ? { questions: ms } : undefined), ms);
  try {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Answer…" }).click();
    await page.getByLabel("Your answer to Does this hold for kids?").fill("Mostly yes.");
    await page.keyboard.press("Enter");
    const piece = page.getByRole("button", { name: "Edit: Mostly yes." });
    await piece.click();
    await settled(page);
    await slow(1200);
    await page.getByLabel("Edit this part of your answer").fill("");
    await page.keyboard.press("Enter");
    await until("removed in the library", async () => (await kids()).answers.length === 0);
    await page.locator(".toast").filter({ hasText: "Removed from your answer" }).getByRole("button", { name: "Undo" }).click();
    await piece.waitFor();
    await until("back in the library", async () => (await kids()).answers.length === 1);
    await slow(null);
    await settled(page);
    await page.waitForTimeout(300);
    if (!(await piece.isVisible())) throw new Error("the piece Undo put back went again when an older read of the questions answered");
    // And an edit made straight after an Undo, while that older read is still out, is not lost to the read made again.
    await piece.click();
    await page.getByLabel("Edit this part of your answer").fill("");
    await slow(1200);
    await page.keyboard.press("Enter");
    await until("emptied, it goes", async () => (await piece.count()) === 0);
    await page.locator(".toast").filter({ hasText: "Removed from your answer" }).getByRole("button", { name: "Undo" }).click();
    await piece.waitFor();
    await piece.click();
    await page.getByLabel("Edit this part of your answer").fill("");
    await page.keyboard.press("Enter");
    await until("emptied straight after the Undo, it goes", async () => (await piece.count()) === 0);
    await slow(null);
    await settled(page);
    await page.waitForTimeout(1500);
    if ((await piece.count()) !== 0) throw new Error("a piece removed straight after its Undo came back when the questions were read again");
  } finally {
    await slow(null);
    const k = await kids();
    for (const c of k.answers) await ore("answer", k.id, `--remove=${c.ts}`); // leave it as the seed had it
  }
});

// F351: removes that take the row away at once put their step on the history only once the write
// was back, so a ⌘Z meanwhile took back the step before (here the piece's edit) instead.
journey("answer pieces: ⌘Z while an emptied piece is being removed brings that piece back, not the edit before it (F351)", async (page) => {
  type Q = { id: string; note?: string; answers: { ts: string; text: string }[] };
  const kids = async () => ((await ore("questions", "--skill=learning")) as Q[]).find((x) => x.note === "Does this hold for kids?")!;
  const slow = (ms: number | null) => page.evaluate((ms) => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = ms ? { answer: ms } : undefined), ms);
  try {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Answer…" }).click();
    await page.getByLabel("Your answer to Does this hold for kids?").fill("Mostly yes.");
    await page.keyboard.press("Enter");
    const edit = page.getByLabel("Edit this part of your answer");
    await page.getByRole("button", { name: "Edit: Mostly yes." }).click();
    await edit.fill("Yes, from about age 8.");
    await page.keyboard.press("Enter");
    const fixed = page.getByRole("button", { name: "Edit: Yes, from about age 8." });
    await fixed.waitFor();
    await settled(page);
    await fixed.click();
    await edit.fill("");
    await slow(1500);
    await page.keyboard.press("Enter");
    await until("emptied, it goes", async () => (await fixed.count()) === 0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    await settled(page);
    await slow(null);
    const left = (await kids()).answers.map((c) => c.text).join(" | ");
    if (left !== "Yes, from about age 8.") throw new Error(`⌘Z during the removal left the answer as “${left}”`);
  } finally {
    await slow(null);
    const k = await kids();
    for (const c of k.answers) await ore("answer", k.id, `--remove=${c.ts}`); // leave it as the seed had it
  }
});

journey("question panel: ⌘Z while Not answered here is being written puts the match back (F351)", async (page) => {
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const q = ((await ore("questions", "--skill=learning")) as { id: string; note?: string }[]).find((x) => x.note === "Does this hold for kids?")!;
  await ore("match", item, q.id);
  const matched = async () => !!((await ore("show", item)) as { question_matches?: { question: string }[] }).question_matches?.some((m) => m.question === q.id);
  try {
    await openSource(page, TESTING);
    await page.getByRole("tab", { name: "Collected" }).click();
    const row = page.locator(".qp-q").filter({ hasText: "Does this hold for kids?" }).first();
    await row.getByRole("button", { name: "Question actions" }).click();
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { match: 1500 }));
    await page.getByRole("menuitem", { name: "Not answered here" }).click();
    // A click on the page first: the panel's "Ask one", focused once its list is empty, goes as ⌘Z fills it (F355).
    await page.locator(".doc-head h1").click();
    await page.keyboard.press("Meta+z");
    await settled(page);
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = undefined));
    if (!(await matched())) throw new Error("⌘Z during Not answered here left the match dropped");
  } finally {
    await ore("match", item, q.id, "--drop");
  }
});

// F355: Not answered here on the panel's last question put focus on the empty list's Ask one; ⌘Z filled the list
// again, Ask one went, and focus fell to the page.
journey("question panel: ⌘Z after Not answered here on its last question puts focus back on that question (F355)", async (page) => {
  // F1423: the question is from TESTING, so dropping a match there cannot leave it empty.
  const title = "A very long title about the neuroscience of habit formation";
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title.startsWith(title))!.id;
  const q = ((await ore("questions", "--skill=learning")) as { id: string; note?: string }[]).find((x) => x.note === "Does this hold for kids?")!;
  const passage = "a cue reliably predicts a reward";
  await matchQuestion(openLibrary(LIB), item, q.id, { quote: passage });
  try {
    await openSource(page, title);
    await page.getByRole("tab", { name: "Collected" }).click();
    const row = page.locator(".qp-q").filter({ hasText: "Does this hold for kids?" }).first();
    await row.getByText(passage, { exact: false }).waitFor();
    const inBookFace = await row.locator(".cp-quote").evaluate((el) => {
      const css = getComputedStyle(el);
      // WebKit writes the computed names without their quotes ("Bitstream Charter" becomes Bitstream Charter).
      const names = (v: string) => v.replace(/["']/g, "").trim();
      return names(css.fontFamily) === names(css.getPropertyValue("--font-serif"));
    });
    if (!inBookFace) throw new Error("the question’s quoted passage lost the book face");
    await page.getByRole("button", { name: "Filter collected" }).click();
    const filter = page.getByRole("textbox", { name: "Filter collected" });
    await filter.fill("reliably predicts");
    if (!await row.isVisible()) throw new Error("filtering by the passage hid its suggested question");
    await filter.press("Escape");
    await filter.press("Escape");
    await row.getByRole("button", { name: "Question actions" }).click();
    await page.getByRole("menuitem", { name: "Not answered here" }).click();
    await until("focus goes to the empty list's Ask one", () => page.evaluate(() => document.activeElement?.textContent === "Ask one"));
    await settled(page);
    const saved = (await ore("questions", "--item=" + item)) as { id: string; here: string }[];
    if (saved.some((x) => x.id === q.id && x.here !== "skill")) throw new Error("the question still belongs to the source after dropping the match");
    await page.keyboard.press("Meta+z");
    await settled(page);
    await until("the question is back", async () => (await row.count()) > 0);
    await until("focus is on the question that came back", () => page.evaluate(() => !!document.activeElement?.closest(".qp-q")?.textContent?.includes("Does this hold for kids?")));
  } finally {
    await ore("match", item, q.id, "--drop");
  }
});

journey("answer pieces: a correction he is writing stays through a blur and a failed save, and saves on the next try", async (page) => {
  const fail = (why: string | null) => page.evaluate((why) => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = why ? { answer: why } : {}), why);
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await page.getByText("Does this hold for kids?", { exact: true }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Answer…" }).click();
  const box = page.getByLabel("Your answer to Does this hold for kids?");
  await box.fill("Mostly yes.");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Edit: Mostly yes." }).click();
  const edit = page.getByLabel("Edit this part of your answer");
  await edit.fill("Yes, from about age 8.");
  await box.click(); // focus leaves the piece
  if ((await edit.inputValue().catch(() => null)) !== "Yes, from about age 8.") throw new Error("a blur lost the correction");
  await edit.click();
  await fail("The library is read-only.");
  await page.keyboard.press("Enter");
  await page.locator(".toast[role=alert]").filter({ hasText: "The library is read-only." }).waitFor();
  await until("the failed save gives his correction back", async () => (await edit.isVisible()) && (await edit.inputValue()) === "Yes, from about age 8.");
  await fail(null);
  await edit.focus();
  await page.keyboard.press("Enter");
  const fixed = page.getByRole("button", { name: "Edit: Yes, from about age 8." });
  await fixed.waitFor();
  // A correction still open when he clicks Answered is saved with it.
  await fixed.click();
  await edit.fill("Yes, from about age 9.");
  await page.getByRole("button", { name: "Answered", exact: true }).click();
  type Q = { id: string; note?: string; status: string; answers: { ts: string; text: string }[] };
  const kids = async () => ((await ore("questions", "--skill=learning")) as Q[]).find((x) => x.note === "Does this hold for kids?")!;
  await until("Answered saves the open correction", async () => (await kids()).answers.some((c) => c.text === "Yes, from about age 9."));
  // Leave the question as the seed had it: open, with no answer.
  await page.locator(".toast").filter({ hasText: "Answered" }).getByRole("button", { name: "Undo" }).click();
  await until("Undo reopens it", async () => (await kids()).status !== "done");
  const k = await kids();
  for (const c of k.answers) await ore("answer", k.id, `--remove=${c.ts}`);
});

journey("reader questions: ask one, ⌘Z takes it back; its ⋯ menu marks it answered and deletes it, ⌘Z each", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const head = page.locator(".cp-tools");
  const ask = "Does spacing help with motor skills too?";
  const rows = () => page.locator(".qp-line", { hasText: ask }).count();
  await head.getByRole("button", { name: "Ask a question" }).click();
  await page.getByLabel("New question").fill(ask);
  await page.keyboard.press("Enter");
  await until("the question is listed", async () => (await rows()) === 1);
  await until("focus is back on Ask a question", () => head.getByRole("button", { name: "Ask a question" }).evaluate((el) => el === document.activeElement));
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it back", async () => (await rows()) === 0);
  await page.keyboard.press("Meta+Shift+z");
  await until("⇧⌘Z asks it again", async () => (await rows()) === 1);
  const line = page.locator(".qp-line", { hasText: ask });
  await line.hover();
  await line.getByRole("button", { name: "Question actions" }).click();
  await page.getByRole("menuitem", { name: "Mark answered" }).click();
  await until("it is struck through", async () => (await page.locator(".qp-q.done", { hasText: ask }).count()) === 1);
  // The struck question comes before all the other marks. Both keys must pass over it.
  const first = page.locator(".cp-row").first();
  for (const key of ["ArrowDown", "Enter"]) {
    await page.getByRole("button", { name: "Filter collected" }).click();
    const filter = page.getByRole("textbox", { name: "Filter collected" });
    await filter.press(key);
    if (!await first.evaluate((el) => el === document.activeElement)) throw new Error(`${key} stopped at the answered question`);
  }
  await page.keyboard.press("Meta+z");
  await until("⌘Z reopens it", async () => (await page.locator(".qp-q.done", { hasText: ask }).count()) === 0);
  await line.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete question" }).click();
  await until("it is gone", async () => (await rows()) === 0);
  // A ⌘Z whose save fails shows no row that isn't there, and the next ⌘Z brings back one, not two.
  await page.locator(".toast", { hasText: "Question deleted" }).waitFor();
  // The delete is shown before it is written, and its write waits for the reopen before it: a failure planted
  // now would fail the delete itself (F2209).
  await settled(page);
  await page.evaluate(() => void ((window as unknown as { __ORE_FAIL?: object }).__ORE_FAIL = { annotate: "The library is read-only." }));
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Couldn’t undo" }).waitFor();
  if ((await rows()) !== 0) throw new Error("a failed ⌘Z shows the question it couldn't bring back");
  await page.evaluate(() => void ((window as unknown as { __ORE_FAIL?: object }).__ORE_FAIL = {}));
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts it back", async () => (await rows()) === 1);
  await page.waitForTimeout(300);
  if ((await rows()) !== 1) throw new Error(`⌘Z after a failed one shows ${await rows()} copies of the question`);
  // Leave the library as it was.
  await line.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete question" }).click();
  await until("deleted again", async () => (await rows()) === 0);
});

journey("reader questions: a piece of the answer, ⌘Z takes it out and ⇧⌘Z puts it back", async (page) => {
  await openSource(page, TESTING);
  await page.getByRole("tab", { name: "Collected" }).click();
  const q = page.locator(".qp-q", { hasText: "Does this hold for kids?" });
  // The row is one line (D134): the pieces show in its answer box, so each look opens it and closes it again.
  const pieces = async () => {
    await q.locator(".qp-row").click();
    await q.locator(".qa-actions").waitFor();
    const n = await q.locator(".qa-piece").count();
    await page.keyboard.press("Escape");
    await q.locator(".qa-actions").waitFor({ state: "detached" });
    return n;
  };
  const before = await pieces();
  await q.locator(".qp-row").click();
  await page.keyboard.type("Spacing helped fourth graders in one study.");
  await page.keyboard.press("Enter");
  await until("the piece is added", async () => (await q.locator(".qa-piece").count()) === before + 1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await until("⌘Z takes it out", async () => (await pieces()) === before);
  await page.keyboard.press("Meta+Shift+z");
  await until("⇧⌘Z puts it back", async () => (await pieces()) === before + 1);
  await page.keyboard.press("Meta+z");
  await until("and out again, as it was", async () => (await pieces()) === before);
});

journey("questions: one asked on a source in no skill is listed there; a highlight retyped as a question joins the list at once", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill("# In no skill yet\n\nOne passage about useful deliberate practice, to ask about.");
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("One passage about useful").waitFor();
  await page.getByRole("tab", { name: "Collected" }).click();
  const head = page.locator(".cp-tools");
  await head.getByRole("button", { name: "Ask a question" }).click();
  await page.getByLabel("New question").fill("Does this hold without a coach?");
  await page.keyboard.press("Enter");
  await page.locator(".qp-line", { hasText: "Does this hold without a coach?" }).waitFor({ timeout: 3000 }).catch(() => {
    throw new Error("the question he asked on a source in no skill is not listed on it");
  });
  await select(page, "useful deliberate practice");
  await page.keyboard.press("3"); // a question highlight
  await page.locator(".qp-line", { hasText: "useful deliberate practice" }).waitFor({ timeout: 3000 }).catch(() => {
    throw new Error("a passage marked as a question is missing from Questions until the tab is reopened");
  });
  // On the next open the skills can arrive before No skill. Let it appear during a click (F-new-sidebar-source-arrival).
  await page.addInitScript(() => { Object.assign(window, { __ORE_HOLD: { ls: ["manual", "manual"] } }); });
  const skill = page.locator('.sidebar [data-drop-skill="learning"]');
  const pressThroughLoad = async (outside: boolean) => {
    await page.reload();
    await until("the first list is held", () => isHeld(page, "ls"));
    await skill.waitFor();
    const box = (await skill.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await unhold(page, "ls");
      await loaded(page);
      const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".side-item")?.textContent, [x, y] as const);
      if (under?.trim() !== "Learning") throw new Error(`Learning moved under the pointer from ${y} to ${(await skill.boundingBox())!.y + box.height / 2}. Hit ${under}`);
      if (outside) {
        // F308: a single move can start a drag at the old press point, now over a different skill.
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await page.getByRole("button", { name: "No skill", exact: true }).waitFor();
        await page.mouse.move(900, 520);
      }
    } finally {
      await page.mouse.up();
    }
    await page.getByRole("button", { name: "No skill", exact: true }).waitFor();
  };
  await pressThroughLoad(false);
  await until("the press still opens Learning", () => skill.locator(".side-main").evaluate((e) => e.getAttribute("aria-pressed") === "true"));
  await settled(page);
  const order = () => page.locator(".sidebar [data-drop-skill]").evaluateAll((items) => items.map((n) => n.getAttribute("data-drop-skill")).join(","));
  const before = await order();
  await pressThroughLoad(true);
  await settled(page);
  const after = await order();
  if (after !== before) throw new Error(`an outside drop after blur moved skills: ${before} → ${after}`);
});

journey("questions: a highlight marked as a question joins the list even when its save lands after the list was read", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill("# A slow save\n\nSpacing reviews apart strengthens memory more than cramming them together does.");
  await page.keyboard.press("Enter");
  await page.locator(".doc").getByText("Spacing reviews apart").waitFor();
  await page.getByRole("tab", { name: "Collected" }).click();
  // The mark's write reaches the library late: the list, read the moment the highlight shows as a question, comes back without it.
  await page.route(/\/ore$/, async (route) => {
    if ((route.request().postData() ?? "").includes('"args":["annotate",')) await new Promise((r) => setTimeout(r, 700));
    await route.fallback();
  });
  await select(page, "strengthens memory more than cramming");
  await page.locator(".popup").waitFor();
  await page.keyboard.press("3"); // a question highlight
  await page.locator(".qp-line", { hasText: "strengthens memory more than cramming" }).waitFor({ timeout: 4000 }).catch(() => {
    throw new Error("a passage marked as a question never joins Questions when its save lands after the list was read");
  });
  await page.unroute(/\/ore$/);
  // This is the only mark on the page. Once answered it stays struck through until
  // the next visit, when the panel should say what happened, not open blank.
  const line = page.locator(".qp-line", { hasText: "strengthens memory more than cramming" });
  await line.getByRole("button", { name: "Question actions" }).click();
  await page.getByRole("menuitem", { name: "Mark answered" }).click();
  await page.locator(".qp-q.done").waitFor();
  await settled(page);
  await page.getByRole("tab", { name: "Source note" }).click();
  await page.getByRole("tab", { name: "Collected" }).click();
  await page.getByText("No open questions from this source.").waitFor();
  await page.locator(".collected-chip.question").click();
  const ask = page.getByRole("button", { name: "Ask one" });
  await ask.click();
  await page.getByLabel("New question").press("Escape");
  await until("Esc from Ask one returns the keyboard to the filtered list", () =>
    page.evaluate(() => !!document.activeElement?.matches(".qp-empty button, .cp-tools button")));
  // In WebKit a click focuses the surrounding panel. Repeat that opening in every engine.
  await ask.evaluate((el) => {
    el.closest<HTMLElement>("[role=tabpanel]")!.focus();
    (el as HTMLButtonElement).click();
  });
  await page.getByLabel("New question").fill("How long is the gap?");
  await page.keyboard.press("Enter");
  await page.locator(".qp-row", { hasText: "How long is the gap?" }).waitFor();
  await until("Enter from Ask one returns to Clear after the list fills", () =>
    page.evaluate(() => document.activeElement?.textContent === "Clear"));
});

journey("questions on a source: Collected lists only this source's questions, not its skill's others (D219); one whose link to the source fails to save is taken back", async (page) => {
  const k = (await ore("skills", "add", "Glassblowing")) as { id: string };
  const q = (await ore("snippet", "--text=How hot is the glory hole?", "--intent=question", `--skill=${k.id}`)) as { annotation: { id: string } };
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: "# A page in no skill\n\nGather, blow, shape, anneal." }) }).then((r) => r.json())) as { id: string };
  try {
    const point = await ore("highlight", made.id, "--intent=card", "--exact=Gather") as { id: string };
    await page.reload();
    await openSource(page, "A page in no skill");
    await page.getByRole("tab", { name: "Collected" }).click();
    const head = page.locator(".cp-tools");
    // A question whose link to this source fails to save leaves nothing behind.
    const count = async () => ((await ore("questions")) as unknown[]).length;
    const before = await count();
    const ask = head.getByRole("button", { name: "Ask a question" });
    const field = page.getByLabel("New question");
    const submit = async () => {
      await ask.click();
      await field.fill("Which gather comes first?");
      await hold(page, "snippet");
      await failNext(page, "match", "The library is read-only.");
      await field.press("Enter");
      await until("the question is being saved", () => isHeld(page, "snippet"));
    };
    const refuse = async () => {
      await unhold(page, "snippet");
      await settled(page);
      await failNext(page, "match", null);
      await until("the half-saved question is taken back", async () => (await count()) === before);
    };
    await submit();
    await page.locator(".collected-chip.card").click();
    await field.waitFor({ state: "hidden" });
    await refuse();
    await head.getByRole("button", { name: "Clear" }).click();
    const refused = async () => await field.isVisible() && await field.inputValue() === "Which gather comes first?" &&
      await page.locator(".q-ask .ask-err", { hasText: "The library is read-only." }).isVisible();
    if (!await refused()) throw new Error("the failed question lost its words or its refusal while showing only Key points");
    const visitNote = async () => {
      await page.getByRole("tab", { name: "Source note" }).click();
      await page.getByRole("tab", { name: "Collected" }).click();
      await head.waitFor();
    };
    await visitNote();
    if (!await refused()) throw new Error("the failed question was lost on a trip to Source note");
    if (await field.evaluate((el) => el === document.activeElement)) throw new Error("the retained question took focus on return");
    await field.press("Escape");
    await visitNote();
    if (await field.count()) throw new Error("switching tabs reopened the cancelled question");
    await submit();
    await field.press("Escape");
    await ask.click();
    await field.fill("How hot is the glass?");
    await refuse();
    if (await field.inputValue() !== "How hot is the glass?" || await page.locator(".q-ask .ask-err").count())
      throw new Error("a cancelled question’s refusal replaced the next draft");
    await field.press("Escape");
    await ore("annotate", point.id, "--status", "deleted");
    await page.reload();
    await openSource(page, "A page in no skill");
    await page.getByRole("tab", { name: "Collected" }).click();
    // Filed under a skill, it still lists only its own: the skill's question asked elsewhere stays on the skill's page.
    // In no skill, the byline holds a faint "Skill" where its skills go, as a blank Author does (F454): no lone + on hover.
    const blank = page.getByRole("button", { name: "Skills for A page in no skill" });
    await page.mouse.move(0, 0);
    const look = await blank.evaluate((el) => `${el.textContent} ${getComputedStyle(el).opacity}`);
    if (look !== "Skill 1") throw new Error(`a source in no skill shows "${look}" for its skills, not a faint Skill`);
    await blank.click();
    await page.locator(".skill-picker [cmdk-item]", { hasText: "Glassblowing" }).click();
    await page.keyboard.press("Escape");
    await page.getByText("No open questions from this source.").waitFor();
    if (await page.locator(".qp-line", { hasText: "How hot is the glory hole?" }).count()) throw new Error("a question asked in another source shows in this one's Collected");
    // One he asks here stays, though the source is under a skill now.
    await head.getByRole("button", { name: "Ask a question" }).click();
    await page.getByLabel("New question").fill("Which gather comes first?");
    await page.keyboard.press("Enter");
    await page.locator(".qp-line", { hasText: "Which gather comes first?" }).waitFor();
  } finally {
    await ore("annotate", q.annotation.id, "--status", "deleted").catch(() => {});
    await ore("archive", made.id).catch(() => {});
    await ore("skills", "rm", k.id).catch(() => {});
  }
});

// The floating menu can hide part of a wrapped line even when every button fits.
async function checkQuestionText(row: Locator) {
  const covered = await row.evaluate((el) => {
    const menu = el.querySelector(".question-actions")!.getBoundingClientRect();
    return [...el.querySelectorAll(".question-quote .note, .question-quote .from, .question-answers li, .working")].some((line) => {
      const text = document.createRange();
      text.selectNodeContents(line);
      return [...text.getClientRects()].some((r) => menu.left < r.right && menu.right > r.left && menu.top < r.bottom && menu.bottom > r.top);
    });
  });
  if (covered) throw new Error("Question actions cover the question, its answer or the research status");
}

// F-new-answered-question-inert. Answered text has no disclosure. The existing Reopen control is its keyboard target.
journey("skill questions: answered text stays readable and the keyboard reaches Reopen or the original passage", async (page) => {
  const title = "How should I rehearse my monologue?";
  const other = "What changes each time I practise?";
  const source = (await ore("ls") as { id: string; title: string }[]).find((s) => s.title === TESTING)!;
  const mark = await ore("highlight", source.id, "--intent=question", "--exact=Each successful retrieval changes the memory itself.", `--note=${other}`) as { id: string };
  const { annotation: { id } } = await ore("snippet", `--text=${title}`, "--intent=question", "--skill=learning") as { annotation: { id: string } };
  try {
    await ore("annotate", mark.id, "--field=question", "--status", "done");
    const answer = "Practise from memory, then check the script.";
    await ore("answer", id, `--text=${answer}`);
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await loaded(page);
    const row = page.locator(".skill-col .question", { hasText: title });
    const quote = row.locator(".question-quote");
    const reopen = row.getByRole("checkbox", { name: "Reopen" });
    const passage = page.locator(".skill-col .question-quote", { hasText: other });
    const tabs = page.getByRole("tablist", { name: "Questions shown" });
    await quote.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mark answered" }).click();
    await quote.waitFor({ state: "detached" });
    await tabs.getByRole("tab", { name: "Answered" }).click();
    await quote.waitFor();
    if (await quote.evaluate((el) => el.matches('button, [role="button"], [aria-expanded]'))) throw new Error("the answered title is still an inert disclosure");
    await quote.click();
    if (!await reopen.isChecked()) throw new Error("clicking the title changed its status");
    await row.getByText(answer, { exact: true }).waitFor();
    if (!await reopen.evaluate((el) => el.tabIndex === 0 && !!document.getElementById(el.getAttribute("aria-describedby") ?? "")?.matches(".question-quote"))) throw new Error("the keyboard cannot identify this question’s Reopen control");
    await reopen.focus();
    await checkQuestionText(row);
    await page.keyboard.press("Tab");
    if (!await row.getByRole("button", { name: "Question actions" }).evaluate((el) => el === document.activeElement)) throw new Error("Tab did not reach Question actions");
    await page.keyboard.press("Shift+Tab");
    const hint = page.locator(".hint", { hasText: "Reopen" });
    await hint.waitFor();
    if (await hint.evaluate((el) => {
      const question = document.activeElement?.closest(".question")?.querySelector(".question-quote .note")?.getBoundingClientRect();
      const h = el.getBoundingClientRect();
      return !question || (h.left < question.right && h.right > question.left && h.top < question.bottom && h.bottom > question.top);
    })) throw new Error("the Reopen hint covers the question");
    const titles = await page.locator(".skill-col .question.done .question-quote .note").allTextContents();
    const down = titles.indexOf(title) < titles.indexOf(other);
    await page.keyboard.press(down ? "ArrowDown" : "ArrowUp");
    if (!await passage.evaluate((el) => el === document.activeElement)) throw new Error("the arrow missed the passage");
    await page.keyboard.press(down ? "ArrowUp" : "ArrowDown");
    if (!await reopen.evaluate((el) => el === document.activeElement)) throw new Error("the arrow missed Reopen");
    await page.getByRole("button", { name: "Search questions" }).click();
    const search = page.getByLabel("Search questions");
    await search.fill("monologue");
    await search.press("Enter");
    if (!await reopen.evaluate((el) => el === document.activeElement)) throw new Error("search did not focus Reopen");
    await page.keyboard.press("Space");
    const reopened = row.getByRole("button", { name: title, exact: true });
    await reopened.waitFor();
    if (!await reopened.evaluate((el) => el === document.activeElement)) throw new Error("Reopen lost keyboard focus");
    await page.keyboard.press("Meta+z");
    await reopen.waitFor();
    if (!await reopen.evaluate((el) => el === document.activeElement)) throw new Error("Undo of Reopen did not return focus to Reopen");
    await search.fill("");
    await search.press("Escape");
    await tabs.getByRole("tab", { name: "Answered" }).click();
    await reopen.press("Enter");
    await row.waitFor({ state: "detached" });
    if (!await passage.evaluate((el) => el === document.activeElement)) throw new Error("Reopen did not focus the neighbouring passage");
    await page.keyboard.press("Enter");
    await page.locator(".doc").getByText(/Each successful retrieval/).first().waitFor();
  } finally {
    await settled(page);
    await ore("annotate", id, "--status", "deleted");
    await ore("annotate", mark.id, "--status", "deleted");
  }
});

journey("skill page: an answer still names and opens its archived source (F906)", async (page) => {
  const question = "How should I space practice?";
  const title = "A guide to practice gaps";
  const passage = "Leave a short gap before the next practice session.";
  const q = (await ore("snippet", `--text=${question}`, "--intent=question", "--skill=learning")) as { annotation: { id: string } };
  const source = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--skill=learning"], stdin: `# ${title}\n\n${passage}` }) }).then((r) => r.json())) as { id: string };
  try {
    await ore("answer", q.annotation.id, "--text=Space out the sessions.", `--item=${source.id}`, "--done");
    await page.reload();
    const skill = page.locator(".sidebar .side-item", { hasText: "Learning" }).first();
    const answered = page.getByRole("tab", { name: "Answered", exact: true });
    const sourceLink = page.locator(".question", { hasText: question }).getByRole("button", { name: title, exact: true });
    await skill.click();
    await answered.click();
    await sourceLink.click();
    await page.getByRole("button", { name: "Source actions" }).click();
    await page.getByRole("menuitem", { name: /^Archive/ }).click();
    await until("the source is archived on disk", async () => !!(await ore("show", source.id)).archived_at);

    await page.reload();
    await skill.click();
    await answered.click();
    await page.getByText("Space out the sessions.", { exact: false }).filter({ visible: true }).first().waitFor();
    if (!(await sourceLink.isVisible())) throw new Error("the saved answer lost its source link after Archive");
    await sourceLink.click();
    await page.locator(".doc").getByText(passage, { exact: true }).waitFor();
  } finally {
    await ore("annotate", q.annotation.id, "--status", "deleted");
  }
});

// F-new-question-research-repeat. The row and both menus must share a single request per question.
for (const where of ["on the same row", "after hiding the row"]) journey(`skill questions: Begin research only once ${where}`, async (page) => {
  const title = "What helps a speaker learn a script?";
  const { annotation: { id } } = await ore("snippet", `--text=${title}`, "--intent=question", "--skill=learning") as { annotation: { id: string } };
  const key = `research ${id}`;
  const row = page.locator(".skill-col .question", { hasText: title });
  const menu = page.getByRole("menuitem", { name: "Begin research" });
  const start = async () => {
    await row.locator(".question-quote").click({ button: "right" });
    await menu.click();
  };
  try {
    await page.reload();
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await loaded(page);
    await page.evaluate(() => { Object.assign(window, { __ORE_REPLY: { research: { sources: [] } } }); });
    await hold(page, key, 2);
    if (where === "on the same row") {
      await row.locator(".question-quote").focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await menu.press("Enter");
    } else await start();
    await until("one request is waiting", () => isHeld(page, key));
    if (where === "on the same row") {
      await until("the question takes focus back", () => row.evaluate((el) => el.contains(document.activeElement)));
      if (!await row.evaluate((el) => el.querySelector(":focus")?.matches(".question-quote, .more"))) throw new Error("Begin research left Return on Mark answered");
    }
    if (where === "after hiding the row") {
      await page.getByRole("button", { name: "Search questions" }).click();
      const find = page.getByLabel("Search questions");
      await find.fill("zzzz");
      await row.waitFor({ state: "detached" });
      await find.fill("");
    }
    await row.hover();
    await row.getByRole("button", { name: "Question actions" }).click();
    await page.getByRole("menuitem", { name: "Mark answered" }).waitFor();
    if (await menu.isVisible() && await menu.isEnabled()) {
      await menu.click();
      await until("another call began", () => page.evaluate((k) =>
        (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD.filter((s) => s === k).length === 2, key));
      throw new Error("two research calls for the same question");
    }
    await page.keyboard.press("Escape");
    const status = row.getByText("Finding sources…");
    const search = page.getByRole("button", { name: "Search questions" });
    await page.mouse.move(2, 2);
    await search.focus();
    if (!await status.isVisible()) throw new Error("leaving the row hid pending research");
    if (!await status.evaluate((el) => el.matches('[role="status"]') && !el.closest("button"))) throw new Error("the wait is still a button");
    await row.hover();
    await checkQuestionText(row);
    // Research on an unrelated question still works while this one waits.
    const other = page.locator(".skill-col .question", { hasNotText: title }).first();
    await other.locator(".question-quote").click({ button: "right" });
    await menu.click();
    await other.getByText(/No sources found/).waitFor();
    await search.focus();
    await unhold(page, key);
    await row.getByText(/No sources found/).waitFor();
    if (await status.count()) throw new Error("research still looks busy");
    if (!await search.evaluate((el) => el === document.activeElement)) throw new Error("the completed research moved focus out of search");
    await failNext(page, key, "Research unavailable");
    await start();
    await page.locator(".toast", { hasText: "Research unavailable" }).waitFor();
    await failNext(page, key, null);
    await hold(page, key);
    await start();
    await until("he can try again after a failure", () => isHeld(page, key));
    if (await row.getByText(/Begin research again/).isVisible()) throw new Error("a pending retry is still asking for another retry");
    await row.locator(".question-quote").focus();
    await unhold(page, key);
    await row.getByText(/No sources found/).waitFor();
    if (!await row.locator(".question-quote").evaluate((el) => el === document.activeElement)) throw new Error("research moved focus off the question");
  } finally {
    await unhold(page, key);
    await ore("annotate", id, "--status", "deleted");
  }
});

journey("adding a research result again can be undone and retried from the question (F1637)", async (page) => {
  // Stand in for the research service with a local article. The add and its question
  // link go through the real CLI in the disposable library.
  const path = `${FIXTURES}/obsidian-note.md`;
  const made = await ore("add", path, "--no-enrich", "--skill=ai") as { id: string; title: string };
  await ore("archive", made.id);
  await page.route(/\/ore$/, async (route) => {
    if (route.request().postDataJSON().args[0] !== "research") return route.fallback();
    await route.fulfill({ json: { sources: [{ title: made.title, url: path, site: "Notes", type: "article", why: "An example" }] } });
  });
  try {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    const question = page.locator(".skill-col .question-quote").first();
    // In the skill page's side column a question's actions are in its menu (D437).
    await question.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Begin research" }).click();
    const result = page.locator(".found");
    await result.getByRole("button", { name: "Add", exact: true }).click();
    await result.getByRole("button", { name: "Added", exact: true }).waitFor();
    const saved = () => ore("show", made.id) as Promise<{ skills: string[]; archived_at?: string; question_matches?: unknown[] }>;
    if (!(await saved()).question_matches?.length) throw new Error("adding a result did not link the question");
    const toast = page.locator(".toast").filter({ hasText: made.title });
    if (!await toast.getByRole("button", { name: "Undo" }).count()) throw new Error("restoring and filing a research result offered no Undo");
    await toast.getByRole("button", { name: "Undo" }).click();
    await result.getByRole("button", { name: "Add", exact: true }).waitFor();
    const after = await saved();
    if (!after.archived_at || after.skills.join() !== "ai" || !after.question_matches?.length) throw new Error("Undo changed the wrong parts of the researched source");
    await page.keyboard.press("Meta+Shift+z");
    await result.getByRole("button", { name: "Added", exact: true }).waitFor();
    const redone = await saved();
    if (redone.archived_at || redone.skills.join() !== "ai,learning" || !redone.question_matches?.length) throw new Error("Redo did not restore the filing and link");
  } finally {
    await page.unroute(/\/ore$/);
    await ore("archive", made.id);
  }
});
