import { join } from "node:path";
import { readFileSync } from "node:fs";
import { type Locator, type Page } from "playwright";
import { $ } from "bun";
import { atRest, AGENTS, doubleTap, askFieldIsPlain, finger, fits44, itemFile, journey, keyboardUp, layout, longPassages, macChanges, PHONE_LIB, phoneReaderReady, pictureOpen, phoneSource, phoneWith, pointAt, press as hold, slid, swipe, tap, TESTING, until, phoneTab, skillSheet } from "../harness";

// iPhone sizes, not the Mac's (Tyler 2026-11-13, option A): list titles 17 pt, every tap 44 pt, the bar's buttons round.
journey("phone: Finish comes straight after a source's text, with the room for the bars under it (F88)", async (page) => {
  // The text's bottom room (for the player and the bar) sat above Finish, so a short recording's Finish hung 200 pt
  // below its last line, down by the player.
  await phoneSource(page, "Lecture 4 the testing effect");
  await page.locator(".phone-source .player.audio").waitFor();
  const gap = await page.locator(".phone-source").evaluate((root) => {
    const ps = [...root.querySelectorAll<HTMLElement>(".doc p")];
    return root.querySelector(".phone-finish button")!.getBoundingClientRect().top - ps[ps.length - 1]!.getBoundingClientRect().bottom;
  });
  if (gap > 80) throw new Error(`Finish sits ${Math.round(gap)} px below the last line`);
  await page.locator(".phone-source .reader-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await Bun.sleep(300);
  const fin = (await page.locator(".phone-finish button").boundingBox())!;
  const player = (await page.locator(".phone-source .player.audio").boundingBox())!;
  if (fin.y + fin.height > player.y) throw new Error(`scrolled to the end, Finish (foot ${Math.round(fin.y + fin.height)}) runs under the player (top ${Math.round(player.y)})`);
}, "phone");

journey("phone: Find makes room for Finish, and closing it brings Sections back (F428)", async (page) => {
  await phoneSource(page, TESTING);
  const sections = page.locator(".phone-reader .read-sections");
  await sections.waitFor();
  await tap(page, page.getByRole("button", { name: "Find in source", exact: true }));
  await page.locator(".find-bar input").waitFor();
  if (await sections.isVisible()) throw new Error("Sections can still cover Finish during Find");
  await tap(page, page.getByRole("button", { name: "Close find" }));
  await sections.waitFor();
}, "phone");

journey("phone: a quote in a long recording lands above the player and Collected stays available away from playback", async (page) => {
  const { addHighlight, createItem, openLibrary, setNotes } = await import("../../../../packages/core/src/index");
  const title = "A recording about bridges";
  const exact = "Check the clearance before crossing.";
  const lines = Array.from({ length: 55 }, (_, i) => i === 25 ? exact : `Bridge ${i + 1} carries walkers and cyclists over the water to the other side.`);
  const time = (i: number) => "00:" + String(i).padStart(2, "0");
  await phoneWith(page, async () => {
    const lib = openLibrary(PHONE_LIB);
    const source = await createItem(lib, {
      type: "markdown", title,
      body: lines.map((line, i) => `[${time(i)}] ${line}`).join("\n\n"),
      transcript: "WEBVTT\n\n" + lines.map((line, i) => `00:${time(i)}.000 --> 00:${time(i + 1)}.000\n${line}`).join("\n\n"),
      source: { ext: "wav", data: readFileSync(itemFile(PHONE_LIB, "lecture-4", "source.wav")) },
    });
    const mark = addHighlight(source, { intent: "keep", exact });
    await setNotes(lib, source.meta.id, `[${title} ↗](ore:item/${source.meta.id}#highlight-${mark.id})\n\n“${exact}”`);
    return source.dir;
  }, async () => {
    const recording = page.waitForRequest((req) => new URL(req.url()).pathname.endsWith("/source.wav"));
    await phoneSource(page, title);
    const bar = page.locator(".player-pin:has(.player.audio)");
    await bar.waitFor();
    // Linux WebKit seeks by fetching a slice. A whole file in reply aborts playback at the timestamp.
    const part = await page.request.get((await recording).url(), { headers: { Range: "bytes=200044-200067" } });
    if (part.status() !== 206 || !part.headers()["content-range"]?.startsWith("bytes 200044-200067/") || (await part.body()).length !== 24)
      throw new Error(`the phone's recording server returned ${part.status()} instead of the bytes at 0:25`);
    await tap(page, page.locator(".phone-tools .phone-note-tool"));
    await tap(page, page.locator(".phone-reader [contenteditable] a").filter({ hasText: title }));
    await page.locator(".popup .field").waitFor();
    const line = page.locator(".doc p", { hasText: exact });
    const mark = (await line.boundingBox())!, player = (await bar.boundingBox())!;
    if (mark.y < 0 || mark.y + mark.height > player.y) throw new Error(`the quote landed at ${mark.y}–${mark.y + mark.height}, the player starts at ${player.y}`);

    await page.keyboard.press("Escape");
    await page.locator(".popup").waitFor({ state: "detached" });
    await until("the recording can play", async () => !(await bar.locator(".ctl.play").isDisabled()));
    await tap(page, line.locator(".ts"));
    await bar.getByRole("button", { name: "Pause" }).waitFor();
    // Return to the opening lines while the voice carries on below the screen.
    await page.locator(".reader-scroll").evaluate((el) => {
      el.addEventListener("touchmove", () => { el.scrollTop = 0; }, { capture: true, once: true });
    });
    await swipe(page, [240, 290], [240, 560], 300, true);
    await page.locator(".follow-down .back-current").waitFor({ timeout: 4000 });
    const collected = page.locator(".phone-tools .collected-chip");
    if (!(await collected.isVisible())) throw new Error("Collected disappeared while playback was below the screen");
    await tap(page, collected);
    await page.getByRole("heading", { name: "Collected" }).waitFor();
    await page.locator("aside.mynotes button").filter({ hasText: "Highlights" }).first().waitFor();
  });
}, "phone");

// F1682
journey("phone: Source actions puts study first, keeps the file tools and opens Review", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  const sheet = page.getByRole("dialog", { name: "Source actions" });
  await sheet.waitFor();
  const order = (await sheet.locator("button .name, h2").allTextContents()).join("|");
  if (!/^Finish\|Review\|Key point\|Collected\|Source\|Rename…\|(Edit|Add) author…\|Skills\|Importance\|Tools\|Edit exercises…\|Copy as Markdown\|Archive$/.test(order))
    throw new Error(`Source actions: ${order}`);
  const study = sheet.getByRole("group", { name: "Study" });
  for (const [width, large] of [[390, false], [390, true], [320, true]] as const) {
    if (large) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => {
        document.documentElement.style.setProperty("--type", String(28 / 17));
        document.documentElement.style.setProperty("--bold", "1");
      });
    }
    await until("the sheet fits after changing text size", () => sheet.evaluate((el) => {
      const list = el.querySelector(".pick-list")!;
      return Math.abs(list.clientHeight - list.parentElement!.clientHeight) <= 1 && el.getBoundingClientRect().bottom <= innerHeight + 1;
    }));
    const archive = sheet.getByRole("button", { name: "Archive", exact: true });
    if (!(await archive.evaluate((b) => b.getBoundingClientRect().bottom <= b.closest(".pick-list")!.getBoundingClientRect().bottom + 1)))
      throw new Error("Archive is cut off on a screen with room for the whole sheet");
    const buttons = await study.getByRole("button").evaluateAll((buttons) => buttons.map((b) => {
      const r = b.getBoundingClientRect(), label = b.querySelector(".name")!;
      // Layout rows share an offset. WebKit advances the sheet's translation between rect reads.
      return { top: (b as HTMLElement).offsetTop, fits: r.width >= 44 && r.height >= 44 && label.scrollWidth <= label.clientWidth + 1 &&
        !!b.querySelector("svg") && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
    }));
    if (buttons.length !== 4 || buttons.some((b) => !b.fits) || new Set(buttons.map((b) => b.top)).size !== (large ? 2 : 1))
      throw new Error(`Study actions at ${large ? "large" : "regular"} size: ${JSON.stringify(buttons)}`);
  }
  await tap(page, study.getByRole("button", { name: "Review this source" }));
  const review = page.locator(".phone-full .review");
  await review.locator("#review-check").waitFor();
  // Large type pushed Hint off the left. At small sizes the padding alone left less than a full tap.
  const actionsFit = () => review.locator(".review-card > .review-foot button").evaluateAll((buttons) =>
    buttons.length >= 2 && buttons.every((b) => {
      const r = b.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.width >= 44 && r.height >= 44 && b.scrollWidth <= b.clientWidth + 1;
    }));
  await until("the answer actions fit the narrow screen", actionsFit);
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--type", String(14 / 17));
    document.documentElement.style.removeProperty("--bold");
  });
  await until("even the short Hint label keeps a 44 pt tap", actionsFit);
}, "phone");

journey("phone: every row of a source's ⋯ sheet has its icon", async (page) => {
  await phoneSource(page, "The Story Spine");
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  const rows = page.locator(".action-sheet .pick-row:not(.sheet-back)");
  await rows.first().waitFor();
  const n = await rows.count();
  const drawn = await page.locator(".action-sheet .pick-row:not(.sheet-back) > .menu-icon > svg").count();
  if (!n || drawn !== n) throw new Error(`the phone's ⋯ sheet: ${drawn} of ${n} rows have an icon`);
}, "phone");

journey("phone: Move to To read from a done source's ⋯ moves it, and it stays moved after a relaunch (F69)", async (page) => {
  // The reader showed it unfinished, but the phone's reader handed the move to a refresh that wrote nothing.
  await phoneSource(page, "The Story Spine");
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Move to To read" }));
  await tap(page, page.getByRole("button", { name: "Back" }));
  const toRead = page.locator(".phone-sources section").filter({ has: page.locator("h2", { hasText: "To read" }) });
  await toRead.getByText("The Story Spine").waitFor();
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await phoneTab(page, "Sources");
  await toRead.getByText("The Story Spine").waitFor();
}, "phone");

journey("phone: Aa sets the text size, line spacing, margins, font and page, each at once and still there after a relaunch (D311)", async (page) => {
  // The phone had no way to change how a source reads; the five every good reader offers sit behind Aa (Books, Kindle, Readwise).
  await phoneSource(page, "The Story Spine");
  const looks = () => page.locator(".phone-reader .doc").first().evaluate((d) => {
    const s = getComputedStyle(d);
    return { size: parseFloat(s.fontSize), leading: parseFloat(s.lineHeight) / parseFloat(s.fontSize), gutter: parseFloat(getComputedStyle(d.closest(".page")!).paddingLeft), face: s.fontFamily, page: document.documentElement.dataset.page };
  });
  const was = await looks();
  if (was.size !== 20 || Math.abs(was.leading - 1.5) > 0.01 || was.gutter !== 24) throw new Error(`a source opened at ${JSON.stringify(was)}, not 20px on 1.5 with 24px margins`);
  await tap(page, page.getByRole("button", { name: "Text and page" }));
  const sheet = page.getByRole("dialog", { name: "Text and page" });
  // The page starts as the app is (dark here).
  if ((await sheet.getByRole("radio", { name: "As Ore" }).getAttribute("aria-checked")) !== "true" || was.page !== "dark") throw new Error(`the page started at ${was.page}, not as Ore`);
  await tap(page, sheet.getByRole("button", { name: "Larger text" }));
  await tap(page, sheet.getByRole("radio", { name: "Loose" }));
  await tap(page, sheet.getByRole("radio", { name: "Narrow margins" }));
  await tap(page, sheet.getByRole("radio", { name: "Geist" }));
  await tap(page, sheet.getByRole("radio", { name: "Light" }));
  const want = (l: Awaited<ReturnType<typeof looks>>) => l.size === 22 && Math.abs(l.leading - 1.7) < 0.01 && l.gutter === 16 && !/^Charter/.test(l.face) && l.page === "light";
  await until("each tap shows in the text at once", async () => want(await looks()));
  // The sheet turns light with the page, as Books' does, not a dark panel over a white page (F326).
  const light = (sel: string) => page.locator(sel).first().evaluate((e) => { const [r, g, b] = getComputedStyle(e).backgroundColor.match(/\d+/g)!.map(Number); return r! + g! + b! > 600; });
  await until("the sheet turns light with the page", () => light(".looks-sheet"));
  // Every tap a target of 44pt or more, and the sheet as wide as the screen.
  for (const b of await sheet.locator("button").all()) {
    const r = (await b.boundingBox())!;
    if (r.height < 44 || r.width < 44) throw new Error(`a control in Aa is ${r.width}×${r.height}`);
  }
  await page.reload();
  // The phone reopens on the source it was reading.
  await phoneReaderReady(page);
  const after = await looks();
  if (!want(after)) throw new Error(`after a relaunch the source read at ${JSON.stringify(after)}`);
}, "phone");

journey("phone: a long title on Today and in Sources shows on two lines, with the reading line on the picture's foot, at every text size (F87)", async (page) => {
  // The picture and the reading dots left a Continue reading title about 25 letters, and the lists cut theirs at one line.
  const check = async (where: string, rows: string, title: string) => {
    const bad = await page.locator(rows).evaluateAll((els, title) => els.flatMap((row) => {
      const t = row.querySelector<HTMLElement>(title);
      if (!t || !t.textContent?.trim()) return [];
      const lines = Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight));
      const cut = t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1;
      // Beside the picture, the title has the rest of the row: nothing else takes its width.
      // (A list row's skills stand at its right: the title runs up to them.)
      const skills = row.querySelector(".phone-row-skills")?.getBoundingClientRect();
      const room = (skills ? skills.left - 12 : row.getBoundingClientRect().right) - t.getBoundingClientRect().right;
      // And never more than two: WebKit drew a clamped <button> title whole, four lines and more (F99).
      return (cut && lines < 2) || lines > 2 || room > 4 ? [`"${t.textContent.slice(0, 40)}": ${lines} line(s), ${Math.round(room)}px left of the row's edge`] : [];
    }), title);
    if (bad.length) throw new Error(`${where}: a title is cut short: ${bad.join("; ")}`);
  };
  await page.locator(".home-read .title").first().waitFor();
  for (const t of [1, 28 / 17]) {
    await page.evaluate((t) => document.documentElement.style.setProperty("--type", String(t)), t);
    // The text itself: the cut is on the button's span, since WebKit draws a clamped <button> whole.
    await check(`Today at ${t.toFixed(2)}`, ".home-read", ".title > span");
    // A skill's name was cut at one line beside room for its count (month rehearsal, science M3).
    const cut = await page.locator(".home-skill-name").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    if (cut.length) throw new Error(`Today at ${t.toFixed(2)}: a skill's name is cut on one line: ${cut.join("; ")}`);
  }
  const meter = await page.locator(".home-read:has(.thumb-line)").first().evaluate((row) => {
    const pic = row.querySelector(".thumb")!.getBoundingClientRect();
    const line = row.querySelector(".thumb-line")!;
    const at = line.getBoundingClientRect();
    // The line takes no room of its own under a picture or its compact format icon.
    // The line is shown and the dots are not (D326).
    const shown = getComputedStyle(line).display !== "none" && !(row.querySelector(".progress-bar") && getComputedStyle(row.querySelector(".progress-bar")!).display !== "none");
    return shown && pic.width === (row.querySelector("img.thumb") ? 112 : 44) && at.top >= pic.top && Math.abs(at.bottom - pic.bottom) <= 6 && at.left >= pic.left - 1 && at.right <= pic.right + 1;
  });
  if (!meter) throw new Error("Today: the reading line is not on the foot of the picture or format icon");
  await page.evaluate(() => document.documentElement.style.setProperty("--type", "1"));
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li button").first().waitFor();
  await check("Sources", ".phone-sources li button", ".phone-lined > span");
}, "phone");

journey("phone: reopening on a source that left the library lands on Today, not an error with its id", async (page) => {
  // Found in the Simulator: a place saved before the source was deleted (on the Mac, or by a new build) showed
  // `no item matches "01M4…"` and a lowercase "back to sources" instead of the app.
  await page.evaluate(() => localStorage.setItem("ore-phone-place", JSON.stringify({ tab: "today", skill: null, openId: "01M4J53NB45RYFGW1DQNGWYGWD", review: null })));
  await page.reload();
  // Today stays under an open source, so Start review being there says nothing about what is over it: the
  // reader must never open on the missing source, or its error shows until the lists have loaded (F120).
  await page.locator(".phone-root").waitFor();
  if (await page.locator(".phone-reader").count()) throw new Error("the reader opened on a source the library hasn't confirmed yet");
  await page.getByRole("button", { name: "Start review" }).waitFor();
  await Bun.sleep(300);
  if (await page.locator(".phone-reader").count() || await page.getByText(/no item matches/).count()) throw new Error("the missing source's error is on screen");
}, "phone");

journey("phone: reopening on a source finished since (on the Mac) lands on Today; one still being read opens where he was (month rehearsal)", async (page) => {
  const { createItem, openLibrary, setItemStatus } = await import("../../../../packages/core/src/index");
  const lib = openLibrary(PHONE_LIB);
  let id = "";
  await phoneWith(page, async () => {
    const made = await createItem(lib, { type: "markdown", title: "A talk watched on both", body: "Spacing beats cramming." });
    id = made.meta.id;
    return made.dir;
  }, async () => {
    await phoneSource(page, "A talk watched on both");
    await page.reload();
    await phoneReaderReady(page);
    await setItemStatus(lib, id, "done");
    await page.reload();
    await page.getByRole("button", { name: "Start review" }).waitFor();
    await Bun.sleep(500);
    if (await page.locator(".phone-reader").count()) throw new Error("the app opened in the source he had finished");
    // Today's tab has the focus for VoiceOver, and no ring he never asked for (month rehearsal, course M13); keys bring it back.
    const ring = () => page.evaluate(() => `${document.activeElement?.closest(".phone-tabs") ? "tab" : "elsewhere"} ${getComputedStyle(document.activeElement!).outlineStyle}`);
    if ((await ring()) !== "tab none") throw new Error(`reopened on Today, the focus and its ring are: ${await ring()}`);
    await page.keyboard.press("ArrowDown");
    if ((await ring()) !== "tab solid") throw new Error(`with a key pressed, the focus and its ring are: ${await ring()}`);
  });
}, "phone");

// F1731
journey("phone: reopening on a source while the library can't be listed still opens it", async (page) => {
  // Code review of #395 (F128): the saved source's reader waited for the first list, so a list that
  // failed left it shut for good, and a tap on that source did nothing.
  await phoneSource(page, TESTING);
  await page.addInitScript("if (sessionStorage.getItem('ore-e2e-fail-ls')) window.__ORE_FAIL = { ls: 'The library is offline.' }");
  await page.evaluate(() => sessionStorage.setItem("ore-e2e-fail-ls", "1"));
  try {
    await page.reload();
    await page.locator(".phone-reader").waitFor();
  } finally {
    await page.evaluate(() => (sessionStorage.removeItem("ore-e2e-fail-ls"), ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {})));
  }
  await tap(page, page.locator(".phone-back").first());
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  const skill = page.locator(".phone-skill h1").filter({ hasText: "Learning" });
  await skill.waitFor();
  await page.addInitScript('window.__ORE_FAIL = { skills: "Skills are downloading." }');
  await page.reload();
  await page.getByText("Skills are downloading.").first().waitFor();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  await tap(page, page.getByRole("button", { name: "Try again", exact: true }));
  await skill.waitFor({ timeout: 3000 });
}, "phone");

journey("phone: Add goes straight to Files or Photos and keeps its draft on cancel", async (page) => {
  // WebKit's filechooser event fires for both rows, even when iOS shows its list of places a second time.
  // Stand in for the shell at the point where it chooses the native sheet and hands each selection back.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const sheet = page.getByRole("dialog", { name: "Add a source" });
  const draft = sheet.getByRole("textbox");
  await draft.fill("Keep this text");
  type Shell = Window & { isTauri?: boolean; picked?: string[]; cancelPick?: () => void; __TAURI_INTERNALS__?: { invoke?: (cmd: string, args: Record<string, unknown>) => Promise<unknown> } };
  await page.evaluate(() => {
    const w = window as Shell;
    const bridge = (w.__TAURI_INTERNALS__ ??= {});
    const original = bridge.invoke;
    w.picked = [];
    w.isTauri = true;
    bridge.invoke = async (cmd, args) => {
      if (cmd === "pick_sources") {
        w.picked!.push(args.photos ? "photos" : "files");
        if (!args.photos) return new Promise<null>((resolve) => { w.cancelPick = () => resolve(null); });
        return [42, [
          { name: "Unavailable.jpg", size: 12 },
          { name: "Cloud.jpg", size: 0, error: "Download this photo first." },
          { name: "Local.jpg", size: 0, error: "Free some space on your iPhone and choose it again." },
        ]];
      }
      if (cmd === "picked_bytes" && args.rid === 42 && args.index === 0) throw new Error("Try this picture again.");
      if (cmd === "plugin:resources|close" && args.rid === 42) {
        w.picked!.push("closed");
        w.isTauri = false;
        bridge.invoke = original;
        return;
      }
      return original?.(cmd, args);
    };
  });
  let webChooser = false;
  page.once("filechooser", () => { webChooser = true; });
  await tap(page, sheet.getByRole("button", { name: "Choose a file" }));
  const choices = () => page.evaluate(() => (window as Shell).picked!.join(" "));
  if (webChooser || await choices() !== "files") throw new Error("Choose a file opened the web menu instead of Files");
  const photos = sheet.getByRole("button", { name: "Photo library" });
  if (await photos.isEnabled()) throw new Error("a second picker can start while Files is still reading the first selection");
  await page.evaluate(() => (window as Shell).cancelPick!());
  await until("Files cancelled", () => photos.isEnabled());
  if (await draft.inputValue() !== "Keep this text") throw new Error("cancelling Files lost a draft");
  await tap(page, photos);
  await sheet.getByRole("alert").filter({ hasText: "Try this picture again." }).waitFor();
  const report = await sheet.getByRole("alert").innerText();
  if (!report.includes("Cloud.jpg") || !report.includes("Download this photo first.")) throw new Error(`missing provider refusal: ${report}`);
  if (!report.includes("Local.jpg") || !report.includes("Free some space")) throw new Error("lost the storage advice for the local photo");
  if (await draft.getAttribute("aria-invalid") === "true" || await draft.getAttribute("aria-describedby"))
    throw new Error("a file refusal marked the unrelated text field invalid");
  if (webChooser || await choices() !== "files photos closed") throw new Error("the photo picker did not release its files after failure");
  const camera = sheet.getByRole("button", { name: "Take a photo", exact: true });
  if (!await camera.isVisible()) throw new Error("Add lost the option to photograph a page");
  const [shot] = await Promise.all([page.waitForEvent("filechooser"), tap(page, camera)]);
  const input = shot.element();
  if (shot.isMultiple() || await input.getAttribute("capture") !== "environment" || await input.getAttribute("accept") !== "image/*")
    throw new Error("Take a photo did not request the rear camera for one picture");
  await shot.setFiles([]);
  if (await draft.inputValue() !== "Keep this text") throw new Error("cancelling Take a photo lost a draft");
  await draft.fill("");
  await tap(page, sheet.getByRole("button", { name: "Close add" }));
}, "phone");

journey("phone: closing Add during a batch keeps progress, reports unreadable files and imports the rest", async (page) => {
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  type Pick = { failPick?: () => void };
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      if (this.name !== "second.md") return read.call(this);
      return new Promise<ArrayBuffer>((_, reject) => {
        (window as Pick).failPick = () => reject(new Error("Download failed. Try again."));
      });
    };
  });
  await page.locator('.add-link input[aria-label="Files"]').setInputFiles([
    { name: "first.md", mimeType: "text/markdown", buffer: Buffer.from("# One successful transfer\n\nThe first document reached Ore.") },
    { name: "second.md", mimeType: "text/markdown", buffer: Buffer.from("# Unavailable document\n\nThe second file cannot be read.") },
    { name: "third.md", mimeType: "text/markdown", buffer: Buffer.from("# After the failed file\n\nThis document is readable too.") },
  ]);
  await until("the second document is being read", () => page.evaluate(() => !!(window as Pick).failPick));
  await tap(page, page.getByRole("button", { name: "Close add" }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  const progress = page.locator(".toast", { hasText: "Adding" });
  const busy = await progress.isVisible();
  await page.evaluate(() => (window as Pick).failPick!());
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources").getByText("One successful transfer").waitFor({ timeout: 5000 });
  await page.locator(".toast", { hasText: "second.md" }).filter({ hasText: "Try again" }).waitFor({ timeout: 3000 });
  await page.locator(".phone-sources").getByText("After the failed file").waitFor({ timeout: 3000 });
  if (!await page.locator(".toast", { hasText: "second.md" }).getByText(/2 files saved for import/).count())
    throw new Error("the message did not say that both readable files were saved");
  const front = await page.locator(".toast").last().innerText();
  if (!front.includes("second.md")) throw new Error(`the file error is behind “${front}”`);
  if (!busy || await progress.count()) throw new Error("the background transfer did not keep its progress until the read ended");

  // A list of names won't fit in a notification. Bring it back to Add, where he can read it and choose again.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.evaluate(() => { delete (window as Pick).failPick; });
  await page.locator('.add-link input[aria-label="Files"]').setInputFiles([
    { name: "second.md", mimeType: "text/markdown", buffer: Buffer.from("unavailable") },
    ...Array.from({ length: 59 }, (_, i) => ({ name: `empty-${i}.md`, mimeType: "text/markdown", buffer: Buffer.alloc(0) })),
  ]);
  await until("the long batch is being read", () => page.evaluate(() => !!(window as Pick).failPick));
  // Finish in the same turn as the release, before the sheet has finished sliding offscreen.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const sheet = page.locator(".add-link");
  await atRest(sheet);
  const header = (await sheet.locator("header").boundingBox())!;
  await sheet.evaluate((el) => el.addEventListener("touchend", () => {
    if ((el as HTMLElement).dataset.going) (window as Pick).failPick!();
  }, { once: true }));
  const x = header.x + header.width / 2, y = header.y + header.height / 2;
  await swipe(page, [x, y], [x, y + 178], 160);
  await sheet.waitFor({ state: "detached" });
  await progress.waitFor({ state: "detached", timeout: 3000 });
  await page.locator(".toast", { hasText: "60 files" }).waitFor({ timeout: 3000 });
  const summary = page.locator(".toast").last();
  if (!await summary.evaluate((el) => el.getBoundingClientRect().top >= 0 && el.textContent?.includes("60 files")))
    throw new Error(`the list of failures didn't fit on screen: ${JSON.stringify(await summary.boundingBox())}`);
  await tap(page, summary.getByRole("button", { name: "Try again" }));
  const failures = page.locator(".add-link .phone-error");
  await failures.filter({ hasText: "empty-58.md" }).waitFor();
  if (!await failures.evaluate((el) => el.textContent?.includes("second.md") && el.textContent.includes("empty-0.md")))
    throw new Error("opening the report lost the earlier names");
  await tap(page, page.getByRole("button", { name: "Close add" }));
}, "phone");

journey("phone: a file picked with + is read on the phone; a picture waits for the Mac's text recognition", async (page) => {
  // D235: the file is saved to the inbox beside its item, then imported here like a link.
  const files = join(import.meta.dir, "../../../../packages/core/test/fixtures/intake/files");
  const pick = async (name: string, photo = false) => {
    await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
    const sheet = page.getByRole("dialog", { name: "Add a source" });
    const button = sheet.getByRole("button", { name: photo ? "Photo library" : "Choose a file", exact: true });
    await button.waitFor();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), tap(page, button)]);
    const types = (await chooser.element().getAttribute("accept"))?.split(",");
    if (!chooser.isMultiple() || !(photo ? types?.length === 1 && types[0] === "image/*" : types?.includes(".pdf") && types.includes(".docx"))) throw new Error(`wrong picker for ${name}: ${types}`);
    await chooser.setFiles(join(files, name));
  };
  await pick("notes.docx");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText(/^Added “/).waitFor();
  await pick("screenshot.png", true);
  await page.locator(".add-link").waitFor({ state: "detached" });
  // F80: a PDF added here drew no first page (only the Mac's Quick Look did), so its row had a bare icon.
  await pick("outline.pdf");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “Remembering on purpose”").waitFor();
  const cover = page.locator(".home-read", { hasText: "Remembering on purpose" }).locator("img.thumb");
  await cover.waitFor();
  await until("Today keeps the PDF's first page at its full size", () => cover.evaluate((i: HTMLImageElement) =>
    i.naturalWidth > 0 && i.width === 112 && i.height === 63));
  // Codex sweep 4: a Korean PDF whose font names its encoding read as only its punctuation without the CMaps.
  await pick("korean.pdf");
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “기억을 오래 남기는 방법”").waitFor();
  await phoneTab(page, "Sources");
  const drawn = page.locator("li", { hasText: "Remembering on purpose" }).locator("img.thumb");
  await drawn.waitFor();
  await until("the PDF's first page is its row's picture", () => drawn.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 100 && i.naturalHeight > i.naturalWidth));
  const row = page.locator(".phone-waiting").filter({ hasText: "screenshot.png" });
  await row.getByText("Your Mac reads the text in a picture or a scan.").waitFor();
  if (await page.locator(".phone-waiting").count() !== 1) throw new Error("the Word file it read is still listed as coming in");
  await tap(page, row.getByRole("button", { name: "Remove" }));
  await row.waitFor({ state: "detached" });
}, "phone");

journey("phone: a double tap highlights the paragraph and opens it, a heading and a highlight keep their taps (D224)", async (page) => {
  await phoneSource(page, TESTING);
  await page.waitForTimeout(400);
  const kept = () => page.evaluate(() => ["hl-keep", "hl-active"].flatMap((k) => [...(CSS.highlights.get(k) ?? [])].map((r) => r.toString())));
  const at = (phrase: string) => pointAt(page, phrase, ".phone-reader .doc");
  const twice = (p: { x: number; y: number }) => doubleTap(page, p.x, p.y);
  const before = (await kept()).length;
  const heading = await at("Why it works");
  await twice(heading);
  await page.waitForTimeout(600);
  if ((await kept()).length !== before) throw new Error(`a double tap on a heading highlighted ${JSON.stringify(await kept())}`);
  const p = await at("familiarity is easily");
  // As the ink's last stroke goes, its words have their tint: on a busy phone they stood bare until the next drawing.
  await page.evaluate(() => {
    const w = window as unknown as { __bare?: boolean }, tints = () => CSS.highlights.get("hl-keep")?.size ?? 0, before = tints();
    new MutationObserver((ms) => ms.some((m) => [...m.removedNodes].some((n) => (n as Element).className === "ink")) && (w.__bare = tints() <= before)).observe(document.body, { childList: true, subtree: true });
  });
  await twice(p);
  await page.getByRole("dialog", { name: "Highlight" }).waitFor();
  await until("the paragraph is highlighted", async () => (await kept()).some((t) => t.startsWith("Rereading, by contrast") && t.endsWith("weaker results.")));
  await until("the ink dries into the page's highlights with no bare moment", () => page.evaluate(() => (window as unknown as { __bare?: boolean }).__bare === false));
  const count = (await kept()).length;
  await twice(p);
  await page.waitForTimeout(600);
  if ((await kept()).length !== count) throw new Error("a double tap on a highlight stacked a second one");
}, "phone");

// Month rehearsal, 2026-12-26, science M4: a paper's paragraph is taller than the phone, and its popup opened two screens down.
journey("phone: a double tap on a paragraph taller than the screen opens its popup by the finger", async (page) => {
  const words = "A time dependency of the effects of sleep on memory formation was found in many studies of recall. ".repeat(20).trim();
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A long paragraph", body: `Before it.\n\n${words}\n\nAfter it.\n` })).dir, async () => {
    await phoneSource(page, "A long paragraph");
    await atRest(page.locator(".phone-full, .phone-shell"));
    await doubleTap(page, 180, 420);
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await popup.waitFor();
    await page.waitForTimeout(500);
    const box = (await popup.boundingBox())!;
    if (box.y < 420 || box.y > 460) throw new Error(`tapped at 420, the popup is at ${Math.round(box.y)}`);
  });
}, "phone");

journey("phone: Question pressed on and off leaves the popup of a paragraph that fills the screen where it stands", async (page) => {
  const words = "A time dependency of the effects of sleep on memory formation was found in many studies of recall. ".repeat(5).trim();
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A full paragraph", body: `Before it.\n\nAnd one more line.\n\n${words}\n\n${"After it, more to read. ".repeat(60)}\n` })).dir, async () => {
    await phoneSource(page, "A full paragraph");
    await atRest(page.locator(".phone-full, .phone-shell"));
    await doubleTap(page, 180, 500);
    const popup = page.getByRole("dialog", { name: "Highlight" });
    await popup.waitFor();
    const question = popup.getByRole("button", { name: /^Question/ });
    const tops: number[] = [];
    for (let n = 0; n < 4; n++) {
      await atRest(popup);
      const top = await popup.evaluate((el) => {
        const bar = el.closest(".phone-source")!.querySelector(".phone-bar")!.getBoundingClientRect();
        const tools = el.closest(".reader")!.querySelector(".phone-tools")!.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        if (rect.bottom > tools.top + 1) throw new Error(`the popup ends at ${rect.bottom} behind the reading tools at ${tools.top}`);
        if (rect.top < bar.bottom - 1) throw new Error(`the popup at ${rect.top} is under the bar ending at ${bar.bottom}`);
        return Math.round(rect.top);
      });
      tops.push(top);
      await tap(page, question);
      await until("Question toggles without dismissing the popup", async () => await question.getAttribute("aria-pressed") === String(n % 2 === 0));
    }
    if (Math.max(...tops) - Math.min(...tops) > 60) throw new Error(`the popup's top as Question goes on and off: ${tops.join(", ")}`);
  });
}, "phone");

journey("phone: a tap on a source's cut-off title shows all of it", async (page) => {
  // Found in the Simulator: the title stopped at four lines and nothing showed the rest (the Sources row cuts it too).
  await phoneSource(page, "A very long title about the neuroscience");
  const h1 = page.locator(".phone-reader .doc-head h1");
  const cut = () => h1.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  if (!(await cut())) throw new Error("the long title isn't cut at first: the journey checks nothing");
  await tap(page, h1);
  await until("the whole title shows", async () => !(await cut()));
}, "phone");

/** What a tap at the middle of the element would land on, as its nearest button's accessible name. */
const tappedAt = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const r = document.querySelector(sel)!.getBoundingClientRect();
    const b = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("button");
    return b?.getAttribute("aria-label") ?? b?.textContent?.trim() ?? "";
  }, sel);

journey("phone: Sections and the four named reading tools share one bar and keep their own taps", async (page) => {
  // A separate floating ring could cover the Note button or intercept a tap on the source underneath it.
  await phoneSource(page, TESTING);
  const tools = page.locator(".phone-tools");
  // phoneReaderReady waits for the text, which can arrive before the push finishes.
  await until("the toolbar has slid fully into view", () => tools.evaluate((bar) => Math.abs(bar.getBoundingClientRect().left) < 0.5));
  const labels = await tools.locator("button").allTextContents();
  if (!/^Sections\|Collected [1-9]\d*\|Note\|Questions\|Find$/.test(labels.join("|"))) throw new Error(`Reading tools: ${labels.join("|")}`);
  for (const width of [390, 320, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const problems = await tools.evaluate((bar, large) => {
      document.documentElement.style.setProperty("--type", large ? String(28 / 17) : "1");
      document.documentElement.style.setProperty("--bold", large ? "1" : "0");
      const r = bar.getBoundingClientRect();
      const bad = Math.abs(r.width - innerWidth) > 1 || r.bottom !== innerHeight ? ["bar"] : [];
      for (const button of bar.querySelectorAll("button")) {
        const b = button.getBoundingClientRect();
        const middle = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        if (!button.querySelector("svg") || b.width < 44 || b.height < 44 || b.left < 0 || b.right > innerWidth ||
            b.top < r.top || b.bottom > r.bottom || !button.contains(middle) || button.scrollWidth > button.clientWidth + 1) bad.push(button.textContent!);
      }
      return bad;
    }, width !== 390);
    if (problems.length) throw new Error(`Reading tools at ${width}pt: ${problems.join(", ")}`);
  }
  const sections = tools.getByRole("button", { name: /Sections$/ });
  await sections.locator("circle[stroke-dashoffset]").waitFor({ state: "attached" });
  await tap(page, sections);
  await page.getByRole("dialog", { name: "Sections" }).waitFor();
  if ((await sections.getAttribute("aria-expanded")) !== "true") throw new Error("Sections did not expand");
}, "phone");

journey("phone: a source he has started keeps its prequestions a tap away in the bottom bar, and a question goes back to the block (D179)", async (page) => {
  // The Mac's Reading for chip is a hover card in the toolbar; the phone had no way to them once a screen down.
  const q = "What makes a retrieval attempt more useful?";
  await phoneSource(page, TESTING);
  const chip = page.locator(".phone-tools").getByRole("button", { name: /^Reading for 3 questions$/ });
  await chip.waitFor();
  if ((await page.locator(".preq-head").getAttribute("aria-expanded")) === "true") await tap(page, page.locator(".preq-head"));
  await page.locator(".reader-scroll").first().evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
  await tap(page, chip);
  const sheet = page.getByRole("dialog", { name: "What you’re reading for" });
  await tap(page, sheet.getByRole("button").filter({ hasText: q }));
  await sheet.waitFor({ state: "detached" });
  await until("the block is open and the question in view", async () =>
    (await page.locator(".preq-head").getAttribute("aria-expanded")) === "true" &&
    (await page.locator(".preq-q").filter({ hasText: q }).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })));
}, "phone");

journey("phone: an Undo toast in a source leaves all the reading tools their taps", async (page) => {
  // The toast sat on the bar for its six seconds: a tap on Collected, Note or Find hit the toast.
  await phoneSource(page, TESTING);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Skills" }));
  await tap(page, page.locator('.action-sheet button[aria-checked="false"]'));
  await Bun.sleep(400); // the tick lets the sheet down
  if (await page.locator(".action-sheet").count()) await page.touchscreen.tap(195, 40);
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  // The change itself says nothing on the iPhone (D398): the toast is what a shake took back.
  await page.keyboard.press("Meta+z");
  await page.locator(".toasts").filter({ hasText: "Undone" }).waitFor();
  for (const [sel, want] of [[".phone-tools .collected-chip", /collected/i], [".phone-tools .phone-note-tool", /Note/], [".phone-tools [aria-label='Find in source']", /^Find in source$/], [".read-sections", /Sections$/]] as const) {
    const got = await tappedAt(page, sel);
    if (!want.test(got)) throw new Error(`a tap on ${sel} lands on “${got}” while the toast shows`);
  }
  // On the note page the bar is gone: the toast comes back down instead of floating over the note.
  await tap(page, page.locator(".phone-tools .phone-note-tool"));
  await page.locator(".reader.noting").waitFor();
  await until("the toast sits at the foot over the note page", async () => {
    const r = await page.locator(".toasts").boundingBox();
    return !!r && 844 - (r.y + r.height) <= 24;
  });
}, "phone");

journey("phone: a relaunch with a source's Collected page open comes back to it", async (page) => {
  // The page beside the source wasn't kept: a relaunch showed the note page in its place.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const collected = page.locator('aside.mynotes[aria-label="Collected"]');
  await collected.waitFor();
  await page.reload();
  await phoneReaderReady(page);
  await until("Collected is the page beside the source again", async () => (await collected.count()) === 1 && (await page.locator(".reader.noting").count()) === 1);
}, "phone");

journey("phone: a section jumped to leaves Back to where you were above the reading tools, a 44pt tap that goes back and is gone (D375)", async (page) => {
  await phoneSource(page, AGENTS);
  const scroll = page.locator(".phone-source .reader-scroll");
  const top = () => scroll.evaluate((el) => Math.round(el.scrollTop));
  await scroll.evaluate((el) => el.scrollTo(0, 240));
  await Bun.sleep(600);
  const from = await top();
  const chip = page.locator(".way-back");
  if (await chip.count()) throw new Error("a short scroll brought up Back to where you were");
  await tap(page, page.locator(".read-sections"));
  await tap(page, page.locator(".sections-sheet .pick-row").last());
  await chip.waitFor();
  await Bun.sleep(400);
  await fits44(page, ".way-back", "Back to where you were");
  await until("the chip's middle is the chip", async () => /Back to where you were/.test(await tappedAt(page, ".way-back")));
  await until("Sections keeps its tap", async () => /Sections$/.test(await tappedAt(page, ".read-sections")));
  await tap(page, chip);
  await until("the chip goes back to where he was", async () => Math.abs((await top()) - from) < 4);
  await until("and is gone", async () => !(await chip.count()));
}, "phone");

journey("phone: the small controls of a source answer a 44pt touch", async (page) => {
  // Apple's minimum: a link under a question, the original-site link, Sections without a heading, a highlight's
  // note field and the closing card's buttons were 17 to 42pt.
  const fits = (sel: string, what: string) => fits44(page, sel, what);
  await phoneSource(page, AGENTS);
  await fits(".doc-head .source", "the original-site link");
  // Its 44pt reach takes no room: the link sits on the byline's line beside the date (it sat 4pt low), or, when the
  // byline fills the line, starts the next one flush with it (it was indented 14pt).
  const byline = async (width: number) => {
    await page.locator(".doc-head .chips").evaluate((el, w) => ((el as HTMLElement).style.width = w), width ? `${width}px` : "");
    return page.evaluate(() => {
      const box = (sel: string) => document.querySelector(`.doc-head ${sel}`)!.getBoundingClientRect();
      const [when, source, name] = [box(".when"), box(".source"), box(".by")];
      return { off: source.y + source.height / 2 - (when.y + when.height / 2), indent: source.x + 4 - name.x };
    });
  };
  const wide = await byline(1000);
  if (Math.abs(wide.off) > 1) throw new Error(`the original-site link sits ${wide.off.toFixed(1)}pt off the byline's line`);
  const narrow = await byline(0);
  if (narrow.off < 10 || Math.abs(narrow.indent) > 1) throw new Error(`the wrapped original-site link sits ${narrow.indent.toFixed(1)}pt from the byline's start`);
  await fits(".read-sections", "Sections");
  await tap(page, page.getByRole("button", { name: "Back" }));
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await fits(".qp-sub .qp-link", "Asked here");
  await tap(page, page.locator("aside.mynotes button").filter({ hasText: "after one week" }));
  await page.locator(".popup .field").waitFor();
  await fits(".popup .field", "the highlight's note field");
  // With a Question on it too, each label stands on the first line of its own field: they stood 7 pt above (month rehearsal, book M39).
  if (await page.locator(".popup .highlight-fields label").count() < 2) await tap(page, page.locator(".popup").getByRole("button", { name: /^Question/ }));
  await page.locator(".popup .highlight-fields label").nth(1).waitFor();
  const off = await page.locator(".popup .highlight-fields label").evaluateAll((ls) => ls.map((l) => {
    const middle = (e: Element) => { const s = getComputedStyle(e); return e.getBoundingClientRect().top + parseFloat(s.paddingTop) + parseFloat(s.borderTopWidth) + (parseFloat(s.lineHeight) || e.getBoundingClientRect().height) / 2; };
    return Math.round((middle(l.querySelector("span")!) - middle(l.querySelector("textarea")!)) * 10) / 10;
  }));
  if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: `${process.env.ORE_E2E_SHOT}.png` });
  if (off.some((x) => Math.abs(x) > 2)) throw new Error(`the popup's labels stand off their fields' first lines: ${off.join(", ")} pt`);
  await page.touchscreen.tap(195, 120);
  await page.locator(".popup").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  await tap(page, page.getByRole("button", { name: "Just mark done" }));
  // The closing card's foot, not the first step's (its "Just mark done" is a .quiz-foot button too, gone a moment later).
  await page.locator(".quiz-done").waitFor();
  await fits(".quiz-foot button", "the closing card's Done");
}, "phone");

/** Every row of the open bottom sheet that something else covers somewhere across its width (the reader's bar or
 *  pill, a toast): a touch there would not reach the row. */
const coveredRows = (page: Page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('[role="dialog"].sheet, [role="dialog"].review-pick');
    if (!sheet) return ["no sheet is open"];
    return [...sheet.querySelectorAll<HTMLElement>(".pick-row")].flatMap((row) => {
      const r = row.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) return [];
      const y = r.top + r.height / 2;
      const off = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => r.left + r.width * f).filter((x) => !row.contains(document.elementFromPoint(x, y)));
      // Where the row and its sheet were says which it was: a sheet still on its way up, one taller than the screen, or something over it (F1405).
      const s = sheet.getBoundingClientRect();
      const where = `row ${Math.round(r.top)} to ${Math.round(r.bottom)}, sheet ${Math.round(s.top)} to ${Math.round(s.bottom)} (${getComputedStyle(sheet).transform}), screen ${innerHeight}, ${sheet.querySelectorAll(".pick-row").length} rows`;
      return off.length ? [`${row.textContent?.trim()} (at x ${off.map(Math.round).join(", ")}: ${document.elementFromPoint(off[0]!, y)?.className}; ${where})`] : [];
    });
  });

journey("phone: a bottom sheet covers the reader's bar, the pill and a toast", async (page) => {
  // Source actions opened under the reader's floating bar, which hid part of its last rows (Archive).
  await phoneSource(page, TESTING);
  const check = async (what: string) => {
    // The sheet rises for 300ms (D331): a fixed wait of the same length can sample it still moving under load (it did on #475).
    await atRest(page.locator('[role="dialog"].sheet, [role="dialog"].review-pick, .overlay'));
    const covered = await coveredRows(page);
    if (covered.length) throw new Error(`${what}: rows under something else: ${covered.join("; ")}`);
  };
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await page.locator(".action-sheet").waitFor();
  await check("Source actions");
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Skills" }));
  await tap(page, page.locator('.action-sheet button[aria-checked="false"]'));
  await Bun.sleep(400); // the tick lets the sheet down
  if (await page.locator(".action-sheet").count()) await page.touchscreen.tap(195, 40);
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await page.keyboard.press("Meta+z");
  await page.locator(".toasts").filter({ hasText: "Undone" }).waitFor();
  // Again while that toast still shows (six seconds): the sheet is over it.
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await page.locator(".action-sheet").waitFor();
  if (!(await page.locator(".toasts").filter({ hasText: "Undone" }).count())) throw new Error("the toast went before the sheet opened");
  await check("Source actions, with a toast showing");
  await page.touchscreen.tap(195, 40);
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await tap(page, page.locator(".read-sections"));
  await page.locator(".sections-sheet").waitFor();
  await check("Sections");
  await page.touchscreen.tap(195, 40);
  await page.locator(".sections-sheet").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Back" }));
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Start review" }).first());
  await page.locator(".review-pick").waitFor();
  await check("What to review");
}, "phone");

journey("phone: a key point being typed survives a relaunch, and goes when the text under it changed", async (page) => {
  await phoneSource(page, TESTING);
  // F1547: the study action opens the field even if he folded its group last time.
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const points = page.getByRole("button", { name: "Key points", exact: true });
  await tap(page, points);
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Add a key point here" }));
  const field = page.getByRole("textbox", { name: "Key point" });
  await until("Key point unfolds its group and focuses the field", () => page.locator(".cp-input:focus").isVisible());
  await page.keyboard.type("Retrieval beats rereading after a week");
  await Bun.sleep(500);
  await page.reload();
  await until("the line comes back after a relaunch", async () => (await field.inputValue().catch(() => "")) === "Retrieval beats rereading after a week");
  // Left on the source, it waits for its field: opening Collected later brings it back, and so does Add a key point here.
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  await page.locator(".reader:not(.noting)").waitFor();
  await page.reload();
  await phoneReaderReady(page);
  await Bun.sleep(300);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await page.locator('aside.mynotes[aria-label="Collected"]').waitFor();
  await until("opening Collected brings it back", async () => (await field.inputValue().catch(() => "")) === "Retrieval beats rereading after a week");
  await tap(page, points);
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  await page.reload();
  await phoneReaderReady(page);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  if (await points.getAttribute("aria-expanded") !== "false") throw new Error("opening Collected undid his fold");
  await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Add a key point here" }));
  await until("Add a key point here brings it back", async () => (await field.inputValue().catch(() => "")) === "Retrieval beats rereading after a week");
  await macChanges((lib) => itemFile(lib, "the-testing-effect", "doc.md"), "# The Testing Effect: Why Retrieval Beats Rereading\n", "# The Testing Effect: Why Retrieval Beats Rereading\n\nA new opening paragraph the Mac added.\n", async () => {
    await page.reload();
    await phoneReaderReady(page);
    await Bun.sleep(800);
    if (await field.count()) throw new Error("the line came back over text that changed under its anchor");
    await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Add a key point here" }));
    await field.waitFor();
    if (await field.inputValue()) throw new Error("the line came back over text that changed under its anchor");
  });
}, "phone");

journey("phone: a picture in a source opens over the whole screen, and a tap puts it back (Books)", async (page) => {
  await phoneSource(page, AGENTS);
  const img = page.locator(".phone-reader .doc img").first();
  await until("the saved picture loads from the library", () => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0));
  await tap(page, img);
  const big = page.locator(".figure-view img");
  await pictureOpen(page);
  await until("it opens edge to edge", async () => Math.round((await big.boundingBox())?.width ?? 0) === 390);
  await page.touchscreen.tap(195, 120);
  await page.locator(".figure-view").waitFor({ state: "detached" });
  if ((await img.evaluate((i: HTMLElement) => i.style.visibility)) === "hidden") throw new Error("the picture in the text stayed hidden after closing");
}, "phone");

journey("phone: a selection handle held at the bottom of the screen turns the page after a moment and the selection runs on (Books)", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const md = longPassages("Passages on the phone");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "Passages on the phone", body: md.slice(md.indexOf("Passage 1 ")) })).dir, async () => {
    await phoneSource(page, "Passages on the phone");
    await page.locator(".phone-reader .doc p", { hasText: "Passage 40 " }).waitFor();
    await page.waitForTimeout(400);
    const pane = page.locator(".phone-reader .reader-scroll");
    const top = () => pane.evaluate((e) => e.scrollTop);
    const was = await top();
    // As iOS's handles move it: a word selected, then the selection's end dragged down to a word at the bottom of the screen.
    const start = await page.evaluate(() => {
      const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
      const ps = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")];
      const p = ps.find((p) => p.getBoundingClientRect().top > b.top + b.height / 2)!;
      const t = p.firstChild as Text;
      getSelection()!.setBaseAndExtent(t, 0, t, 7);
      return Number(p.textContent!.match(/Passage (\d+)/)![1]);
    });
    await page.waitForTimeout(150); // a change of its own: a new selection alone never turns the page
    // The word the handle is dragged to must be there to drag to: as the first phone journey of a CI shard, on a
    // phone build just started, nothing answered at that point yet and the drag below threw on null (F475).
    let under = "";
    await until("there is text at the foot of the reader to drag the handle to", async () => {
      under = await page.evaluate(() => {
        const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
        const end = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")].find((q) => q.getBoundingClientRect().bottom > b.bottom - 40);
        if (!end) return "no paragraph reaches the reader's foot";
        const [x, y] = [end.getBoundingClientRect().left + 20, Math.min(end.getBoundingClientRect().bottom, b.bottom) - 30];
        if (document.caretRangeFromPoint(x, y)) return "";
        const at = document.elementFromPoint(x, y);
        return `no text at ${Math.round(x)},${Math.round(y)} (window ${innerWidth}×${innerHeight}, reader ends at ${Math.round(b.bottom)}): ${at ? `${at.tagName}.${at.className}` : "nothing there"}`;
      });
      return !under;
    }, 5000).catch((e) => { throw new Error(`${(e as Error).message}: ${under}`); });
    const from = await page.evaluate((n) => {
      const b = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!.getBoundingClientRect();
      const ps = [...document.querySelectorAll<HTMLElement>(".phone-reader .doc p")];
      const t = ps.find((p) => p.textContent!.startsWith(`Passage ${n} `))!.firstChild as Text;
      const end = ps.find((q) => q.getBoundingClientRect().bottom > b.bottom - 40)!;
      const x = end.getBoundingClientRect().left + 20;
      const y = Math.min(end.getBoundingClientRect().bottom, b.bottom) - 30;
      const c = document.caretRangeFromPoint(x, y);
      // No text under the point (F475, once on CI): say where it was and what was there.
      if (!c) throw new Error(`no text at ${Math.round(x)},${Math.round(y)}: window ${innerWidth}×${innerHeight}, pane ${Math.round(b.top)} to ${Math.round(b.bottom)}, paragraph ${Math.round(end.getBoundingClientRect().top)} to ${Math.round(end.getBoundingClientRect().bottom)}, on top there: ${document.elementFromPoint(x, y)?.className ?? "nothing"}`);
      // A button under the handle can also return a caret, but the selection must stay in the text.
      if (!end.closest(".doc")!.contains(c.startContainer))
        throw new Error(`the selection ends in ${document.elementFromPoint(x, y)?.outerHTML.slice(0, 100)} at ${x},${y}`);
      getSelection()!.setBaseAndExtent(t, 0, c.startContainer, c.startOffset);
      // When the page first moves, read frame by frame: the highlight bar comes up 300 ms in, and once moved the page then.
      const pane = document.querySelector<HTMLElement>(".phone-reader .reader-scroll")!;
      const [at, top] = [performance.now(), pane.scrollTop];
      (window as { moved?: Promise<number> }).moved = new Promise((done) => {
        const look = () => (pane.scrollTop !== top || performance.now() - at > 3000 ? done(performance.now() - at) : void requestAnimationFrame(look));
        look();
      });
      return { n, last: Number(end.textContent!.match(/Passage (\d+)/)![1]) };
    }, start);
    const moved = await page.evaluate(() => (window as { moved?: Promise<number> }).moved!);
    if (moved < 650) throw new Error(`the page moved ${Math.round(moved)} ms after the handle did, before any pause`);
    await until("held at the bottom, the page turns", async () => (await top()) > was + 300, 3000);
    await page.waitForTimeout(500);
    const sel = await page.evaluate(() => getSelection()!.toString());
    if (!sel.startsWith(`Passage ${from.n} `) || !sel.includes(`Passage ${from.last + 2} `)) throw new Error(`the selection didn't run on with the page: “${sel.slice(0, 60)}…${sel.slice(-60)}”`);
    // Its handle held still sends nothing, so it can't be told from a lifted finger: one turn per move, never a run to the end.
    const turned = await top();
    await page.waitForTimeout(1500);
    if ((await top()) !== turned) throw new Error("the page kept turning by itself after one turn, with no move of the handle");
  });
}, "phone");

journey("phone: the highlight bar waits for a long press to lift (F2374)", async (page) => {
  // A long press held a second on a word low on the screen: the bar came up under the finger still down, the lift
  // landed on the bar, and iOS ran the selection from the word back to the start of the text.
  await phoneSource(page, TESTING);
  await slid(page);
  await finger(page, "touchstart", 120, 600);
  await page.evaluate(() => {
    const t = document.createTreeWalker(document.querySelector(".phone-reader .doc p")!, NodeFilter.SHOW_TEXT).nextNode() as Text;
    getSelection()!.setBaseAndExtent(t, 0, t, t.data.indexOf(" "));
  });
  await page.waitForTimeout(800);
  const bar = page.locator(".touch-highlight");
  if (await bar.count()) throw new Error("the highlight bar came up under a finger still held down");
  await finger(page, "touchend", 120, 600);
  await bar.waitFor();
}, "phone");

journey("phone: a word selected where the highlight bar shows is moved clear of it, its end handle too (F2374)", async (page) => {
  // A long press on a word low on the screen: the bar with the four kinds came up over the word and its handles,
  // so the selection couldn't be seen or changed, and a second press there made a highlight.
  await phoneSource(page, TESTING);
  const pane = page.locator(".phone-reader .reader-scroll");
  await slid(page);
  const was = await pane.evaluate((e) => e.scrollTop);
  // The system's selection, as a long press leaves it: the word 100 pt above the screen's foot, where the bar is drawn.
  const select = (up: number) => page.evaluate((up) => {
    const doc = document.querySelector(".phone-reader .doc")!;
    for (let y = innerHeight - up; y > innerHeight - up - 24; y -= 4) {
      for (let x = 40; x < innerWidth - 40; x += 20) {
        const c = document.caretRangeFromPoint(x, y);
        const t = c?.startContainer;
        if (!c || !(t instanceof Text) || !doc.contains(t)) continue;
        const from = t.data.lastIndexOf(" ", c.startOffset - 1) + 1;
        const to = t.data.indexOf(" ", c.startOffset) < 0 ? t.data.length : t.data.indexOf(" ", c.startOffset);
        if (to - from < 2) continue;
        getSelection()!.setBaseAndExtent(t, from, t, to);
        return getSelection()!.toString();
      }
    }
    return "";
  }, up);
  const word = await select(100);
  if (!word.trim()) throw new Error("no word under the bar's place to select");
  const bar = page.locator(".touch-highlight");
  await bar.waitFor();
  let gap = 0;
  await until("the selected word and its end handle sit above the bar", async () => {
    gap = await page.evaluate(() => {
      const rects = [...getSelection()!.getRangeAt(0).getClientRects()];
      return document.querySelector(".touch-highlight")!.getBoundingClientRect().top - rects[rects.length - 1]!.bottom;
    });
    return gap >= 20;
  }, 3000).catch(() => { throw new Error(`the bar covers the selection: its end is ${Math.round(-gap)} pt under the bar's top (20 pt above it leaves the handle free)`); });
  if (!(await bar.isVisible())) throw new Error("the bar went away as the page moved");
  if ((await page.evaluate(() => getSelection()!.toString())) !== word) throw new Error("the selection changed as the page moved");
  if ((await pane.evaluate((e) => e.scrollTop)) <= was) throw new Error("the page didn't move the word up");
  // Its end handle dragged down two lines, under the bar again: the page stays, or it would run on under his finger.
  let moved = -1;
  await until("the page has come to rest", async () => {
    const at = moved;
    moved = await pane.evaluate((e) => e.scrollTop);
    return at === moved;
  });
  await page.evaluate(() => {
    const sel = getSelection()!;
    const top = document.querySelector(".touch-highlight")!.getBoundingClientRect().top;
    const walk = document.createTreeWalker(document.querySelector(".phone-reader .doc")!, NodeFilter.SHOW_TEXT);
    walk.currentNode = sel.focusNode!;
    const r = document.createRange();
    for (let t = walk.currentNode as Text | null, from = sel.focusOffset; t; t = walk.nextNode() as Text | null, from = 0) {
      for (let i = from + 1; i <= t.data.length; i += 4) {
        r.setStart(t, i - 1);
        r.setEnd(t, i);
        const box = r.getClientRects()[0];
        if (box && box.width > 0 && box.bottom > top) return sel.setBaseAndExtent(sel.anchorNode!, sel.anchorOffset, t, i);
      }
    }
  });
  await bar.waitFor();
  await page.waitForTimeout(600);
  const under = await page.evaluate(() => [...getSelection()!.getRangeAt(0).getClientRects()].at(-1)!.bottom + 24 - document.querySelector(".touch-highlight")!.getBoundingClientRect().top);
  if (under <= 0) throw new Error("the dragged end isn't under the bar: this checks nothing");
  if ((await pane.evaluate((e) => e.scrollTop)) !== moved) throw new Error("the page moved under a handle he dragged");
  // A word higher up stays where it is.
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await bar.waitFor({ state: "detached" });
  const top = await pane.evaluate((e) => e.scrollTop);
  if (!(await select(Math.round(844 / 2))).trim()) throw new Error("no word mid-screen to select");
  await bar.waitFor();
  await page.waitForTimeout(600);
  if ((await pane.evaluate((e) => e.scrollTop)) !== top) throw new Error("the page moved under a selection the bar doesn't cover");
}, "phone");

journey("phone: a video stays pinned under the top bar while its transcript scrolls", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const lines = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the talk, long enough to wrap onto a second line on a phone.`);
  const vtt = "WEBVTT\n\n" + lines.map((l, i) => `00:${String(i).padStart(2, "0")}:00.000 --> 00:${String(i).padStart(2, "0")}:30.000\n${l}\n`).join("\n");
  const body = lines.map((l, i) => `[${String(i).padStart(2, "0")}:00] ${l}`).join("\n\n");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "youtube", title: "A pinned talk", url: "https://www.youtube.com/watch?v=pinnedTalk1", body, source: { ext: "vtt", data: vtt } })).dir, async () => {
    await phoneSource(page, "A pinned talk");
    const pin = page.locator(".player-pin");
    await pin.waitFor();
    await page.locator(".phone-reader .reader-scroll").evaluate((el) => (el.scrollTop = 900));
    await until("the player sits just under the top bar", async () => {
      const y = (await pin.boundingBox())?.y ?? -1;
      return y >= 43 && y <= 48;
    });
  });
}, "phone");

journey("phone: Source actions renames a source and edits its author in place", async (page) => {
  await phoneSource(page, TESTING);
  const action = async (name: RegExp) => {
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet button").filter({ hasText: name }));
  };
  await action(/^Rename/);
  const title = page.locator(".doc-head .title-edit");
  await title.waitFor();
  const size = await title.evaluate((e) => getComputedStyle(e).fontSize);
  if (size !== "26px") throw new Error(`the title field is ${size}, not the title's 26px`);
  await title.fill("Retrieval beats rereading");
  await page.keyboard.press("Enter");
  await page.locator(".doc-head h1").filter({ hasText: "Retrieval beats rereading" }).waitFor();
  await action(/author/);
  const author = page.locator(".doc-head .author-edit");
  await author.fill("A. Researcher");
  await page.keyboard.press("Enter");
  await page.locator(".doc-head .by").filter({ hasText: "A. Researcher" }).waitFor();
}, "phone");

journey("phone: a PDF's own page opens from Source actions, turns, and Back returns to the text", async (page) => {
  const pdf = join(import.meta.dir, "../../../../packages/core/test/fixtures/intake/files/textbook.pdf");
  await phoneWith(page, async () => {
    const r = JSON.parse(await $`bun ${join(import.meta.dir, "../../../../packages/cli/src/ore.ts")} add ${pdf} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB, ORE_NO_ENRICH: "1" }).text()) as { path: string };
    return join(PHONE_LIB, r.path, "..");
  }, async () => {
    await phoneSource(page, "Chapter 1");
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    const row = page.locator(".action-sheet button").filter({ hasText: "Original page" });
    if (!(await row.locator("svg").count())) throw new Error("Original page has no icon, unlike the rows around it"); // month rehearsal, science M11
    await tap(page, row);
    await page.locator(".original canvas[data-page]").waitFor({ timeout: 15000 });
    const pager = page.locator(".original-pager span");
    const at = await pager.textContent();
    await fits44(page, "[aria-label='Next page']", "Next page");
    await tap(page, page.getByRole("button", { name: "Next page" }));
    await until("Next page turns it", async () => (await pager.textContent()) !== at);
    await tap(page, page.locator(".phone-back").filter({ hasText: "Source" }));
    await until("Back returns to the text", async () => !(await page.locator(".phone-reader .reader").evaluate((e) => e.classList.contains("noting"))));
  });
}, "phone");

journey("phone: Search finds a source by its author (F337)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Search" }));
  await page.locator("[cmdk-input]").fill("Barry Zhang");
  await page.locator("[cmdk-item]").filter({ hasText: AGENTS }).first().waitFor();
}, "phone");

// —— the iPhone's native feel (D331, F402) ——

/** Every scroller on screen a finger could move: whether iOS would let it give at its ends (the rubber band), and
 *  whether it scrolls at all. iOS only bounces a scroller that has somewhere to go. */
const scrollers = (page: Page, within: string) =>
  page.evaluate((within) =>
    [...document.querySelectorAll<HTMLElement>(`${within}, ${within} *`)]
      .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.clientHeight > 200 && el.checkVisibility())
      .map((el) => ({ name: el.className.toString().split(" ")[0]!, gives: getComputedStyle(el).overscrollBehaviorY !== "none", scrolls: el.scrollHeight > el.clientHeight })), within);

journey("phone: every page gives at its top and bottom as iOS's own do, a short one too (F402)", async (page) => {
  // The Mac's "no overscroll" rule reached the phone's reader and Review, and a list shorter than the screen had
  // nowhere to go, so iOS gave it no rubber band at all.
  const check = async (where: string, within: string) => {
    await until(`${where} has a page to scroll`, async () => (await scrollers(page, within)).length > 0);
    const stiff = (await scrollers(page, within)).filter((s) => !s.gives || (/^(phone-page|review-body)$/.test(s.name) && !s.scrolls));
    if (stiff.length) throw new Error(`${where}: no rubber band on ${stiff.map((s) => `${s.name}${s.gives ? " (nowhere to scroll)" : " (overscroll off)"}`).join(", ")}`);
  };
  await check("Today", ".phone-root");
  await phoneTab(page, "Sources");
  await tap(page, page.getByRole("button", { name: "Archive", exact: true }));
  await check("Archive, a list shorter than the screen", ".phone-sublist");
  await tap(page, page.getByRole("button", { name: "Sources", exact: true }));
  await phoneSource(page, TESTING);
  await check("A source", ".phone-source");
  await tap(page, page.locator(".phone-full .phone-back"));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: /^Start review/ }));
  const go = page.locator(".review-pick .home-go");
  if (await go.count()) await tap(page, go);
  await page.locator(".phone-full .review-body").waitFor();
  await check("Review", ".phone-full");
}, "phone");

journey("phone: a light page is light up behind the clock, not a dark strip over it (Codex native scout)", async (page) => {
  await page.evaluate(() => localStorage.setItem("ore.page", "light"));
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await phoneSource(page, TESTING);
  // The web view's own page shows behind the clock and past the top in a rubber band; it was the app's dark.
  const [html, body, doc] = await page.evaluate(() => [document.documentElement, document.body, document.querySelector(".phone-source .reader-pane")!].map((e) => getComputedStyle(e).backgroundColor));
  if (html !== doc || body !== doc) throw new Error(`under a light page (${doc}) the web view's page is ${html} / ${body}`);
  // The strip the source paints over the safe area, under the clock, was the app's dark on top of all that (Codex verify 2026-11-20).
  const strip = await page.evaluate(() => getComputedStyle(document.querySelector(".phone-source")!, "::before").backgroundColor);
  if (strip !== doc) throw new Error(`under a light page (${doc}) the strip behind the clock is ${strip}`);
  await tap(page, page.getByRole("button", { name: "Back", exact: true }).first());
  await until("back on Today, the page under it is the app's dark again", async () => (await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)) !== doc);
}, "phone");

journey("phone: Bold Text in iOS makes Ore's text heavier, a row's words and a title alike (F409)", async (page) => {
  // Only the clock got bolder: the web view's text doesn't follow it, so the app sets --bold from what iOS says.
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  const weights = () => page.evaluate(() => [".phone-settings h1", ".phone-settings .settings-row-text, .phone-settings p"].map((q) => Number(getComputedStyle(document.querySelector(q)!).fontWeight)));
  const [title, words] = await weights();
  await page.evaluate(() => document.documentElement.style.setProperty("--bold", "1"));
  const [boldTitle, boldWords] = await weights();
  if (!(boldWords! >= words! + 100 && boldTitle! > title!)) throw new Error(`under Bold Text the words weigh ${words} → ${boldWords}, the title ${title} → ${boldTitle}`);
  await page.evaluate(() => document.documentElement.style.setProperty("--bold", "0"));
  if ((await weights())[1] !== words) throw new Error("Bold Text turned off left the text heavy");
}, "phone");

// F451: the Collected page beside a source had Back and no title, where Sources and Settings name themselves.
journey("phone: a source's Collected page has its title, as Sources and Settings do (F451)", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const collected = page.locator('aside.mynotes[aria-label="Collected"]');
  await collected.waitFor();
  await collected.getByRole("heading", { level: 1, name: "Collected" }).waitFor();
}, "phone");

journey("phone: a new question in Collected is typed in place, with no line over it and no box (F578)", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const collected = page.locator('aside.mynotes[aria-label="Collected"]');
  await collected.waitFor();
  await tap(page, collected.getByRole("button", { name: "Ask a question" }));
  await askFieldIsPlain(page, collected);
  await page.keyboard.press("Escape");
}, "phone");

// F2012
journey("phone: a correction to a saved answer shows when its question folds and opens, and one left typing is saved by the fold (Codex UX sweep 2)", async (page) => {
  const q = `Bus question ${Date.now() % 100000}`;
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Questions");
  await tap(page, page.getByRole("button", { name: "Add a question" }));
  await page.getByRole("textbox", { name: "New question" }).fill(q);
  await page.keyboard.press("Enter");
  const head = page.getByRole("button", { name: q, exact: true });
  await tap(page, head);
  await page.getByRole("textbox", { name: `Your answer to ${q}` }).fill("First answer");
  await tap(page, page.getByRole("button", { name: "Save", exact: true }));
  await page.getByRole("button", { name: "Edit: First answer" }).waitFor();
  // Saved with Return, then folded and opened: the correction shows, not the answer before it.
  await tap(page, page.getByRole("button", { name: "Edit: First answer" }));
  await page.getByRole("textbox", { name: "Edit this part of your answer" }).fill("Saved correction");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Edit: Saved correction" }).waitFor();
  await tap(page, head);
  await tap(page, head);
  await page.getByRole("button", { name: "Edit: Saved correction" }).waitFor({ timeout: 3000 });
  // Typed and left by folding the question: a tap away saves it (D211).
  await tap(page, page.getByRole("button", { name: "Edit: Saved correction" }));
  await page.getByRole("textbox", { name: "Edit this part of your answer" }).fill("Folded correction");
  await tap(page, head);
  await tap(page, head);
  await page.getByRole("button", { name: "Edit: Folded correction" }).waitFor({ timeout: 3000 });
  // A scroll to the answer puts the right edge under WebKit's scroll bar.
  await head.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await fits44(page, '.phone-sheet [aria-label="Add a question"]', "Add a question after scrolling");
  await tap(page, page.locator(".phone-sheet").getByRole("button", { name: "Close" }));
  await page.locator(".phone-sheet").waitFor({ state: "detached" });
  await skillSheet(page, "Sources");
  await fits44(page, '.phone-sheet [aria-label="Add a source to Learning"]', "Add a source");
}, "phone");

journey("phone: a long press on a Collected row opens its actions (Codex UX sweep 3)", async (page) => {
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const collected = page.locator('aside.mynotes[aria-label="Collected"]');
  await collected.waitFor();
  const row = collected.locator(".cp-row").first();
  await row.waitFor();
  await hold(page, row);
  await page.getByRole("menuitem").first().waitFor({ timeout: 3000 });
  await page.keyboard.press("Escape");
}, "phone");

journey("phone: a book's publisher pages sit under one shut row a finger can hit, and a tap on its cover opens it (D354)", async (page) => {
  const epub = join(import.meta.dir, "../../../../packages/core/test/fixtures/intake/files/front-matter.epub");
  await phoneWith(page, async () => {
    const r = JSON.parse(await $`bun ${join(import.meta.dir, "../../../../packages/cli/src/ore.ts")} add ${epub} --no-enrich --json`.env({ ...process.env, ORE_LIBRARY: PHONE_LIB, ORE_NO_ENRICH: "1" }).text()) as { path: string };
    return join(PHONE_LIB, r.path, "..");
  }, async () => {
    await phoneSource(page, "The Slow Lamp");
    const row = page.locator(".phone-reader .front-head").first();
    const body = page.locator(".phone-reader .front-body").first();
    await row.waitFor();
    await fits44(page, ".phone-reader .front-head", "Front matter");
    if (await body.isVisible()) throw new Error("the publisher's pages show before he opens them");
    await tap(page, row);
    await body.filter({ hasText: "Thank you for buying" }).waitFor();
    const wide = await page.locator(".phone-reader .reader-scroll").evaluate((e) => e.scrollWidth - e.clientWidth);
    if (wide > 1) throw new Error(`the open pages run ${wide}px past the screen's edge`);
    await tap(page, row);
    await until("a second tap shuts it", async () => !(await body.isVisible()));
    // The publisher's last pages, under the text: the same row.
    const end = page.locator(".phone-reader .front-head").last();
    await end.scrollIntoViewIfNeeded();
    const h = (await end.boundingBox())!.height;
    if (h < 44) throw new Error(`the Back matter row is ${h}pt tall`);
    await tap(page, end);
    await page.locator(".phone-reader .front-body").last().filter({ hasText: "A NOTE ABOUT THE AUTHOR" }).waitFor();
    await page.locator(".phone-reader .reader-scroll").evaluate((e) => (e.scrollTop = 0));
    const cover = page.locator(".phone-reader img.doc-thumb");
    await until("the cover has loaded", () => cover.evaluate((i: HTMLImageElement) => i.naturalWidth > 0));
    await tap(page, cover);
    await page.locator(".figure-view.open").waitFor();
  });
}, "phone");

journey("phone: Finish holds the questions it has no key points for: the recall is saved, they wait for the Mac, and the source stays in To read (F738)", async (page) => {
  // The phone asked them anyway: after an answer or "No idea" it said "Not checked here", with no key point or passage
  // to learn from (AI runs on the Mac, D78.3).
  await phoneSource(page, TESTING);
  await page.locator(".phone-source .reader-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(300);
  const finish = async () => {
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet button").filter({ hasText: /^Finish/ }));
  };
  await finish();
  await page.getByLabel("Free recall").fill("Testing yourself beats rereading, more so after a week.");
  await tap(page, page.locator(".quiz-go"));
  await page.locator(".quiz-done h2").filter({ hasText: /wait on your Mac/ }).waitFor({ timeout: 5000 });
  if (await page.getByText("Not checked here").count()) throw new Error("a question the phone can't check was asked");
  await tap(page, page.locator(".quiz-go"));
  await page.locator(".quiz-done").waitFor({ state: "detached" });
  // The Mac asks the questions: it is told where he read to, though he is still in the source here (month rehearsal, maker M22).
  await until("his place is in the library", () => page.evaluate(() => localStorage.getItem("ore.unsent") === "" && Object.keys(localStorage).some((k) => k.startsWith("ore.moved."))));
  // Still in To read: Finish is offered again (the Mac's asks the questions), and his recall is in the source note.
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await page.locator(".action-sheet button").filter({ hasText: /^Finish/ }).waitFor();
  // Esc goes to what holds the keys: pressed the frame before the sheet took them, it left the source (F747).
  await until("the sheet holds the keys", () => page.evaluate(() => !!document.activeElement?.closest(".action-sheet")));
  await page.keyboard.press("Escape");
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await tap(page, page.locator(".phone-tools button").filter({ hasText: "Note" }));
  await page.locator(".mynotes").filter({ hasText: "Testing yourself beats rereading" }).waitFor({ timeout: 5000 });
}, "phone");

journey("phone: after No idea in Finish, a tap on a missed key point opens its passage (F2449)", async (page) => {
  const { createItem, updateItemMeta } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as typeof import("../../../../packages/core/src/index.ts");
  const body = "Roots pull water in.\n\nLeaves let [0:12] water out, which draws more up.";
  const at = (exact: string) => ({ exact, prefix: "", suffix: "", start: body.indexOf(exact), end: body.indexOf(exact) + exact.length });
  const lib = { root: PHONE_LIB };
  await phoneWith(page, async () => {
    const item = await createItem(lib, { type: "article", title: "How plants drink", body });
    const points = [{ text: "Roots take it in", evidence: [at("Roots pull water in."), at("Leaves let")] }, { text: "Leaves draw it up", evidence: [at("Leaves let [0:12] water out, which draws more up.")] }];
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, prequestions: [{ q: "How does water climb a plant?", points }] }));
    return item.dir;
  }, async () => {
    await phoneSource(page, "How plants drink");
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet button").filter({ hasText: /^Finish/ }));
    await tap(page, page.getByRole("button", { name: "Skip to questions" }));
    await tap(page, page.getByRole("button", { name: "No idea" }));
    const second = page.locator(".quiz-points li").nth(1);
    await tap(page, second.locator(".quiz-point"));
    await until("the second point's passage is the one shown", async () => (await second.getAttribute("class"))!.includes("on"));
    // The panel covers the source: the passage's words are on it.
    await page.locator(".quiz-passage", { hasText: "Leaves let water out, which draws more up." }).waitFor();
  });
}, "phone");

journey("phone: a hold on a table's covered value offers its exercise, and one on an open value leaves iOS's own press alone, never an empty menu (real-use round 16)", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const body = "How the draw is made.\n\n| Setting | What it changes | Range |\n|---|---|---|\n| Temperature | How flat the odds are | 0 to 1.5 |\n| Top-p | How much of the tail stays | 0.8 to 1 |\n\nChange one at a time.";
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "Sampling on the phone", body })).dir, async () => {
    await phoneSource(page, "Sampling on the phone");
    const table = page.locator(".phone-reader .doc table");
    const rows = table.locator("tbody tr");
    // A finger sends the pointer's press before its touches, which `press` alone leaves out: the menu decides there whose press it is.
    const press = async (cell: Locator) => {
      await cell.dispatchEvent("pointerdown", { bubbles: true, pointerType: "touch" });
      await hold(page, cell);
    };
    // Words he can see are his to select: no menu of ours, empty or not.
    await press(rows.nth(0).locator("td").nth(1));
    await page.waitForTimeout(300);
    if (await page.getByRole("menu").count()) throw new Error("a hold on an open cell opened a menu over the words");
    await tap(page, table.locator("th").nth(1).getByRole("button", { name: "Cover this column" }));
    await until("the column is covered", async () => (await table.locator("td.covered").count()) === 2);
    // The second covered cell, held first: the menu is that cell's.
    await press(rows.nth(1).locator("td").nth(1));
    await page.getByRole("menuitem", { name: "Show", exact: true }).waitFor();
    await tap(page, page.getByRole("menuitem", { name: "Make an exercise of this cell" }));
    await page.locator(".toast", { hasText: "Exercise made" }).waitFor();
    await press(rows.nth(0).locator("td").nth(1));
    await tap(page, page.getByRole("menuitem", { name: "Show", exact: true }));
    await until("the held cell is the one shown", async () => (await table.locator("td.covered").count()) === 1 && !(await rows.nth(0).locator("td").nth(1).evaluate((td) => td.classList.contains("covered"))));
  });
}, "phone");

journey("phone: archiving the source he is reading hands focus to the Sources tab, and a redo says nothing (real-use round 20)", async (page) => {
  // The page that held focus went and focus fell to nothing; Redo raised the toast the change itself no longer shows (D398).
  await phoneSource(page, AGENTS);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: /^Archive/ }));
  await page.locator(".phone-reader").waitFor({ state: "detached" });
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return el?.matches(".phone-tabs [aria-current=page]") ? el.textContent : el?.tagName;
  });
  await until("focus is on the Sources tab", async () => (await focused()) === "Sources");
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone" }).waitFor();
  if ((await focused()) === "BODY") throw new Error("Undo of the archive left focus on nothing");
  await page.keyboard.press("Meta+Shift+z");
  await Bun.sleep(600);
  const loud = await page.locator(".toast").filter({ hasNotText: "Undone" }).filter({ hasText: /\S/ }).allInnerTexts();
  if (loud.length) throw new Error(`a redo raised a toast on the iPhone: ${loud.join(" | ")}`);
  await page.keyboard.press("Meta+z");
  // Back for the journeys after this one.
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li").filter({ hasText: AGENTS }).first().waitFor();
}, "phone");

journey("phone: a hold on a question in Collected has its actions, and Delete question asks first (real-use round 20)", async (page) => {
  // A question could be deleted only from its skill's page: where he found it, a hold did nothing.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".phone-tools .collected-chip"));
  const row = page.locator("aside.mynotes .qp-row").filter({ hasText: "Does this hold for kids?" });
  await hold(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Delete question" }));
  await page.getByRole("menuitem", { name: "Delete this question" }).waitFor();
  if (!(await row.count())) throw new Error("Delete question deleted it before he said he was sure");
  await page.touchscreen.tap(195, 60);
  await page.getByRole("menuitem").first().waitFor({ state: "detached" });
  await row.waitFor();
}, "phone");

journey("phone: Finish's card sits inside the screen, the source keeps its width under it, and closing it leaves him where he was (F1344, F1345)", async (page) => {
  // The Mac's card is 392 px wide at the reader's right and makes the source 420 px of room. On a 390 pt screen
  // the card hung 18 pt off the left edge, and the source, squeezed to no width, came back at its end.
  await phoneSource(page, TESTING);
  const text = page.locator(".phone-reader .reader-scroll");
  await text.evaluate((el) => (el.scrollTop = 500));
  await Bun.sleep(500);
  const at = () => text.evaluate((el) => Math.round(el.scrollTop));
  const was = await at();
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  const card = page.locator(".phone-reader .quiz");
  await card.waitFor();
  await Bun.sleep(600);
  const box = (await card.boundingBox())!;
  if (box.x < 0 || box.x + box.width > 390) throw new Error(`Finish's card runs from ${box.x} to ${box.x + box.width} on a 390 pt screen`);
  const wide = await page.locator(".phone-reader .doc").first().evaluate((el) => el.getBoundingClientRect().width);
  if (wide < 300) throw new Error(`under Finish's card the source is ${wide} pt wide`);
  if (await page.locator(".hidden-chip").count()) throw new Error("the end of “Source hidden while you answer” sticks out beside Finish's card");
  await tap(page, page.locator(".quiz-close"));
  await card.waitFor({ state: "detached" });
  await Bun.sleep(500);
  if (Math.abs((await at()) - was) > 2) throw new Error(`he was ${was} pt down the source; after Finish was closed he is at ${await at()}`);
}, "phone");

async function searchWithoutTitles(page: Page, query: string) {
  await page.addInitScript('window.__ORE_FAIL = { ls: "Titles unavailable.", search: "Index unavailable." }');
  await page.reload();
  await phoneTab(page, "Sources");
  await page.getByText("Titles unavailable.").first().waitFor();
  await tap(page, page.getByRole("button", { name: "Search", exact: true }));
  const search = page.getByRole("dialog", { name: "Search" });
  const input = search.locator("input");
  await input.fill(query);
  return { search, input, retry: search.getByRole("button", { name: "Try again", exact: true }) };
}

const recoverSearch = (page: Page) => page.evaluate(() => { Object.assign(window, { __ORE_FAIL: {}, __ORE_SLOW: { inbox: 60000 } }); });

// F1937
journey("phone: Return on the focused Search retry checks titles instead of opening a result", async (page) => {
  const { search, input, retry } = await searchWithoutTitles(page, "B");
  await recoverSearch(page);
  await retry.focus();
  await page.keyboard.press("Enter");
  await search.locator("[cmdk-item]").filter({ hasText: AGENTS }).waitFor({ timeout: 3000 });
  if (await search.getByRole("alert").count() || await input.inputValue() !== "B") throw new Error("The search kept an error or lost the query");
  await page.reload();
}, "phone");

// F1938
journey("phone: Search retries a failed passage and titles together while the inbox is still loading", async (page) => {
  const { search, input, retry } = await searchWithoutTitles(page, "plausible"); // In a passage only.
  await keyboardUp(page, 320);
  await search.getByText(/Index unavailable/).waitFor();
  await recoverSearch(page);
  await tap(page, retry);
  await search.getByText(/Titles unavailable/).waitFor({ state: "detached", timeout: 2500 });
  if (await search.getByText("No matches").isVisible()) throw new Error("A failed passage was reported as an empty search");
  await search.locator("[cmdk-item]").filter({ hasText: TESTING }).first().waitFor({ timeout: 3000 });
  if (await input.inputValue() !== "plausible" || await search.getByText(/unavailable/).count()) throw new Error("Search lost the passage or retained the warning");
  await page.reload();
}, "phone");

// F1817, F1920
journey("phone: a delayed skills list and a failed source list each keep their own status and retry", async (page) => {
  // These reads land independently. Keep one pending until navigation discards its page.
  await page.addInitScript(`
    if (sessionStorage.heldSkills) window.__ORE_SLOW = { skills: 60000 };
    if (sessionStorage.failedSources) window.__ORE_FAIL = { ls: "Sources are downloading." };
    if (sessionStorage.failedInbox) window.__ORE_FAIL = { inbox: "Cannot read inbox." };
  `);
  const issues: string[] = [];
  await page.evaluate(() => sessionStorage.setItem("heldSkills", "1"));
  await page.reload();
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li button").first().waitFor();
  await phoneTab(page, "Skills");
  if (!await page.locator(".phone-root").getByRole("status").filter({ hasText: /Opening|Loading/ }).first().isVisible()) {
    issues.push("Skills stopped showing progress as soon as Sources arrived");
  }
  // The queue already read the names. Keep the separate Skills request
  // pending and check that the picker can offer the complete choice.
  await phoneTab(page, "Today");
  const start = page.locator(".home .home-go");
  await start.waitFor({ timeout: 5000 });
  await tap(page, start);
  const choices = page.locator(".review-pick .pick-row");
  await choices.nth(1).waitFor();
  if (!await choices.filter({ hasText: "Learning" }).isVisible()) issues.push("What to review lost Learning before Skills arrived");

  await page.evaluate(() => {
    sessionStorage.removeItem("heldSkills");
    sessionStorage.setItem("failedSources", "1");
  });
  await page.reload();
  await phoneTab(page, "Skills");
  await page.getByText("Sources are downloading.").first().waitFor();
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  const skill = page.locator(".phone-skill");
  await skill.locator("h1").filter({ hasText: "Learning" }).waitFor();
  // Its sources are in their own sheet (D438).
  const sheet = await skillSheet(page, "Sources");
  const again = sheet.getByRole("button", { name: "Try again", exact: true });
  if (await sheet.getByText(/Nothing to read|No sources match/).isVisible()) issues.push("an unread skill claimed to be empty");
  if (!await sheet.getByText("Sources are downloading.").isVisible() || !await again.isVisible()) {
    issues.push("the skill hid the read failure or its retry");
  }
  await page.evaluate(() => {
    sessionStorage.removeItem("failedSources");
    Object.assign(window, { __ORE_FAIL: {} });
  });
  if (issues.length) throw new Error(issues.join(", "));
  await fits44(page, ".phone-sheet .phone-error button", "Retry reading this skill’s sources");
  await tap(page, again);
  await sheet.locator(".phone-shelf button").first().waitFor();
  if (await again.isVisible()) throw new Error("the error remained after a successful retry");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  const retry = skill.getByRole("button", { name: "Try again", exact: true });

  await tap(page, page.locator(".phone-full:has(.phone-skill) .phone-back"));
  await skill.waitFor({ state: "detached" });
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { tries: "Your techniques are downloading." } }); });
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await skill.getByText("Your techniques are downloading.").waitFor();
  await slid(page);
  await fits44(page, ".phone-skill .empty-state.err button", "Retry reading this skill’s techniques");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: {} }); });
  await tap(page, retry);
  await skill.getByText(/Mark a technique with Try it/).waitFor();
  await tap(page, page.locator(".phone-full:has(.phone-skill) .phone-back"));
  await skill.waitFor({ state: "detached" });
  await phoneTab(page, "Sources");
  // F1918: one letter checks titles without a text search.
  await page.evaluate(() => sessionStorage.setItem("failedSources", "1"));
  await page.reload();
  await page.getByText("Sources are downloading.").first().waitFor();
  await tap(page, page.getByRole("button", { name: "Search", exact: true }));
  const search = page.getByRole("dialog", { name: "Search" });
  await search.locator("input").fill("Ж");
  await keyboardUp(page, 320);
  const empty = search.locator("[cmdk-empty]");
  if (await empty.filter({ hasText: "No matches" }).isVisible()) throw new Error("Search reported no matches after the list failed");
  await search.getByRole("alert").filter({ hasText: "Sources are downloading." }).waitFor();
  await fits44(page, ".overlay .phone-error button", "Retry reading sources in Search");
  await layout(page, "recovery-search-error");
  await page.evaluate(() => {
    sessionStorage.removeItem("failedSources");
    Object.assign(window, { __ORE_FAIL: {}, __ORE_SLOW: { ls: 800 } });
  });
  await tap(page, search.getByRole("button", { name: "Try again", exact: true }));
  const checking = search.getByRole("button", { name: "Checking…" });
  await checking.getByRole("status").waitFor();
  if (await checking.isEnabled()) throw new Error("Search can retry twice");
  await empty.filter({ hasText: "No matches" }).waitFor();
  if (await search.locator("input").inputValue() !== "Ж" || await search.getByRole("alert").count()) throw new Error("Search lost the query or kept the failure");
  await search.locator("input").fill("B");
  await search.locator("[cmdk-item]").filter({ hasText: AGENTS }).waitFor();
  await keyboardUp(page, 0);
  await tap(page, search.locator(".palette-close"));

  // The capture queue has its own error. Search can still check titles.
  await page.evaluate(() => sessionStorage.setItem("failedInbox", "1"));
  await page.reload();
  await phoneTab(page, "Sources");
  const sources = page.locator(".phone-root");
  await sources.getByRole("alert").filter({ hasText: "Cannot read inbox." }).waitFor();
  await tap(page, page.getByRole("button", { name: "Search", exact: true }));
  await search.locator("input").fill("Ж");
  if (await search.getByRole("alert").count()) throw new Error("An inbox failure hid the title search result");
  await empty.filter({ hasText: "No matches" }).waitFor();
  await tap(page, search.locator(".palette-close"));
  // A successful list can show its rows while the capture queue is still being checked.
  await page.evaluate(() => {
    sessionStorage.removeItem("failedInbox");
    Object.assign(window, { __ORE_FAIL: {}, __ORE_SLOW: { inbox: 60000 } });
  });
  await tap(page, sources.getByRole("button", { name: "Try again", exact: true }));
  await page.waitForFunction(() => (window as unknown as { __ORE_PENDING?: number }).__ORE_PENDING === 1);
  await sources.locator(".phone-sources li button").first().waitFor();
  if (!await sources.getByRole("status").filter({ hasText: "Checking" }).isVisible()) {
    throw new Error("Sources stopped reporting progress before the inbox retry answered");
  }
  await page.reload();
  await sources.locator(".phone-sources li button").first().waitFor();
}, "phone");

journey("phone: a chapter's recall is saved with a calm word that feedback comes on the Mac, no failure and no Retry (month rehearsal)", async (page) => {
  const { createItem, openLibrary, setNotes } = await import("../../../../packages/core/src/index");
  const title = "A book for the phone";
  await phoneWith(page, async () => {
    const lib = openLibrary(PHONE_LIB);
    const item = await createItem(lib, {
      type: "markdown", title,
      body: [1, 2].map((c) => `<!-- chapter ${c} -->\n\n## Part ${c}\n\n${Array.from({ length: 60 }, () => "Spacing practice over days beats one long night. ".repeat(6)).join("\n\n")}`).join("\n\n"),
    });
    await setNotes(lib, item.meta.id, Array.from({ length: 40 }, (_, i) => `Earlier line ${i + 1}.`).join("\n\n"));
    return item.dir;
  }, async () => {
    await phoneSource(page, title);
    await tap(page, page.getByRole("button", { name: /Recall this chapter/ }).first());
    // The prompts stand above the keyboard, though a note of earlier chapters is longer than the screen (book M38).
    const at = () => page.locator(".note-editor .ghost").evaluateAll((gs) => gs.map((g) => Math.round(g.getBoundingClientRect().bottom)));
    await until("the prompts are in view above the keyboard", async () => { const y = await at(); return y.length === 3 && y.every((v) => v > 60 && v < 844 - 336); }).catch(async (e: Error) => { throw new Error(`${e.message}: ${await at()}`); });
    await page.waitForTimeout(700); // and stay there: the note's own scroll is put back as it opens
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: `${process.env.ORE_E2E_SHOT}.png` });
    if ((await at()).some((v) => v < 60 || v > 844 - 336)) throw new Error(`the prompts left the view: ${await at()}`);
    await page.keyboard.type("Spacing beats cramming.");
    const said = page.locator(".chapter-fb");
    // Said only once it is saved: the line stood there while a save that failed was still on its way.
    type W = { __ORE_FAIL: object; __said?: boolean };
    await page.evaluate(() => {
      (window as unknown as W).__ORE_FAIL = { recall: "The disk is full." };
      new MutationObserver(() => { if (document.querySelector(".chapter-fb")) (window as unknown as W).__said = true; }).observe(document.body, { childList: true, subtree: true });
    });
    await tap(page, page.getByRole("button", { name: "Done", exact: true }));
    await page.getByText("Recall not saved: The disk is full.").first().waitFor();
    if (await page.evaluate(() => (window as unknown as W).__said)) throw new Error("it said the recall is saved, and it was not");
    await page.evaluate(() => ((window as unknown as W).__ORE_FAIL = {}));
    await tap(page, page.locator(".phone-back:visible").first());
    await tap(page, page.getByRole("button", { name: /Recall this chapter/ }).first());
    await page.locator(".note-editor .ghost").first().waitFor();
    // Back to the source is the book again, not the note without its prompts.
    await tap(page, page.getByRole("button", { name: "Back to the source" }));
    await until("Back to the source shows the source", async () => (await page.locator(".reader.noting").count()) === 0, 3000);
    await tap(page, page.getByRole("button", { name: /Recall this chapter/ }).first());
    await page.locator(".note-editor .ghost").first().waitFor();
    await page.keyboard.type("Recall beats rereading.");
    await tap(page, page.getByRole("button", { name: "Done", exact: true }));
    await said.getByText("Your recall is saved. Feedback comes when you open this on your Mac.").waitFor();
    if (await said.getByRole("button", { name: "Retry" }).count()) throw new Error("Retry is offered where no AI runs");
    // Left at its end and opened again, the foot never says "0% read" while the text comes (book M48).
    await tap(page, page.locator(".phone-back:visible").first());
    await page.locator(".phone-reader .reader-scroll").evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await page.waitForTimeout(600); // the place is saved a moment after the scroll ends
    await tap(page, page.locator(".phone-source .phone-back"));
    await page.evaluate(() => {
      const w = window as unknown as { __read: string[] };
      w.__read = [];
      new MutationObserver(() => { const e = document.querySelector(".read-sections"), l = e?.tagName === "BUTTON" ? e.getAttribute("aria-label") : e?.textContent; if (l && w.__read.at(-1) !== l) w.__read.push(l); }).observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await phoneSource(page, title);
    const read = await page.evaluate(() => (window as unknown as { __read: string[] }).__read);
    if (!read.length || read.some((l) => /^\d% read/.test(l))) throw new Error(`the foot of a source left at its end said: ${read.join(" → ")}`);
  });
}, "phone");

// Month rehearsal, 2026-12-25: a math book's sentence with one wide formula slid the whole page sideways (404 pt on 390),
// and a comma after a formula began the next line.
journey("phone: a wide formula in a sentence breaks or scrolls on its own, never the page, and keeps its comma", async (page) => {
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  const series = "$${u=1+x+\\dfrac{x^{2}}{1 \\times 2}+\\dfrac{x^{3}}{1 \\times 2 \\times 3}+\\cdots}$$";
  const fraction = "$$\\dfrac{\\text{Rate of change of } P \\text{ when } t \\text{ varies}}{\\text{Rate of change of } P \\text{ when } D \\text{ varies}}$$";
  // The same formula after a longer and longer start, so in some of them the line ends at it.
  const ends = Array.from({ length: 24 }, (_, i) => `W${"o".repeat(i + 1)}rds such as $$ax^4$$, and we go on.`).join("\n\n");
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "Formulas on the phone", body: `Take ${series}.\n\nThen ${fraction}, as before.\n\n${ends}` })).dir, async () => {
    await phoneSource(page, "Formulas on the phone");
    await page.locator(".phone-reader .katex").first().waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: `${process.env.ORE_E2E_SHOT}.phone.png` });
    const wide = await page.locator(".phone-reader .reader-scroll").evaluate((e) => e.scrollWidth - e.clientWidth);
    if (wide > 1) throw new Error(`the page runs ${wide}pt past the screen's edge`);
    if (!(await page.locator(".phone-reader .math-fit").evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)))) throw new Error("the long fraction doesn't scroll on its own");
    const fell = await page.locator(".phone-reader .doc p").evaluateAll((ps) => ps.flatMap((p) => {
      const bases = p.querySelectorAll(".katex-base");
      const words = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement!.closest(".katex") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      while (words.nextNode()) {
        if (!/^[,.]/.test(words.currentNode.nodeValue!)) continue;
        const mark = document.createRange();
        mark.setStart(words.currentNode, 0);
        mark.setEnd(words.currentNode, 1);
        if (mark.getBoundingClientRect().left < bases[bases.length - 1]!.getBoundingClientRect().left) return [p.textContent!.slice(0, 30)];
      }
      return [];
    }));
    if (fell.length) throw new Error(`the mark after the formula starts the next line in ${fell.length}: ${fell[0]}`);
  });
}, "phone");
