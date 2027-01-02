import { join } from "node:path";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Page } from "playwright";
import { AGENTS, fadedEdges, FIXTURES, highlightMenu, hold, itemFile, journey, LIB, loaded, openSource, ore, pointAt, release, reveal, select, settled, TESTING, textFile, until, skillTab } from "../harness";

// F129
journey("highlight popup: on a recording, each type's name stays on one line, and Play from here is on the highlight's right-click menu", async (page) => {
  await openSource(page, "Lecture 4");
  await page.locator(".page.video").waitFor();
  await select(page, "testing yourself");
  // F2152: right-click closes the popup. Measure the words while all three buttons are still in it.
  const types = page.locator(".popup .intents .intent");
  await types.first().waitFor();
  const names = await types.allTextContents();
  const tall = await types.evaluateAll((els) =>
    els
      .filter((el) => {
        // The button keeps its height. Measure its label between the icon and checkmark.
        const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
        if (!text) return true;
        const r = document.createRange();
        r.selectNodeContents(text);
        return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1 || el.scrollWidth > el.clientWidth;
      })
      .map((el) => el.textContent),
  );
  // F130: a recording has no video, so its Play says only "Play from here".
  await highlightMenu(page, "testing yourself", "Play from here");
  // Leaves the recording with the highlights it came with: a later journey counts its ticks.
  await highlightMenu(page, "testing yourself", "Remove highlight");
  await page.locator(".popup").waitFor({ state: "detached" });
  await settled(page);
  if (names.join(", ") !== "Key point, Question, Try it") throw new Error(`missing highlight types: ${JSON.stringify(names)}`);
  if (tall.length) throw new Error(`wrapped or cut: ${tall.join(", ")}`);
});

journey("PDF tables: read in the background after adding, Undo puts the lines back, one click reads them again", async (page) => {
  await page.getByRole("button", { name: "+ Add" }).click();
  await page.getByLabel("Link, file path or text").fill(join(FIXTURES, "tables.pdf"));
  await page.keyboard.press("Enter");
  const doc = page.locator(".doc");
  await doc.getByText("Each successful review raises S", { exact: false }).waitFor();
  // The reader is installed, so the PDF's table is read as soon as it is added; the line says so meanwhile.
  await doc.locator("table").getByText("Spaced").waitFor({ timeout: 15000 });
  await page.locator(".pdf-tables").waitFor({ state: "detached" });
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await page.locator(".pdf-tables").getByText("Tables in this PDF read as plain text.").waitFor();
  if (await doc.locator("table").count()) throw new Error("Undo left the table in");
  await page.locator(".pdf-tables").getByRole("button", { name: "Read them properly" }).click();
  await doc.locator("table").getByText("Massed").waitFor({ timeout: 15000 });
});

journey("original: a PDF's side panel has an Original tab that draws its page, follows the page being read, and ‹ › turn to another (D202)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "textbook.pdf"), "--no-enrich")) as { id: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
  await page.reload();
  await openSource(page, "Chapter 1: Learning");
  const show = page.getByRole("button", { name: "Show side panel" });
  if (await show.count()) await show.click();
  await page.getByRole("tab", { name: "Original" }).click();
  const sheet = page.locator(".original canvas");
  const pager = page.locator(".original-pager span");
  const drawn = (n: number) => until(`page ${n} of the original is drawn`, async () => (await sheet.getAttribute("data-page")) === String(n) && (await pager.innerText()) === `${n} / 4`, 15000);
  await drawn(1);
  // Something is on the sheet: a drawn page is mostly white, an undrawn canvas is clear.
  const inked = await sheet.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let white = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) d[i]! > 240 && d[i + 3] === 255 ? white++ : d[i]! < 100 && d[i + 3] === 255 && dark++;
    return white > dark && dark > 100;
  });
  if (!inked) throw new Error("the original's page is blank");
  // Reading on to page 3's heading brings its page up beside it.
  await page.locator(".doc h3", { hasText: "Spacing out sessions" }).evaluate((h) => h.scrollIntoView({ block: "start" }));
  await drawn(3);
  // The page marks hold no text: a highlight past them still lands where he dragged.
  await select(page, "Practice spread over days");
  await page.locator(".popup").waitFor();
  // Taken back (Esc keeps a new highlight, D393): the journey below adds this PDF again and clicks these words.
  await page.keyboard.press("Backspace");
  await page.locator(".popup").waitFor({ state: "detached" });
  await page.locator(".doc h3", { hasText: "Spacing out sessions" }).evaluate((h) => h.scrollIntoView({ block: "start" }));
  await drawn(3);
  // He turns ahead by hand; reading on to another page takes the panel back.
  await page.getByRole("button", { name: "Next page" }).click();
  await drawn(4);
  if (!(await page.getByRole("button", { name: "Next page" }).isDisabled())) throw new Error("Next page is offered past the last page");
  await page.getByRole("button", { name: "Previous page" }).click();
  await page.getByRole("button", { name: "Previous page" }).click();
  await drawn(2);
  await page.locator(".doc h1, .doc h2").first().evaluate((h) => h.scrollIntoView({ block: "center" }));
  await drawn(1);
  // The tab is remembered, and a source that is no PDF has no such tab: its panel opens on the source note.
  await openSource(page, AGENTS);
  if (await page.getByRole("tab", { name: "Original" }).count()) throw new Error("an article got an Original tab");
  await page.locator(".mynotes[aria-label='Source note']").waitFor();
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.evaluate(([tab, open]) => {
      tab ? localStorage.setItem("ore.sidetab", tab) : localStorage.removeItem("ore.sidetab");
      open ? localStorage.setItem("ore.mynotes", open) : localStorage.removeItem("ore.mynotes");
    }, before);
  }
});

journey("a recording plays in place: its player over the transcript, its marked words and colours on hover, a stamp seeks it, Space plays and pauses (D167)", async (page) => {
  await openSource(page, "Lecture 4");
  const player = page.locator(".player.audio");
  await player.waitFor();
  if (await player.locator("iframe").count()) throw new Error("a recording drew a video frame");
  await until("its length is read from the file", async () => (await player.locator(".time").innerText()).includes("1:00"));
  await until("both highlights are ticks on the bar", async () => (await player.locator(".scrub-tick").count()) === 2);
  const lefts = await player.locator(".scrub-tick").evaluateAll((ts) => ts.map((t) => parseFloat((t as HTMLElement).style.left)));
  // "the memory gets stronger" is spoken at about 0:15 (word times spread over its cue), "The gap only shows" at 0:30.
  if (!(lefts[0]! > 15 && lefts[0]! < 32 && lefts[1]! > 45 && lefts[1]! < 55)) throw new Error(`ticks at ${lefts}`);
  const tip = player.locator(".scrub-tip");
  for (const [n, kind, phrase] of [[0, "keep", "the memory gets stronger"], [1, "question", "The gap only shows after a delay"]] as const) {
    const mark = player.locator(".scrub-tick").nth(n);
    const r = (await mark.boundingBox())!;
    // A little before the tick still previews the mark's own time, without seeking.
    await page.mouse.move(r.x + r.width / 2 - 3, r.y + r.height / 2);
    await tip.waitFor();
    if (!(await tip.innerText()).includes(phrase)) throw new Error(`hovering the ${kind} tick hid its passage`);
    if (n === 1 && (await tip.locator("b").innerText()) !== "0:30") throw new Error("the preview did not name the marked time");
    const ink = await page.locator(`.collected-chip.${kind} svg`).evaluate((el) => getComputedStyle(el).color);
    if ((await mark.evaluate((el) => getComputedStyle(el).backgroundColor)) !== ink || (await tip.locator("b").evaluate((el) => getComputedStyle(el).color)) !== ink) {
      throw new Error(`the ${kind} mark and its time should match the highlight colour`);
    }
  }
  await player.locator(".scrub").hover({ position: { x: 4, y: 8 } });
  await until("away from the mark, the clock follows the pointer again", async () => (await tip.innerText()).trim() === "0:00");
  if (!(await player.locator(".time").innerText()).startsWith("0:00")) throw new Error("previewing a mark moved playback");
  // The player sticks to the top while he reads on. Its preview still has to fit inside the scroll area.
  const view = page.viewportSize()!;
  await page.setViewportSize({ ...view, height: 320 });
  const scroll = page.locator(".reader-scroll");
  await scroll.evaluate((el) => el.scrollTop = el.scrollHeight);
  const pin = (await player.locator(".scrub-tick").last().boundingBox())!;
  await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2);
  await tip.filter({ hasText: "The gap only shows" }).waitFor();
  if ((await tip.boundingBox())!.y < (await scroll.boundingBox())!.y) throw new Error("the pinned player clips the passage preview");
  await player.locator(".scrub").hover({ position: { x: 4, y: 8 } });
  await until("the pinned clock leaves the mark", async () => (await tip.innerText()).trim() === "0:00");
  if ((await tip.boundingBox())!.y < (await scroll.boundingBox())!.y) throw new Error("the pinned player clips the clock too");
  await page.setViewportSize(view);
  await scroll.evaluate((el) => el.scrollTop = 0);
  await page.locator(".doc .ts").filter({ hasText: "00:30" }).click();
  await until("the stamp seeks the recording", async () => /^0:3\d/.test((await player.locator(".time").innerText()).trim()));
  await until("and plays it", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
  await page.mouse.click(5, 300);
  await page.keyboard.press("Space");
  await until("Space pauses it", async () => (await player.getByRole("button", { name: "Play", exact: true }).count()) === 1);
});

journey("H while a recording plays marks the sentence just said at once, then it grows to the whole point, back and forward, as it plays on", async (page) => {
  const { id } = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title.startsWith("Lecture 4"))!;
  const { body } = (await ore("show", id)) as { body: string };
  const start = body.indexOf("So space your"), exact = body.slice(start, body.indexOf("retrieve again.") + 15);
  const asked: string[] = [];
  let answer = () => {};
  const waits = new Promise<void>((ok) => (answer = ok));
  // The AI's answer, as `ore full-point` gives it (packages/core/test/full-point.test.ts tests how it is chosen).
  await page.route(/\/ore$/, async (route) => {
    const args = (route.request().postDataJSON() as { args?: string[] }).args ?? [];
    if (args[0] !== "full-point") return route.fallback();
    asked.push(args[1]!);
    await waits;
    await route.fulfill({ json: { id: args[1], rev: 2, exact, prefix: "", suffix: "", start, end: start + exact.length, heard: true, widened: { vendor: "claude", model: "mock", prompt_version: "full-point@1" } } });
  });
  await openSource(page, "Lecture 4");
  const player = page.locator(".player.audio");
  await until("its length is read from the file", async () => (await player.locator(".time").innerText()).includes("1:00"));
  await page.locator(".doc .ts").filter({ hasText: "00:30" }).click();
  await until("it plays", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
  await page.mouse.click(5, 300);
  await page.keyboard.press("l"); // 30 s on, then 15 back: the words of 0:41
  await page.keyboard.press("j");
  await until("its words are being said", async () => /^0:4[5-9]/.test((await player.locator(".time").innerText()).trim()));
  await page.keyboard.press("h");
  await page.locator(".toast", { hasText: "Highlighted “So space your practice tests" }).waitFor();
  const painted = () => page.evaluate(() => [...CSS.highlights].flatMap(([name, h]) => (/keep/.test(name) ? [...h].map((r) => (r as Range).toString().replace(/\s+/g, " ").trim()) : [])));
  await until("the sentence is marked at once", async () => (await painted()).some((t) => /^So space.*right away\.$/.test(t)));
  await until("the AI is asked about the saved highlight", async () => asked.length === 1);
  if (!(await player.getByRole("button", { name: "Pause" }).count())) throw new Error("H stopped the recording");
  answer();
  await until("the highlight holds the whole point", async () => (await painted()).some((t) => /^So space.*retrieve again\.$/.test(t))).catch(async (e) => { throw new Error(`${(e as Error).message}: ${JSON.stringify(await painted())}`); });
  if (asked.length !== 1) throw new Error(`asked ${asked.length} times`);
  await page.keyboard.press("Space");
  await ore("annotate", asked[0]!, "--status", "deleted"); // a later journey counts its highlights
});

journey("a recording whose file is slow says it is loading, and one that never comes says so with Try again (Codex sweep 5)", async (page) => {
  // The recording's file is held: no bytes and no error, as a stalled disk or address gives.
  const held: (() => Promise<void>)[] = [];
  await page.route(/\/file\?p=.*\.wav/, (route) => void held.push(() => route.continue()));
  await openSource(page, "Lecture 4");
  const player = page.locator(".player.audio");
  await player.getByText("Loading the recording…").waitFor();
  // F2151: when the wait moved the transcript a line, a drag across these words saved the ones below.
  const at = async () => (await pointAt(page, "testing yourself")).y;
  const loading = await at();
  await player.getByText("The recording hasn’t loaded. Its transcript is below.").waitFor({ timeout: 20_000 });
  const failed = await at();
  if (await player.getByText("Loading the recording…").count()) throw new Error("the loading line stayed beside the message");
  // Try again asks for it once more, and waits again.
  const asked = held.length;
  await player.getByRole("button", { name: "Try again" }).click();
  await player.getByText("Loading the recording…").waitFor();
  await until("the file is asked for again", async () => held.length > asked);
  // It comes: the player is ready and says nothing more.
  await page.unroute(/\/file\?p=.*\.wav/);
  for (const go of held.splice(0)) await go().catch(() => {});
  await until("the recording loads and its length shows", async () => (await player.locator(".time").innerText()).includes("1:00"));
  if (await player.locator(".video-error").count()) throw new Error("a message stayed once the recording loaded");
  const ready = await at();
  if (loading !== ready || failed !== ready) throw new Error(`the transcript moved from ${loading} to ${failed} to ${ready}`);
});

// Month rehearsal, 2026-12-26, course M4, M5, M6, M7 and M9: a course lesson, whose transcript scrolls in a box of its own.
journey("a lesson's transcript in its own box: it opens where he left it, its foot fades while there is more, marks move with it, a drag let go under it stops at its last line, and the page's own text has no time", async (page) => {
  const said = Array.from({ length: 40 }, (_, i) => `Sentence ${i + 1} of the talk is spoken slowly here, so that the transcript runs on for some lines.`);
  const stamp = (i: number, dot = "") => `${String(Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 10).padStart(2, "0")}${dot}`;
  const file = await textFile("lesson.md", `# A lesson with a talk\n\n${said.map((t, i) => `[${stamp(i)}] ${t}`).join("\n\n")}\n\n<!-- end of video transcript -->\n\n${Array.from({ length: 20 }, (_, i) => `Written part ${i + 1} is the page's own text, which nobody says in the talk. `.repeat(5)).join("\n\n")}\n`);
  const made = (await ore("add", file, "--no-enrich")) as { id: string };
  await ore("highlight", made.id, "--exact", "Sentence 3 of the talk is spoken", "--intent", "card");
  const doc = itemFile(LIB, "a-lesson-with-a-talk", "doc.md");
  writeFileSync(doc, readFileSync(doc, "utf8").replace(/^id: .*$/m, (l) => `${l}\nvideo: https://www.youtube.com/watch?v=4szRHy_CT7s`));
  writeFileSync(join(doc, "../transcript.vtt"), `WEBVTT\n\n${said.map((t, i) => `00:${stamp(i, ".000")} --> 00:${stamp(i, ".900")}\n${t}`).join("\n\n")}\n`);
  const box = page.locator(".vc-transcript");
  /** The sentence at the top of the box, and how far the page is scrolled. */
  const at = () => page.evaluate(() => {
    const box = document.querySelector(".vc-transcript")!, top = box.getBoundingClientRect().top;
    const line = [...box.querySelectorAll("p")].find((p) => p.getBoundingClientRect().bottom > top + 12);
    return `${line?.textContent?.match(/Sentence \d+/)?.[0]}, page at ${Math.round(document.querySelector(".reader-scroll")!.scrollTop / 100)}`;
  });
  const frame = Bun.serve({ port: 0, fetch: () => new Response() });
  try {
    await page.reload();
    await openSource(page, "A lesson with a talk");
    await box.waitFor();
    // Past its middle too, up to its last line (month rehearsal, course M29).
    for (const [part, fades] of [[0.7, true], [1, false], [0, true]] as const) {
      await box.evaluate((el, part) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * part; }, part);
      await until(`${part * 100}% down the transcript, its foot ${fades ? "fades" : "is whole"}`, async () => (await fadedEdges(page, box)).includes("bottom") === fades);
      // The talk read in its box is read: "min left" on Home stood still until the page itself moved (month rehearsal, course M33).
      const read = () => page.evaluate((id) => Number(localStorage.getItem(`ore.pos.${id}`)), made.id);
      if (part === 1) await until("the talk read to its end counts as read", async () => (await read()) > 0.3).catch(async () => { throw new Error(`the talk is read to its end, and he is ${await read()} of the way`); });
    }
    // The Key point on the third sentence: its mark goes as the box scrolls it away.
    const text = page.locator(".reader-scroll");
    await text.evaluate((el) => { el.scrollTop = 200; });
    const mid = (await box.boundingBox())!;
    await page.mouse.move(mid.x + 300, mid.y + 60);
    await page.mouse.wheel(0, 60);
    const off = () => page.evaluate(() => {
      const m = document.querySelector(".mark-icon.card")?.getBoundingClientRect();
      const p = [...document.querySelectorAll(".vc-transcript p")].find((x) => x.textContent?.includes("Sentence 3 of"))!.getBoundingClientRect();
      return m ? Math.round(m.top + m.height / 2 - p.top) : null;
    });
    await until("the mark moved with its sentence", async () => { const d = await off(); return d !== null && d > 0 && d < 30; });
    // Its open popup and the edges to drag go with it too, and the edges not past the box: they stood where it had been,
    // over other words (month rehearsal, course M34).
    await page.locator(".mark-icon.card").first().click();
    await page.locator(".grab-edge").first().waitFor();
    const from = () => page.evaluate(() => {
      const top = (el: Element) => el.getBoundingClientRect().top;
      const line = top([...document.querySelectorAll(".vc-transcript p")].find((x) => x.textContent?.includes("Sentence 3 of"))!);
      return [".popup", ".grab-edge.start", ".grab-edge.end"].map((q) => Math.round(top(document.querySelector(q)!) - line)).join(" ");
    });
    const stood = await from();
    await page.waitForTimeout(500); // the page has come to rest on it
    const edge = (await box.boundingBox())!;
    const was = await box.evaluate((el) => el.scrollTop);
    await page.mouse.move(edge.x + 40, edge.y + 60); // in the margin, clear of the popup
    await page.mouse.wheel(0, 30);
    await until("the box scrolled under the open popup", async () => (await box.evaluate((el) => el.scrollTop)) > was);
    await page.waitForTimeout(200);
    if ((await from()) !== stood) throw new Error(`the popup and the edges stood ${stood} px from their sentence, and ${await from()} px once the transcript scrolled`);
    await page.mouse.wheel(0, 300);
    await until("the edges are gone with their sentence", async () => !(await page.locator(".grab-edge").first().isVisible()));
    await page.keyboard.press("Escape");
    await page.mouse.wheel(0, -300);
    // He reads on in the box, and comes back to the same sentence, the page where it was.
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
    await until("the mark went with its sentence", async () => (await off()) === null);
    await page.waitForTimeout(500);
    if (await page.locator(".back-current").count()) throw new Error("Back to current shows over a talk never played");
    const left = await at();
    // A highlight he looks up from Collected is not where he was in the talk.
    await page.getByRole("tab", { name: /Collected/ }).click();
    await page.locator(".cp-line").filter({ hasText: "Sentence 3 of" }).click();
    await until("the box went to the highlight", async () => /Sentence [1-3],/.test(await at()));
    await page.waitForTimeout(500);
    await page.evaluate((port) => { (window as unknown as { __ORE_PLAYER_PORT: number }).__ORE_PLAYER_PORT = port; }, frame.port!); // to play from, below
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, "A lesson with a talk");
    await box.waitFor();
    await until("it opens where he left it", async () => (await at()) === left).catch(async () => { throw new Error(`left at ${left}, opened at ${await at()}`); });
    // Play: the box follows the speaker again, from wherever he had scrolled it to.
    const player = (event: string, info: unknown) => page.evaluate((data) => window.dispatchEvent(new MessageEvent("message", { data, source: document.querySelector<HTMLIFrameElement>(".reader-scroll iframe")!.contentWindow })), JSON.stringify({ event, info }));
    await page.locator(".reader-scroll iframe").waitFor();
    await player("infoDelivery", { currentTime: 300, playerState: 1 });
    await until("Play follows the speaker", async () => /Sentence (2[7-9]|3[01]),/.test(await at())).catch(async () => { throw new Error(`playing Sentence 31, the box shows ${await at()}`); });
    await player("infoDelivery", { currentTime: 301, playerState: 2 });
    // Come to rest there first: the box still gliding to the line takes back the scroll below (F2963).
    let seen = -1;
    await until("the box rests on the spoken line", async () => { const was = seen; await page.waitForTimeout(100); seen = await box.evaluate((el) => el.scrollTop); return seen === was; });
    // The box moved on by the speaker, not by him: the page still opens where he left it.
    await box.evaluate((el) => { el.scrollTop += 900; });
    // He scrolls past the words said: the way back up to them stands whole, on one line at the box's foot, on the iPhone's
    // width too (month rehearsal, course M35).
    const spot = (await box.boundingBox())!;
    await page.mouse.move(spot.x + 300, spot.y + 60);
    await page.mouse.wheel(0, -100);
    await page.locator(".vc-foot .back-current.up").waitFor();
    const pill = await page.locator(".vc-foot").evaluate((foot) => {
      foot.style.width = "330px";
      const at = foot.firstElementChild!.getBoundingClientRect(), [f, words] = [foot.getBoundingClientRect(), document.createRange()];
      words.selectNodeContents(foot.firstElementChild!.lastChild!);
      return { lines: words.getClientRects().length, off: Math.round(at.left + at.width / 2 - f.left - f.width / 2), under: Math.round(at.bottom - f.bottom) };
    });
    if (pill.lines !== 1 || pill.off || pill.under > 0) throw new Error(`Back to current stands wrong: ${JSON.stringify(pill)}`);
    await text.evaluate((el) => { el.scrollTop = 240; });
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /^All sources/ }).click();
    await openSource(page, "A lesson with a talk");
    await box.waitFor();
    const down = () => text.evaluate((el) => Math.round(el.scrollTop));
    await until("the page opens where he left it too", async () => Math.abs((await down()) - 240) < 5).catch(async () => { throw new Error(`the page was left at 240 and opened at ${await down()}`); });
    // Read on in the talk on his iPhone: it opens there here too, and the iPhone was told where he left it here (month 5, astronomer M7).
    const { places } = (await ore("ls", "--all")) as unknown as { places: { id: string; pos: number; talk?: string }[] };
    const mine = places.find((p) => p.id === made.id);
    if (!mine?.talk) throw new Error(`the other device isn't told where the talk was left: ${JSON.stringify(mine)}`);
    writeFileSync(join(LIB, "reading/places.phone.jsonl"), JSON.stringify({ ...mine, at: new Date(Date.now() + 1000).toISOString(), talk: "99:0 Sentence20ofthetalkisspoken" }) + "\n");
    await page.reload();
    await openSource(page, "A lesson with a talk");
    await box.waitFor();
    await until("the talk opens where he left it on his iPhone", async () => /Sentence 20,/.test(await at())).catch(async () => { throw new Error(`left at Sentence 20 on the iPhone, opened at ${await at()}`); });
    // And while it stands open here: he read on in the talk alone, so the page itself goes to its top (Codex's review).
    await page.waitForTimeout(500); // come to rest there first: a page still settling takes no place
    const { place: _, ...top } = mine as typeof mine & { place?: string };
    writeFileSync(join(LIB, "reading/places.phone.jsonl"), JSON.stringify({ ...top, pos: 0.4, at: new Date(Date.now() + 2000).toISOString(), talk: "99:0 Sentence12ofthetalkisspoken" }) + "\n");
    await page.evaluate(async () => {
      const real = Date.now;
      dispatchEvent(new Event("blur"));
      await new Promise((go) => setTimeout(go, 50));
      Date.now = () => real() + 60_000; // back after a minute away: the list is read again
      dispatchEvent(new Event("focus"));
      Date.now = real;
    });
    await until("the open talk goes where he read on to", async () => (await at()) === "Sentence 12, page at 0").catch(async () => { throw new Error(`he read on to Sentence 12 on the iPhone, and the open page is at ${await at()}`); });
    await box.evaluate((el) => { el.scrollTop = 0; });
    // A drag from a line in the box, let go in the gap under it.
    await text.evaluate((el) => { el.scrollTop = 200; });
    await page.waitForTimeout(300);
    const b = (await box.boundingBox())!;
    await page.mouse.move(b.x + 200, b.y + b.height - 60);
    await page.mouse.down();
    await page.mouse.move(b.x + 260, b.y + b.height - 20, { steps: 4 });
    await page.mouse.move(b.x + 260, b.y + b.height + 14, { steps: 4 });
    await page.mouse.up();
    const longest = async () => Math.max(...((await ore("show", made.id)) as { annotations: { exact: string }[] }).annotations.map((a) => a.exact.length));
    await until("the drag made a highlight", async () => ((await ore("show", made.id)) as { annotations: unknown[] }).annotations.length === 2);
    if ((await longest()) > 500) throw new Error(`a drag let go just under the box highlighted ${await longest()} characters`);
    await page.keyboard.press("Escape");
    // The page's own text has no time of the talk.
    await select(page, "Written part 2 is the page's own");
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: /Collected/ }).click();
    const row = page.locator(".cp-line").filter({ hasText: "Written part 2" });
    await row.waitFor();
    if (await row.locator(".cp-time").count()) throw new Error(`a highlight in the page's own text says it is spoken at ${await row.locator(".cp-time").innerText()}`);
    await page.locator(".cp-line").filter({ hasText: "Sentence 3 of" }).locator(".cp-time").waitFor();
  } finally {
    frame.stop();
    await ore("archive", made.id).catch(() => {});
  }
});

journey("a recording: a finger's scroll away from the spoken line stops following it, as the wheel does, and Back to current shows (D49)", async (page) => {
  await page.setViewportSize({ width: 1000, height: 320 });
  await openSource(page, "Lecture 4");
  const size = await page.evaluate(() => localStorage.getItem("ore.size"));
  for (let i = 0; i < 5; i++) await page.keyboard.press("Meta+Equal"); // the short transcript runs past the window
  try {
  const player = page.locator(".player.audio");
  await player.waitFor();
  await page.locator(".doc .ts").filter({ hasText: "00:30" }).click();
  await until("it plays from the stamp", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
  const box = page.locator(".reader-scroll");
  await until("it follows the spoken line", async () => (await box.evaluate((el) => el.scrollTop)) > 40);
  // A finger drags the text back to the top, as on the iPhone: touch events, then the scroll they make.
  await box.evaluate((el) => {
    const t = (y: number) => new Touch({ identifier: 1, target: el, clientX: 300, clientY: y });
    el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [t(200)] }));
    el.scrollTop = 0; // the page moves under the finger, then the move is reported
    el.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, touches: [t(400)] }));
    el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [] }));
  });
  await page.waitForTimeout(800);
  const top = await box.evaluate((el) => el.scrollTop);
  if (top > 5) throw new Error(`the playing recording pulled the text back to its line (scrollTop ${top})`);
  await page.locator(".back-current").waitFor();
  await page.keyboard.press("Space");
  // The player's own buttons and its bar bring the text along again, as J and L do.
  const seeks = [["Back 15 seconds", () => player.getByRole("button", { name: "Back 15 seconds" }).click()], ["the bar", () => player.locator(".scrub [role=slider]").press("End")]] as const;
  for (const [what, seek] of seeks) {
    await box.hover();
    await page.mouse.wheel(0, -2000);
    await until("he is back at the top", async () => (await box.evaluate((el) => el.scrollTop)) === 0);
    await seek();
    await until(`${what} brings the spoken line into view`, async () => (await box.evaluate((el) => el.scrollTop)) > 40);
  }
  } finally {
    // The text size is kept for every later journey: put it back as it was.
    await page.evaluate((size) => (size === null ? localStorage.removeItem("ore.size") : localStorage.setItem("ore.size", size)), size);
  }
}, "chromium"); // Chromium: a desktop WebKit page can't make a Touch to send

journey("a playing source takes YouTube's K J L beside Space and the arrows: K plays and pauses, J back 15 s, L on 30 s, never from a field (D195)", async (page) => {
  await openSource(page, "Lecture 4");
  const player = page.locator(".player.audio");
  await player.waitFor();
  await until("its length is read from the file", async () => (await player.locator(".time").innerText()).includes("1:00"));
  const at = async () => (await player.locator(".time").innerText()).trim().split(/\s/)[0]!;
  const secs = async () => { const [m, s] = (await at()).split(":").map(Number); return m! * 60 + s!; };
  const paused = async () => (await player.getByRole("button", { name: "Play", exact: true }).count()) === 1;
  await page.locator(".doc .ts").filter({ hasText: "00:30" }).click();
  await until("the stamp plays it", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
  await page.mouse.click(5, 300);
  await page.keyboard.press("k");
  await until("K pauses it", paused);
  const t0 = await secs();
  await page.keyboard.press("j");
  await until("J goes back 15 seconds", async () => (await secs()) === Math.max(0, t0 - 15));
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await until("and stops at the start", async () => (await secs()) === 0);
  await page.keyboard.press("l");
  await until("L goes on 30 seconds", async () => (await secs()) === 30);
  await page.keyboard.press("l");
  await page.keyboard.press("l");
  await until("and stops at the end", async () => (await secs()) === 60);
  await page.keyboard.press("j");
  await until("J again", async () => (await secs()) === 45);
  if (!(await paused())) throw new Error("J or L started it playing");
  // Typed into find, they are letters.
  await page.keyboard.press("Meta+f");
  const find = page.locator(".find-bar input");
  await find.waitFor();
  await page.keyboard.type("kjl");
  await page.waitForTimeout(300);
  if ((await secs()) !== 45 || !(await paused())) throw new Error(`K J L typed into find drove the player (${await at()})`);
  if ((await find.inputValue()) !== "kjl") throw new Error(`find holds "${await find.inputValue()}"`);
  await page.keyboard.press("Escape");
  // Typed into the source note and the tutor's field, too.
  const still = async (where: string) => {
    await page.waitForTimeout(300);
    if ((await secs()) !== 45 || !(await paused())) throw new Error(`K J L typed into ${where} drove the player (${await at()})`);
  };
  await page.getByRole("tab", { name: "Source note" }).click();
  const note = page.locator(".note-editor [contenteditable=true]").first();
  await note.click();
  await page.keyboard.type("kjl");
  await still("the source note");
  await until("the note holds the letters", async () => (await note.innerText()).includes("kjl"));
  await page.keyboard.press("Meta+j");
  const ask = page.getByRole("textbox", { name: "Message the tutor" });
  await ask.waitFor();
  await ask.click();
  await page.keyboard.type("kjl");
  await still("the tutor");
  if ((await ask.inputValue()) !== "kjl") throw new Error(`the tutor's field holds "${await ask.inputValue()}"`);
  await ask.fill("");
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 300);
  await page.keyboard.press("k");
  await until("K plays it again", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
  await page.keyboard.press("k");
  await until("and pauses", paused);
});

journey("original: a PowerPoint deck's Original tab shows the slide itself, follows the slide being read, and ‹ › turn to another (D307)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "deck.pptx"), "--no-enrich")) as { id: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
    await page.reload();
    await openSource(page, "How memory works");
    const show = page.getByRole("button", { name: "Show side panel" });
    if (await show.count()) await show.click();
    await page.getByRole("tab", { name: "Original" }).click();
    const slide = page.locator(".original-slide");
    const pager = page.locator(".original-pager span");
    const total = async () => Number((await pager.innerText()).split("/")[1]);
    const shown = (n: number) => until(`slide ${n} of the original is shown`, async () => (await slide.getAttribute("data-slide")) === String(n) && (await pager.innerText()).startsWith(`${n} /`), 15000);
    await shown(1);
    // The slide is drawn: its title's words are on it, laid out as PowerPoint does.
    await until("the slide shows its own text", async () => (await slide.innerText()).includes("Encoding"));
    const box = (await slide.boundingBox())!;
    const panel = (await page.locator(".mynotes").boundingBox())!;
    if (box.width > panel.width) throw new Error(`the slide is ${box.width}px in a ${panel.width}px panel`);
    // Reading on to Retrieval, the last slide, brings it up beside it: the page's end is as far as he can scroll.
    await page.locator(".doc h2", { hasText: "Retrieval" }).evaluate((h) => h.scrollIntoView({ block: "start" }));
    await shown(3);
    await until("its words are on the slide", async () => (await slide.innerText()).includes("Every recall changes the memory"));
    if ((await total()) !== 3) throw new Error(`the pager counts ${await total()} slides, not 3`);
    if (!(await page.getByRole("button", { name: "Next slide" }).isDisabled())) throw new Error("Next slide is offered past the last slide");
    await page.getByRole("button", { name: "Previous slide" }).click();
    await shown(2);
    await page.locator(".doc h2").first().evaluate((h) => h.scrollIntoView({ block: "center" }));
    await shown(1);
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.evaluate(([tab, open]) => {
      tab ? localStorage.setItem("ore.sidetab", tab) : localStorage.removeItem("ore.sidetab");
      open ? localStorage.setItem("ore.mynotes", open) : localStorage.removeItem("ore.mynotes");
    }, before);
  }
});

journey("original: a click on a passage of the text lights where it sits on the PDF's page, and words the page lacks light nothing (D315)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "textbook.pdf"), "--no-enrich")) as { id: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
    await page.reload();
    await openSource(page, "Chapter 1: Learning");
    const show = page.getByRole("button", { name: "Show side panel" });
    if (await show.count()) await show.click();
    await page.getByRole("tab", { name: "Original" }).click();
    const sheet = page.locator(".original canvas");
    const lit = page.locator(".original-lit");
    await until("page 1 of the original is drawn", async () => (await sheet.getAttribute("data-page")) === "1", 15000);
    if (await lit.count()) throw new Error("something is lit before he clicked");
    // A paragraph on page 3, clicked while page 1 shows: the tab turns to its page and marks it there.
    const para = page.locator(".doc p", { hasText: "Practice spread over days" }).first();
    await para.scrollIntoViewIfNeeded();
    await para.click({ position: { x: 20, y: 8 } });
    await until("the passage is lit on page 3", async () => (await sheet.getAttribute("data-page")) === "3" && (await lit.count()) > 0, 15000);
    // The marks sit on the page, over ink: inside the sheet, each a line high, not a box over the whole page.
    const [paper, bars] = [await sheet.boundingBox(), await lit.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }))];
    for (const b of bars) {
      if (b.x < paper!.x - 1 || b.y < paper!.y - 1 || b.x + b.width > paper!.x + paper!.width + 1 || b.y + b.height > paper!.y + paper!.height + 1) throw new Error("a mark falls off the page");
      if (b.height > paper!.height / 12 || b.width < 4) throw new Error(`a mark ${Math.round(b.width)}×${Math.round(b.height)} is no line of words`);
    }
    // A click is no highlight: nothing was saved, and no popup opened.
    if (await page.locator(".popup").count()) {
      // Say what opened and what was selected: a highlight an earlier journey left on these words reads as this.
      const seen = await page.evaluate(() => ({ popup: [...document.querySelectorAll(".popup")].map((e) => `${e.className}: ${(e.textContent ?? "").slice(0, 80)}`), selected: String(getSelection()).slice(0, 120), marks: [...(CSS.highlights?.keys() ?? [])].join(" ") }));
      throw new Error(`the click opened the highlight popup: ${JSON.stringify(seen)}`);
    }
    // He turns the page by hand: the mark belongs to page 3 and does not follow.
    await page.getByRole("button", { name: "Next page" }).click();
    await until("page 4 shows no mark", async () => (await sheet.getAttribute("data-page")) === "4" && (await lit.count()) === 0, 15000);
    // Words the page's own text does not hold (the page can't tell where he is): nothing is lit, never a wrong place.
    await page.evaluate(() => {
      const p = document.querySelector(".doc p")!;
      p.textContent = "Zebra quartz vexes the jumping wizard nobody printed here.";
    });
    await page.locator(".doc p").first().click({ position: { x: 20, y: 8 } });
    await until("page 1 shows, with no mark", async () => (await sheet.getAttribute("data-page")) === "1", 15000);
    await page.waitForTimeout(400);
    if (await lit.count()) throw new Error("words the page lacks lit something");
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.evaluate(([tab, open]) => {
      tab ? localStorage.setItem("ore.sidetab", tab) : localStorage.removeItem("ore.sidetab");
      open ? localStorage.setItem("ore.mynotes", open) : localStorage.removeItem("ore.mynotes");
    }, before);
    await page.reload();
  }
});

journey("original: a Korean PDF's page is drawn with its words, not blank (F379)", async (page) => {
  const made = (await ore("add", join(FIXTURES, "korean.pdf"), "--no-enrich")) as { id: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
    await page.reload();
    await openSource(page, "기억을 오래 남기는 방법");
    const show = page.getByRole("button", { name: "Show side panel" });
    if (await show.count()) await show.click();
    await page.getByRole("tab", { name: "Original" }).click();
    const sheet = page.locator(".original canvas");
    // A page of text has pixels that aren't white (small type draws grey); one whose font found no CMap is white all over.
    await until("the page has ink", () => sheet.evaluate((c: HTMLCanvasElement) => {
      if (!c.width) return false;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let inked = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 0 && d[i]! + d[i + 1]! + d[i + 2]! < 600) inked++;
      return inked > 300;
    }), 15000);
  } finally {
    await page.evaluate(([tab, notes]) => {
      for (const [k, v] of [["ore.sidetab", tab], ["ore.mynotes", notes]] as const) v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    }, before);
    await ore("archive", made.id).catch(() => {});
    await page.reload();
  }
});

journey("original: a page with a 600 dpi picture is drawn, and one that took the window down leaves the source open the next time", async (page) => {
  // Month rehearsal, clinician M5: the window died on the page, and again each time he opened the source.
  const made = (await ore("add", join(FIXTURES, "big-picture.pdf"), "--no-enrich")) as { id: string; title: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  // Even on a fast machine, let the background layout reader finish only after Next.
  // It finds nothing in this PDF, so the text and the page he chose should stay put.
  let turned = false;
  const path = /\/ore$/;
  await page.route(path, async (route) => {
    const [command, id] = route.request().postDataJSON().args as string[];
    if (turned || id !== made.id) return route.fallback();
    if (command === "tables") return route.fulfill({ json: { tables: "reading" } });
    if (command !== "show") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), tables: "reading" } });
  });
  try {
    await page.reload();
    await openSource(page, made.title);
    const show = page.getByRole("button", { name: "Show side panel" });
    if (await show.count()) await show.click();
    await page.getByRole("tab", { name: "Original" }).click();
    await page.locator('.original canvas[data-page="1"]').waitFor();
    await until("the text's picture is in", () => page.locator(".doc img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0));
    await loaded(page, 20_000);
    const next = page.getByRole("button", { name: "Next page" });
    const reading = page.locator(".pdf-tables");
    await reading.waitFor();
    await next.click();
    const picture = page.locator('.original canvas[data-page="2"]');
    await picture.waitFor({ timeout: 30_000 });
    turned = true;
    await reading.waitFor({ state: "detached", timeout: 20_000 });
    await loaded(page, 20_000);
    if (!(await picture.isVisible())) throw new Error("an unchanged table scan took back Next page");
    // Reading on to the picture and turning back by hand leaves the text on 2 and the PDF on 1.
    const pane = page.locator(".reader-scroll");
    await pane.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await loaded(page, 20_000);
    await page.getByRole("button", { name: "Previous page" }).click();
    await page.locator('.original canvas[data-page="1"]').waitFor();
    // Scroll and turn in the same frame. The text's queued follow must not undo the later click.
    await next.evaluate((button) => {
      document.querySelector(".reader-scroll")!.scrollTop = 0;
      (button as HTMLButtonElement).click();
    });
    await loaded(page, 20_000);
    const pager = await page.locator(".original-pager span").innerText();
    if (pager !== "2 / 2") throw new Error(`the earlier scroll undid Next page: ${pager}`);
    await picture.waitFor({ timeout: 30_000 });
    // The window dies while page 1 is drawn: nothing cleared what was being drawn.
    await page.evaluate((f) => localStorage.setItem("ore.original-drawing", `${f}#1`), ((await ore("show", made.id)) as { source_file: string }).source_file);
    await page.reload();
    await openSource(page, made.title);
    await page.getByText("This page can’t be shown here").waitFor();
    // A file of one page has no other to turn to: it is tried again where it stands.
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator('.original canvas[data-page="1"]').waitFor();
  } finally {
    await page.unroute(path);
    await page.evaluate(([tab, notes]) => {
      for (const [k, v] of [["ore.sidetab", tab], ["ore.mynotes", notes]] as const) v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    }, before);
    await settled(page);
    await ore("archive", made.id);
    await settled(page);
  }
}, "webkit");

journey("original: a JPEG 2000 scan's page shows ink, in WebKit, which runs pdf.js's JavaScript decoder", async (page) => {
  const made = (await ore("add", join(FIXTURES, "laplace-scan-pages19-20.pdf"), "--no-enrich")) as { id: string; title: string };
  const before = await page.evaluate(() => [localStorage.getItem("ore.sidetab"), localStorage.getItem("ore.mynotes")]);
  try {
    await page.reload();
    await openSource(page, made.title);
    const show = page.getByRole("button", { name: "Show side panel" });
    if (await show.count()) await show.click();
    await page.getByRole("tab", { name: "Original" }).click();
    // One page: pdf.js's JavaScript decoder took over 30 s for the second on CI's WebKit (about 2 s on the Mac);
    // the core test decodes both pages' images.
    for (const n of [1]) {
      const sheet = page.locator(`.original canvas[data-page="${n}"]`);
      // A page that failed says so in place of the canvas instead.
      const failed = page.getByText("This page can’t be shown here");
      await sheet.or(failed).first().waitFor({ timeout: 30_000 });
      if (await failed.isVisible()) throw new Error(`page ${n} failed to draw`);
      const ink = await sheet.evaluate((c: HTMLCanvasElement) => {
        const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let inked = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3]! > 0 && pixels[i]! + pixels[i + 1]! + pixels[i + 2]! < 600) inked++;
        }
        return inked;
      });
      if (ink < 300) throw new Error(`page ${n} has ${ink} dark pixels`);
    }
  } finally {
    await page.evaluate(([tab, notes]) => {
      for (const [k, v] of [["ore.sidetab", tab], ["ore.mynotes", notes]] as const) v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    }, before);
    // No reload after: each journey opens its own page, and a reload cut the reads the archive set off, which WebKit
    // reports as a page error (CI on #587 and #604).
    await settled(page);
    await ore("archive", made.id);
    await settled(page);
  }
}, "webkit");

// The source stays between the sidebar and a note he left at its widest.
async function wideNote(page: Page) {
  await page.setViewportSize({ width: 1102, height: 800 }); // just wide enough to leave the sidebar open
  await page.evaluate(() => localStorage.setItem("ore.notewidth", "740"));
}

// docs/design/audiobook-sync.md
journey("a book with its audiobook plays with each word lit as it is read, and stays a book: its outline, no transcript gutter; Remove audiobook and ⌘Z; one in two files plays as one; Add audiobook is on a text source only", async (page) => {
  const items = (await ore("ls")) as { id: string; title: string }[];
  const book = items.find((i) => i.title === TESTING)!;
  const lecture = items.find((i) => i.title.startsWith("Lecture 4"))!;
  const shown = (await ore("show", book.id)) as { dir: string; body: string };
  // What a narrator reads: the first long paragraph, heard three words a second after a spoken intro.
  const para = shown.body.split(/\n\n+/).find((b) => /^[A-Z]/.test(b) && b.length > 200)!.replace(/[*_`[\]]/g, "");
  const words = para.split(/\s+/).slice(0, 60);
  const cue = (t: number, text: string) => `00:00:${String(t).padStart(2, "0")}.000 --> 00:00:${String(t + 2).padStart(2, "0")}.000\n${text}\n\n`;
  let vtt = "WEBVTT\n\n" + cue(0, "This is a recording for Ore.");
  for (let i = 0; i < words.length; i += 6) vtt += cue(2 + (i / 6) * 2, words.slice(i, i + 6).join(" "));
  copyFileSync(join(((await ore("show", lecture.id)) as { dir: string }).dir, "source.wav"), join(shown.dir, "audiobook.wav"));
  writeFileSync(join(shown.dir, "audiobook.vtt"), vtt);
  try {
    await openSource(page, AGENTS);
    await openSource(page, TESTING);
    const player = page.locator(".player.audio");
    await player.waitFor();
    if (await page.locator(".page.video").count()) throw new Error("a book with its audiobook is laid out as a transcript");
    // The outline (or, without headings, the position bar) a transcript never has.
    await page.locator(".outline-lines, .position").first().waitFor({ state: "attached" });
    await until("the audiobook is ready to play", async () => !(await player.locator(".ctl.play").isDisabled()));
    await player.locator(".ctl.play").click();
    await until("it plays", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
    const spoken = () => page.evaluate(() => [...((CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("hl-spoken") ?? [])].map(String).join(" "));
    await until("the words read so far are lit", async () => (await spoken()).includes(words.slice(0, 3).join(" ")), 15_000);
    await player.getByRole("button", { name: "Pause" }).click();
    await page.locator(".doc-head h1").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Replace audiobook…" }).waitFor();
    if (await page.getByRole("menuitem", { name: "Listen" }).count()) throw new Error("Listen is offered on a book that has its audiobook");
    // Remove takes the player away, and ⌘Z brings the audiobook back.
    await page.getByRole("menuitem", { name: "Remove audiobook" }).click();
    await player.waitFor({ state: "detached" });
    await page.locator(".toast").filter({ hasText: "Removed the audiobook" }).waitFor();
    await page.keyboard.press("Meta+z");
    await player.waitFor();
    await until("the audiobook put back is ready to play", async () => !(await player.locator(".ctl.play").isDisabled()));
  } finally {
    await ore("audiobook", book.id, "--remove");
  }
  // The same book read in two files (a folder of mp3 parts): one player, one length, and the place he left in the
  // second part opens that part and lights its words.
  const wav = join(((await ore("show", lecture.id)) as { dir: string }).dir, "source.wav");
  const half = (from: number, intro: string) => {
    let v = "WEBVTT\n\n" + (intro && cue(0, intro));
    for (let i = from; i < from + 30; i += 6) v += cue((intro ? 2 : 0) + ((i - from) / 6) * 2, words.slice(i, i + 6).join(" "));
    return v;
  };
  for (const [n, v] of [["01", half(0, "This is a recording for Ore.")], ["02", half(30, "")]] as const) {
    copyFileSync(wav, join(shown.dir, `audiobook-${n}.wav`));
    writeFileSync(join(shown.dir, `audiobook-${n}.vtt`), v);
  }
  try {
    await openSource(page, AGENTS);
    await wideNote(page);
    await page.evaluate((id) => localStorage.setItem(`ore.video.${id}`, "15"), book.id);
    await openSource(page, TESTING);
    const player = page.locator(".player.audio");
    await until("the book in parts is ready to play", async () => (await player.count()) === 1 && !(await player.locator(".ctl.play").isDisabled()));
    // Each part ends a breath after its last word: the two make one line of 0:22.
    await until("the player shows the whole book's length", async () => ((await player.locator(".time .total").textContent()) ?? "").includes("0:22"));
    await player.locator(".ctl.play").click();
    const spoken = () => page.evaluate(() => [...((CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("hl-spoken") ?? [])].map(String).join(" "));
    await until("the second part's words are lit", async () => (await spoken()).includes(words.slice(30, 33).join(" ")), 15_000);
    // And it is the second file that plays, from his place in it: the clock moves on from 0:15.
    await until("the second part plays on", async () => /^0:(1[7-9]|2)/.test(((await player.locator(".time").textContent()) ?? "").trim()), 15_000);
    await player.getByRole("button", { name: "Pause" }).click().catch(() => {});
    // F2155: the clock is already known when he goes back to a part that can't be read.
    const height = async () => (await player.boundingBox())!.height;
    const ready = await height();
    const part = /\/file\?p=.*audiobook-01\.wav/;
    await page.route(part, (route) => route.abort());
    await player.getByRole("button", { name: "Back 15 seconds" }).click();
    const retry = player.getByRole("button", { name: "Try again" });
    await retry.waitFor();
    const failed = await height();
    const retryBox = (await retry.boundingBox())!;
    if (!(await player.locator(".scrub").isVisible())) throw new Error("he can't seek back to a working part");
    // F2158: a second failure must not take away his way back to a working part.
    // It fails only once the first message has gone: the old Try again was read as the new one (F2419).
    let fail!: () => void;
    const gone = new Promise<void>((r) => (fail = r));
    await page.unroute(part);
    await page.route(part, (route) => gone.then(() => route.abort()));
    await retry.click();
    await retry.waitFor({ state: "detached" });
    fail();
    await retry.waitFor();
    if (!(await player.locator(".scrub:not([data-disabled])").isVisible())) throw new Error("a failed retry took away the book's timeline");
    await page.unroute(part);
    await retry.click();
    await retry.waitFor({ state: "detached" });
    await until("the book’s sound is back", async () => !(await player.locator(".ctl.play").isDisabled()));
    // F2156: a book has a smaller margin than a transcript.
    const left = (await page.locator(".reader-scroll").boundingBox())!.x;
    const clock = (await player.locator(".time").boundingBox())!;
    if (clock.x < left || retryBox.x < left) throw new Error("the book’s margin cut off the clock or Try again");
    if (ready !== failed || ready !== await height()) throw new Error("the book moved when its audio failed or came back");
    await page.getByRole("button", { name: "Hide side panel" }).click();
    await until("the wider player shows both parts’ length", async () => (await player.locator(".time").innerText()).includes("0:22"));
  } finally {
    await ore("audiobook", book.id, "--remove");
  }
  // A recording has its own sound: nothing to add.
  await openSource(page, "Lecture 4");
  await page.locator(".player.audio").waitFor();
  await page.locator(".doc-head h1").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Copy path" }).waitFor();
  if (await page.getByRole("menuitem", { name: /audiobook/ }).count()) throw new Error("Add audiobook is offered on a recording");
  await page.keyboard.press("Escape");
  // A file that can't be read is refused in words, and the book is as it was.
  await openSource(page, AGENTS);
  await page.evaluate(() => void ((window as unknown as { __ORE_PICK: string }).__ORE_PICK = "/nowhere/book.m4b"));
  // While the Mac listens (minutes for a long book), the wait shows at the foot of the window, wherever he is in the
  // book, with Cancel: a line under the title was off screen from the middle of a book, and the add looked like it did
  // nothing (Tyler 2026-12-05, F1238).
  await hold(page, "audiobook");
  await page.locator(".doc-head h1").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add audiobook…" }).click();
  const waiting = page.locator(".toast").filter({ hasText: "Listening to the audiobook" });
  await waiting.waitFor();
  await page.locator(".doc-head h1").hover();
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(300);
  const box = await waiting.boundingBox();
  const view = page.viewportSize();
  if (!box || !view || box.y < 0 || box.y + box.height > view.height) throw new Error("the audiobook's wait is not in view from further down the book");
  if (!(await waiting.getByRole("button", { name: "Cancel" }).count())) throw new Error("the audiobook’s wait has no Cancel");
  await release(page, "audiobook");
  await page.locator(".toast").filter({ hasText: "No file at /nowhere/book.m4b" }).waitFor();
  if (await waiting.count()) throw new Error("the audiobook's wait stayed up after it was refused");
  await page.evaluate(() => void delete (window as unknown as { __ORE_PICK?: string }).__ORE_PICK);
  if (await page.locator(".player.audio").count()) throw new Error("a refused audiobook left a player on the page");
});

journey("an audiobook in two files that played to its end starts again from its first part on Play, and shows its whole length as done (real-use round 10)", async (page) => {
  const items = (await ore("ls")) as { id: string; title: string }[];
  const book = items.find((i) => i.title === TESTING)!;
  const lecture = items.find((i) => i.title.startsWith("Lecture 4"))!;
  const shown = (await ore("show", book.id)) as { dir: string; body: string };
  const words = shown.body.split(/\n\n+/).find((b) => /^[A-Z]/.test(b) && b.length > 200)!.replace(/[*_`[\]]/g, "").split(/\s+/).slice(0, 60);
  const cue = (t: number, text: string) => `00:00:${String(t).padStart(2, "0")}.000 --> 00:00:${String(t + 2).padStart(2, "0")}.000\n${text}\n\n`;
  const wav = join(((await ore("show", lecture.id)) as { dir: string }).dir, "source.wav");
  for (const [n, from] of [["01", 0], ["02", 30]] as const) {
    let v = "WEBVTT\n\n";
    for (let i = from; i < from + 30; i += 6) v += cue(((i - from) / 6) * 2, words.slice(i, i + 6).join(" "));
    copyFileSync(wav, join(shown.dir, `audiobook-${n}.wav`));
    writeFileSync(join(shown.dir, `audiobook-${n}.vtt`), v);
  }
  let restore: () => Promise<unknown> = async () => {};
  try {
    await openSource(page, AGENTS);
    // At his fastest speed: the recording runs on well past its last word.
    const rate = await page.evaluate(() => localStorage.getItem("ore.video.rate"));
    await page.evaluate((id) => (localStorage.setItem(`ore.video.${id}`, "17"), localStorage.setItem("ore.video.rate", "3")), book.id);
    restore = () => page.evaluate((r) => (r === null ? localStorage.removeItem("ore.video.rate") : localStorage.setItem("ore.video.rate", r)), rate);
    await openSource(page, TESTING);
    const player = page.locator(".player.audio");
    await until("the book in parts is ready to play", async () => (await player.count()) === 1 && !(await player.locator(".ctl.play").isDisabled()));
    const total = ((await player.locator(".time .total").textContent()) ?? "").trim();
    const clock = async () => ((await player.locator(".time").textContent()) ?? "").trim();
    // Near the end of the second part, then let it play out.
    await player.locator(".ctl.play").click();
    await until("it plays", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
    await until("it plays to its end", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 0, 120_000);
    await until("the clock shows the whole book done", async () => (await clock()).startsWith(total.replace(/^\D*/, "")), 3000).catch(async () => { throw new Error(`at its end the clock reads ${await clock()}, of ${total}`); });
    await player.locator(".ctl.play").click();
    await until("it plays again", async () => (await player.getByRole("button", { name: "Pause" }).count()) === 1);
    await Bun.sleep(1500);
    const at = await clock();
    if (!/^0:0[0-5]/.test(at)) throw new Error(`Play after the end started at ${at}, not at the book's beginning`);
    const spoken = () => page.evaluate(() => [...((CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("hl-spoken") ?? [])].map(String).join(" "));
    await until("the first part's words are lit", async () => (await spoken()).includes(words.slice(0, 3).join(" ")), 10_000);
    await player.getByRole("button", { name: "Pause" }).click().catch(() => {});
  } finally {
    await restore();
    await ore("audiobook", book.id, "--remove");
  }
}, "chromium"); // Chromium: Linux WebKit's own player (GStreamer, not the Mac's) sat "waiting" at his saved place about 1 Play in 6, with the whole file loaded (F2206)

journey("Add audiobook… is its own step: ⌘Z takes the audiobook away, never the change before it, and ⇧⌘Z brings it back (F994)", async (page) => {
  const items = (await ore("ls")) as { id: string; title: string }[];
  const book = items.find((i) => i.title === TESTING)!;
  const lecture = items.find((i) => i.title.startsWith("Lecture 4"))!;
  const shown = (await ore("show", book.id)) as { dir: string };
  const wav = join(((await ore("show", lecture.id)) as { dir: string }).dir, "source.wav");
  // Hearing a recording takes the Mac's speech tools: the add is answered here, with the files it would leave.
  await page.route(/\/ore$/, async (route) => {
    const args = JSON.parse(route.request().postData() ?? "{}").args as string[] | undefined;
    if (args?.[0] !== "audiobook" || args.length !== 3 || args[2]!.startsWith("--")) return route.fallback();
    copyFileSync(wav, join(shown.dir, "audiobook.wav"));
    writeFileSync(join(shown.dir, "audiobook.vtt"), "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nThis is a recording for Ore.\n\n");
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ id: book.id, words: 6 }) });
  });
  try {
    await openSource(page, TESTING);
    await page.evaluate((w) => void ((window as unknown as { __ORE_PICK: string }).__ORE_PICK = w), wav);
    await page.locator(".doc-head h1").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Add audiobook…" }).click();
    const player = page.locator(".player.audio");
    await player.waitFor();
    await page.locator(".doc-head h1").click(); // back on the page, as after listening to it
    await page.keyboard.press("Meta+z");
    await player.waitFor({ state: "detached" });
    await page.locator(".doc-head").filter({ hasText: TESTING }).waitFor(); // the book itself is still open
    await page.keyboard.press("Shift+Meta+z");
    await player.waitFor();
  } finally {
    await page.unroute(/\/ore$/);
    await page.evaluate(() => void delete (window as unknown as { __ORE_PICK?: string }).__ORE_PICK);
    await ore("audiobook", book.id, "--remove").catch(() => {});
  }
});

journey("a recording whose file can't be read says so with Try again, and it plays once the file is back (F1023)", async (page) => {
  // The file fails outright (a drive asleep, a sync still bringing it), unlike the stalled one above.
  await page.route(/\/file\?p=.*\.wav/, (route) => route.abort());
  // F2153: he left a wide note beside the transcript, with little room for the player.
  await wideNote(page);
  await openSource(page, "Lecture 4");
  const player = page.locator(".player.audio");
  await player.getByText("This recording won’t play here. Its transcript is below.").waitFor({ timeout: 20_000 });
  const fits = await player.locator(".video-error").evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth);
  if (!fits) throw new Error("the recording error spills out of the player beside a wide note");
  await page.unroute(/\/file\?p=.*\.wav/);
  await player.getByRole("button", { name: "Try again" }).click();
  await until("the player's buttons work again", async () => (await player.getByRole("button", { name: "Play", exact: true }).isEnabled()));
  // F2154: the note mustn't cover any of the controls once the recording comes back.
  const speed = player.getByRole("button", { name: /Playback speed/ });
  const covered = await speed.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  });
  if (covered) throw new Error("the note covers playback speed after Try again");
  await speed.click();
  await page.locator(".popover.speed").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Hide side panel" }).click(); // The length shows in the wider player.
  await until("the recording loads and its length shows", async () => (await player.locator(".time").innerText()).includes("1:00"));
  if (await player.locator(".video-error").count()) throw new Error("a message stayed once the recording loaded");
});

journey("Open in source on an exercise from a recording puts the player at the passage's moment, not where he last listened (F1022)", async (page) => {
  const { id } = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title.startsWith("Lecture 4"))!;
  const { annotations: anns } = (await ore("show", id, "--annotations")) as { annotations: { id: string; exact: string }[] };
  const ann = anns.find((a) => a.exact === "the memory gets stronger")!;
  // An exercise on the highlight spoken at about 0:15.
  const card = join(LIB, "cards", "01M8Q9ZZZZZZZZZZZZZZZZZZZ1.md");
  writeFileSync(card, `---\nid: 01M8Q9ZZZZZZZZZZZZZZZZZZZ1\nkind: card\nitem: ${id}\nannotation: ${ann.id}\nskills:\n  - learning\ntopics: []\ncontent_type: fact\nstate: live\ncreated: 2026-11-01T00:00:00.000Z\n---\nWhat happens to a memory each time it is pulled out?\n---\nIt gets stronger.\n`);
  try {
    await openSource(page, "Lecture 4");
    const player = page.locator(".player.audio");
    await until("its length is read from the file", async () => (await player.locator(".time").innerText()).includes("1:00"));
    // He last listened further on.
    await page.locator(".doc .ts").filter({ hasText: "00:30" }).click();
    await until("the stamp seeks the recording", async () => /^0:3\d/.test((await player.locator(".time").innerText()).trim()));
    await page.mouse.click(5, 300);
    await page.keyboard.press("Space");
    await until("Space pauses it", async () => (await player.getByRole("button", { name: "Play", exact: true }).count()) === 1);
    await page.getByRole("button", { name: "Source actions" }).click();
    await page.getByRole("menuitem", { name: "Review this source" }).click();
    await page.locator(".review-q").waitFor();
    await reveal(page);
    await page.getByRole("button", { name: /Open in source/ }).click();
    await page.locator(".doc-head").waitFor();
    await until("the player is at the passage's moment", async () => /^0:1\d/.test((await player.locator(".time").innerText()).trim()), 6000);
    if (await player.getByRole("button", { name: "Pause" }).count()) throw new Error("it started playing by itself");
    await page.keyboard.press("Escape");
    await page.locator(".review").waitFor();
    // Esc as the page jumps to the passage, before the next frame: the Reader is gone when that frame comes, and it
    // must not look for its page then (a page error fails the run, F2490).
    await page.evaluate(() => {
      const { scrollTo } = Element.prototype;
      Element.prototype.scrollTo = function (this: Element, ...to: unknown[]) {
        scrollTo.apply(this, to as [number, number]);
        if (!this.matches(".reader-scroll")) return;
        Element.prototype.scrollTo = scrollTo;
        queueMicrotask(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      };
    });
    await page.getByRole("button", { name: /Open in source/ }).click();
    await page.locator(".review-q").waitFor();
    await page.keyboard.press("Escape");
    // From a skill's Questions too: its passage opens with the question on it, and the player goes there.
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await skillTab(page, "Questions");
    await page.locator(".desk-row[data-kind=question]", { hasText: "The gap only shows" }).click();
    await page.locator(".desk-one .desk-asked").click();
    await page.getByRole("dialog", { name: "Highlight" }).waitFor();
    await until("the player is at the question's moment", async () => /^0:3\d/.test((await player.locator(".time").innerText()).trim()), 6000);
  } finally {
    rmSync(card, { force: true });
  }
});
