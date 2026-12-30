import { type Page } from "playwright";
import { showAnswer, journey, oreCalls, ore, reveal, settled, startReview, until } from "../harness";

// Ask from Review: the reply as it streams, its chat kept and resumed, a failed question, an Explain rewrite.
// Split from review.ts when it passed 3,000 lines and its CI part ran into the 15-minute limit (#608).

function reviewAskCalls(page: Page) {
  const { calls } = oreCalls(page);
  return {
    calls,
    async clearChat() {
      await settled(page);
      const exercise = calls.find((args) => args[0] === "ask")?.[1];
      if (!exercise) return;
      const chat = await ore("chat", exercise, "--exercise") as { id: string; turns: unknown[] };
      if (chat.turns.length) await ore("chat", chat.id, "--delete");
    },
  };
}

// F265: Review's chat showed three dots until the whole reply was there, and nothing stopped it.
journey("review Ask: the reply shows as it is written, Stop keeps the words so far, and with none it says Stopped with Try again (D296)", async (page) => {
  const { clearChat } = reviewAskCalls(page);
  let release = () => {};
  let streams: string[] = [];
  const bodies: string[] = [];
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"ask",')) return route.fallback();
    streams.push(/--stream=(ask-[\w-]+)/.exec(body)![1]!);
    bodies.push(body);
    await new Promise<void>((done) => (release = done)); // the reply is still being written
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ reply: "Because recalling it is the practice.", proposal: null, session: "s1" }) }).catch(() => {});
  });
  await page.getByRole("button", { name: "Choose skills" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  await showAnswer(page);
  await page.getByRole("button", { name: "Ask about this" }).click();
  const ask = page.getByRole("region", { name: "Ask about this" });
  const field = page.getByRole("textbox", { name: "Ask about this exercise" });
  const emit = (p: object) => page.evaluate(([p]) => (window as any).__emit("ore-progress", p), [p] as const);
  // Stopped before a word: it says so and offers the message again.
  await field.fill("Why is this the answer?");
  await page.keyboard.press("Enter");
  // The dots say Ore is working, to VoiceOver and to the sweep's silent wait rule as well as to the eye (F1242).
  await ask.getByRole("status", { name: "Thinking" }).waitFor();
  await until("the request went", async () => streams.length === 1);
  // Dots alone never stand for a long wait: after 5 s it says how long a reply takes (real-use round 17).
  await ask.getByText("A reply takes about 10 seconds.").waitFor({ timeout: 8000 });
  await ask.getByRole("button", { name: "Stop the reply" }).click();
  await ask.getByText("Stopped.").waitFor();
  await ask.getByRole("button", { name: "Send" }).waitFor();
  // Asked again at once, while the stopped run is still winding down: the words come in place of the dots,
  // another run's words don't, and ⌘. keeps what was written.
  const first = release;
  await ask.getByRole("button", { name: "Try again" }).click();
  await until("the second request went", async () => streams.length === 2);
  first();
  await emit({ stream: streams[0], reply: "Words of the run he stopped", session: "s-old" });
  await emit({ stream: streams[1], reply: "Because recalling", session: "s-live" });
  await ask.getByText("Because recalling").waitFor();
  await Bun.sleep(2200); // a slow machine is this long over it: the sweep counts a reply being written as working
  if (await ask.getByText("Words of the run he stopped").count()) throw new Error("a stopped run's words landed on the next one");
  if (await ask.getByLabel("Thinking").count()) throw new Error("the dots stayed beside the words");
  await page.keyboard.press("Meta+.");
  await ask.getByText("Stopped", { exact: true }).waitFor();
  await ask.getByText("Because recalling").waitFor();
  release();
  await page.waitForTimeout(150);
  if (await ask.getByText("Because recalling it is the practice.").count()) throw new Error("the stopped run's reply landed after Stop");
  // A reply left to finish lands whole.
  await field.fill("And after a week?");
  await page.keyboard.press("Enter");
  await until("the third request went", async () => streams.length === 3);
  // It follows the reply he stopped, in that reply's conversation, not a new one that never saw it.
  if (!bodies[2]!.includes("--session=s-live")) throw new Error(`the message after a stopped reply started a new conversation: ${bodies[2]}`);
  release();
  await ask.getByText("Because recalling it is the practice.").waitFor();
  await page.keyboard.press("Escape");
  await until("Ask closes", async () => (await ask.count()) === 0);
  await page.unroute(/\/ore$/);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await clearChat();
});

journey("review Ask: closing and reopening it keeps the reply so far and a half-typed follow-up", async (page) => {
  const { clearChat } = reviewAskCalls(page);
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"ask",')) return route.fallback();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ reply: "Because recalling it is the practice.", proposal: null, session: "s1" }) });
  });
  await page.getByRole("button", { name: "Choose skills" }).click();
  const pick = page.getByRole("dialog", { name: "What to review" });
  const q = page.locator(".review-q");
  await pick.or(q).first().waitFor();
  if (await pick.isVisible()) await page.keyboard.press("Enter");
  await q.waitFor();
  await showAnswer(page);
  const toggle = page.getByRole("button", { name: "Ask about this" });
  await toggle.click();
  const field = page.getByRole("textbox", { name: "Ask about this exercise" });
  await field.fill("Why is this the answer?");
  await page.keyboard.press("Enter");
  const ask = page.getByRole("region", { name: "Ask about this" });
  await ask.getByText("Because recalling it is the practice.").waitFor();
  await field.fill("And after a week?");
  await ask.getByRole("button", { name: "Close the chat" }).click();
  await until("Ask closes", async () => (await ask.count()) === 0);
  await toggle.click();
  await ask.getByText("Because recalling it is the practice.").waitFor();
  await until("the follow-up is still there", async () => (await field.inputValue()) === "And after a week?");
  await field.fill("");
  await page.keyboard.press("Escape"); // closes Ask
  await until("Ask closes", async () => (await ask.count()) === 0);
  await page.unroute(/\/ore$/);
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await clearChat();
});

// F807
journey("review Ask: reopening the same exercise restores its chat and resumes its session", async (page) => {
  const message = "Why does the client call an endpoint?";
  const reply = "The endpoint controls what the client can do.";
  const followUp = "Can you give me an example?";
  const example = "An endpoint can require permission before it updates an order.";
  const session = "ask-reopen-session";
  const { calls, clearChat } = reviewAskCalls(page);
  await page.route(/\/ore$/, async (route) => {
    const args = route.request().postDataJSON()?.args as string[] | undefined;
    if (args?.[0] !== "ask") return route.fallback();
    await route.fulfill({
      contentType: "application/json",
      json: { reply: args.includes(`--message=${followUp}`) ? example : reply, proposal: null, session },
    });
  });

  const question = page.locator(".review-q");
  const toggle = page.getByRole("button", { name: "Ask about this" });
  const ask = page.getByRole("region", { name: "Ask about this" });
  const field = ask.getByRole("textbox", { name: "Ask about this exercise" });
  const answerAndOpen = async () => {
    if (await toggle.count()) throw new Error("Ask opened before the answer");
    const noIdea = page.getByRole("button", { name: "No idea" });
    await (await noIdea.isVisible() ? noIdea : page.getByRole("radio", { name: "Think so" })).click();
    await toggle.click();
  };
  const leave = async () => {
    await ask.getByRole("button", { name: "Close the chat" }).click();
    await ask.waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor({ state: "detached" });
  };

  await startReview(page, null);
  const exercise = await question.innerText();
  await answerAndOpen();
  await field.fill(message);
  await field.press("Enter");
  await ask.getByText(reply, { exact: true }).waitFor();
  await leave();
  await settled(page);
  await page.reload(); // a new app instance has to read the chat from the library
  await startReview(page, null);
  if (await question.innerText() !== exercise) throw new Error("Review opened a different exercise");
  // It comes back checked, as he left it (F1183): Ask is there with no second answer.
  await toggle.click();
  await ask.getByText(message, { exact: true }).waitFor();
  await ask.getByText(reply, { exact: true }).waitFor();
  await field.fill(followUp);
  await field.press("Enter");
  await ask.getByText(example, { exact: true }).waitFor();
  const askCalls = calls.filter((args) => args[0] === "ask");
  if (askCalls.length !== 2 || !askCalls[1]!.includes(`--session=${session}`)) throw new Error("The follow-up did not resume the saved session");
  if (calls.some((args) => args[0] === "review")) throw new Error("Ask recorded a rating");
  await leave();
  await page.unroute(/\/ore$/);
  await clearChat();
});

journey("review Ask: a failed question offers Try again, which asks it again and keeps a follow-up he has typed since", async (page) => {
  const { clearChat } = reviewAskCalls(page);
  const asked: string[] = [];
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"ask",')) return route.fallback();
    asked.push((JSON.parse(body) as { args: string[] }).args.find((a) => a.startsWith("--message="))!);
    if (asked.length === 1) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify("The AI is offline.") });
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ reply: "Because recalling it is the practice.", proposal: null, session: "s1" }) });
  });
  await startReview(page, null);
  await reveal(page);
  await page.getByRole("button", { name: "Ask about this" }).click();
  const box = page.getByRole("textbox", { name: "Ask about this exercise" });
  await box.fill("Why does this work?");
  await page.keyboard.press("Enter");
  await page.locator(".review-chat").getByText("The AI is offline.", { exact: false }).waitFor();
  await box.fill("And for kids?");
  await page.locator(".review-chat").getByRole("button", { name: "Try again" }).dblclick();
  await page.locator(".review-chat").getByText("Because recalling it is the practice.").waitFor();
  await page.unroute(/\/ore$/);
  if (asked.join(" | ") !== "--message=Why does this work? | --message=Why does this work?") throw new Error(`asked: ${asked.join(" | ")}`);
  if ((await box.inputValue()) !== "And for kids?") throw new Error("Try again cleared the follow-up");
  if ((await page.locator(".ask-me").count()) !== 1) throw new Error("Try again put the question in the thread twice");
  await page.waitForTimeout(300);
  if (asked.length !== 2) throw new Error(`a double click on Try again asked ${asked.length - 1} times`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await clearChat();
});

journey("review Ask: an Explain rewrite shows, saves and undoes its key point changes (D161)", async (page) => {
  const { clearChat } = reviewAskCalls(page);
  await startReview(page, /Teaching/);
  const id = (await page.locator(".review-card").first().getAttribute("data-id"))!;
  const was = await ore("card", "show", id) as { question: string; answer: string; rubric: string[]; ai?: unknown };
  const rubric = ["Explains how repeated exposure makes text feel familiar", "Explains why familiarity can overstate recall"];
  const ai = { vendor: "claude", model: "mock", prompt_version: "chat@3" };
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"ask",')) return route.fallback();
    const question = was.question.replace(/\?$/, "") + ", in one line?";
    const answer = "Rereading makes the text feel familiar, so you can overestimate what you can recall unaided.";
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ reply: "Tighter, and it asks for one line.", proposal: { question, answer, rubric }, session: "s1", ai }) });
  });
  await reveal(page);
  await page.getByRole("button", { name: "Ask about this" }).click();
  // After a miss the starters are the ways on from it (D363); a rewrite is asked for in words.
  await page.getByRole("textbox", { name: "Ask about this exercise" }).fill("Make this exercise clearer");
  await page.keyboard.press("Enter");
  const card = page.locator(".ask-card");
  await card.waitFor();
  const q = card.locator(".ask-card-q");
  if ((await q.locator(".diff-del").count()) !== 0) throw new Error("the question's kept words were struck");
  if (!(await q.locator(".diff-add").innerText()).includes("in one line")) throw new Error("the added words aren't marked");
  if (!(await card.locator(".ask-card-a .diff-add").allTextContents()).join("").includes("unaided")) throw new Error("the new answer isn't marked as added");
  const points = card.locator(".ask-card-points");
  if (!(await points.locator(".diff-del").allTextContents()).join("").includes("fluency")) throw new Error("the old key point isn't marked as removed");
  if (!(await points.locator(".diff-add").allTextContents()).join("").includes("exposure")) throw new Error("the new key point isn't marked as added");
  await page.unroute(/\/ore$/);
  await card.getByRole("button", { name: "Use this exercise" }).click();
  await card.getByRole("button", { name: "Exercise updated" }).waitFor();
  const saved = await ore("card", "show", id) as typeof was;
  if (JSON.stringify(saved.rubric) !== JSON.stringify(rubric)) throw new Error("the rewrite didn't save the new key points");
  for (const [key, value] of Object.entries(ai)) {
    if ((saved.ai as Record<string, unknown> | undefined)?.[key] !== value) throw new Error("the rewrite didn't save its AI stamp");
  }
  if (!(await q.locator(".diff-add").innerText()).includes("in one line")) throw new Error("using the card dropped the change it shows");
  // ⌘Z puts the old card back, so the suggestion can be used again.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Meta+z");
  await card.getByRole("button", { name: "Use this exercise" }).waitFor({ timeout: 3000 }).catch(() => {
    throw new Error("after ⌘Z the suggestion still says Exercise updated");
  });
  const undone = await ore("card", "show", id) as typeof was;
  if (JSON.stringify(undone.rubric) !== JSON.stringify(was.rubric)) throw new Error("Undo didn't restore the old key points");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
  await clearChat();
});

journey("every-control sweep: a slow call left out two seconds with nothing in view is a silent wait on the press that began it, never on a press just before the key or press that did (F1241)", async (page) => {
  // On CI a review journey's Check and Ask about this were each called a silent wait for an ask that Enter sent
  // under half a second later: the sweep took every call begun in the half second after a press as the press's own.
  let held: (() => void)[] = [];
  const release = () => { for (const f of held.splice(0)) f(); };
  await page.route(/\/ore$/, async (route) => {
    if (!(route.request().postData() ?? "").includes('"probe-ask"')) return route.fallback();
    await new Promise<void>((done) => held.push(done));
    await route.fulfill({ contentType: "application/json", body: "{}" }).catch(() => {});
  });
  await page.evaluate(() => {
    const ask = () => (window as any).__TAURI_INTERNALS__.invoke("ore", { args: ["ask", "probe-ask"] }).catch(() => {});
    const put = (name: string, top: number) => {
      const b = document.body.appendChild(document.createElement("button"));
      b.textContent = name;
      b.style.cssText = `position: fixed; left: 40px; top: ${top}px; width: 160px; height: 48px; z-index: 99999`;
      return b;
    };
    // Opens nothing itself; the Enter that follows it asks.
    put("probe before the key", 100).addEventListener("click", (e) => ((e.target as HTMLElement).textContent = "probe pressed"));
    addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter") ask(); }, { once: true });
    // Asks, and shows nothing while the ask is out; the press just before it asks nothing (the Feed on CI, then a post).
    put("probe that asks", 200).addEventListener("click", ask);
    put("probe before the press", 300).addEventListener("click", (e) => ((e.target as HTMLElement).textContent = "probe pressed first"));
    // Asks, and once that answers the page asks the same again on its own, as ⌘Z's undo of an added page's text sends
    // the very `page-text <id>` its press did (CI on #714): the press's own call is over, the other is no press's.
    put("probe asks once", 400).addEventListener("click", (e) => {
      (e.target as HTMLElement).textContent = "probe asked once";
      void ask().then(() => ask());
    });
  });
  await page.getByRole("button", { name: "probe before the key" }).click();
  await page.keyboard.press("Enter");
  await Bun.sleep(2600);
  release();
  await page.getByRole("button", { name: "probe before the press" }).click();
  await page.getByRole("button", { name: "probe that asks" }).click();
  await Bun.sleep(2600);
  release();
  await page.getByRole("button", { name: "probe asks once" }).click();
  await Bun.sleep(700);
  release();
  await Bun.sleep(1900);
  release();
  await page.unroute(/\/ore$/);
  const seen = await page.evaluate(async () => {
    const w = window as unknown as { __controlsCheck: () => Promise<string[]>; __controls: Map<string, string> };
    const found = (await w.__controlsCheck()).filter((f) => f.includes("probe"));
    for (const k of [...w.__controls.keys()]) if (k.includes("probe")) w.__controls.delete(k);
    for (const b of document.querySelectorAll("button")) if (b.textContent?.startsWith("probe")) b.remove();
    return found.join("; ");
  });
  if (/silent wait: [^;]*“probe (before the key|pressed|before the press|pressed first)”/.test(seen)) throw new Error(`a press was blamed for the ask the key or press after it sent: ${seen}`);
  if (/silent wait: [^;]*“probe ask(s|ed) once”/.test(seen)) throw new Error(`a press whose call had answered was blamed for another call with the same words: ${seen}`);
  if (!/silent wait: [^;]*“probe that asks”/.test(seen)) throw new Error(`a press whose ask was out two seconds with nothing in view was no finding: ${seen || "none"}`);
});

// A trigger is still visible with its menu closed. A selected tab still needs keyboard focus.
journey("every-control sweep: visible closed triggers, selected tabs and transparent outlines", async (page) => {
  await page.setContent(`<main class="app" style="background:white">
    <button data-state="closed" style="background:white;color:#777"><span>probe contrast</span></button>
    <kbd aria-hidden="true" class="probe-key" style="background:white;color:#777">⌘K</kbd>
    <button role="tab" aria-selected="true" style="outline:none">probe tab</button>
    <button style="outline:2px solid transparent">probe outline</button>
    <table class="doc"><tbody><tr><td class="covered" style="color:transparent">probe hidden answer</td></tr></tbody></table>
    <div class="row dragged" style="opacity:0.4;color:black"><span>probe dragged</span></div>
    <div class="mynotes folding" style="color:black"><span style="opacity:0.35">probe folding</span></div>
  </main>`);
  const check = () => page.evaluate(() => (window as unknown as { __controlsCheck: () => Promise<string[]> }).__controlsCheck());
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await check();
  await page.keyboard.press("Tab");
  const seen = (await check()).join("; ");
  await page.evaluate(() => {
    const w = window as unknown as { __controls: Map<string, string> };
    for (const k of [...w.__controls.keys()]) if (k.includes("probe")) w.__controls.delete(k);
    document.body.replaceChildren();
  });
  if (/probe (hidden answer|dragged|folding)/.test(seen)) throw new Error(`measured hidden answers or drag previews: ${seen}`);
  for (const [rule, label] of [["low contrast", "probe contrast"], ["low contrast", "probe-key"], ["no ring", "probe tab"], ["faint ring", "probe outline"]] as const) {
    if (!seen.split("; ").some((f) => f.startsWith(rule) && f.includes(label))) throw new Error(`missed ${label}: ${seen || "none"}`);
  }
});
