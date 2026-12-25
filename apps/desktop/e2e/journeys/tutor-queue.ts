import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { type Locator, type Page } from "playwright";
import { AGENTS, composing, FIXTURES, hold, isHeld, journey, openSource, ore, select, TESTING, unhold, until } from "../harness";

// Let an old reply finish at a chosen point in a switch. Real saved chats, controlled Tutor replies.
async function twoChats(page: Page, check: (steps: {
  tutor: Locator; field: Locator; asked: { message: string; chat: string; args: string[] }[];
  send: (text: string, hold?: boolean | "later") => Promise<void>; finish: (text: string, ok: boolean) => void;
  pick: (title: string) => Promise<void>; waiting: (text: string) => Locator;
}) => Promise<void>) {
  const held = new Map<string, (ok: boolean) => void>();
  const asked: { message: string; chat: string; args: string[] }[] = [];
  const pause = new Set<string>();
  await page.route(/\/ore$/, async (route) => {
    const args = route.request().postDataJSON()?.args as string[] | undefined;
    if (args?.[0] !== "tutor") return route.fallback();
    const message = args[1]!;
    asked.push({ message, args, chat: args.find((a) => a.startsWith("--chat="))!.slice(7) });
    const ok = !pause.has(message) || await new Promise<boolean>((release) => held.set(message, release));
    const reply = ok ? { reply: `Answered ${message}`, citations: [], general: false, hint: false, exercise: null, card: null, ai: { vendor: "claude", model: "mock", prompt_version: "tutor@12" } } : null;
    await route.fulfill({ json: reply }).catch(() => {}); // released after a failed check
  });
  try {
    await page.keyboard.press("Meta+j");
    const tutor = page.getByRole("complementary", { name: "Tutor" });
    const field = tutor.getByRole("textbox", { name: "Message the tutor" });
    const fresh = tutor.getByRole("button", { name: "New chat" });
    if (await fresh.isEnabled()) await fresh.click();
    const send = async (text: string, hold: boolean | "later" = false) => {
      if (hold) pause.add(text);
      await field.fill(text);
      await field.press("Enter");
      if (hold === true) await until("the question is being answered", async () => held.has(text));
    };
    const pick = async (title: string) => {
      await tutor.getByRole("button", { name: /^Chats/ }).click();
      // F-new-tutor-journey-match. A partial match for "Leaving" could pick "Interleaving". The same title also occurs across journeys.
      const id = asked.find((q) => q.message === title)?.chat;
      if (!id) throw new Error(`missing saved chat for ${title}`);
      await page.locator(`.tutor-chats [cmdk-item][data-value="${id}"]`).getByText(title, { exact: true }).click();
    };
    await check({ tutor, field, asked, send, finish: (text, ok) => held.get(text)!(ok), pick, waiting: (hasText) => tutor.locator(".ask-queued", { hasText }) });
  } finally {
    held.forEach((release) => release(false));
    await page.unroute(/\/ore$/);
  }
  await page.keyboard.press("Escape");
}

const savedDraft = (tutor: Locator, message: string) =>
  tutor.getByRole("group", { name: /^Saved draft / }).filter({ hasText: message });

// F-new-tutor-other-failure. Each waiting message belongs to the reply it follows.
journey("tutor: a failed reply in another chat leaves this chat's follow-up waiting to send", (page) =>
  twoChats(page, async ({ tutor, field, send, finish, waiting, asked, pick }) => {
    for (const name of ["Old", "New"]) {
      if (name === "New") await tutor.getByRole("button", { name: "New chat" }).click();
      await send(`${name} question`, true);
      await send(`${name} follow-up`);
      await waiting(`${name} follow-up`).waitFor();
    }
    finish("Old question", false);
    await until("the old chat saved its failure", async () =>
      !!((await ore("chat", asked[0]!.chat)) as { turns: { error?: string }[] }).turns[0]?.error);
    if ((await field.inputValue()) || !(await waiting("New follow-up").count())) {
      throw new Error(`the other chat took this follow-up out of the queue: ${await field.inputValue()}`);
    }
    finish("New question", true);
    await tutor.getByText("Answered New follow-up").waitFor();
    if (asked.length !== 3 || asked[2]!.chat !== asked[1]!.chat || asked[2]!.message !== "New follow-up") throw new Error(JSON.stringify(asked));
    await pick("Old question");
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    await until("the failed chat returns only its own follow-up", async () => (await field.inputValue()) === "Old follow-up");
  }));

const newChatCommand = async (page: Page) => {
  await page.keyboard.press("Meta+k");
  await page.locator(".palette-field input").fill("New tutor chat");
  return page.locator('[cmdk-item][data-value="New tutor chat"]');
};
const cannotSwitch = async (page: Page, tutor: Locator) => {
  const fresh = await tutor.getByRole("button", { name: "New chat" }).isEnabled();
  const chats = await tutor.getByRole("button", { name: /^Chats/ }).isEnabled();
  const command = await (await newChatCommand(page)).isVisible();
  await page.keyboard.press("Meta+k"); // Escape clears the search first.
  await page.locator(".palette-field").waitFor({ state: "detached" });
  if (fresh || chats || command) throw new Error(`can still switch via New chat, Chats, ⌘K: ${[fresh, chats, command]}`);
};

// The previous reply can end before the selected chat has opened (F984). Hold its read instead of guessing a delay.
for (const outcome of [
  "fails", // F-new-tutor-opening-failure
  "stops", // F-new-tutor-opening-stop
  "finishes", // F-new-tutor-opening-send
  "finishes before the read fails", // F-new-tutor-opening-unreadable, F-new-tutor-recovery-during-switch
]) journey(`tutor: the previous reply ${outcome} while opening another chat`, (page) =>
  twoChats(page, async ({ tutor, field, send, finish, waiting, asked, pick }) => {
    await send("Picked chat");
    await tutor.getByText("Answered Picked chat").waitFor();
    await tutor.getByRole("button", { name: "New chat" }).click();
    await send("Leaving", true);
    await send("Old pending");
    await waiting("Old pending").waitFor();
    let read: (() => void) | undefined;
    const unreadable = outcome === "finishes before the read fails";
    await page.route(/\/ore$/, async (route) => {
      const args = route.request().postDataJSON()?.args as string[] | undefined;
      if (read || args?.[0] !== "chat" || args[1] !== asked[0]!.chat || args.length !== 2) return route.fallback();
      await new Promise<void>((ok) => (read = ok));
      if (unreadable) return route.fulfill({ status: 500, json: "Test: unreadable" });
      return route.fallback();
    });
    try {
      await pick("Picked chat");
      await until("the picked chat is opening", async () => !!read);
      if (outcome === "stops") await cannotSwitch(page, tutor); // F-new-tutor-opening-new
      await send("For the picked chat");
      await waiting("For the picked chat").waitFor();
      if (outcome === "stops") await tutor.getByRole("button", { name: "Stop the reply" }).click();
      finish("Leaving", outcome !== "fails");
      if (outcome.startsWith("finishes")) await tutor.getByText("Answered Leaving").waitFor();
      else await tutor.getByRole("button", { name: "Try again" }).waitFor();
      if ((await field.inputValue()) || !(await waiting("For the picked chat").count())) {
        throw new Error(`the previous reply took the new message out of the queue: ${await field.inputValue()}`);
      }
      if (outcome === "stops") await field.fill("More for the picked chat");
    } finally {
      read?.();
    }
    if (unreadable) {
      await until("the unreadable chat gives the message back", async () => (await field.inputValue()) === "For the picked chat");
      await tutor.getByText("Answered Old pending").waitFor();
    } else {
      await tutor.getByText("Answered For the picked chat").waitFor();
      if (outcome === "stops") {
        if (await tutor.locator(".tutor-title").innerText() !== "Picked chat" || await field.inputValue() !== "More for the picked chat") {
          throw new Error("the title or typing did not follow the selected conversation");
        }
        // F-new-tutor-opening-typing. Without another keystroke the latest words must stay in that chat.
        await page.reload();
        await page.getByRole("button", { name: "Open the tutor" }).click();
        if (await field.inputValue() === "More for the picked chat") throw new Error("typing during the switch appeared in New chat after reload");
        await pick("Picked chat");
        await until("the picked conversation has the newer draft", async () => await field.inputValue() === "More for the picked chat");
      }
      if (outcome === "finishes") await until("the old chat saved its follow-up reply", async () =>
        ((await ore("chat", asked[1]!.chat)) as { turns: { reply?: string }[] }).turns[1]?.reply === "Answered Old pending");
      await pick("Leaving");
      if (outcome === "finishes") await tutor.getByText("Answered Old pending").waitFor();
      else await until("the failed chat returns its own follow-up", async () => (await field.inputValue()) === "Old pending");
    }
    const pending = (i: number) => asked.slice(2).filter((q) => q.chat === asked[i]!.chat).map((q) => q.message).join("|");
    if (pending(0) !== (unreadable ? "" : "For the picked chat") || pending(1) !== (outcome.startsWith("finishes") ? "Old pending" : "")) throw new Error(JSON.stringify(asked));
  }));

// F-new-tutor-switch-retry. A failed last-chance save cancels the switch just like a failed read.
journey("tutor queue: the old chat cannot send a question meant for the chat that failed to open", (page) =>
  twoChats(page, async ({ tutor, field, send, pick, waiting, asked }) => {
    await send("Second conversation");
    await tutor.getByText("Answered Second conversation").waitFor();
    await tutor.getByRole("button", { name: "New chat" }).click();
    let retry: (() => void) | undefined;
    let failures = 0;
    await page.route(/\/ore$/, async (route) => {
      const { args, stdin } = route.request().postDataJSON() as { args?: string[]; stdin?: string };
      if (args?.[0] !== "chat" || !stdin?.includes("Answered Unsaved reply") || failures >= 2) return route.fallback();
      if (++failures === 2) await new Promise<void>((ok) => (retry = ok));
      return route.fulfill({ status: 500, json: "Test: saving refused" });
    });
    await send("Unsaved reply");
    await page.locator(".toast").filter({ hasText: "saving refused" }).first().waitFor();
    try {
      await pick("Second conversation");
      await until("leaving the old chat retries its write", async () => !!retry);
      await send("Only for the second conversation");
      await waiting("Only for the second conversation").waitFor();
    } finally {
      retry?.();
    }
    await until("the switch ended", async () => !!(await field.inputValue()) || asked.length > 2);
    if (asked.length !== 2 || await field.inputValue() !== "Only for the second conversation") {
      throw new Error(`question sent after a failed switch: ${JSON.stringify(asked)}`);
    }
  }));

// F-new-tutor-draft-exclusions. Switching drafts cannot put back a chip he took out of live typing.
journey("tutor queue: the quote and source left out stay out after a draft swap", (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, finish, asked }) => {
    await send("Leave out context", true);
    await send("Older draft");
    await waiting("Older draft").waitFor();
    await openSource(page, AGENTS);
    await select(page, "predefined code paths");
    await field.click();
    const swap = async (text: string) => {
      for (const draft of ["Older draft", text]) await savedDraft(tutor, draft).getByRole("button", { name: "Open draft" }).click();
      if (await field.inputValue() !== text) throw new Error("the wrong question opened");
      await field.press("Enter");
      await tutor.getByText(`Answered ${text}`).waitFor();
      return asked.at(-1)!.args;
    };
    await field.fill("Without the quote");
    await tutor.getByRole("button", { name: "Leave the selected words out" }).click();
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish("Leave out context", true);
    const quote = await swap("Without the quote");
    await field.fill("Without the source");
    await tutor.getByRole("button", { name: `Leave “${AGENTS}” out` }).click();
    const source = await swap("Without the source");
    if (!quote.some((v) => v.startsWith("--item=")) || quote.some((v) => v.startsWith("--selected=")) ||
        source.some((v) => /^--(selected|item)=/.test(v))) throw new Error(`excluded context came back: ${JSON.stringify([quote, source])}`);
  }));

const duringAttachment = async (page: Page, tutor: Locator, action: () => Promise<void>) => {
  const path = join(FIXTURES, "screenshot.png");
  const key = `chat --attach=${path}`;
  await hold(page, key);
  try {
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, path);
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    await until("the attachment is copying", () => isHeld(page, key));
    await action();
  } finally {
    await unhold(page, key);
  }
  await tutor.locator(".ask-input .tutor-chip", { hasText: "screenshot.png" }).waitFor();
};

// F-new-tutor-attachment-switch. It must not be possible to attach a file to the wrong chat.
journey("tutor queue: a copying attachment stays with its own conversation", (page) =>
  twoChats(page, async ({ tutor, field, send, pick, finish, asked }) => {
    await send("First file chat", true);
    await field.fill("About the screenshot");
    await duringAttachment(page, tutor, () => cannotSwitch(page, tutor));
    if (await field.inputValue() !== "About the screenshot") throw new Error("the screenshot landed in New chat");
    await (await newChatCommand(page)).click();
    if (await tutor.locator(".ask-input .tutor-chip").count()) throw new Error("the screenshot followed him into New chat");
    await send("Independent message");
    await tutor.getByText("Answered Independent message").waitFor();
    await pick("First file chat");
    await tutor.locator(".ask-input .tutor-chip", { hasText: "screenshot.png" }).waitFor();
    if (await field.inputValue() !== "About the screenshot" || asked[1]!.args.some((v) => v.startsWith("--files="))) {
      throw new Error("another question took the file or its text");
    }
    finish("First file chat", true);
    await tutor.getByText("Answered First file chat").waitFor();
    // F-new-tutor-attachment-paste. A pasted file is still the question's while FileReader reads it.
    await field.evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File(["Test words"], "pasted.txt", { type: "text/plain" }));
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (blob) {
        FileReader.prototype.readAsDataURL = read;
        Object.assign(window, { finishPaste: () => read.call(this, blob) });
      };
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    });
    await until("the file is being read", () => page.evaluate(() => "finishPaste" in window));
    try {
      await field.press("Enter");
      if (await field.inputValue() !== "About the screenshot") throw new Error("the question could leave before its pasted file was read");
      await cannotSwitch(page, tutor);
    } finally {
      await page.evaluate(() => (window as unknown as { finishPaste: () => void }).finishPaste());
    }
    await tutor.locator(".ask-input .tutor-chip", { hasText: "pasted.txt" }).waitFor();
    await field.press("Enter");
    await tutor.getByText("Answered About the screenshot").waitFor();
    const payload = asked[2]!.args.find((v) => v.startsWith("--files="));
    if (!payload?.includes("screenshot.png") || !payload.includes("pasted.txt")) throw new Error("both files should arrive together");
  }));

// F-new-tutor-attachment-stop. A file in progress belongs to the new input even before any words.
journey("tutor queue: Stop during a copy keeps the file out of the older question", (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, asked, finish }) => {
    await send("Waiting on a reply", true);
    await send("Earlier words");
    await waiting("Earlier words").waitFor();
    await duringAttachment(page, tutor, async () => {
      await page.keyboard.press("Meta+.");
      await tutor.getByRole("button", { name: "Try again" }).waitFor();
      finish("Waiting on a reply", true);
    });
    if (await field.inputValue() || !await savedDraft(tutor, "Earlier words").count()) {
      throw new Error(`a later file went with the earlier question: ${await field.inputValue()}`);
    }
    await field.fill("About this file");
    for (const title of ["Earlier words", "About this file"]) {
      await savedDraft(tutor, title).getByRole("button", { name: "Open draft" }).click();
      await field.press("Enter");
      await tutor.getByText(`Answered ${title}`).waitFor();
    }
    if (asked.length !== 3 || asked[1]!.args.some((v) => v.startsWith("--files="))
      || !asked[2]!.args.some((v) => v.startsWith("--files=") && v.includes("screenshot.png"))) throw new Error("the wrong question got the file");
  }));

// F-new-tutor-palette-order. Asking from ⌘K must wait too, without borrowing the field's newer draft.
journey("tutor queue: Ask your library from the palette waits behind earlier questions with its own source", (page) =>
  twoChats(page, async ({ tutor, field, send, finish, asked, waiting }) => {
    await send("A reply in progress", true);
    await send("A follow-up", "later");
    await waiting("A follow-up").waitFor();
    await field.fill("Leave these words here");
    const ask = async (source: string, message: string) => {
      await openSource(page, source);
      await page.keyboard.press("Meta+k");
      await page.locator(".palette-field input").fill(message);
      await page.locator('[cmdk-item][data-value="ask"]').click();
      await until("the command reached Tutor", async () => asked.length > 1 || !!await waiting(message).count());
      if (asked.length !== 1 || !(await waiting(message).innerText()).includes(source) || await field.inputValue() !== "Leave these words here") {
        throw new Error(`palette request jumped the queue or took the draft: ${JSON.stringify(asked)}`);
      }
    };
    await ask(AGENTS, "What is an agent?");
    await waiting("A follow-up").getByRole("button", { name: "Edit the waiting message" }).click();
    finish("A reply in progress", true);
    await tutor.getByText("Answered A reply in progress").waitFor();
    await ask(TESTING, "How can I test myself?");
    await tutor.getByRole("button", { name: "Save waiting message" }).click();
    await until("the preceding question starts", async () => asked.length > 1);
    finish("A follow-up", true);
    await tutor.getByText("Answered How can I test myself?").waitFor();
    const source = (i: number) => asked[i]!.args.find((v) => v.startsWith("--item="));
    if (asked.map((q) => q.message).join("|") !== "A reply in progress|A follow-up|What is an agent?|How can I test myself?" ||
        asked.some((q) => q.chat !== asked[0]!.chat) || !source(2) || !source(3) || source(2) === source(3) ||
        await field.inputValue() !== "Leave these words here") throw new Error(`wrong palette order or context: ${JSON.stringify(asked)}`);
  }));

// F-new-tutor-retry-order. Retrying an older failed answer cannot start a second reply or release the tray.
journey("tutor queue: Try again for an earlier failure cannot overtake a pending reply", (page) =>
  twoChats(page, async ({ tutor, send, finish, asked, waiting }) => {
    await send("Earlier attempt", true);
    finish("Earlier attempt", false);
    const retry = tutor.getByRole("button", { name: "Try again" });
    await retry.waitFor();
    await send("Current question", true);
    await send("My next question", "later");
    await waiting("My next question").waitFor();
    if (await retry.isEnabled()) {
      await retry.click();
      await until("a request starts or the button becomes unavailable", async () => asked.length > 2 || !await retry.count());
      throw new Error(`an old retry could start while the new reply was pending: ${JSON.stringify(asked)}`);
    }
    finish("Current question", true);
    await until("the waiting message starts", async () => asked.length === 3);
    if (asked[2]!.message !== "My next question" || await retry.isEnabled()) throw new Error("the retry interrupted the queue");
    finish("My next question", true);
    await tutor.getByText("Answered My next question").waitFor();
    await retry.click();
    await until("the retry starts when the queue finishes", async () => asked[3]?.message === "Earlier attempt");
    finish("Earlier attempt", true);
    await tutor.getByText("Answered Earlier attempt").waitFor();
  }));

// F-new-tutor-retry-away. The reply being retried need not be the last turn in its conversation.
for (const ok of [false, true]) journey(`tutor queue: an earlier retry ${ok ? "succeeds" : "fails"} in the background`, (page) =>
  twoChats(page, async ({ tutor, field, send, finish, asked, waiting, pick }) => {
    const name = ok ? "First take" : "Original shot";
    const later = "How do I trim that?";
    await send(name, true);
    finish(name, false);
    const retry = tutor.getByRole("button", { name: "Try again" });
    await retry.waitFor();
    await send("A newer question");
    await tutor.getByText("Answered A newer question").waitFor();
    await retry.click();
    await until("the earlier retry starts", async () => asked.length === 3);
    await send(later);
    await waiting(later).waitFor();
    const id = asked[0]!.chat;
    const retried = async () => ((await ore("chat", id)) as { turns: { reply?: string; error?: string }[] }).turns[0]!;
    await until("the earlier retry is saved", async () => !(await retried()).error);
    await tutor.getByRole("button", { name: "New chat" }).click();
    finish(name, ok);
    await until("the earlier retry finished in its own chat", async () => {
      const t = await retried();
      return ok ? t.reply === `Answered ${name}` : !!t.error;
    });
    await pick(name);
    await tutor.getByText("Answered A newer question").waitFor();
    const input = await field.inputValue();
    if (ok) {
      if (input || asked.length !== 4 || asked[3]?.message !== later || asked[3].chat !== id) throw new Error(`lost waiting message after success: ${JSON.stringify({ input, asked })}`);
      await tutor.getByText(`Answered ${later}`).waitFor();
    } else if (input !== later || asked.length !== 3 || await tutor.locator(".ask-queued").count()) {
      throw new Error(`sent or lost a question after a failed retry: ${JSON.stringify({ input, asked })}`);
    }
  }));

// F-new-tutor-restart-wrong-chat, F-new-tutor-saved. The interrupted follow-up stays separate from newer typing.
journey("tutor: after a restart the waiting question stays unsent alongside newer typing in its own chat", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, pick }) => {
    await send("My opening line", true);
    await until("the first question was saved", async () =>
      ((await ore("chat")) as { id: string }[]).some((c) => c.id === asked[0]!.chat));
    await send("Which detail first?");
    await waiting("Which detail first?").waitFor();
    await field.fill("Keep this too.");
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    if ((await field.inputValue()).includes("Which detail first?")) throw new Error("the question appeared in a new chat");
    await pick("My opening line");
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    const text = await field.inputValue();
    if (text !== "Keep this too.") throw new Error(`the interrupted draft came back as ${JSON.stringify(text)}`);
    await savedDraft(tutor, "Which detail first?").getByRole("button", { name: "Open draft" }).click();
    if (await field.inputValue() !== "Which detail first?" || !await savedDraft(tutor, "Keep this too.").count()) throw new Error("opening the question lost the newer draft");
    if (asked.length !== 1 || await tutor.locator(".ask-queued").count()) throw new Error("a recovered draft was sent or queued again");
  }));

// F-new-tutor-waiting-restart, F-new-tutor-queued-newer, F-new-tutor-queued-early-switch.
journey("tutor: waiting questions in two chats survive closing the app without resending", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, pick }) => {
    await page.evaluate(() => { Object.assign(window, { __ORE_SLOW: { tutor: 60_000, settings: 60_000 } }); });
    for (const topic of ["Camera angle", "Lighting"]) {
      if (topic === "Lighting") await tutor.getByRole("button", { name: "New chat" }).click();
      await send(topic);
      await send(`Show me ${topic}`);
      await waiting(`Show me ${topic}`).waitFor();
      await field.fill(`Another thought on ${topic}.`);
    }
    await until("both first messages are saved", async () => {
      const rows = (await ore("chat")) as { id: string }[];
      return asked.length === 2 && asked.every(({ chat }) => rows.some((c) => c.id === chat));
    });
    await until("the settings read is late", async () => page.evaluate(() =>
      (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD.includes("settings")));
    await page.evaluate(() => (window as unknown as { __ORE_RELEASE: (key: string) => void }).__ORE_RELEASE("settings"));
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    if (await field.inputValue()) throw new Error("an old question appeared in a new chat");
    for (const topic of ["Camera angle", "Lighting", "Camera angle"]) {
      await pick(topic);
      await tutor.getByRole("button", { name: `Chats: ${topic}` }).waitFor();
      if ((await field.inputValue()) !== `Another thought on ${topic}.` || !await savedDraft(tutor, `Show me ${topic}`).count()) throw new Error(`${topic} opened with ${JSON.stringify(await field.inputValue())}`);
    }
    if (asked.length !== 2 || await tutor.locator(".ask-queued").count()) throw new Error("a restored question was sent or queued");
  }));

// F-new-tutor-handoff, F-new-tutor-handoff-order. The previous answer can still be saving when a question starts.
journey("tutor queue: quitting during the handoff keeps both follow-ups and the newer input", (page) =>
  twoChats(page, async ({ tutor, field, send, finish, asked, waiting, pick }) => {
    for (const typing of ["", "Keep this separate."]) {
      if (typing) await tutor.getByRole("button", { name: "New chat" }).click();
      const title = typing ? "Choose a transition" : "Choose an edit";
      const first = typing ? "Where should I cut?" : "Which shot goes first?";
      await send(title, true);
      const chat = asked.at(-1)!.chat;
      await until("the original question is in its chat", async () =>
        ((await ore("chat")) as { id: string }[]).some((c) => c.id === chat));
      await send(first, "later");
      await send("What goes on the other track?");
      await waiting("What goes on the other track?").waitFor();
      await hold(page, "chat --set");
      finish(title, true);
      await tutor.getByText(`Answered ${title}`).waitFor();
      await until("the reply is still saving", () => isHeld(page, "chat --set"));
      if (typing) await field.fill(typing);
      const before = asked.length;
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
      await pick(title);
      await tutor.getByRole("button", { name: `Chats: ${title}` }).waitFor();
      const drafts = await tutor.getByRole("group", { name: /^Saved draft / }).allTextContents();
      const input = await field.inputValue();
      const order = typing ? drafts : [input, ...drafts];
      if (input !== (typing || first) || order.length !== 2 || !order[0]!.includes(first) ||
          !order[1]!.includes("What goes on the other track?") || await tutor.locator(".ask-queued").count() ||
          before !== asked.length) throw new Error(`opened with ${JSON.stringify({ input, drafts, before, asked })}`);
    }
  }));

// F-new-tutor-direct-handoff. A follow-up sent straight from the input crosses the same write boundary.
journey("tutor queue: a direct follow-up survives closing before its write starts", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, pick }) => {
    await send("Before a direct send");
    await tutor.getByText("Answered Before a direct send").waitFor();
    await until("the first answer is in its chat", async () =>
      !!((await ore("chat", asked[0]!.chat)) as { turns: { reply?: string }[] }).turns[0]?.reply);
    await hold(page, "chat --set");
    await send("Still saving", true);
    await until("the follow-up is still saving", () => isHeld(page, "chat --set"));
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    if (await field.inputValue()) throw new Error("a direct follow-up escaped its chat");
    await pick("Before a direct send");
    await tutor.getByText("Answered Before a direct send").waitFor();
    if (await field.inputValue() !== "Still saving" || await savedDraft(tutor, "Still saving").count() ||
        await tutor.locator(".ask-queued").count() || asked.length !== 2) {
      throw new Error(`the follow-up came back as ${JSON.stringify(await field.inputValue())}`);
    }
  }));

// F-new-tutor-draft-after-send. A chat write can finish before the device clears its earlier draft.
journey("tutor: a saved follow-up does not come back twice when its draft cleanup failed", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, finish, waiting, pick }) => {
    await send("Choose a cut", true);
    await send("Where should it land?");
    await waiting("Where should it land?").waitFor();
    await field.fill("Keep the later line.");
    await until("the local draft was saved", async () => page.evaluate(() =>
      !!localStorage.getItem("ore.tutor-draft")?.includes("Keep the later line.")));
    // The library remains writable, but the next update to the local draft does not stick.
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "ore.tutor-draft") throw new Error("Test: draft cleanup refused");
        set.call(this, key, value);
      };
    });
    finish("Choose a cut", true);
    await tutor.getByText("Answered Where should it land?").waitFor();
    await until("the two turns were saved", async () =>
      ((await ore("chat", asked[0]!.chat)) as { turns: { reply?: string }[] }).turns[1]?.reply === "Answered Where should it land?");
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await pick("Choose a cut");
    await tutor.getByText("Answered Where should it land?").waitFor();
    if ((await field.inputValue()) !== "Keep the later line." || asked.length !== 2) throw new Error(`the saved message came back as ${JSON.stringify(await field.inputValue())}`);
  }));

// F-new-tutor-recovery-folder. A copied chat with the same id must not pick up this library’s device draft.
journey("tutor: an interrupted draft stays in its library when the settings read fails", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, pick }) => {
    await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { settings: "Test: settings unavailable" }, __ORE_SLOW: { tutor: 60_000 } }); });
    await send("Scene transition");
    await send("What changes in this shot?");
    await waiting("What changes in this shot?").waitFor();
    await until("the question was saved", async () =>
      asked.length === 1 && ((await ore("chat")) as { id: string }[]).some((c) => c.id === asked[0]!.chat));
    await until("the chat's local operations landed", async () => page.evaluate(() =>
      !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.some((s) => s.startsWith("chat "))));
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await page.evaluate(() => {
      Object.assign(window, { __ORE_EDIT: { chat: (c: { root?: string }) => c.root ? { ...c, root: c.root + "-copy" } : c } });
    });
    await pick("Scene transition");
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (await field.inputValue()) throw new Error("another library showed the waiting question");
    await tutor.getByRole("button", { name: "New chat" }).click();
    await page.evaluate(() => { Object.assign(window, { __ORE_EDIT: {} }); });
    await pick("Scene transition");
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if ((await field.inputValue()) !== "What changes in this shot?" || asked.length !== 1) throw new Error("the original library lost the waiting question");
  }));

// F-new-tutor-queue-click. Queue and Stop must both work while a reply is in progress.
journey("tutor queue: a click queues beside Stop and saved drafts reopen separately above the input", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await send("Check my script", true);
    const queue = tutor.getByRole("button", { name: "Queue question" });
    const stop = tutor.getByRole("button", { name: "Stop the reply" });
    await field.fill("Where do I start?");
    if (!await queue.isVisible() || !await stop.isVisible()) throw new Error("I can stop the reply but cannot queue my question by clicking");
    await queue.click();
    const tray = tutor.getByRole("region", { name: "Unsent questions" });
    const list = tray.getByRole("list", { name: "Send order" });
    await list.getByText("Where do I start?").waitFor();
    if (!await queue.isDisabled() || await field.inputValue() || !await field.evaluate((e) => e === document.activeElement)) throw new Error("Queue left an active send button or took the field away");
    // Keep the blinking block between the attachment button and the empty field's prompt.
    const space = await field.evaluate((el) => {
      const line = el.closest(".ask-line")!;
      const icon = el.closest(".ask-input")!.querySelector(".ask-attach")!;
      const caret = getComputedStyle(line, "::before");
      const x = line.getBoundingClientRect().left + parseFloat(caret.left);
      const label = el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
      return [x - icon.getBoundingClientRect().right, label - x - parseFloat(caret.width)];
    });
    if (!space.every(n => n >= 2)) throw new Error(`the empty field overlaps its paperclip or caret: ${space}`);
    await field.fill("What should I cut?");
    await queue.click();
    await field.fill("My newer idea.");
    if (asked.length !== 1 || (await list.getByRole("listitem").count()) !== 2) throw new Error("a click sent early or merged the questions");
    const visible = async (el: Locator) => el.evaluate(b => {
      const r = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    const first = waiting("Where do I start?");
    const pos = (await tray.boundingBox())!;
    if (!await visible(first) || pos.y + pos.height > (await field.boundingBox())!.y + 1) throw new Error("the tray is covered or overlaps the input");
    await stop.click();
    finish("Check my script", false);
    const saved = tray.getByRole("list", { name: "Saved drafts" });
    await saved.getByText("What should I cut?").waitFor();
    if (await list.count() || await field.inputValue() !== "My newer idea." || await queue.count()) throw new Error("Stop failed to keep newer typing and both drafts");
    await savedDraft(tutor, "Where do I start?").getByRole("button", { name: "Open draft" }).click();
    if (await field.inputValue() !== "Where do I start?" || !await savedDraft(tutor, "My newer idea.").count() || asked.length !== 1) throw new Error("opening a draft resent a question or lost newer work");
  }));

// F-new-tutor-tray-scroll. New questions and keyboard moves must be visible even with saved work underneath.
journey("tutor queue: the latest question, focus and active mention stay visible above saved drafts in a short window", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await page.setViewportSize({ width: 720, height: 480 });
    await send("The first edit", true);
    await send("What do I cut?");
    await send("What stays?");
    await field.fill("Fresh topic");
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish("The first edit", false);
    await savedDraft(tutor, "What stays?").waitFor();
    await send("Fresh topic", true);
    for (let n = 1; n <= 8; n++) await send(`Edit ${n} — the opening`);
    const tray = tutor.getByRole("region", { name: "Unsent questions" });
    const last = waiting("Edit 8 —").getByRole("button", { name: /Edit the waiting message/ });
    await last.waitFor();
    const front = (target: Locator) => target.evaluate(e => {
      const r = e.getBoundingClientRect();
      return [r.top + 3, r.bottom - 3].every(y => e.contains(document.elementFromPoint(r.x + r.width / 2, y)));
    });
    if (!await front(last)) throw new Error("the new question scrolled out of sight above or below the tray");
    if (!await front(field) || !await field.evaluate(el => el === document.activeElement)) throw new Error("the tray covered the input or took its focus");
    await last.focus();
    for (let i = 7; i >= 1; i--) {
      await page.keyboard.press("ArrowUp");
      const target = waiting(`Edit ${i} —`).getByRole("button", { name: /Edit the waiting message/ });
      if (!await target.evaluate(b => b === document.activeElement) || !await front(target)) throw new Error(`focus on question ${i} is under the heading`);
    }
    await field.fill("@");
    const match = tutor.getByRole("option", { selected: true });
    await match.waitFor();
    if (!await front(match)) throw new Error("an open tray hid the current mention");
    await field.press("ArrowUp");
    if (!await front(match)) throw new Error("the last mention scrolled out of view");
    await field.press("Escape");
    if (await tutor.getByRole("listbox").count() || !await tray.isVisible()) throw new Error("closing the mention also closed the tray");
    if (asked.length !== 2 || await tray.getByRole("list", { name: "Saved drafts" }).getByRole("listitem").count() !== 2) throw new Error("a saved draft joined the queue");
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish("Fresh topic", false);
    await until("all ten drafts stay separate after Stop", async () => await tray.getByRole("listitem").count() === 10 && !(await tray.getByRole("list", { name: "Send order" }).count()));
  }));

// F-new-tutor-joined-quotes. Each Enter keeps its own selection, source and files.
journey("tutor queue: separate questions keep their own passages and files, and later typing stays out", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    const selected: string[] = [];
    await send("Plan a lesson", true);
    for (const [title, quote, question, file] of [
      [AGENTS, "predefined code paths", "Where is the choice?", "screenshot.png"],
      [TESTING, "Effortful retrieval", "What does effort add?", "tables.pdf"],
    ] as const) {
      await openSource(page, title);
      await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, file));
      await tutor.getByRole("button", { name: "Attach a file" }).click();
      await tutor.locator(".ask-input .tutor-chip", { hasText: file }).waitFor();
      await select(page, quote);
      await field.click();
      const actual = await tutor.locator(".tutor-chip", { has: page.getByRole("button", { name: "Leave the selected words out" }) }).locator(".tutor-chip-title").innerText();
      if (!actual.includes(quote)) throw new Error(`wrong selection: ${actual}`);
      selected.push(actual);
      await send(question, title === AGENTS ? "later" : false);
      await waiting(question).waitFor();
      // F-new-tutor-queue-context. Show what each question will send before it goes.
      // F-new-tutor-queue-align. Keep the attachment inside its own question's column.
      const contained = await waiting(question).evaluate((row) => {
        const file = row.querySelector(".tray-file")!.getBoundingClientRect();
        const text = row.querySelector(".tray-question")!.getBoundingClientRect();
        return file.left >= text.left - 1 && file.right <= text.right + 1 && file.top >= text.bottom - 1;
      });
      if (!contained) throw new Error("a file escaped its question's column");
      const visible = await waiting(question).innerText();
      if (![actual, title, file].every((part) => visible.includes(part))) throw new Error(`the waiting message hid its context: ${visible}`);
    }
    await field.fill("This is still my draft.");
    const count = await tutor.locator(".ask-queued").count();
    if (count !== 2 || asked.length !== 1) throw new Error(`expected two waiting messages after one request, got ${count} waiting and ${asked.length} requests`);
    finish("Plan a lesson", true);
    await until("only the first follow-up starts", async () => asked.length === 2);
    if (asked[1]!.message !== "Where is the choice?") throw new Error("the order changed");
    finish("Where is the choice?", true);
    await tutor.getByText("Answered What does effort add?").waitFor();
    const option = (i: number, name: string) => asked[i]!.args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
    if (option(1, "selected") !== selected[0] || option(2, "selected") !== selected[1]) throw new Error("the selected words changed");
    const files = (i: number) => (JSON.parse(option(i, "files") ?? "[]") as { name: string }[]).map((f) => f.name).join("|");
    if (files(1) !== "screenshot.png" || files(2) !== "tables.pdf") throw new Error("the files crossed messages");
    await until("the turns and their sources are saved separately", async () => {
      const chat = await ore("chat", asked[0]!.chat) as { turns: { title?: string; item?: string; selected?: string; reply?: string }[] };
      const [, a, b] = chat.turns;
      return !!b?.reply && a?.title === AGENTS && b.title === TESTING && a.item === option(1, "item") && b.item === option(2, "item") && a.item !== b.item
        && a.selected === selected[0] && b.selected === selected[1];
    });
    if (asked.map((q) => q.message).join("|") !== "Plan a lesson|Where is the choice?|What does effort add?" || await field.inputValue() !== "This is still my draft.") throw new Error("a queued send took the newer draft");
  }));

// F-new-tutor-queue-edit, F-new-tutor-queue-edit-move
journey("tutor queue: editing pauses its turn while the preceding reply lands", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await page.setViewportSize({ width: 720, height: 480 });
    const first = "Take one. How would you introduce the first question and leave enough time for an answer? I need a clear opening and a way to check whether students understood the point before moving to the next example.";
    await send(first, true);
    await send("Take two");
    await send("Take three");
    await field.fill("Unsent line.");
    // F-new-tutor-log-resize. The tray changes height without a new turn or a new word of the reply.
    const log = tutor.locator(".tutor-turns");
    const following = () => log.evaluate((el) => {
      const line = el.querySelector('[role="status"]')?.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return !!line && line.top >= box.top && line.bottom <= box.bottom && el.scrollHeight - el.scrollTop - el.clientHeight <= 1;
    });
    await until("following the pending reply", following);
    const row = waiting("Take two");
    await row.getByRole("button", { name: "Edit the waiting message" }).click();
    const edit = tutor.getByRole("textbox", { name: "Edit waiting message" });
    if (!(await edit.count())) throw new Error(`the edit moved the whole queue into the draft: ${await field.inputValue()}`);
    await edit.fill("Take two\nShould I change the example?\nWhat about the ending?");
    await until("the pending reply stays in view above the taller editor", following);
    // F-new-tutor-queue-scroll-up. After following a queued send, he can scroll back to read.
    await log.evaluate((el) => { el.scrollTop = 0; });
    await edit.fill("Change only take two");
    const changing = tutor.locator(".ask-queued", { has: page.getByRole("textbox", { name: "Edit waiting message" }) });
    const down = changing.getByRole("button", { name: "Move down" });
    if (!await down.count()) throw new Error("a question being edited cannot be reordered");
    await down.click();
    if (await changing.getAttribute("aria-label") !== "Waiting message 2" || await edit.inputValue() !== "Change only take two") throw new Error("the move discarded the edit");
    await changing.getByRole("button", { name: "Move up" }).click();
    finish(first, true);
    await tutor.getByText("Answered Take one").waitFor();
    if (await log.evaluate((el) => el.scrollTop !== 0)) throw new Error("resizing the tray or receiving the reply moved the reader from the start");
    if (asked.length !== 1 || await field.inputValue() !== "Unsent line.") throw new Error("a message went while it was being edited");
    await composing(edit);
    if (asked.length !== 1) throw new Error("confirming composition sent the waiting question");
    await edit.press("Enter");
    await tutor.getByText("Answered Take three").waitFor();
    if (asked.map((q) => q.message).join("|") !== `${first}|Change only take two|Take three` || await field.inputValue() !== "Unsent line.") throw new Error("an edited question changed its neighbours");
  }));

// F-new-tutor-queue-actions
journey("tutor queue: move questions both ways, remove, Undo and send in order", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await send("Plan the shoot", true);
    for (const question of ["Explain pacing", "Show an example", "Compare takes"]) await send(question);
    await field.fill("Do not send");
    const compare = waiting("Compare takes").getByRole("button", { name: "Edit the waiting message" });
    const action = async (text: string, label: string) => {
      await waiting(text).getByRole("button", { name: /Options for question/ }).click();
      await page.getByRole("menuitem", { name: new RegExp("^" + label) }).click();
    };
    // F-new-tutor-queue-focus. Moving to the top must leave the keyboard on the same message.
    await compare.press("Alt+ArrowUp");
    await compare.press("Alt+ArrowUp");
    if (!await waiting("Compare takes").evaluate((row) => row.contains(document.activeElement))) throw new Error("reordering lost keyboard focus");
    await compare.press("Alt+ArrowDown");
    await action("Explain pacing", "Move later");
    const order = () => tutor.locator(".ask-queued .tray-question").allTextContents().then((xs) => xs.join("|"));
    await until("the menu and keyboard agree on the new order", async () => await order() === "Compare takes|Explain pacing|Show an example");
    await action("Show an example", "Remove");
    await until("the last question was removed", async () => await order() === "Compare takes|Explain pacing");
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await until("Undo restores the original position", async () => await order() === "Compare takes|Explain pacing|Show an example");
    await waiting("Explain pacing").getByRole("button", { name: "Edit the waiting message" }).press("Backspace");
    // F-new-tutor-queue-focus-sent
    await waiting("Compare takes").getByRole("button", { name: "Edit the waiting message" }).focus();
    finish("Plan the shoot", true);
    await tutor.getByText("Answered Show an example").waitFor();
    if (!await field.evaluate((el) => el === document.activeElement)) throw new Error("sending a waiting question lost keyboard focus");
    if (asked.map((q) => q.message).join("|") !== "Plan the shoot|Compare takes|Show an example" || await field.inputValue() !== "Do not send") throw new Error("a removed question was sent or the order changed");
  }));

journey("tutor queue: drag across two rows, Undo, edit with a right click and leave from Cancel", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await send("Review the draft", true);
    for (const q of ["Opening", "Example", "Payoff"]) await send(q);
    const order = () => tutor.locator(".ask-queued .tray-question").allTextContents().then((xs) => xs.join("|"));
    const grip = (name: string) => waiting(name).locator(".tray-grip");
    const from = (await grip("Payoff").boundingBox())!;
    const to = (await grip("Opening").boundingBox())!;
    const x = from.x + from.width / 2;
    const pickUp = async () => {
      await page.mouse.move(x, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, from.y + from.height / 2 - 8, { steps: 3 });
      await tutor.locator(".tray-dragging").waitFor({ timeout: 2000 });
    };
    // Letting go in the transcript cancels the drag, even though Opening is the nearest row.
    await pickUp();
    await page.mouse.move(x, to.y - 60, { steps: 12 });
    await page.mouse.up();
    await tutor.locator(".tray-dragging").waitFor({ state: "detached" });
    if (await order() !== "Opening|Example|Payoff") throw new Error("dropping outside the queue changed the send order");
    await pickUp();
    await page.mouse.move(x, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await until("the last question comes first", async () => await order() === "Payoff|Opening|Example");
    const opening = waiting("Opening").getByRole("button", { name: /Edit the waiting/ });
    await opening.focus();
    await page.keyboard.press("Meta+z");
    await until("Undo puts the middle question back too", async () => await order() === "Opening|Example|Payoff");
    await opening.click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Edit/ }).click();
    const editing = tutor.getByRole("textbox", { name: "Edit waiting message" });
    await editing.fill("Unfinished correction");
    await tutor.getByRole("button", { name: "Cancel editing" }).press("Escape");
    await until("Esc cancels the edit and keeps the tray open", async () => await order() === "Opening|Example|Payoff" && await tutor.isVisible());
    await until("the question has focus again", () => opening.evaluate(el => document.activeElement === el));
    if (await field.inputValue() || asked.length !== 1) throw new Error("an edit overwrote the input or sent a question");
    finish("Review the draft", true);
    await tutor.getByText("Answered Payoff").waitFor();
    if (asked.map(q => q.message).join("|") !== "Review the draft|Opening|Example|Payoff") throw new Error("Undo did not restore send order");
  }));

// F-new-tutor-queue-interruption
for (const end of ["stop", "failure", "restart"]) journey(`tutor queue: after ${end} each unsent draft keeps its own passage and source`, (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish, pick }) => {
    await send("Two passages", true);
    const expected: { title: string; quote: string; question: string }[] = [];
    for (const [title, phrase, question] of [
      [AGENTS, "predefined code paths", "What comes first?"],
      [TESTING, "Effortful retrieval", "How does this compare?"],
    ] as const) {
      await openSource(page, title);
      await select(page, phrase);
      await field.click();
      const chip = tutor.locator(".tutor-chip", { has: page.getByRole("button", { name: "Leave the selected words out" }) });
      const quote = await chip.locator(".tutor-chip-title").innerText();
      if (!quote.includes(phrase)) throw new Error(`wrong selection: ${quote}`);
      expected.push({ title, quote, question });
      await send(question);
      await waiting(question).waitFor();
    }
    await field.fill("Still typing.");
    if (end === "restart") {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
      await pick("Two passages");
    } else if (end === "failure") finish("Two passages", false);
    else {
      await tutor.getByRole("button", { name: "Stop the reply" }).click();
      finish("Two passages", true); // late answer
    }
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (await field.inputValue() !== "Still typing.") throw new Error(`newer typing was replaced with ${JSON.stringify(await field.inputValue())}`);
    for (const { title, quote, question } of expected) {
      const row = savedDraft(tutor, question);
      const words = await row.innerText();
      const drafts = tutor.getByRole("list", { name: "Saved drafts" });
      if (!await tutor.getByRole("heading", { name: "Saved drafts" }).isVisible() || !await drafts.getByText(question, { exact: true }).count()
        || ![title, quote].every((part) => words.includes(part))) throw new Error(`lost attribution: ${words}`);
      await row.getByRole("button", { name: "Open draft" }).click();
      const chips = await tutor.locator(".ask-input .tutor-chip-title").allTextContents();
      if (await field.inputValue() !== question || !chips.includes(quote) || !chips.includes(title)) throw new Error(`opening ${question} gave ${chips.join("|")}`);
    }
    if (asked.length !== 1 || await tutor.locator(".ask-queued").count() || !await savedDraft(tutor, "Still typing.").count()) throw new Error("a draft went on its own or the newer text vanished");
    await field.press("Enter");
    await tutor.getByText(`Answered ${expected[1]!.question}`).waitFor();
    const args = asked[1]!.args;
    if (!args.includes(`--selected=${expected[1]!.quote}`) || asked[1]!.message !== expected[1]!.question || !await savedDraft(tutor, expected[0]!.question).count()) throw new Error("a send took another draft's words");
    await savedDraft(tutor, expected[0]!.question).getByRole("button", { name: "Open draft" }).click();
    await field.press("Enter");
    await tutor.getByText(`Answered ${expected[0]!.question}`).waitFor();
    const item = (i: number) => asked[i]!.args.find((a) => a.startsWith("--item="));
    if (!asked[2]!.args.includes(`--selected=${expected[0]!.quote}`) || !item(2) || item(1) === item(2)) throw new Error("the earlier passage used the wrong source");
    await savedDraft(tutor, "Still typing.").getByRole("button", { name: "Open draft" }).click();
    if (await field.inputValue() !== "Still typing." || Number(asked.length) !== 3) throw new Error("newer typing was sent or lost");
  }));

// F-new-tutor-queue-away, F-new-tutor-queue-away-reply. A failed handoff to a background chat must keep the first question too.
// A refused read and a refused first write bring back the same tray. tutor-pending.test.tsx
// checks both failures through restart. Keep the read here for the rendered drafts.
for (const outcome of ["success", "read failure", "reply save failure"]) journey(`tutor queue: switching chats with two waiting messages and a background ${outcome}`, (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish, pick }) => {
    const name = `Lighting setup, ${outcome}`;
    await send(name, true);
    await send("Light direction", "later");
    await send("Time of day");
    await waiting("Time of day").waitFor();
    await field.fill("Leave this alone.");
    await tutor.getByRole("button", { name: "New chat" }).click();
    if (await field.inputValue() || await tutor.locator(".ask-queued").count()) throw new Error("the other chat got this chat's work");
    await send("Another project");
    await tutor.getByText("Answered Another project").waitFor();
    const id = asked[0]!.chat;
    let reads = 0, failed = false;
    await page.route(/\/ore$/, async (route) => {
      const { args, stdin } = route.request().postDataJSON() as { args?: string[]; stdin?: string };
      if (args?.[0] !== "chat" || failed) return route.fallback();
      if (args[1] === id) reads++;
      if ((outcome === "read failure" && reads === 2)
          || (outcome === "reply save failure" && stdin?.includes(`Answered ${name}`))) {
        failed = true;
        return route.fulfill({ status: 500, json: "Test: unavailable" });
      }
      return route.fallback();
    });
    finish(name, true);
    const ok = outcome === "success";
    if (ok) {
      await until("first waiting message starts", async () => asked.length === 3);
      finish("Light direction", true);
      await until("second waiting message is answered", async () =>
        ((await ore("chat", id)) as { turns: { reply?: string }[] }).turns[2]?.reply === "Answered Time of day");
    } else await until("background chat operation failed", async () => failed);
    await pick(name);
    if (outcome === "reply save failure") await tutor.getByRole("button", { name: `Chats: ${name}` }).waitFor();
    else await tutor.getByText(`Answered ${name}`).waitFor();
    const actual = await field.inputValue();
    const saved = await tutor.getByRole("group", { name: /^Saved draft / }).allInnerTexts();
    if (actual !== "Leave this alone." || (ok ? saved.length : saved.length !== 2 || !saved[0]?.includes("Light direction") || !saved[1]?.includes("Time of day"))) throw new Error(`drafts after ${outcome}: ${JSON.stringify([actual, ...saved])}`);
    if (asked.slice(2).some((q) => q.chat !== id) || asked.slice(2).map((q) => q.message).join("|") !== (ok ? "Light direction|Time of day" : "")) throw new Error(JSON.stringify(asked));
  }));

// F-new-tutor-queue-files. Two waiting questions may share a file or refer to different files of the same name.
journey("tutor queue: the first draft opens if there was no newer typing and same-named files stay distinct", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await send("Compare diagrams", true);
    for (const question of ["Our first design", "Our second design"]) {
      const notes = join(mkdtempSync(join(tmpdir(), "ore-attach-")), "notes.txt");
      writeFileSync(notes, question);
      await page.evaluate((paths) => { Object.assign(window, { __ORE_PICK: paths }); }, [join(FIXTURES, "screenshot.png"), notes]);
      await tutor.getByRole("button", { name: "Attach a file" }).click();
      await tutor.locator(".ask-input .tutor-chip", { hasText: "notes.txt" }).waitFor();
      await send(question);
      await waiting(question).waitFor();
    }
    finish("Compare diagrams", false);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    for (const message of ["Our first design", "Our second design"]) {
      if (message === "Our second design") await savedDraft(tutor, message).getByRole("button", { name: "Open draft" }).click();
      const names = await tutor.locator(".ask-input .tutor-chip-title").allTextContents();
      if (names.join("|") !== "screenshot.png|notes.txt" || await field.inputValue() !== message) throw new Error(`opened ${names.join("|")} with ${await field.inputValue()}`);
      await field.press("Enter");
      await tutor.getByText(`Answered ${message}`).waitFor();
    }
    const paths = asked.slice(1).map(({ args }) => (JSON.parse(args.find((a) => a.startsWith("--files="))!.slice(8)) as { path: string }[]).map((f) => f.path));
    if (paths.length !== 2 || paths[0]![0] !== paths[1]![0] || paths[0]![1] === paths[1]![1]) throw new Error("two files of the same name must keep their own contents");
  }));

// F-new-tutor-queue-overflow. Each question still fits D189 after recovery.
journey("tutor queue: five files in two interrupted questions stay separate and can all be sent", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, finish }) => {
    await send("Compare the formats", true);
    for (const [i, group] of [["screenshot.png", "code.pdf", "tables.pdf"], ["columns.pdf", "contents.pdf"]].entries()) {
      await page.evaluate((paths) => { Object.assign(window, { __ORE_PICK: paths }); }, group.map((file) => join(FIXTURES, file)));
      await tutor.getByRole("button", { name: "Attach a file" }).click();
      await tutor.locator(".ask-input .tutor-chip", { hasText: group.at(-1)! }).waitFor();
      const message = `Explain group ${i + 1}`;
      await send(message);
      await waiting(message).waitFor();
    }
    await field.fill("Still drafting.");
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish("Compare the formats", true);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (await field.inputValue() !== "Still drafting." || await tutor.locator(".ask-input .tutor-chip").count()) throw new Error("a draft took another message's files");
    // F-new-tutor-saved-description. The Open button's name alone omits its attachments.
    const description = await savedDraft(tutor, "Explain group 1").getByRole("button", { name: "Open draft" }).evaluate((b) =>
      [b.ariaLabel, ...(b.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent)].join(" "));
    if (!["screenshot.png", "code.pdf", "tables.pdf"].every((name) => description.includes(name))) throw new Error(`missing draft context: ${description}`);
    // F-new-tutor-saved-arrows. Moving through recovered questions never swaps drafts until Enter.
    const open = (number: number) => savedDraft(tutor, `Explain group ${number}`).getByRole("button", { name: "Open draft" });
    await open(1).focus();
    for (const [key, index] of [["ArrowUp", 1], ["ArrowDown", 2], ["ArrowDown", 2], ["ArrowUp", 1]] as const) {
      await page.keyboard.press(key);
      if (!await open(index).evaluate((el) => el === document.activeElement) || await field.inputValue() !== "Still drafting.") {
        throw new Error(`${key} should focus saved draft ${index} without opening it`);
      }
    }
    for (const number of [1, 2]) {
      const message = `Explain group ${number}`;
      if (number === 1) await page.keyboard.press("Enter");
      else await open(number).click();
      if (await field.inputValue() !== message) throw new Error("wrong draft opened");
      await field.press("Enter");
      await tutor.getByText(`Answered ${message}`).waitFor();
    }
    const sent = asked.slice(1).map(({ args }) => (JSON.parse(args.find((a) => a.startsWith("--files="))!.slice(8)) as { name: string }[]).map((f) => f.name).join(","));
    if (sent.join("|") !== "screenshot.png,code.pdf,tables.pdf|columns.pdf,contents.pdf" || !await savedDraft(tutor, "Still drafting.").count()) throw new Error("files were lost, mixed or sent all together");
  }));

// F-new-tutor-saved-newest. Keep the input's own selection even if the reader has closed.
journey("tutor queue: a newer draft keeps its selection and file across reopen, swap, edit and another restart", (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, asked, pick }) => {
    await send("The two drafts", true);
    await send("Older question");
    await waiting("Older question").waitFor();
    await openSource(page, TESTING);
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "tables.pdf"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    await tutor.locator(".ask-input .tutor-chip", { hasText: "tables.pdf" }).waitFor();
    await select(page, "Effortful retrieval");
    await field.click();
    await send("Second question about retrieval");
    await waiting("Second question about retrieval").waitFor();
    await openSource(page, AGENTS);
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    await chips.filter({ hasText: "screenshot.png" }).waitFor();
    await select(page, "predefined code paths");
    await field.click();
    const words = await chips.filter({ hasText: "predefined code paths" }).innerText();
    // F-new-tutor-last-key. Capture what a new page could read right then. No timer or exit event yet.
    await field.fill("Newer reply in progress");
    await page.evaluate(() => window.addEventListener("input", () => {
      Object.assign(window, { lastDraft: localStorage.getItem("ore.tutor-draft") });
    }, { once: true }));
    await field.press("!");
    const stored = await page.evaluate(() => (window as unknown as { lastDraft?: string }).lastDraft);
    if (!stored?.includes("Newer reply in progress!")) throw new Error(`the last key was not stored before close: ${await field.inputValue()}`);
    const reopen = async () => {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
      await pick("The two drafts");
      await tutor.getByRole("button", { name: "Try again" }).waitFor();
    };
    const verify = async (text: string) => {
      const actual = await chips.allTextContents();
      if (await field.inputValue() !== text || ![words, AGENTS, "screenshot.png"].every((x) => actual.includes(x))) throw new Error(`newer draft opened with ${JSON.stringify(actual)}`);
    };
    await reopen();
    await verify("Newer reply in progress!");
    const other = await savedDraft(tutor, "Second question about retrieval").innerText();
    if (![TESTING, "Effortful retrieval", "tables.pdf"].every((x) => other.includes(x))) throw new Error(`second question reopened with ${other}`);
    await field.fill("Newer reply after an edit");
    await savedDraft(tutor, "Older question").getByRole("button", { name: "Open draft" }).click();
    if (await chips.count() || await field.inputValue() !== "Older question") throw new Error("the older question took the newer context");
    await reopen();
    await savedDraft(tutor, "Newer reply after an edit").getByRole("button", { name: "Open draft" }).click();
    await verify("Newer reply after an edit");
    if (asked.length !== 1 || !await savedDraft(tutor, "Older question").count() || !await savedDraft(tutor, "Second question about retrieval").count()) throw new Error("opening a draft asked a question or lost another draft");
  }));

// F-new-tutor-quote-switch and F-new-tutor-quote-close. The question owns its quote after the popup closes.
for (const change of ["starting another chat", "closing Tutor"]) journey(`tutor draft: the quote stays with its own file and question after ${change}`, (page) =>
  twoChats(page, async ({ tutor, field, send, pick, asked }) => {
    const title = "Looking at the flow";
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await openSource(page, AGENTS);
    await select(page, "predefined code paths");
    await field.click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    const quote = await chips.filter({ hasText: "predefined code paths" }).innerText();
    const question = "Explain this label";
    await field.fill(question);
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    await chips.filter({ hasText: "screenshot.png" }).waitFor();
    if (change === "starting another chat") {
      await tutor.getByRole("button", { name: "New chat" }).click();
      await until("the new conversation is empty", async () => !await field.inputValue());
      const shown = await chips.allTextContents();
      await send("Summarize the whole article");
      await tutor.getByText("Answered Summarize the whole article").waitFor();
      const args = asked[1]!.args;
      if (asked[1]!.chat === asked[0]!.chat || !shown.includes(AGENTS) || shown.includes(quote) || shown.includes("screenshot.png") ||
          !args.some((a) => a.startsWith("--item=")) || args.some((a) => /^--(selected|files)=/.test(a))) {
        throw new Error(`another chat received this draft's context: ${JSON.stringify({ shown, args })}`);
      }
      await pick(title);
      await tutor.getByText(`Answered ${title}`).waitFor();
    } else {
      await page.keyboard.press("Meta+j");
      await tutor.waitFor({ state: "detached" });
      await page.clock.setFixedTime(new Date(Date.now() + 1000)); // past the old 600 ms handoff from the Reader
      await page.keyboard.press("Meta+j");
      await field.waitFor();
    }
    const shown = await chips.allTextContents();
    if (await field.inputValue() !== question) throw new Error("the question disappeared");
    await field.press("Enter");
    await tutor.getByText(`Answered ${question}`).waitFor();
    const { chat, args } = asked.at(-1)!;
    if (chat !== asked[0]!.chat || !shown.includes(quote) || !shown.includes("screenshot.png") ||
        !args.includes(`--selected=${quote}`) || !args.some((a) => a.startsWith("--files=") && a.includes("screenshot.png"))) {
      throw new Error(`the question lost its context: ${JSON.stringify({ shown, args })}`);
    }
  }));

// F-new-tutor-quote-reuse. After a quick reopen the quote returns only if he picks the passage again (D380).
journey("tutor draft: closing and reopening after removal or send keeps the same quote out until it is selected again", (page) =>
  twoChats(page, async ({ tutor, field, send, asked }) => {
    await openSource(page, AGENTS);
    await page.clock.setFixedTime(new Date()); // even within the old 600 ms handoff from the Reader
    const words = "predefined code paths";
    const chip = tutor.locator(".ask-input .tutor-quote");
    const close = async () => {
      await page.keyboard.press("Meta+j");
      await tutor.waitFor({ state: "detached" });
    };
    await select(page, words);
    await field.click();
    const text = await chip.innerText();
    await tutor.getByRole("button", { name: "Leave the selected words out" }).click();
    await close();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await send("About the source");
    await tutor.getByText("Answered About the source").waitFor();
    await close();
    await select(page, words);
    await page.locator(".popup").waitFor();
    await page.keyboard.press("Meta+j");
    await chip.waitFor();
    // No click in the field this time. The same Reader popup may stay open across a keyboard send.
    await send("About this passage");
    await tutor.getByText("Answered About this passage").waitFor();
    await close();
    await page.keyboard.press("Meta+j");
    await send("About the rest");
    await tutor.getByText("Answered About the rest").waitFor();
    const quotes = asked.map(({ args }) => args.find((a) => a.startsWith("--selected=")));
    if (quotes.length !== 3 || quotes[0] || quotes[1] !== `--selected=${text}` || quotes[2]) throw new Error(`quoted on the wrong turn: ${JSON.stringify(quotes)}`);
  }));

// F-new-tutor-ready-draft. An idle chat owns its next question before a first switch or queued reply.
journey("tutor draft: the next question in a fully opened chat survives an immediate reload with its quote and file", (page) =>
  twoChats(page, async ({ tutor, field, send, pick, asked }) => {
    const title = "A finished conversation";
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await tutor.getByRole("button", { name: "New chat" }).click();
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await openSource(page, AGENTS);
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    await chips.filter({ hasText: "screenshot.png" }).waitFor();
    await select(page, "predefined code paths");
    await field.click();
    const quote = await chips.filter({ hasText: "predefined code paths" }).innerText();
    const question = "Explain this part of the diagram";
    await field.fill(question);
    const reopen = async () => {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
      if (await field.inputValue() || await chips.count()) throw new Error(`the follow-up escaped into New chat: ${await field.inputValue()}`);
      await pick(title);
      await tutor.getByText(`Answered ${title}`).waitFor();
    };
    await reopen();
    const context = await chips.allTextContents();
    if (asked.length !== 1 || await field.inputValue() !== question || ![AGENTS, quote, "screenshot.png"].every((part) => context.includes(part))) {
      throw new Error(`the idle chat lost the draft or its context: ${JSON.stringify([await field.inputValue(), context])}`);
    }
    await field.press("Enter");
    await tutor.getByText(`Answered ${question}`).waitFor();
    const next = asked.at(-1)!;
    if (next.chat !== asked[0]!.chat || !next.args.includes(`--selected=${quote}`) ||
        !next.args.some((v) => v.startsWith("--files=") && v.includes("screenshot.png"))) throw new Error("the recovered question went without its context");
    await reopen();
    if (await field.inputValue() || await chips.count() || Number(asked.length) !== 2) throw new Error("the sent question came back as a draft");
  }));

// F-new-tutor-only-saved. Once the first interrupted question is sent, only the saved row remains.
journey("tutor draft: a lone saved question opens in the empty field on reload", (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, pick, finish, asked }) => {
    const title = "Interrupted ideas";
    await send(title, true);
    await send("Send this one");
    await send("Keep this one unsent");
    await waiting("Keep this one unsent").waitFor();
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish(title, true);
    if (await field.inputValue() !== "Send this one") throw new Error("Stop did not open the first question");
    await field.press("Enter");
    await tutor.getByText("Answered Send this one").waitFor();
    await savedDraft(tutor, "Keep this one unsent").waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await pick(title);
    await tutor.getByText("Answered Send this one").waitFor();
    if (await field.inputValue() !== "Keep this one unsent" || await savedDraft(tutor, "Keep this one unsent").count() || asked.length !== 2) {
      throw new Error(`expected the remaining draft once in the field, got ${JSON.stringify(await field.inputValue())}`);
    }
  }));

// F-new-tutor-opening-close. Return while a picked chat is loading must survive closing before its read completes.
journey("tutor draft: quitting during the chat read keeps two follow-ups and the latest typing in the picked chat", (page) =>
  twoChats(page, async ({ tutor, field, send, pick, waiting, asked }) => {
    const title = "The chosen destination";
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await field.fill("The draft already there");
    await tutor.getByRole("button", { name: "New chat" }).click();
    await send("The chat on screen");
    await tutor.getByText("Answered The chat on screen").waitFor();
    const key = `chat ${asked[0]!.chat}`;
    await hold(page, key);
    await pick(title);
    await until("the selected read is held", () => isHeld(page, key));
    for (const question of ["One while opening", "Two while opening"]) {
      await send(question);
      await waiting(question).waitFor();
    }
    await field.fill("Newer line");
    await page.reload(); // abandon the held read with the page
    await page.getByRole("button", { name: "Open the tutor" }).click();
    const startup = await field.inputValue();
    await pick("The chat on screen");
    await tutor.getByText("Answered The chat on screen").waitFor();
    const old = await field.inputValue();
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    const latest = await field.inputValue();
    const saved = await tutor.locator(".ask-saved .tray-question").allTextContents();
    if (startup || old || latest !== "Newer line" || asked.length !== 2 || saved.length !== 3 ||
        !saved.includes("The draft already there") || !saved.join("|").includes("One while opening|Two while opening")) {
      throw new Error(`drafts after abandoning the read: ${JSON.stringify({ startup, old, latest, saved, requests: asked.length })}`);
    }
  }));

// F-new-tutor-new-files. A file can be the start of a New chat, before the first word or turn.
journey("tutor draft: an attachment alone in New chat reopens only in its library, with the original passage", (page) =>
  twoChats(page, async ({ tutor, field, send, asked }) => {
    await openSource(page, AGENTS);
    await select(page, "predefined code paths");
    await field.click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    const quote = await chips.filter({ hasText: "predefined code paths" }).innerText();
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    await chips.filter({ hasText: "screenshot.png" }).waitFor();
    const reopen = async () => {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
    };
    const check = async () => {
      await until("the screenshot is back", async () => !!await chips.filter({ hasText: "screenshot.png" }).count());
      const names = await chips.allTextContents();
      if (asked.length || await field.inputValue() || ![AGENTS, quote].every((part) => names.includes(part))) {
        throw new Error(`file-only New chat returned with ${JSON.stringify(names)}`);
      }
    };
    await reopen();
    await check();
    await page.addInitScript(() => {
      if (sessionStorage.getItem("otherLibrary")) return;
      Object.assign(window, { __ORE_EDIT: { settings: (s: { library: string }) => {
        sessionStorage.setItem("otherLibrary", "yes");
        return { ...s, library: s.library + "-copy" };
      } } });
    });
    await reopen();
    await until("the other library opened", () => page.evaluate(() => !!sessionStorage.getItem("otherLibrary")));
    if (await field.inputValue() || await chips.count()) throw new Error("another library showed the unsent attachment");
    await reopen();
    await check();
    await send("Describe this diagram");
    await tutor.getByText("Answered Describe this diagram").waitFor();
    const args = asked[0]!.args;
    if (!args.includes(`--selected=${quote}`) || !args.some((v) => v.startsWith("--files=") && v.includes("screenshot.png"))) {
      throw new Error("the first message lost its original file or passage");
    }
    await reopen();
    if (asked.length !== 1 || await field.inputValue() || await chips.count()) throw new Error("the sent attachment came back");
  }));

// F-new-tutor-first-quote. On a fresh launch no chat or attachment has identified the folder yet.
for (const typed of [true, false]) journey(`tutor draft: a first quote ${typed ? "with typing" : "by itself"} returns only to its library`, (page) =>
  twoChats(page, async ({ tutor, field, asked }) => {
    const text = typed ? "Explain these words" : "";
    await openSource(page, AGENTS);
    await select(page, "predefined code paths");
    await field.click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    const quote = await chips.filter({ hasText: "predefined code paths" }).innerText();
    if (typed) await field.fill(text);
    const { library } = await ore("settings") as { library: string };
    const saved = () => page.evaluate((key) => {
      const rows = new Map<string, { v: { input: string; place?: { selected?: string } } }>(JSON.parse(localStorage.getItem("ore.tutor-draft") ?? "[]"));
      return rows.get(key)?.v;
    }, JSON.stringify([library, ""]));
    await until("the first draft and quote have a verified folder", async () => {
      const d = await saved();
      return d?.input === text && d.place?.selected === quote;
    });
    await page.addInitScript(() => {
      const first = !sessionStorage.getItem("openedCopy");
      if (first) sessionStorage.setItem("openedCopy", "yes");
      Object.assign(window, {
        __ORE_HOLD: { settings: ["manual", "manual", "manual"] },
        ...(!first ? {} : { __ORE_EDIT: { settings: (s: { library: string }) => ({ ...s, library: s.library + "-copy" }) } }),
      });
    });
    for (const other of [true, false]) {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
      await until("the folder lookup is held", () => isHeld(page, "settings"));
      if (await field.inputValue() || await chips.count()) throw new Error("an unverified folder showed a draft");
      if (!typed && !other) await field.fill("New typing during the lookup");
      await unhold(page, "settings");
      await until("the folder is known", () => page.evaluate(() =>
        !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.includes("settings")));
      if (other && (await field.inputValue() || await chips.count())) throw new Error("the other library showed a draft");
    }
    if (!typed) {
      const row = savedDraft(tutor, quote);
      await row.waitFor();
      if (await field.inputValue() !== "New typing during the lookup" || await chips.count() || (await row.innerText()).includes("Attachments")) {
        throw new Error(`the late passage replaced typing or appeared as a file: ${await row.innerText()}`);
      }
      await row.getByRole("button", { name: /Open draft/ }).click();
      await savedDraft(tutor, "New typing during the lookup").waitFor();
    }
    await chips.filter({ hasText: quote }).waitFor();
    const shown = await chips.allTextContents();
    if (await field.inputValue() !== text || !shown.includes(quote) || !shown.includes(AGENTS) || asked.length) {
      throw new Error(`the original library got ${JSON.stringify({ input: await field.inputValue(), shown, asked })}`);
    }
    if (!typed) await field.fill("Explain this passage");
    await field.press("Enter");
    await until("the question was sent", async () => asked.length === 1);
    if (!asked[0]!.args.includes(`--selected=${quote}`) || !asked[0]!.args.some((a) => a.startsWith("--item=")) || (await saved())?.place?.selected) {
      throw new Error("the first quote did not go with its question exactly once");
    }
  }));

// F-new-tutor-new-typing. A late startup read must keep the file separate from newer typing and chat switches.
journey("tutor draft: a late New chat file stays in New chat after typing, clearing and opening an old conversation", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, pick }) => {
    const title = "Earlier conversation";
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    const fresh = tutor.getByRole("button", { name: "New chat" });
    await fresh.click();
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    const file = tutor.locator(".ask-input .tutor-chip-title", { hasText: "screenshot.png" });
    await file.waitFor();
    await page.addInitScript(() => { Object.assign(window, { __ORE_HOLD: { settings: ["manual"] } }); });
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    try {
      await until("the library is not known yet", () => isHeld(page, "settings"));
      await field.fill("A newer idea");
    } finally {
      await unhold(page, "settings");
    }
    await savedDraft(tutor, "screenshot.png").waitFor();
    if (await field.inputValue() !== "A newer idea" || await file.count()) throw new Error("the late file joined newer typing");
    await field.clear();
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    if (await file.count() || await savedDraft(tutor, "screenshot.png").count()) throw new Error("the New chat file moved to the earlier conversation");
    await fresh.click();
    if (asked.length !== 1 || !await file.count() || await savedDraft(tutor, "screenshot.png").count()) throw new Error("the unsent file did not reopen in New chat once");
  }));

// F-new-tutor-aborted-typing. A read attempted from an empty New chat can fail before Return.
journey("tutor draft: typing handed back after a failed chat read survives reload even before Return", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, pick }) => {
    const title = "Unavailable conversation", text = "I was still typing";
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await tutor.getByRole("button", { name: "New chat" }).click();
    let release: (() => void) | undefined;
    await page.route(/\/ore$/, async (route) => {
      const args = route.request().postDataJSON()?.args as string[] | undefined;
      if (release || args?.[0] !== "chat" || args[1] !== asked[0]!.chat) return route.fallback();
      await new Promise<void>((ok) => (release = ok));
      await route.fulfill({ status: 500, json: "Test: chat unavailable" });
    });
    try {
      await pick(title);
      await until("the read is held", async () => !!release);
      await field.fill(text);
    } finally {
      release?.();
    }
    await page.locator(".toast", { hasText: "chat unavailable" }).first().waitFor();
    if (await field.inputValue() !== text) throw new Error("the read took the typing out of the field");
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await until("the returned typing is back", async () => await field.inputValue() === text);
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    if (await field.inputValue() || asked.length !== 1) throw new Error("the returned question was duplicated or sent");
  }));

// F-new-tutor-interrupted-first. No chat exists yet. Restore the interrupted turn without asking it twice.
journey("tutor draft: a quit before the first write keeps the chat and both waiting questions", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, waiting, pick, finish }) => {
    const title = "Explain this map";
    await openSource(page, AGENTS);
    await select(page, "predefined code paths");
    await field.click();
    const chips = tutor.locator(".ask-input .tutor-chip-title");
    const quote = await chips.filter({ hasText: "predefined code paths" }).innerText();
    await page.evaluate((path) => { Object.assign(window, { __ORE_PICK: [path] }); }, join(FIXTURES, "screenshot.png"));
    await tutor.getByRole("button", { name: "Attach a file" }).click();
    await chips.filter({ hasText: "screenshot.png" }).waitFor();
    await hold(page, "chat --set");
    await send(title, true);
    await until("the first chat write is pending", () => isHeld(page, "chat --set"));
    const id = asked[0]!.chat;
    const listed = async () => ((await ore("chat")) as { id: string }[]).some((c) => c.id === id);
    if (await listed()) throw new Error("the first write was already saved");
    await send("Which direction?");
    await send("Where next?");
    await waiting("Where next?").waitFor();
    await field.fill("An unfinished thought");
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await until("the interrupted first turn is back in the list", listed);
    await pick(title);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    const saved = await tutor.locator(".ask-saved .tray-question").allTextContents();
    if (asked.length !== 1 || await field.inputValue() !== "An unfinished thought" || saved.join("|") !== "Which direction?|Where next?") {
      throw new Error(`the interrupted chat reopened with ${JSON.stringify([await field.inputValue(), saved, asked])}`);
    }
    const { turns } = await ore("chat", id) as { turns: { message: string; selected?: string; files?: { name: string }[] }[] };
    if (turns.length !== 1 || turns[0]!.message !== title || turns[0]!.selected !== quote || turns[0]!.files?.[0]?.name !== "screenshot.png") {
      throw new Error("the original question lost its quote or file");
    }
    await tutor.getByRole("button", { name: "Try again" }).click();
    await until("only the first question is retried", async () => asked.length === 2);
    const retry = asked[1]!;
    if (retry.chat !== id || !retry.args.includes(`--selected=${quote}`) || !retry.args.some((a) => a.startsWith("--files=") && a.includes("screenshot.png"))) {
      throw new Error("the retry lost the first question's context");
    }
    finish(title, true);
    await tutor.getByText(`Answered ${title}`).waitFor();
    if (Number(asked.length) !== 2 || await tutor.locator(".ask-saved").count() !== 2) throw new Error("retrying sent a saved draft");
  }));

// F-new-tutor-restored-owner. Return on the recovered typing must include the conversation that led to it.
for (const write of ["saved", "refused", "late"]) journey(`tutor draft: a recovered follow-up keeps its chat when the restore is ${write}`, (page) =>
  twoChats(page, async ({ tutor, field, send, asked, pick }) => {
    const title = `A refused first save (${write})`;
    const follow = "Explain your last answer";
    await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { "chat --set": "Test: write refused" } }); });
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await page.locator(".toast", { hasText: "write refused" }).first().waitFor();
    await until("the folder read and writes have settled", () => page.evaluate(() =>
      !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.some((s) => s === "settings" || s.startsWith("chat "))));
    await field.fill(follow);
    await page.addInitScript((write) => {
      if (sessionStorage.getItem("restoring")) return;
      sessionStorage.setItem("restoring", "yes");
      if (write === "refused") Object.assign(window, { __ORE_FAIL: { "chat --set": "Test: still refused" } });
      if (write === "late") Object.assign(window, { __ORE_HOLD: { "chat --set": ["manual"] } });
    }, write);
    const reopen = async () => {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
    };
    await reopen();
    if (write === "late") {
      await until("the previous chat is still being restored", () => isHeld(page, "chat --set"));
      await field.fill("A separate New chat");
      await unhold(page, "chat --set");
      await until("the chat is listed", async () => ((await ore("chat")) as { id: string }[]).some((c) => c.id === asked[0]!.chat));
      if (await field.inputValue() !== "A separate New chat" || await tutor.locator(".library-turn").count()) {
        throw new Error("restoring the older conversation took over New chat");
      }
      await pick(title);
    }
    await until("the follow-up is back", async () => await field.inputValue() === follow);
    if (asked.length !== 1 || !await tutor.getByRole("button", { name: `Chats: ${title}` }).count() ||
        !await tutor.getByText(`Answered ${title}`).count()) throw new Error("the recovered question sent itself or appeared without its chat");
    await field.press("Enter");
    await tutor.getByText(`Answered ${follow}`).waitFor();
    const sent = asked[1]!;
    if (sent.chat !== asked[0]!.chat || !sent.args.includes("--earlier=-")) throw new Error(`the follow-up lost its conversation: ${JSON.stringify(asked)}`);
    if (write === "refused") {
      await until("both answers are still backed up on this device", () => page.evaluate(({ title, follow }) => {
        const saved = localStorage.getItem("ore.tutor-unsaved") ?? "";
        return saved.includes("Answered " + title) && saved.includes("Answered " + follow);
      }, { title, follow }));
      await reopen();
    }
    await until("both turns are saved together", async () => {
      if (!((await ore("chat")) as { id: string }[]).some((c) => c.id === sent.chat)) return false;
      const { turns } = await ore("chat", sent.chat) as { turns: { message: string; reply?: string }[] };
      return turns.map((t) => t.message).join("|") === title + "|" + follow && turns[1]?.reply === "Answered " + follow;
    });
    if (write === "late") {
      await tutor.getByRole("button", { name: "New chat" }).click();
      await until("New chat has its own draft back", async () => await field.inputValue() === "A separate New chat");
    }
    if (Number(asked.length) !== 2) throw new Error("recovery sent the question more than once");
  }));

// F-new-tutor-refused-first. The F1146 fallback never takes over an existing chat or a queue.
for (const existing of [false, true]) journey(`tutor draft: a refused write keeps typing in ${existing ? "a saved chat" : "a new chat with a follow-up already sent"}`, (page) =>
  twoChats(page, async ({ tutor, field, asked, waiting, send, finish, pick }) => {
    const title = existing ? "Already stored" : "Never stored";
    const refuse = () => page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { "chat --set": "Test: write refused" } }); });
    if (!existing) {
      await hold(page, "settings");
      await refuse();
    }
    await send(title, true);
    const id = asked[0]!.chat;
    const stored = async () => ((await ore("chat")) as { id: string }[]).some((c) => c.id === id);
    if (existing) {
      await until("the question is in its own file", stored);
      await refuse();
    } else {
      await until("the folder read is late", () => isHeld(page, "settings"));
      await send("First waiting", "later");
      await send("Second waiting");
      await waiting("Second waiting").waitFor();
    }
    finish(title, true);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await page.locator(".toast", { hasText: "write refused" }).first().waitFor();
    await field.fill("Still working");
    if (!existing) {
      await until("the first follow-up has started", async () => asked[1]?.message === "First waiting");
      await unhold(page, "settings");
      await until("the folder is known", () => page.evaluate(() =>
        !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.includes("settings")));
    }
    const before = asked.length;
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await until("the refused turn is in the recovered file", async () => {
      if (!await stored()) return false;
      const { turns } = await ore("chat", id) as { turns: { message: string; reply?: string }[] };
      return turns[0]?.reply === `Answered ${title}` && (existing || turns[1]?.message === "First waiting");
    });
    if (await field.inputValue() || await tutor.locator(".ask-saved").count()) throw new Error("the interrupted conversation moved into New chat");
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    const saved = await tutor.locator(".ask-saved .tray-question").allTextContents();
    if (await field.inputValue() !== "Still working" || saved.join("|") !== (existing ? "" : "Second waiting") || asked.length !== before) {
      throw new Error(`recovered ${JSON.stringify([await field.inputValue(), ...saved, asked.length])}`);
    }
  }));

// F-new-tutor-refused-folder. A fresh backup is never retried before the library it belongs to is known.
for (const known of [true, false]) journey(`tutor draft: a refused first chat with ${known ? "a known" : "an unknown"} library stays out of another library`, (page) =>
  twoChats(page, async ({ tutor, field, send, pick, asked }) => {
    const title = known ? "Local answer" : "Still locating the library";
    await page.evaluate((known) => {
      Object.assign(window, { __ORE_FAIL: { "chat --set": "Test: write refused" },
        ...(!known ? { __ORE_HOLD: { settings: ["manual"], chat: ["manual"] } } : {}) });
    }, known);
    await send(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    await page.locator(".toast", { hasText: "write refused" }).first().waitFor();
    if (known) await until("the folder read has finished", () => page.evaluate(() =>
      !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.includes("settings")));
    else await until("both folder reads are held", async () => await isHeld(page, "settings") && await isHeld(page, "chat"));
    const text = "Follow up on this only";
    await field.fill(text);
    let leaked = 0, away = true;
    await page.route(/\/ore$/, async (route) => {
      const args = route.request().postDataJSON()?.args as string[] | undefined;
      if (!away || args?.[0] !== "chat" || args[1] !== "--set") return route.fallback();
      leaked++;
      await route.fulfill({ status: 500, json: "Test: unexpected write in a different library" });
    });
    await page.addInitScript(() => {
      if (sessionStorage.getItem("copyChecked")) return;
      Object.assign(window, { __ORE_EDIT: { settings: (s: { library: string }) => {
        sessionStorage.setItem("copyChecked", "yes");
        return { ...s, library: s.library + "-copy" };
      } } });
    });
    const reopen = async () => {
      await page.reload();
      await page.getByRole("button", { name: "Open the tutor" }).click();
    };
    await reopen();
    await until("the other library opened", async () => !!leaked || page.evaluate(() => !!sessionStorage.getItem("copyChecked")));
    await until("the library lookup has finished", () => page.evaluate(() =>
      !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.some((s) => s === "settings" || s === "chat --set")));
    if (leaked || await field.inputValue() || await tutor.locator(".ask-saved").count()) throw new Error(`another library received ${leaked} writes or a private draft`);
    if (!known) {
      // A library lookup with no usable folder cannot authorize the provisional backup either.
      await page.addInitScript(() => { Object.assign(window, { __ORE_EDIT: { settings: (s: object) => {
        sessionStorage.setItem("missingFolder", "yes");
        return { ...s, library: "" };
      } } }); });
      await reopen();
      await until("the folder is still unknown", () => page.evaluate(() => !!sessionStorage.getItem("missingFolder")));
      if (leaked || await field.inputValue()) throw new Error("the unverified folder exposed the earlier conversation");
      const saved = await page.evaluate(() => ["ore.tutor-unsaved", "ore.tutor-draft"].map((key) => localStorage.getItem(key)).join(""));
      if (!saved.includes(`Answered ${title}`) || !saved.includes(text)) throw new Error("the local backup lost the reply or the unsent typing");
      return;
    }
    away = false;
    await reopen();
    await until("the original library has its question", async () => await field.inputValue() === text);
    await until("the original conversation is saved", async () => ((await ore("chat")) as { id: string }[]).some((c) => c.id === asked[0]!.chat));
    await field.fill("More detail please");
    await pick(title);
    await tutor.getByText(`Answered ${title}`).waitFor();
    if (await field.inputValue() !== "More detail please" || asked.length !== 1) throw new Error("picking the recovered chat lost or sent the latest words");
    await tutor.getByRole("button", { name: "New chat" }).click();
    if (await field.inputValue()) throw new Error("the unsent question appeared twice");
  }));

// F-new-tutor-saved-switch. A conversation with a waiting message must not inherit the next chat's ordinary typing.
journey("tutor queue: unrelated typing in another chat and in New chat stays out of a recovered conversation", (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, pick, finish }) => {
    const topic = "My saved ideas";
    const fresh = tutor.getByRole("button", { name: "New chat", exact: true });
    await send(topic, true);
    await send("A waiting question");
    await waiting("A waiting question").waitFor();
    await field.fill("Newer typing in first chat");
    await tutor.getByRole("button", { name: "Stop the reply" }).click();
    finish(topic, true);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    for (const started of [false, true]) {
      if (!started) await fresh.click();
      else {
        await send("An unrelated project");
        await tutor.getByText("Answered An unrelated project").waitFor();
      }
      await field.fill("Unrelated draft");
      await pick(topic);
      await tutor.getByRole("button", { name: "Try again" }).waitFor();
      if ((await field.inputValue()) !== "Newer typing in first chat" || await savedDraft(tutor, "Unrelated draft").count()) throw new Error("unrelated typing crossed into another conversation");
      if (started) {
        await pick("An unrelated project");
        await tutor.getByText("Answered An unrelated project").waitFor();
      } else await fresh.click();
      await until("the ordinary draft is still in its own conversation", async () => await field.inputValue() === "Unrelated draft");
    }
  }));

// F-new-tutor-late-library, F-new-tutor-first-write. A single write after Return has to be enough.
for (const hazard of ["a late settings read", "a failed second draft write"]) journey(`tutor queue: an immediate restart with ${hazard} recovers one copy`, (page) =>
  twoChats(page, async ({ tutor, field, send, waiting, asked, pick }) => {
    const late = hazard === "a late settings read";
    if (late) await page.evaluate(() => { Object.assign(window, { __ORE_SLOW: { settings: 60_000 } }); });
    const topic = `Practice with ${hazard}`;
    await send(topic, true);
    await until("the chat has been saved", async () => ((await ore("chat")) as { id: string }[]).some((c) => c.id === asked[0]!.chat));
    if (late) await until("the chat is settled while settings is still held", async () => page.evaluate(() => {
      const g = window as unknown as { __ORE_HELD: string[]; __ORE_INFLIGHT: string[] };
      return g.__ORE_HELD.includes("settings") && !g.__ORE_INFLIGHT.some((s) => s.startsWith("chat "));
    }));
    else {
      await until("settings have returned", async () => page.evaluate(() =>
        !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.includes("settings")));
      await page.evaluate(() => {
        const set = Storage.prototype.setItem;
        let saved = false;
        Storage.prototype.setItem = function (key, value) {
          if (key === "ore.tutor-draft") {
            if (saved) throw Error("Test: device full after the first write");
            if (value.includes('"waiting":[{')) saved = true;
          }
          set.call(this, key, value);
        };
      });
    }
    await send("Remember my question");
    await waiting("Remember my question").waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    const elsewhere = await field.inputValue();
    await pick(topic);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (elsewhere) throw new Error(`new chat also had a copy: ${elsewhere}`);
    const input = await field.inputValue(), copies = await savedDraft(tutor, "Remember my question").count();
    if (input !== "Remember my question" || copies || asked.length !== 1) throw new Error(`recovered ${JSON.stringify(input)} plus ${copies} more copies`);
  }));

/** A draft written in a second window and the storage event this window receives. */
const otherDraft = (page: Page, input: string, id = "draft") =>
  page.evaluate(({ input, id }) => {
    const key = "ore.tutor-draft";
    const rows = new Map<string, unknown>(JSON.parse(localStorage.getItem(key) ?? "[]"));
    rows.set(id, { at: Date.now(), v: { input, mentions: [] } });
    const newValue = JSON.stringify([...rows]);
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
  }, { input, id });

// F-new-tutor-other-window. Another window types in New chat while this chat is waiting.
journey("tutor queue: another window’s unsent text survives typing and sending a follow-up here", (page) =>
  twoChats(page, async ({ field, waiting, send, finish, tutor }) => {
    await send("Stay in this chat", true);
    await send("A waiting thought");
    await waiting("A waiting thought").waitFor();
    await otherDraft(page, "Typing elsewhere");
    await field.fill("Another thought here");
    finish("Stay in this chat", true);
    await tutor.getByText("Answered A waiting thought").waitFor();
    await field.press("Enter");
    await tutor.getByText("Answered Another thought here").waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    if (await field.inputValue() !== "Typing elsewhere") throw new Error("the other window’s draft was lost");
  }));

// F-new-tutor-late-window. A slow lookup must not give older typing the timestamp of the later response.
journey("tutor queue: a late first library read preserves a newer draft in the same chat", (page) =>
  twoChats(page, async ({ tutor, field, send, asked, pick, finish }) => {
    await page.evaluate(() => { Object.assign(window, { __ORE_HOLD: { settings: ["manual"], chat: [0, "manual"] } }); });
    await send("Time of the edit", true);
    await field.fill("First window");
    await until("a saved chat and two folder reads", async () => page.evaluate(() =>
      ["settings", "chat"].every((x) => (window as unknown as { __ORE_HELD: string[] }).__ORE_HELD.includes(x))));
    const id = asked[0]!.chat;
    const { root } = await ore("chat", id) as { root: string };
    await otherDraft(page, "Newer in another window", JSON.stringify([root, id]));
    await page.evaluate(() => {
      for (const command of ["settings", "chat"]) (window as unknown as { __ORE_RELEASE: (key: string) => void }).__ORE_RELEASE(command);
    });
    await until("both reads are in", async () => page.evaluate(() =>
      !(window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.some((s) => s === "settings" || s.startsWith("chat "))));
    const newest = () => page.evaluate(() => !!localStorage.getItem("ore.tutor-draft")?.includes("Newer in another window"));
    if (!await newest()) throw new Error("a late folder read replaced newer typing");
    // F-new-tutor-empty-unqueue. A closing page can also lose the reply before it unloads.
    finish("Time of the edit", false);
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (!await newest()) throw new Error("a failed reply with no queue replaced newer typing");
    await page.reload();
    await page.getByRole("button", { name: "Open the tutor" }).click();
    await pick("Time of the edit");
    await tutor.getByRole("button", { name: "Try again" }).waitFor();
    if (await field.inputValue() !== "Newer in another window") throw new Error(`the late read restored ${await field.inputValue()}`);
  }));
