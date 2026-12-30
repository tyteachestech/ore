import { type Locator, type Page } from "playwright";
import { addHighlight, createItem, openLibrary, setNotes } from "../../../../packages/core/src/index";
import { atRest, journey, keyboardUp, PHONE_LIB, phoneNote, phoneSource, phoneWith, tap, TESTING, until, tapFact, phoneTab } from "../harness";

journey("phone: in Settings each picked choice sits inside its frame, in the Mac's order (F377)", async (page) => {
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await page.locator(".phone-settings .seg").first().waitFor();
  const out = await page.locator(".phone-settings .seg").evaluateAll((segs) => segs.filter((seg) => {
    const f = seg.getBoundingClientRect();
    return [...seg.querySelectorAll(".seg-item")].some((el) => { const r = el.getBoundingClientRect(); return r.top < f.top || r.bottom > f.bottom; });
  }).map((seg) => seg.getAttribute("aria-label")));
  if (out.length) throw new Error(`choices stand out of their frame in: ${out.join(", ")}`);
  const rows = await page.locator(".phone-settings .settings-group").first().locator(".settings-row-text > :first-child").allInnerTexts();
  if (rows.join(", ") !== "Minutes a day, Ask about your plans, Weekdays only, New exercises a day") throw new Error(`Daily goal reads ${rows.join(", ")}`);
  await tap(page, page.locator(".phone-back"));
}, "phone");

journey("phone: Settings' search finds a row and a tap goes back to the page at that row (the Mac's, iOS Settings')", async (page) => {
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await page.locator(".phone-settings .seg").first().waitFor();
  await page.getByRole("searchbox", { name: "Search settings" }).fill("shake");
  const result = page.getByRole("listitem").filter({ hasText: "Take a change back" });
  await result.waitFor();
  if (await page.locator(".phone-settings .settings-group").first().isVisible()) throw new Error("the page still shows under the search's results");
  await page.getByRole("searchbox", { name: "Search settings" }).fill("zzzz");
  await page.getByText("No settings found").waitFor();
  await page.getByRole("searchbox", { name: "Search settings" }).fill("shake");
  await tap(page, result);
  await until("the page is back, scrolled to the Take a change back row", async () => {
    const row = page.locator('.phone-settings [data-setting="take-a-change-back"]');
    if (!(await row.isVisible())) return false;
    const box = (await row.boundingBox())!;
    const h = page.viewportSize()!.height;
    return box.y >= 0 && box.y + box.height <= h && (await page.getByRole("searchbox", { name: "Search settings" }).inputValue()) === "";
  });
  await tap(page, page.locator(".phone-back"));
}, "phone");

/** Fields a person types in, on whatever is open (not file pickers, switches or choices). */
const FIELDS = "input:not([type=file],[type=hidden],[type=checkbox],[type=radio],[type=range]):visible, textarea:visible, [contenteditable=true]:visible";

/** iOS's keyboard going away again. */
const keyboardDown = (page: Page) =>
  page.evaluate(() => {
    const vv = window.visualViewport!;
    delete (vv as unknown as Record<string, unknown>).height;
    vv.dispatchEvent(new Event("resize"));
  });

/** Why a focused field is out of sight with a keyboard `kb` tall: under it, above the screen or under a header; "" when in sight.
 *  The page scrolls to the field on its next frame, so it looks after two, however long a busy machine takes over them. */
const outOfSight = (f: Locator, kb: number) =>
  f.evaluate(async (el, kb) => {
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    const r = el.getBoundingClientRect();
    const line = Math.min(r.height, 24); // a tall field shows at least its first line
    if (r.top + line > innerHeight - kb + 0.5) return `under the keyboard (top ${Math.round(r.top)}, keyboard from ${innerHeight - kb})`;
    if (r.top < 0) return "above the screen";
    const hit = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + line / 2);
    return hit && (el.contains(hit) || hit.contains(el)) ? "" : `covered by ${hit?.className || hit?.tagName}`;
  }, kb);

/** Every field on screen, scrolled to where it sits lowest, tapped, then iOS's keyboard (336 pt, with its bar):
 *  the ones it covers, or a header covers, as "where › label: why". Then, with the keyboard up, focus moved from
 *  field to field as iOS's ‹ › does, with no resize to say so. */
async function coveredFields(page: Page, where: string, kb = 336): Promise<string[]> {
  const out: string[] = [];
  const fields = page.locator(FIELDS);
  const seen: Locator[] = [];
  const label = (f: Locator) => f.evaluate((el) => el.getAttribute("aria-label") || el.getAttribute("placeholder") || (el as HTMLInputElement).name || el.className);
  for (let i = 0; i < (await fields.count()); i++) {
    const f = fields.nth(i);
    // Off to the side (the note page waiting beside a source) isn't on screen to tap.
    if (await f.evaluate((el) => { const r = el.getBoundingClientRect(); return r.right <= 0 || r.left >= innerWidth; })) continue;
    seen.push(f);
    await f.evaluate((el) => el.scrollIntoView({ block: "end" }));
    await tap(page, f);
    await keyboardUp(page, kb);
    await Bun.sleep(400);
    const why = await outOfSight(f, kb);
    if (why) out.push(`${where} › ${await label(f)}: ${why}`);
    await keyboardDown(page);
    await f.evaluate((el) => (el as HTMLElement).blur());
  }
  if (seen.length > 1) {
    await tap(page, seen[0]!);
    await keyboardUp(page, kb);
    for (const f of seen.slice(1)) {
      await f.evaluate((el) => (el as HTMLElement).focus());
      await Bun.sleep(400);
      const why = await outOfSight(f, kb);
      if (why) out.push(`${where} › ${await label(f)}, focus moved to it with the keyboard up: ${why}`);
    }
    await keyboardDown(page);
    await seen.at(-1)!.evaluate((el) => (el as HTMLElement).blur());
  }
  return out;
}

journey("phone: every field on every screen stays in sight when the keyboard comes up, also when focus moves with it up (Codex native scout)", async (page) => {
  const bad: string[] = [];
  const note = (...l: string[]) => bad.push(...l);
  const esc = async () => { await page.keyboard.press("Escape"); await Bun.sleep(300); };
  const back = () => tap(page, page.locator(".phone-back").first());
  // Settings, with the reminder on so its time shows.
  await phoneTab(page, "Skills");
  note(...(await coveredFields(page, "Skills")));
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "New skill" }));
  note(...(await coveredFields(page, "Skills, New skill")));
  await esc();
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await page.locator(".phone-settings h1").waitFor();
  const reminder = page.getByRole("switch", { name: "Reminder" });
  if ((await reminder.getAttribute("aria-checked")) !== "true") await tap(page, reminder);
  await page.locator(".phone-time").waitFor();
  note(...(await coveredFields(page, "Settings")));
  await back();
  // Search and Add.
  await tap(page, page.getByRole("button", { name: "Search" }));
  note(...(await coveredFields(page, "Search")));
  await tap(page, page.locator(".palette-close"));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  note(...(await coveredFields(page, "Add")));
  await esc();
  await page.goto(page.url());
  await page.locator(".phone-app").waitFor();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  // A source: its page, Find, the note, a highlight's note, Finish.
  await phoneSource(page, TESTING);
  note(...(await coveredFields(page, "source")));
  await tap(page, page.locator(".phone-tools [aria-label='Find in source']"));
  note(...(await coveredFields(page, "source, Find")));
  await esc();
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await tap(page, page.locator(".action-sheet button").filter({ hasText: "Finish" }));
  note(...(await coveredFields(page, "source, Finish")));
  await esc();
  // A highlight's note, from Collected.
  await tap(page, page.locator(".phone-tools .collected-chip"));
  await tap(page, page.locator("aside.mynotes button").filter({ hasText: "after one week" }));
  await page.locator(".popup .field").waitFor();
  await atRest(page.locator("aside.mynotes")); // Collected slides away as the popup opens: its field is off to the side only then (F2924)
  note(...(await coveredFields(page, "highlight's note")));
  await esc();
  await tap(page, page.getByRole("button", { name: "Back" }));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  await phoneTab(page, "Today");
  // Review: Edit exercise, then an Explain answer.
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  await page.locator(".review-q").waitFor();
  await tapFact(page);
  await page.getByRole("button", { name: "Good", exact: true }).waitFor();
  await tap(page, page.getByRole("button", { name: "Exercise actions" }));
  await tap(page, page.locator(".action-sheet").getByRole("button", { name: "Edit exercise", exact: true }));
  // The form opens once the sheet has let go (F412): looked at before that, it had no fields to check, and the
  // Esc meant to cancel the edit left the session instead.
  await page.locator(".review-edit textarea").first().waitFor();
  note(...(await coveredFields(page, "Review, Edit exercise")));
  await esc();
  await page.locator(".review-edit").waitFor({ state: "detached" });
  // Each step waits for the exercise it acts on, not a fixed pause.
  const answer = page.locator(".phone-full textarea:visible");
  const good = page.locator(".phone-full button:visible").filter({ hasText: /^Good/ });
  const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
  const asked = page.locator(".phone-full .review-q");
  for (let i = 0; i < 12; i++) {
    await answer.or(good).or(sure).first().waitFor();
    if (await answer.count()) break;
    if (!(await good.count())) await tapFact(page);
    await good.waitFor();
    const was = await asked.innerText();
    await tap(page, good);
    await until("the next exercise", async () => (await answer.count()) > 0 || ((await asked.count()) > 0 && (await asked.innerText()) !== was && !(await good.count())));
  }
  note(...(await coveredFields(page, "Review, Explain")));
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  await tap(page, page.locator(".review-end button").filter({ hasText: /^Done/ }));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  // A skill: its page is its note (D438).
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").first());
  await Bun.sleep(600);
  note(...(await coveredFields(page, "skill and its note")));
  if (bad.length) throw new Error(`fields out of sight with the keyboard up:\n${bad.join("\n")}`);
}, "phone");

journey("phone: Search's ⓧ clears what he typed and keeps Search open with the keyboard up, Cancel leaves, and the keyboard's key says Search (Codex native scout)", async (page) => {
  // The only × beside the field closed Search, and the keyboard showed Return (Settings, Files: a clear button in the field, a Search key).
  await tap(page, page.getByRole("button", { name: "Search" }));
  const field = page.locator("[cmdk-input]");
  // The sheet is announced by the name on the button that opened it, not as the Mac's "Command palette" (F546).
  await page.getByRole("dialog", { name: "Search" }).waitFor();
  if ((await field.getAttribute("enterkeyhint")) !== "search") throw new Error("the keyboard's key doesn't say Search");
  if (await page.getByRole("button", { name: "Clear" }).count()) throw new Error("Clear shows with nothing typed");
  await field.fill("agents");
  await tap(page, page.getByRole("button", { name: "Clear" }));
  await until("the field is cleared", async () => (await field.inputValue()) === "");
  if (!(await field.evaluate((el) => el === document.activeElement))) throw new Error("clearing took the keyboard away");
  // One ✕ only, the field's own: leaving is the word Cancel beside it, as iOS's search fields have (Tyler 2026-11-23).
  await field.fill("agents");
  const xs = await page.getByRole("dialog", { name: "Search" }).locator(".panel-input ~ button svg").count();
  if (xs !== 1) throw new Error(`${xs} ✕ beside the field with text typed`);
  await tap(page, page.getByRole("button", { name: "Cancel", exact: true }));
  await field.waitFor({ state: "detached" });
}, "phone");

journey("phone: Search shows Key point and Source note on long titles at the largest text size", async (page) => {
  const title = "A field guide to recognizing and describing the patterns that repeat across different scales in nature";
  const body = "River branches resemble the veins in a leaf.";
  await phoneWith(page, async () => {
    const lib = openLibrary(PHONE_LIB);
    const source = await createItem(lib, { type: "article", title, body });
    addHighlight(source, { intent: "card", exact: body, note: "Nested patterns appear at many scales." });
    await setNotes(lib, source.meta.id, "Nested patterns are easier to spot in a diagram.");
    return source.dir;
  }, async () => {
    await page.evaluate(() => document.documentElement.style.setProperty("--type", String(28 / 17)));
    await tap(page, page.getByRole("button", { name: "Search" }));
    await page.locator("[cmdk-input]").fill("Nested patterns");
    // Both matches are in one source: its row shows the first, and its count unfolds the other under it.
    const more = page.locator("[cmdk-item]").filter({ hasText: title }).getByRole("button", { name: /^2 matches/ });
    await more.waitFor();
    await tap(page, more);
    for (const label of ["Key point", "Source note"]) {
      const row = page.locator("[cmdk-item]").filter({ has: page.getByText(label, { exact: true }) });
      await row.waitFor();
      const kindLabel = row.getByText(label, { exact: true });
      if (!(await kindLabel.isVisible())) throw new Error(`${label} has no visible label apart from the long title`);
      await kindLabel.scrollIntoViewIfNeeded();
      const fits = await kindLabel.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return text.left >= box.left && text.right <= Math.min(box.right, window.innerWidth);
      });
      if (!fits) throw new Error(`${label} is clipped at the largest text size`);
    }
    await tap(page, page.getByRole("button", { name: "Cancel", exact: true }));
  });
}, "phone");

journey("phone: Search wraps a long title instead of cutting it off, in Recent and in what he types for (F1261)", async (page) => {
  // Tyler 2026-12-09: Search cut every long title to one line ("Artificial Intelligence - A Guide To Thinking Hum…"),
  // so two titles that start alike looked the same. Obsidian's search shows the whole name.
  const title = "Artificial intelligence is transforming our world and here is what the long middle of this title says";
  await phoneWith(page, async () => {
    const source = await createItem(openLibrary(PHONE_LIB), { type: "article", title, body: "Wrapped words." });
    return source.dir;
  }, async () => {
    const whole = async (where: string) => {
      const name = page.locator("[cmdk-item] .palette-title").filter({ hasText: title }).first();
      await name.waitFor();
      const [cut, lines] = await name.evaluate((e) => [e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === "ellipsis" && getComputedStyle(e).whiteSpace === "nowrap", Math.round(e.getBoundingClientRect().height / (parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.2))]);
      if (cut || lines < 2) throw new Error(`${where}: the long title is cut to one line`);
    };
    await tap(page, page.getByRole("button", { name: "Search" }));
    await whole("Recent");
    await page.locator("[cmdk-input]").fill("transforming");
    await whole("a search");
    await tap(page, page.getByRole("button", { name: "Cancel", exact: true }));
  });
}, "phone");

journey("phone: Search shows the right recording passage and time for its link and a year", async (page) => {
  const title = "Harbour restoration";
  const url = "https://example.com/harbour-recording";
  await page.route("https://example.com/**", (r) => r.abort());
  await phoneWith(page, async () => (await createItem(openLibrary(PHONE_LIB), {
    type: "youtube", title, url, skills: ["learning"],
    body: "[00:02] The harbour reopened.\n\n[00:42] In 2025 the jetty was restored.",
  })).dir, async () => {
    await tap(page, page.getByRole("button", { name: "Search" }));
    const sheet = page.getByRole("dialog", { name: "Search" });
    const row = sheet.getByRole("option").filter({ hasText: title });
    await sheet.locator("input").fill(url);
    await row.waitFor();
    await row.getByText("The harbour reopened.").waitFor();
    if ((await row.locator(".palette-detail > *").allTextContents()).join() !== "Learning,0:02") throw new Error("the saved URL lost its skill or its opening time");
    await sheet.locator("input").fill("2025");
    await row.locator("mark", { hasText: "2025" }).waitFor();
    if ((await row.locator(".palette-detail > *").allTextContents()).join() !== "Learning,0:42") throw new Error(`a year took the wrong time: ${await row.innerText()}`);
  });
}, "phone");

journey("phone: Search starts with Recent alone, marks what matched, and lists a source once for its matches in the text, the rest folded under its count (Obsidian's search)", async (page) => {
  // Tyler 2026-12-09: actions and skills filled half the empty sheet, nothing showed why a title came up, and a
  // source with several key points that held the words was listed once per key point, its long title each time.
  const title = "Notes from a long walk through the history of tidal mills";
  await phoneWith(page, async () => {
    const lib = openLibrary(PHONE_LIB);
    const source = await createItem(lib, { type: "article", title, body: "The millpond filled at high tide. The wheel turned on the ebb." });
    addHighlight(source, { intent: "card", exact: "The millpond filled at high tide.", note: "Quernstone grinding at the turn." });
    addHighlight(source, { intent: "card", exact: "The wheel turned on the ebb.", note: "Quernstone dressing by hand." });
    return source.dir;
  }, async () => {
    await tap(page, page.getByRole("button", { name: "Search" }));
    const sheet = page.getByRole("dialog", { name: "Search" });
    await sheet.locator("[cmdk-group-heading]", { hasText: "Recent" }).waitFor();
    const headings = await sheet.locator("[cmdk-group-heading]").allTextContents();
    if (headings.join() !== "Recent") throw new Error(`the empty search shows ${headings.join(", ")}, not Recent alone`);
    // A title can match a lecture and an article. The passage and the recording time distinguish them.
    await sheet.locator("input").fill("test");
    const lecture = sheet.getByRole("option").filter({ hasText: "Lecture 4" });
    const article = sheet.getByRole("option").filter({ hasText: TESTING });
    await until("both titles have a passage", async () => (await lecture.innerText()).includes("why testing yourself") && (await article.innerText()).includes("a practice test produces"));
    if ((await lecture.locator(".palette-detail > *").allTextContents()).join() !== "Learning,0:00") throw new Error("The lecture needs its skill and time");
    if ((await article.locator(".palette-detail > *").allTextContents()).join() !== "Learning,Teaching") throw new Error("The article needs both its skills");
    if (await article.locator("mark").count() !== 2) throw new Error("The matching word needs a mark in the title and in the passage");
    if (!await lecture.locator('.thumb.none[data-kind="audio"]').count()) throw new Error("The recording has a generic article icon");
    await sheet.locator("input").fill("why testing yourself");
    await lecture.filter({ hasText: "why testing yourself" }).waitFor();
    if (/…[\d:]+\]/.test(await lecture.innerText())) throw new Error("Search left part of a cut timestamp in the passage");
    await sheet.locator("input").fill("the gap only");
    await lecture.filter({ hasText: "The gap only shows" }).waitFor();
    if ((await lecture.locator(".palette-detail > *").allTextContents()).join() !== "Learning,0:30") throw new Error("The matched passage needs its own timestamp");
    await sheet.locator("input").fill("tidal");
    const mark = sheet.locator("[cmdk-item] .palette-title mark").first();
    await mark.waitFor();
    if ((await mark.textContent()) !== "tidal") throw new Error(`the title marks “${await mark.textContent()}”, not the word he typed`);
    await sheet.getByText(/^The millpond filled/).waitFor(); // Only the title matched, so use the opening words.
    // Actions come back once he types a word that names one.
    await sheet.locator("input").fill("review");
    await sheet.getByRole("option", { name: "Start review" }).waitFor();
    await sheet.locator("input").fill("quernstone");
    const rows = sheet.locator("[cmdk-item]").filter({ hasText: title });
    await rows.first().waitFor();
    if ((await rows.count()) !== 1) throw new Error(`the source is listed ${await rows.count()} times for its matches`);
    const more = rows.getByRole("button", { name: /^2 matches/ });
    await tap(page, more);
    await until("its other match unfolds under it", async () => (await sheet.locator("[cmdk-item] .palette-hit.under").count()) === 1);
    if ((await more.getAttribute("aria-expanded")) !== "true") throw new Error("the count doesn't say it is open");
    await tap(page, sheet.locator("[cmdk-item]").filter({ has: page.locator(".palette-hit.under") }));
    await page.locator(".phone-source").waitFor();
    // Back is his results, unfolded as he left them, for the next one (month rehearsal, speaker M21).
    await tap(page, page.locator(".phone-reader .phone-back").first());
    await sheet.locator("[cmdk-item] .palette-hit.under").waitFor();
    if ((await sheet.locator("input").inputValue()) !== "quernstone") throw new Error("Back from a result lost the words he searched for");
    // Closed and opened anew, Search starts empty.
    await tap(page, sheet.getByRole("button", { name: "Cancel" }));
    await tap(page, page.getByRole("button", { name: "Search" }));
    await sheet.locator("[cmdk-group-heading]", { hasText: "Recent" }).waitFor();
  });
}, "phone");

journey("phone: Settings' big title scrolls up into a small one in the bar, and comes back down (Codex native scout)", async (page) => {
  // Scrolled, only Back was left in the bar (iOS's Settings keeps a small centred title).
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  const small = page.locator(".phone-full .phone-bar-title");
  await small.waitFor({ state: "attached" });
  const shown = async () => (await small.evaluate((el) => getComputedStyle(el).opacity)) === "1" && (await small.textContent()) === "Settings";
  await Bun.sleep(400);
  if (await shown()) throw new Error("the small title shows with the big one still in sight");
  await page.locator(".phone-settings").evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await until("scrolled, the small title shows in the bar", shown);
  await page.locator(".phone-settings").evaluate((el) => el.scrollTo({ top: 0 }));
  await until("back at the top, it goes", async () => !(await shown()));
}, "phone");

journey("phone search: words pasted in and found in a source's text select the first result, and Return opens it (F1008)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Search" }));
  const search = page.getByRole("dialog", { name: "Search" });
  await search.waitFor();
  // Pasted, or put in by dictation: the words arrive in one step, with no shorter search before them.
  await search.locator("input").fill("strengthens the route back");
  await search.getByRole("option").first().waitFor();
  await until("the first result is the selected one", async () => (await search.locator('[role=option][aria-selected="true"]').count()) === 1, 2000);
  await page.keyboard.press("Enter");
  await page.locator(".phone-source").waitFor();
}, "phone");

journey("phone: a skill note's line comes up above the keyboard when the note's bar opens after it (F3233)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "AI" }).first());
  await phoneNote(page);
  const note = page.locator(".phone-skill .ProseMirror");
  // A busy phone: the bar, and the room it gives the page, come after the keyboard's own resize.
  await page.evaluate(() => {
    const real = window.setTimeout;
    window.setTimeout = ((fn: () => void, ms?: number, ...rest: unknown[]) => real(fn, ms ?? 200, ...rest)) as typeof window.setTimeout;
  });
  await note.evaluate((el) => el.scrollIntoView({ block: "end" }));
  await tap(page, note);
  await keyboardUp(page, 336);
  await page.locator(".kb-bar").waitFor();
  await Bun.sleep(400);
  const why = await outOfSight(note, 336);
  if (why) throw new Error(`the note's line is ${why}`);
  await keyboardDown(page);
}, "phone");

journey("phone: a skill made in Search stays open through a slow refresh and owns Undo (PARITY-03)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Search", exact: true }).first());
  const input = page.locator("[cmdk-input]");
  for (const [text, action] of [["New collection", "New collection"], ["Atlas", "Create collection"], ["Mapping", "Create skill"]] as const) {
    await input.fill(text);
    if (text === "Mapping") await page.evaluate(() => Object.assign(window, { __ORE_SLOW: { skills: 700 } }));
    await tap(page, page.locator("[cmdk-item]").filter({ hasText: action }).first());
  }
  await page.locator(".phone-skill").getByText("Mapping", { exact: true }).first().waitFor();
  await page.evaluate(() => Object.assign(window, { __ORE_SLOW: {} }));
  await page.keyboard.press("Meta+z");
  await page.locator(".phone-skill").waitFor({ state: "detached" });
  await phoneTab(page, "Skills");
  const made = page.locator(".phone-skills section button").filter({ hasText: "Mapping" });
  await made.waitFor({ state: "detached" });
  await page.keyboard.press("Meta+Shift+z");
  await made.waitFor();
}, "phone");

journey("phone: Search opens a matching skill note at the words and Back leaves Find (PARITY-11)", async (page) => {
  await page.evaluate(() => localStorage.setItem("ore.skillnote.scroll.habits", "1200"));
  await tap(page, page.getByRole("button", { name: "Search", exact: true }).first());
  await page.locator("[cmdk-input]").fill("morning walk");
  await tap(page, page.locator("[cmdk-item]").filter({ hasText: "Habits" }).first());
  const find = page.locator(".phone-skill .find-bar");
  await find.waitFor();
  if (await find.locator("input").inputValue() !== "morning walk") throw new Error("Lost the words");
  await until("Find counts the note's matches", async () => (await find.locator(".find-count").innerText()).includes("14"));
  await tap(page, find.getByRole("button", { name: "Next match" }));
  await tap(page, page.locator(".phone-full .phone-back").last());
  await page.locator('.sh-name[data-to="Reading"]').waitFor();
  if (await find.count()) throw new Error("Find stayed on the overview");
}, "phone");

journey("phone: Start review in Search asks which skills, remembers today's pick and can be cancelled (PARITY-12)", async (page) => {
  await page.locator(".home-go").first().waitFor();
  await page.evaluate(() => {
    const day = JSON.parse(localStorage.getItem("ore.today")!).day;
    localStorage.setItem("ore.review-pick", JSON.stringify({ day, skills: ["learning"] }));
  });
  const ask = async () => {
    await tap(page, page.getByRole("button", { name: "Search", exact: true }).first());
    await page.locator("[cmdk-input]").fill("Start review");
    await tap(page, page.getByRole("option", { name: "Start review" }));
  };
  const picker = page.getByRole("dialog", { name: "What to review" });
  await ask();
  await picker.waitFor();
  const checked = picker.getByRole("checkbox", { checked: true });
  if (await checked.count() !== 1 || !(await checked.innerText()).includes("Learning")) throw new Error("Lost today's pick");
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "detached" });
  await ask();
  await tap(page, picker.getByRole("button", { name: /^Start review/ }));
  await page.locator(".review-q").first().waitFor();
  if (await picker.count()) throw new Error("The picker stayed over Review");
}, "phone");

journey("phone: Start review in Search says it is getting today's exercises, and going elsewhere calls it off", async (page) => {
  await phoneTab(page, "Sources");
  await page.addInitScript(() => {
    localStorage.removeItem("ore.today");
    const held = Promise.withResolvers<void>();
    Object.assign(window, { __ORE_SLOW: { today: held.promise }, letToday: held.resolve });
  });
  await page.reload();
  const ask = async () => {
    await tap(page, page.getByRole("button", { name: "Search", exact: true }).first());
    await page.locator("[cmdk-input]").fill("Start review");
    await tap(page, page.getByRole("option", { name: "Start review" }));
  };
  const waiting = page.locator(".toast").filter({ hasText: "Getting today’s exercises…" });
  const picker = page.getByRole("dialog", { name: "What to review" });
  await ask();
  await waiting.waitFor();
  await phoneTab(page, "Skills");
  await waiting.waitFor({ state: "detached" });
  await ask();
  await waiting.waitFor();
  await page.evaluate(() => (window as unknown as { letToday: () => void }).letToday());
  await picker.waitFor();
  await waiting.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "detached" });
}, "phone");

journey("phone: Search reveals the collection heading or edits its name in Skills (PARITY-32)", async (page) => {
  const name = "Ty Teaches Tech";
  const heading = page.locator(".phone-skills h2").filter({ hasText: name });
  for (const rename of [false, true]) {
    await tap(page, page.getByRole("button", { name: "Search", exact: true }).first());
    await page.locator("[cmdk-input]").fill(name);
    const results = page.getByRole("option").filter({ hasText: name });
    await until("the group and its rename action", async () => await results.count() === 2);
    await tap(page, results.filter({ hasText: rename ? /^Rename collection/ : /^Ty Teaches Tech/ }));
    if (!rename) await until("the collection has focus", () => heading.evaluate((h) => h === document.activeElement));
  }
  const field = page.getByRole("textbox", { name: "Collection name" });
  await field.fill("Teaching projects");
  await field.press("Enter");
  await page.locator(".phone-skills h2").filter({ hasText: "Teaching projects" }).waitFor();
  await page.keyboard.press("Meta+z");
  await heading.waitFor();
}, "phone");
