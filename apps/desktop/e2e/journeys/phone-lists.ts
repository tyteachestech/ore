import { type Locator, type Page, type Route } from "playwright";
import { join } from "node:path";
import { ownClock, atRest, slid, AGENTS, fits44, journey, keyboardUp, PHONE_LIB, pictureOpen, phoneSource, phoneWith, press, readToday, settled, swipe, tap, TESTING, until, tapFact, phoneTab, skillSheet } from "../harness";
import { MAX_TYPE } from "../../src/phone/dynamic-type";

journey("phone: Today still shows progress when the lists load before the goal (F1324)", async (page) => {
  // A first launch: later ones open on the last numbers Today read. The goal is held until the check is made: 1.8 s
  // late, it was there first on a slow launch (CI).
  await page.addInitScript("window.__ORE_SLOW = { today: new Promise((ok) => (window.__GOAL = ok)) }; localStorage.removeItem('ore.today')");
  await page.reload();
  await page.locator(".home").waitFor();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  const status = page.locator(".home").getByRole("status");
  const goal = page.locator(".home-path");
  await status.or(goal).first().waitFor();
  if (!await status.isVisible()) throw new Error("Today stayed blank after the library loaded");
  await page.evaluate(() => (window as unknown as { __GOAL: () => void }).__GOAL());
  await goal.waitFor();
  if (await status.isVisible()) throw new Error("Today still says it is opening after the goal arrived");
}, "phone");

journey("phone: Today's Start review is there while its question is read, and never moves under a finger", async (page) => {
  // The question was read after the buttons were drawn: one of three lines pushed Start review to where Choose skills was.
  await page.setViewportSize({ width: 600, height: 800 }); // wide enough for a question of one line
  await page.addInitScript(() => {
    const w = window as unknown as { __SEEN: [number, number][]; __DUE: () => void };
    Object.assign(window, { __SEEN: [], __ORE_SLOW: { due: new Promise<void>((ok) => (w.__DUE = ok)) }, __ORE_FAIL: localStorage.failDue ? { due: "The library is busy." } : {} });
    const look = () => {
      const go = document.querySelector<HTMLElement>(".home-go");
      if (go?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) w.__SEEN.push([performance.now(), go.getBoundingClientRect().top]);
      requestAnimationFrame(look);
    };
    look();
  });
  const seen = () => page.evaluate(() => (window as unknown as { __SEEN: [number, number][] }).__SEEN);
  // A first launch, with no question's room to go by; the next one, its question on one line; one after a question of
  // many lines; and one whose question can't be read.
  for (const [room, places, fails] of [["", 1], [null, 1], ["240", 2], ["240", 2, true]] as const) {
    if (room !== null) await page.evaluate((r) => localStorage.setItem("ore.today-room", r), room);
    if (fails) await page.evaluate(() => localStorage.setItem("failDue", "1"));
    await page.reload();
    await page.locator(".home-title.waits").waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    const what = fails ? "its question unreadable" : `the room "${room}" kept`;
    if (!!(await seen()).length !== (room !== "")) throw new Error(`with ${what}, Start review was ${room === "" ? "drawn" : "not there"} before its question was read`);
    // A press where a step below lands opens nothing while things move.
    const early = await page.evaluate(async () => {
      (window as unknown as { __DUE: () => void }).__DUE();
      while (document.querySelector(".home-title.waits")) await new Promise(requestAnimationFrame);
      return getComputedStyle(document.querySelector(".home-path .home-read .home-open")!).pointerEvents;
    });
    if ((early === "none") !== (places === 2)) throw new Error(`with ${what}, the reading under it ${early === "none" ? "ignores" : "takes"} a press as the question comes in`);
    if (fails && (await page.locator(".home-ask").count())) throw new Error("the question was read after all");
    if (!fails && (await page.locator(".home-ask").evaluate((e) => e.getBoundingClientRect().height)) > 40) throw new Error("the question takes more than one line here: widen the window");
    await page.waitForTimeout(500);
    const at = await seen();
    const tops = [...new Set(at.map(([, top]) => top))];
    if (tops.length !== places) throw new Error(`with ${what}, Start review was seen at ${tops.join(", then ") || "no place"} pt from the top`);
    for (const [i, [ms, top]] of at.entries()) if (i && top !== at[i - 1]![1] && ms - at[i - 1]![0] < 250) throw new Error(`with ${what}, Start review jumped from ${at[i - 1]![1]} to ${top} pt in ${Math.round(ms - at[i - 1]![0])} ms`);
    if (!(await page.locator(".home-read .home-open").evaluate((e) => getComputedStyle(e).pointerEvents !== "none"))) throw new Error(`with ${what}, the reading still ignores a press`);
  }
}, "phone");

journey("phone: Today's Start review is as wide as its step, and nothing in it runs past the edge at 320 pt and the largest text (F1319)", async (page) => {
  await page.locator(".home-ask").waitFor();
  for (const [width, scale] of [[390, 1], [320, 1], [320, 1.647]] as const) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate((s) => document.documentElement.style.setProperty("--type", String(s)), scale);
    const look = await page.locator(".home-path").evaluate((goal) => {
      const inside = goal.querySelector(".home-text")!.clientWidth;
      const box = goal.getBoundingClientRect(), start = goal.querySelector(".home-go")!.getBoundingClientRect(), ask = goal.querySelector(".home-ask")!.getBoundingClientRect();
      return {
        full: start.width >= inside - 1, under: start.top >= ask.bottom,
        outside: [...goal.querySelectorAll("button, .home-sub, .home-time")].filter((e) => { const r = e.getBoundingClientRect(); return !!r.width && (r.left < box.left - 1 || r.right > box.right + 1); }).map((e) => e.textContent),
      };
    });
    if (!look.full || !look.under || look.outside.length) throw new Error(`Today at ${width} pt, ${scale}×: ${JSON.stringify(look)}`);
  }
}, "phone");

// F1321: measure the default before changing Dynamic Type.
journey("phone: Today's list titles are 17 pt and the bar's buttons are 44 pt rounds (iPhone sizing A)", async (page) => {
  await readToday(page, AGENTS); // open: a step he has done is a closed line, smaller
  const size = await page.locator(".home-read .home-title").first().evaluate((e) => getComputedStyle(e).fontSize);
  if (size !== "17px") throw new Error(`the path's titles are ${size}, the Mac's size; iOS lists are 17 pt`);
  const bar = await page.locator(".phone-root .phone-bar .phone-icon").first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height, getComputedStyle(e).borderRadius]; });
  if (bar[0] !== 44 || bar[1] !== 44 || !String(bar[2]).startsWith("999")) throw new Error(`the bar's Settings button is ${bar[0]}×${bar[1]}, radius ${bar[2]}: want a 44 pt round`);
}, "phone");

journey("phone: Jump back in stands under Today's path, and a tap on a row opens it", async (page) => {
  await readToday(page, AGENTS);
  // Not the lecture: a cloud thread's WebKit crashes on a page with a recording.
  const row = page.locator(".home-jump .home-source").filter({ hasNotText: "Lecture" }).first();
  await row.waitFor();
  const [y, path] = [(await row.boundingBox())!.y, (await page.locator(".home-path").boundingBox())!];
  if (y < path.y + path.height) throw new Error("a source stands beside or over the path");
  const title = (await row.locator(".home-open").innerText()).trim();
  if (title === AGENTS) throw new Error("today's reading is in Jump back in too");
  await row.scrollIntoViewIfNeeded();
  await tap(page, row.locator(".thumb"));
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
}, "phone");

journey("phone: renaming the reading on Today keeps the field above the keyboard (F71)", async (page) => {
  // Today's lower rows sat where the keyboard comes up, and only the reader and Skills lifted their fields.
  const rows = page.locator(".home-read");
  await rows.waitFor();
  await press(page, rows.last());
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  const field = page.locator(".home-read input");
  await field.waitFor();
  await keyboardUp(page, 500);
  await until("the rename field is above the keyboard", async () => {
    const b = await field.boundingBox();
    return !!b && b.y + b.height <= 844 - 500 + 0.5;
  });
}, "phone");

journey("phone: a hold's lift lands on the menu that opened under the finger: no pick, and no press on that item (F945)", async (page) => {
  // The every-control sweep read the lift's click as a press on the item under the finger, and failed the journey
  // above whenever its next tap came more than a second later (a slow runner).
  const rows = page.locator(".home-read");
  await rows.waitFor();
  await rows.last().evaluate((r) => r.scrollIntoView({ block: "center" }));
  await press(page, rows.last());
  const menu = page.getByRole("menu");
  await menu.waitFor();
  await page.waitForTimeout(1300); // past the second the sweep gives a press to show something
  if (!(await menu.isVisible())) throw new Error("the lift picked an item: the menu closed");
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  await page.locator(".home-read input").waitFor();
}, "phone");

journey("phone: Remove on a link still being read takes it off at once (F79)", async (page) => {
  // The remove waited its turn behind the read of a link that hung, so the tap showed nothing for 15 s.
  const held: Route[] = [];
  await page.route("https://example.com/articles/slow", (r) => void held.push(r)); // never answers
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://example.com/articles/slow");
  await tap(page, page.getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  const row = page.locator(".phone-waiting").filter({ hasText: "example.com/articles/slow" });
  await tap(page, row.getByRole("button", { name: "Remove" }));
  await row.waitFor({ state: "detached", timeout: 1000 });
  // The hung read is let go, so the journey leaves no call in flight (the phone build counts its calls too, F477).
  for (const r of held) await r.abort();
}, "phone");

journey("phone: the add sheet says what a link will come in as before Add, its title, author and length, or why its page can't be read", async (page) => {
  // The Mac's Add box showed it (#745); the phone's sheet showed nothing until the import.
  const words = "<p>Speed is the trait that predicts success for early-stage founders, more than any other one.</p>".repeat(90);
  const html = (title: string, body: string) => `<html><head><title>${title}</title><meta name="author" content="NFX"></head><body><article><h1>${title}</h1>${body}</article></body></html>`;
  await page.route("https://example.com/articles/fast", (r) => r.fulfill({ contentType: "text/html", body: html("How to Move Fast", words) }));
  await page.route("https://example.com/articles/wall", (r) => r.fulfill({ contentType: "text/html", body: html("Just a moment...", "<p>Checking your browser. Verify you are human.</p>") }));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const sheet = page.locator(".add-link");
  await sheet.locator(".field").fill("https://example.com/articles/fast");
  await sheet.locator(".add-link-peek").filter({ hasText: "How to Move Fast · NFX · 6 min" }).waitFor();
  await sheet.locator(".field").fill("https://example.com/articles/wall");
  await sheet.locator(".add-link-peek").filter({ hasText: "Your Mac will try it." }).waitFor();
  await sheet.locator(".field").fill("not a link");
  await sheet.locator(".add-link-peek").waitFor({ state: "detached" });
}, "phone");

journey("phone: a jump from Sections puts the heading below the Back bar, not under it (F73)", async (page) => {
  // The jump put the heading 24pt under the scroller's top, which on the phone is under the floating Back bar.
  await phoneSource(page, TESTING);
  await tap(page, page.locator(".read-sections"));
  await tap(page, page.locator(".sections-sheet .pick-row").last());
  await page.locator(".sections-sheet").waitFor({ state: "detached" });
  await until("the heading is in sight below the bar", () =>
    page.evaluate(() => {
      const bar = document.querySelector(".phone-source > .phone-bar")!.getBoundingClientRect();
      const hs = [...document.querySelectorAll(".phone-reader .doc :is(h1, h2, h3)")];
      const h = hs[hs.length - 1]!.getBoundingClientRect();
      (window as unknown as { __jump: unknown }).__jump = { top: h.top, bar: bar.bottom, hs: hs.map((x) => x.textContent) };
      return h.top >= bar.bottom && h.top < innerHeight / 2;
    }),
  ).catch(async (e) => { throw new Error(`${e.message}: ${JSON.stringify(await page.evaluate(() => (window as unknown as { __jump: unknown }).__jump))}`); });
}, "phone");

journey("phone: Today in a library with nothing to read says to add a first source with + (F74)", async (page) => {
  // A first launch showed a zero ring and "All caught up. Read something new." with nothing to say how.
  await page.evaluate(async () => {
    const core = (await import("/src/phone/core.ts" as string)) as { run: <T>(args: string[], input: string | null) => Promise<T> };
    const all = await core.run<{ id: string }[]>(["ls", "--json"], null);
    for (const i of all) await core.run(["archive", i.id, "--json"], null);
  });
  await Bun.sleep(1000); // the page's writes reach IndexedDB in the background
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await page.locator(".empty-state").filter({ hasText: "Nothing to read yet. Add a link, any text, a file or a photo with +." }).waitFor();
  if (await page.getByText("Read something new").count()) throw new Error("Today says to read something new in a library with nothing to read");
  // The empty library's own button opens Add (D449), and is a 44 pt tap.
  const first = page.getByRole("button", { name: "Add your first source" });
  if ((await first.boundingBox())!.height < 44) throw new Error("the empty library's button is under 44 pt");
  await tap(page, first);
  await page.locator(".add-link .field").waitFor();
  // Sources opens on the same mole, line and button in an empty library, as the Mac's All sources does (D449).
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await phoneTab(page, "Sources");
  const there = page.locator(".phone-root .phone-sources .empty-start");
  await there.filter({ hasText: "Nothing to read yet. Add a link, any text, a file or a photo with +." }).waitFor();
  await tap(page, there.getByRole("button", { name: "Add your first source" }));
  await page.locator(".add-link .field").waitFor();
  // Search before a word is typed says nothing: it said "No matches" (F2292).
  await page.reload();
  await page.locator(".phone-app").waitFor();
  await tap(page, page.locator(".phone-tabs").getByRole("button", { name: "Search" }));
  await page.locator(".palette-close").waitFor();
  await page.waitForTimeout(500);
  if (await page.getByText("No matches").count()) throw new Error("an empty search in an empty library says No matches");
}, "phone");

journey("phone: a Sources row is a small picture, the title, a line of how long it is and who made it, and its skills at the right (Matter)", async (page) => {
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li button .phone-lined").first().waitFor();
  for (const t of [1, 28 / 17]) {
    await page.evaluate((t) => document.documentElement.style.setProperty("--type", String(t)), t);
    const bad = await page.locator(".phone-sources li button:not(.phone-course)").evaluateAll((rows) => rows.flatMap((row) => {
      const r = row.getBoundingClientRect(), pic = row.querySelector(".phone-thumb")!.getBoundingClientRect();
      const title = row.querySelector(".phone-lined > span")!, line = row.querySelector<HTMLElement>(".phone-lined > small");
      const skills = row.querySelector(".phone-row-skills")?.getBoundingClientRect();
      const name = title.textContent!.slice(0, 30), out: string[] = [];
      // A picture is 44 pt square; with none the kind's icon stands bare, only its own width in a list with no picture (D447, D450).
      const bare = row.matches(".phone-sources:not(:has(img.thumb)) *") ? 24 : 44;
      if (row.querySelector(".phone-thumb.none") ? Math.round(pic.width) !== bare || getComputedStyle(row.querySelector(".phone-thumb")!).backgroundColor !== "rgba(0, 0, 0, 0)" : Math.round(pic.width) !== 44 || Math.round(pic.height) !== 44)
        out.push(`${name}: the picture is ${Math.round(pic.width)}×${Math.round(pic.height)}, ${getComputedStyle(row.querySelector(".phone-thumb")!).backgroundColor}`);
      if (r.height < 44) out.push(`${name}: the row is ${Math.round(r.height)} pt tall`);
      if (line && (line.getBoundingClientRect().top < title.getBoundingClientRect().bottom - 1 || line.scrollHeight > line.clientHeight + 2)) out.push(`${name}: the line under the title is not one line under it`);
      if (skills && (skills.right > r.right + 1 || skills.left < title.getBoundingClientRect().right)) out.push(`${name}: its skills are not at the row's right, clear of the title`);
      return out;
    }));
    if (bad.length) throw new Error(`at text size ${t.toFixed(2)}: ${bad.join("; ")}`);
  }
  const lines = await page.locator(".phone-sources section").first().locator(".phone-lined > small").allInnerTexts();
  if (!lines.some((l) => /^\d+ min( left)?( · .+)?$/.test(l))) throw new Error(`no To read row says how long it is: ${lines.slice(0, 5).join(" | ")}`);
  if (!(await page.locator(".phone-sources .phone-row-skills .skill-icon").count())) throw new Error("no row shows a skill's icon");
}, "phone");

journey("phone: an episode on a phone that can't hear speech says the Mac fills its transcript, not that it is on its way (F77)", async (page) => {
  // With no speech model (the Simulator, an older phone) the episode said “on its way” for good: the Mac fills it.
  const cors = { "access-control-allow-origin": "*" };
  const audio = "https://media.example.com/quiet-rooms.mp3";
  await page.route("https://itunes.apple.com/lookup?**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ results: [{ trackId: 1000670069360, episodeUrl: audio, trackName: "Quiet rooms", collectionName: "Ride Home", releaseDate: "2024-09-19T08:00:00Z" }] }) }));
  await page.route(audio, (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", headers: cors, body: Buffer.alloc(200_000) }));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://podcasts.apple.com/us/podcast/quiet-rooms/id1355212895?i=1000670069360");
  await tap(page, page.getByRole("button", { name: "Add", exact: true }));
  await page.getByText("Added “Quiet rooms”").waitFor();
  await phoneTab(page, "Sources");
  await tap(page, page.locator(".phone-sources button").filter({ hasText: "Quiet rooms" }));
  await page.locator(".doc-empty").filter({ hasText: "The transcript comes in when Ore is open on your Mac." }).waitFor();
}, "phone");

journey("phone: a long press on a Today source opens its menu", async (page) => {
  // Tyler 2026-11-12: holding a source on Today did nothing. Only the Sources list had the hold; Today's rows
  // left it to Radix, whose touch timer gives up at a finger's first few points of drift.
  await press(page, page.locator(".home-read").first());
  await page.getByRole("menuitem", { name: /Move to (Done|To read)/ }).waitFor();
  // The lift's click landed on the menu that opened under the finger and picked Open.
  await Bun.sleep(300);
  if (await page.locator(".phone-reader").count()) throw new Error("lifting the finger after the hold opened the source");
  if (!(await page.getByRole("menuitem", { name: "Review this source" }).isVisible())) throw new Error("the menu closed as the finger lifted");
  await page.keyboard.press("Escape");
  // The Sources list's rows hold too, and their menu stays on screen (it ran off at the finger's x).
  await page.evaluate(() => localStorage.setItem("ore-phone-place", JSON.stringify({ tab: "sources", skill: null, openId: null, review: null })));
  await page.reload();
  await press(page, page.locator(".phone-sources li button").first());
  await page.getByRole("menuitem", { name: "Archive" }).waitFor();
  // Renamed in place, the row still holds: its touch listeners stay on the row through the field.
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  const field = page.locator(".phone-row-rename input");
  await field.fill("A renamed source");
  await field.press("Enter");
  const renamed = page.locator(".phone-sources li button").filter({ hasText: "A renamed source" });
  await renamed.waitFor();
  await press(page, renamed);
  await page.getByRole("menuitem", { name: "Pin to top" }).waitFor();
}, "phone");

journey("phone: No skill in Skills lists the sources with no skill, only while there are some, and a held source sets its Importance (D345)", async (page) => {
  const noSkill = page.locator(".phone-skills").getByRole("button", { name: "No skill", exact: true });
  await phoneTab(page, "Skills");
  await page.locator(".phone-skills section button").first().waitFor();
  if (await noSkill.count()) throw new Error("Skills has a No skill row with every source under a skill");
  await page.setViewportSize({ width: 390, height: 600 }); // A short viewport stands in for a long list.
  const { createItem } = (await import(join(import.meta.dir, "../../../../packages/core/src/index.ts"))) as { createItem: (lib: { root: string }, d: object) => Promise<{ dir: string }> };
  await phoneWith(page, async () => (await createItem({ root: PHONE_LIB }, { type: "article", title: "A values guide", body: "Write down the five things you would defend." })).dir, async () => {
    await phoneTab(page, "Skills");
    await noSkill.waitFor();
    // Searching for No skill twice must leave Skills underneath in place.
    const skills = page.locator(".phone-root main");
    const end = await skills.evaluate((el) => ((el.scrollTop = el.scrollHeight), el.scrollTop));
    if (end < 50) throw new Error(`Skills is too short to scroll (${end}px)`);
    for (let n = 0; n < 2; n++) {
      await tap(page, page.getByRole("button", { name: "Search", exact: true }));
      await page.locator(".palette-field input").fill("No skill");
      await tap(page, page.getByRole("option", { name: "No skill", exact: true }));
      await page.locator(".palette-field").waitFor({ state: "detached" });
      await page.getByRole("heading", { name: "No skill", level: 1 }).waitFor();
    }
    await tap(page, page.getByRole("button", { name: "Skills", exact: true }));
    await page.locator(".phone-sublist").waitFor({ state: "detached" });
    const back = await skills.evaluate((el) => el.scrollTop);
    if (Math.abs(back - end) > 1) throw new Error(`Back from No skill moved Skills from ${end}px to ${back}px`);
    await page.setViewportSize({ width: 390, height: 844 });
    await tap(page, noSkill);
    const rows = page.locator(".phone-sources li button");
    await until("only the source with no skill is listed", async () => (await rows.count()) === 1 && (await rows.first().innerText()).includes("A values guide"));
    // Held, Importance ▸ ticks Normal with no skill; Focus is set and ticked the next time.
    const levels = async () => {
      await press(page, rows.first());
      await tap(page, page.getByRole("menuitem", { name: "Importance" }));
      await page.getByRole("menuitemcheckbox", { name: "Focus" }).waitFor();
      return page.getByRole("menuitemcheckbox").evaluateAll((els) => els.map((e) => `${e.textContent}${e.getAttribute("aria-checked") === "true" ? "✓" : ""}`).join(" "));
    };
    if ((await levels()) !== "Focus Normal✓ Light") throw new Error(`with no skill and nothing set: ${await levels()}`);
    await tap(page, page.getByRole("menuitemcheckbox", { name: "Focus" }));
    await page.getByText("A values guide: Focus").waitFor();
    await until("Focus is ticked", async () => {
      const now = await levels();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      return now === "Focus✓ Normal Light";
    });
  });
  // The saved No skill list still opens. Back leads to Skills, where that row has now gone.
  await page.addInitScript(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { ls: 1600 }));
  await page.reload();
  await page.getByRole("heading", { name: "No skill", level: 1 }).waitFor();
  await page.locator(".phone-sublist [role=status]").filter({ hasText: "Opening" }).waitFor({ timeout: 3000 });
  await page.locator(".phone-sublist .phone-empty", { hasText: "Nothing here yet" }).waitFor();
  await tap(page, page.getByRole("button", { name: "Skills", exact: true }));
  await page.locator(".phone-sublist").waitFor({ state: "detached" });
  await page.locator(".phone-skills section button").first().waitFor();
  if (await noSkill.count()) throw new Error("the No skill row stayed after its last source went");
}, "phone");

journey("phone: a held row in a skill's list opens its own menu only; Return in Rename opens nothing; Rename… is on Today's rows too (F46–F48)", async (page) => {
  // On a skill's page a held row is under the section's own menu: a finger's pointer opens only the row's (F46).
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Reading");
  const row = page.locator(".phone-sheet .phone-shelf li button").first();
  await row.waitFor();
  const b = (await row.boundingBox())!;
  await row.evaluate((el, [x, y]) => el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true, clientX: x, clientY: y })), [b.x + b.width / 2, b.y + b.height / 2]);
  // Held long enough to read the menu: letting go still picks nothing from it (F3260).
  await press(page, row, 1700);
  await page.getByRole("menuitem", { name: "Review this source" }).waitFor();
  await Bun.sleep(200);
  if (await page.getByRole("menuitem", { name: "Search sources" }).count()) throw new Error("the section's menu opened over the row's");
  // The Sources list's Return saves and stays on the list (F47).
  const place = (tab: string) => page.evaluate((tab) => localStorage.setItem("ore-phone-place", JSON.stringify({ tab, skill: null, openId: null, review: null })), tab);
  await place("sources");
  await page.reload();
  await press(page, page.locator(".phone-sources li button").first());
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  const field = page.locator(".phone-row-rename input");
  await field.fill("Renamed in Sources");
  await field.press("Enter");
  await page.locator(".phone-sources li button", { hasText: "Renamed in Sources" }).waitFor();
  await Bun.sleep(400);
  if (await page.locator(".phone-reader").count()) throw new Error("Return in the rename field opened the source");
  // Today's rows rename in place, as the Sources list's do (F48, D225).
  await place("today");
  await page.reload();
  await press(page, page.locator(".home-read").first());
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  const today = page.locator(".home-read input");
  await today.fill("Renamed on Today");
  await today.press("Enter");
  await page.locator(".home-read", { hasText: "Renamed on Today" }).waitFor();
  await Bun.sleep(400);
  if (await page.locator(".phone-reader").count()) throw new Error("Return in Today's rename field opened the source");
}, "phone");

journey("phone: a link added is read on the phone itself; one it can't read waits for the Mac, and Remove takes it off", async (page) => {
  // D235: the link is saved to the inbox, then the phone imports it with the Mac's own importer.
  const para = "Mixing kinds of problems in one sitting makes each one harder to start and easier to keep. ";
  const article = `<html><head><title>Interleaving in practice</title></head><body><article><h1>Interleaving in practice</h1>${`<p>${para.repeat(5)}</p>`.repeat(4)}</article></body></html>`;
  await page.route("https://example.com/articles/interleaving", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "access-control-allow-origin": "*" }, body: article }));
  await page.route("https://example.com/articles/offline", (r) => r.abort());
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://notalink");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link .phone-error").filter({ hasText: "isn’t a link" }).waitFor();
  await page.locator(".add-link .field").fill("https://example.com/articles/interleaving");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “Interleaving in practice”").waitFor();
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources").getByText("Interleaving in practice").first().waitFor();
  if (await page.locator(".phone-waiting").count()) throw new Error("the link it read is still listed as coming in");
  // One the phone can't reach keeps its reason, and the Mac tries it.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://example.com/articles/offline");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  const row = page.locator(".phone-waiting").filter({ hasText: "example.com/articles/offline" });
  await row.getByText("Your Mac will try it.").waitFor();
  // The row on screen says why: a toast saying it again was the same failure twice (F2254).
  const toast = page.getByText("Couldn’t read example.com here.");
  if (await toast.count()) throw new Error("a failed link shown in Coming in was also announced in a toast");
  // F59: it shows on Today too, where a share's Open lands: an episode still downloading was nowhere he looked.
  await phoneTab(page, "Today");
  await row.getByText("Your Mac will try it.").waitFor();
  // Try again reads it here once the page answers: waiting for the Mac was the only way on (real-use rounds 8 to 13).
  await page.unroute("https://example.com/articles/offline");
  let tries = 0;
  await page.route("https://example.com/articles/offline", (r) => (tries++, r.abort()));
  await tap(page, row.getByRole("button", { name: "Try again" }));
  await until("Try again read the link again", async () => tries > 0);
  await row.getByRole("button", { name: "Try again" }).waitFor();
  if (await toast.count()) throw new Error("a retry that failed again in Coming in on Today was also announced in a toast");
  // An empty file is refused in the sheet, never left waiting for an import that can't read it.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator('.add-link input[type=file][aria-label="Files"]').setInputFiles({ name: "blank.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) });
  await page.locator(".add-link .phone-error").filter({ hasText: "“blank.pdf” is empty" }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".add-link").waitFor({ state: "detached" });
  if (await page.locator(".phone-waiting").filter({ hasText: "blank.pdf" }).count()) throw new Error("the empty file is listed as coming in");
  await tap(page, row.getByRole("button", { name: "Remove" }));
  await row.waitFor({ state: "detached" });
}, "phone");

journey("phone: a YouTube link is in the library at once and says its transcript comes from the Mac", async (page) => {
  // D235: no yt-dlp on a phone, so the video comes in with its title and plays; the Mac fills the transcript.
  await page.route("https://www.youtube.com/oembed?**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ title: "How spacing works", author_name: "Learning Lab" }) }));
  await page.route(/ytimg\.com|youtube(-nocookie)?\.com\/(embed|iframe_api)/, (r) => r.abort());
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://youtu.be/abcdefghijk");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “How spacing works”").waitFor();
  // Not phoneSource: it waits for the text, and this source has none yet.
  await phoneTab(page, "Sources");
  await tap(page, page.locator(".phone-sources button").filter({ hasText: "How spacing works" }));
  await page.locator(".doc-empty").filter({ hasText: "The transcript comes in when Ore is open on your Mac." }).waitFor();
}, "phone");

journey("phone: an episode is in at once, says how far its transcript is, and fills in while he has it open", async (page) => {
  // F60: an hour's episode took minutes to download and hear before anything showed. It is a source at once
  // (title, show), the wait says what it is doing, and the transcript lands in the open reader.
  const cors = { "access-control-allow-origin": "*" };
  const audio = "https://media.example.com/master-your-sleep.mp3";
  await page.route("https://itunes.apple.com/lookup?**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ results: [{ trackId: 1000560143046, episodeUrl: audio, trackName: "Master your sleep", collectionName: "Huberman Lab", releaseDate: "2021-01-11T08:00:00Z" }] }) }));
  // A second of silence that a browser plays (a WAV), padded so the download has a size to report.
  const wav = Buffer.alloc(2_000_000);
  wav.write("RIFF", 0), wav.writeUInt32LE(36 + 16000, 4), wav.write("WAVEfmt ", 8), wav.writeUInt32LE(16, 16), wav.writeUInt16LE(1, 20), wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24), wav.writeUInt32LE(16000, 28), wav.writeUInt16LE(2, 32), wav.writeUInt16LE(16, 34), wav.write("data", 36), wav.writeUInt32LE(16000, 40);
  await page.route(audio, (r) => r.fulfill({ status: 200, contentType: "audio/wav", headers: cors, body: wav }));
  // The iPhone's speech, standing in: it hears nothing until the journey lets it.
  await page.evaluate(() => void ((window as unknown as { __ORE_HEAR: { vtt: string; hold: boolean } }).__ORE_HEAR = { vtt: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nWelcome back to the show.\n\n00:01:00.000 --> 00:01:05.000\nThanks for listening.\n\n", hold: true }));
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  await page.locator(".add-link .field").fill("https://podcasts.apple.com/us/podcast/master-your-sleep/id1545953110?i=1000560143046");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Add", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Added “Master your sleep”").waitFor();
  await phoneTab(page, "Sources");
  const row = page.locator(".phone-sources button").filter({ hasText: "Master your sleep" });
  await row.locator(".filling").filter({ hasText: "Transcribing" }).waitFor();
  await tap(page, row);
  const wait = page.locator(".doc-empty .filling");
  await wait.filter({ hasText: "Transcribing" }).waitFor();
  await wait.getByText("Keep Ore open to finish.").waitFor();
  const actions = page.getByRole("button", { name: "Source actions" });
  const sheet = page.getByRole("dialog", { name: "Source actions" });
  const finish = sheet.locator("button .name").filter({ hasText: /^Finish$/ });
  await tap(page, actions);
  await sheet.waitFor();
  if (await finish.count()) throw new Error("Source actions offered Finish before the transcript was in");
  // Escape can land on the page in the frame before focus reaches the sheet (F61).
  // Send it to that target even on a runner where the sheet has already taken focus.
  await page.evaluate(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  await sheet.waitFor({ state: "detached" });
  // It plays meanwhile, from the episode's own address: he needn't wait for the words to listen.
  await page.locator(".player-pin:has(.player.audio)").waitFor();
  await fits44(page, ".player.audio .ctl.play", "Play");
  await until("the episode's audio is ready to play", async () => !(await page.locator(".player.audio .ctl.play").isDisabled()));
  if (await page.locator(".video-error").count()) throw new Error("the episode won't play from its address");
  if (process.env.ORE_SHOT) await page.screenshot({ path: process.env.ORE_SHOT });
  await page.evaluate(() => void ((window as unknown as { __ORE_HEAR: { hold: boolean } }).__ORE_HEAR.hold = false));
  await page.getByText("Thanks for listening.").waitFor();
  if (await page.locator(".doc-empty").count()) throw new Error("the transcript is in, and the reader still says it is waiting");
  // It plays on from where it was: the transcript landing doesn't swap the audio under him.
  if (await page.locator(".video-error").count() || (await page.locator(".player.audio .ctl.play").isDisabled())) throw new Error("the transcript landing stopped the episode's audio");
  if (process.env.ORE_SHOT) await page.screenshot({ path: process.env.ORE_SHOT.replace(".png", "-after.png") });
  await tap(page, actions);
  await finish.waitFor();
}, "phone");

journey("phone: dragging down in a long paste scrolls it back up instead of closing Add (F554)", async (page) => {
  // Codex test of #519 (UX-3): the sheet's swipe down took a drag meant for the text, and closed the sheet.
  await tap(page, page.getByRole("button", { name: "Add a source", exact: true }));
  const field = page.locator(".add-link .field");
  await field.fill(Array.from({ length: 80 }, (_, i) => `Line ${i + 1} of a long pasted article.`).join("\n"));
  await field.evaluate((el) => (el.scrollTop = el.scrollHeight));
  const box = (await field.boundingBox())!;
  await swipe(page, [box.x + box.width / 2, box.y + 30], [box.x + box.width / 2, box.y + box.height - 10], 300, true);
  await Bun.sleep(400);
  if (!(await page.locator(".add-link").count())) throw new Error("a drag inside the scrolled text closed Add");
  await keyboardUp(page, 336);
  const sheet = page.getByRole("dialog", { name: "Add a source" });
  const fits = await sheet.getByRole("button").evaluateAll((buttons) => buttons.length === 5 && buttons.every((b) => {
    const { top, bottom } = b.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight - 336 + 1;
  }));
  const submit = (await sheet.getByRole("button", { name: "Add", exact: true }).boundingBox())!;
  if (!fits || submit.y + submit.height > (await field.boundingBox())!.y) throw new Error("Add, Close, Files, Photos and the camera must stay above the keyboard, with Add above the paste");

  // On a short screen the whole form scrolls. Dragging back from a picker must reach
  // the header before a new swipe down can dismiss the sheet.
  await page.setViewportSize({ width: 320, height: 568 });
  await keyboardUp(page, 300);
  await until("the form itself scrolls to the pickers", () => sheet.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop > 0;
  }));
  const picker = (await sheet.getByRole("button", { name: "Choose a file" }).boundingBox())!;
  await swipe(page, [100, picker.y + 15], [100, picker.y + 150], 200, true);
  await Bun.sleep(400);
  if (!(await sheet.count())) throw new Error("scrolling back to Add from the file picker closed the form");
  await sheet.evaluate((el) => { el.scrollTop = 0; });
  await tap(page, sheet.getByRole("button", { name: "Close add" }));
  await sheet.waitFor({ state: "detached" });
}, "phone");

journey("phone: New skill's field and its refusal stay above the keyboard", async (page) => {
  await page.evaluate(() => document.documentElement.style.setProperty("--keyboard", "336px")); // iOS's keyboard, as the shell measures it
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "New skill" }));
  const field = page.getByRole("textbox", { name: "New skill name" });
  await field.fill("learning");
  await field.press("Enter");
  const error = page.locator(".phone-new-error");
  await error.waitFor();
  await until("the field and the refusal sit above the keyboard", async () => {
    const f = (await field.boundingBox())!, e = (await error.boundingBox())!;
    return f.y + f.height <= 844 - 336 && e.y + e.height <= 844 - 336;
  });
  await tap(page, page.getByRole("button", { name: "Search", exact: true }));
  await page.locator(".palette-field input:focus").waitFor();
  await tap(page, page.locator(".palette-close"));
  await page.locator(".palette-field").waitFor({ state: "detached" });
  if (!await error.isVisible() || await field.inputValue() !== "learning") throw new Error("Search lost the taken name and its reason");
  await field.press("Escape");
  await page.evaluate(() => document.documentElement.style.removeProperty("--keyboard"));

  // A pull, unlike a tap on Search, can leave the name focused right up to the moment Search opens.
  const list = page.locator(".phone-skills section");
  await tap(page, page.locator(".phone-new"));
  await field.fill("Juggling balls");
  await page.locator(".phone-new-skill input:focus").waitFor();
  // A pull starts at the top of the list: the skills' rows (52 pt, in groups, D451) run past the screen, so the
  // field brought the list down to it.
  await list.first().evaluate((s) => { for (let a: HTMLElement | null = s.parentElement; a; a = a.parentElement) if (a.scrollTop) a.scrollTop = 0; });
  const row = (await list.locator("button").first().boundingBox())!;
  await swipe(page, [195, row.y + 22], [195, row.y + 142], 250, true);
  await page.locator(".palette-field input:focus").waitFor();
  await settled(page);
  await tap(page, page.locator(".palette-close"));
  await page.locator(".palette-field").waitFor({ state: "detached" });
  if (!await list.getByText("Juggling balls", { exact: true }).isVisible())
    throw new Error("pulling Search discarded the skill name");
}, "phone");

journey("phone: a double tap on an open picture zooms it, and keeps it open (Photos)", async (page) => {
  await phoneSource(page, AGENTS);
  const img = page.locator(".phone-reader .doc img").first();
  await until("the saved picture loads from the library", () => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0));
  await tap(page, img);
  const view = page.locator(".figure-view");
  await pictureOpen(page);
  const scale = () => view.evaluate((v) => Math.max(...[...v.querySelectorAll<HTMLElement>("*")].map((el) => new DOMMatrix(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform).a)));
  await page.touchscreen.tap(195, 422);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(195, 422);
  await page.waitForTimeout(700);
  if (!(await view.count())) throw new Error("a double tap closed the picture");
  await until("a double tap zooms in", async () => (await scale()) > 1.5);
  await page.touchscreen.tap(195, 422);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(195, 422);
  // All the way out: a tap in the zoom's last frames only stops it, as a finger on a glide does (F3319).
  await until("a second double tap zooms back out", async () => (await scale()) === 1);
  await page.touchscreen.tap(195, 422);
  await view.waitFor({ state: "detached" });
  // Quick taps meant for the paragraph beside it: the ones after the tap that opened it neither zoom nor close it.
  const box = (await img.boundingBox())!;
  for (let i = 0; i < 3; i++) (await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2), await page.waitForTimeout(40));
  await page.waitForTimeout(900);
  if (!(await view.count())) throw new Error("the second tap of a double tap put the picture away as it opened");
  if ((await scale()) > 1.05) throw new Error("the picture opened already zoomed in");
  // Zoomed in, one tap still puts it back (D230): there is no other sign of the way out.
  await page.touchscreen.tap(195, 422);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(195, 422);
  await until("it zooms in again", async () => (await scale()) > 1.5);
  await page.waitForTimeout(500);
  await swipe(page, [195, 422], [120, 422], 250);
  await page.waitForTimeout(900);
  if (!(await view.count())) throw new Error("dragging the zoomed picture put it back");
  await page.touchscreen.tap(195, 422);
  await view.waitFor({ state: "detached" });
}, "phone");

journey("phone: a slow double tap on an open picture zooms it: the first tap's close waits while a finger is down (F896)", async (page) => {
  // The second finger down in time and up late: the first tap's close ran under it, its way back stopped by the
  // finger, so the picture never left and an unseen layer took every touch after.
  await phoneSource(page, AGENTS);
  const img = page.locator(".phone-reader .doc img").first();
  await until("the saved picture loads from the library", () => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0));
  await tap(page, img);
  const view = page.locator(".figure-view");
  await pictureOpen(page);
  await atRest(view);
  await view.evaluate(async (v) => {
    const send = (type: string) => {
      const t = { clientX: 195, clientY: 422, target: v, identifier: 1 };
      v.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: type === "touchend" ? [] : [t], changedTouches: [t] }));
    };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    send("touchstart");
    send("touchend");
    await wait(150);
    send("touchstart");
    await wait(250);
    send("touchend");
  });
  await until("the double tap zooms in", () => view.locator(".react-transform-component").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a > 1.5));
}, "phone");

journey("phone: Today starts the new day at midnight without a reload (F172)", async (page) => {
  // Left open overnight, Home kept yesterday's minutes (and "All caught up" with no Start review) until a reload.
  const late = new Date();
  late.setHours(23, 50, 0, 0);
  await ownClock(page, late);
  await page.reload();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  const ring = page.locator(".home-path [aria-label$='minutes today']").first();
  await ring.waitFor();
  const before = await ring.getAttribute("aria-label");
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
  await sure.waitFor();
  await page.clock.fastForward("03:00");
  const field = page.locator(".phone-full .quiz-answer:visible");
  if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
  await tap(page, sure);
  const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
  if (await check.count()) await tap(page, check);
  // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
  if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
  for (let i = 0; i < 3 && (await page.locator(".phone-full .review").count()); i++) {
    await tap(page, page.getByRole("button", { name: "Leave review" }));
    await page.waitForTimeout(400);
  }
  await until("Review is closed", async () => !(await page.locator(".phone-full .review").count()));
  await until("Today counts the rating", async () => (await ring.getAttribute("aria-label")) !== before);
  // Past midnight, with the app still open: the new day's minutes start from none.
  await page.clock.fastForward("09:00:00");
  await until("Today shows the new day", async () => (await ring.getAttribute("aria-label")) === before, 5000);
}, "phone");

journey("phone: VoiceOver hears Explain's answer and that marking is his, its marks show no extra pictures, a picker's Select all is a 44 pt tap, and Done gives focus back (Codex sweep 3, a11y)", async (page) => {
  await tap(page, page.getByRole("button", { name: "Choose skills" }));
  const all = page.locator(".pick-all");
  await all.waitFor();
  const h = await all.evaluate((e) => Math.max(e.getBoundingClientRect().height, parseFloat(getComputedStyle(e, "::after").height) || 0));
  if (h < 44) throw new Error(`Select all is a ${Math.round(h)} pt tap`);
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  const field = page.locator(".phone-full textarea:visible");
  for (let i = 0; ; i++) {
    await page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }).waitFor();
    if (await field.count()) break;
    if (i > 10) throw new Error("no Explain exercise came up");
    await tapFact(page);
    await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Good/ }));
    await Bun.sleep(300);
  }
  await tap(page, field);
  await page.keyboard.type("Rereading feels fluent.");
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ }));
  await tap(page, page.locator(".phone-full button:visible").filter({ hasText: /^Check/ }));
  const live = page.locator(".review > .sr-only[aria-live]");
  await until("the live region says the answer is there and the marking is his", async () => /Answer: .*Mark what you got/.test(await live.innerText()));
  const pictures = await page.locator(".quiz-mark svg:not([aria-hidden=true])").count();
  if (pictures) throw new Error(`${pictures} mark pictures are read as unnamed images`);
  await tap(page, page.getByRole("button", { name: "Leave review" }));
  await tap(page, page.locator(".review-end button").filter({ hasText: /^Done/ }));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  await until("focus is back on a control, not the page", async () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body));
}, "phone");

// F1631
journey("phone: one tap reaches each bottom destination and Back returns from Archive to Sources", async (page) => {
  await page.locator(".home").waitFor();
  const nav = page.getByRole("navigation", { name: "Library" });
  const names = (await nav.getByRole("button").allTextContents()).join("|");
  if (names !== "Today|Feed|Sources|Skills|Search") throw new Error(`Expected five bottom destinations, found "${names}"`);
  for (const [width, large] of [[320, true], [390, false]] as const) {
    await page.setViewportSize({ width, height: 844 });
    const fits = await nav.evaluate((el, large) => {
      document.documentElement.style.setProperty("--type", large ? String(28 / 17) : "1");
      document.documentElement.style.setProperty("--bold", large ? "1" : "0");
      const bar = el.getBoundingClientRect();
      return bar.bottom === innerHeight && bar.height >= 44 && bar.height <= 64 && [...el.querySelectorAll("button")].every((b) => {
        const r = b.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.width >= 44 && r.height >= 44 && b.scrollWidth <= b.clientWidth + 1 &&
          !!b.querySelector("svg") && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
    }, large);
    if (!fits) throw new Error(`The bottom bar or its targets do not fit at ${width} pt`);
  }
  const check = async (name: string) => {
    await nav.locator('[aria-current="page"]').filter({ hasText: name }).waitFor();
    await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    await page.getByRole("button", { name: "Add a source", exact: true }).waitFor();
    if ((await page.getByRole("button", { name: "Settings", exact: true }).count()) !== (name === "Today" ? 1 : 0))
      throw new Error(`Settings belongs on Today (checking ${name})`);
  };
  await check("Today");
  for (const name of ["Feed", "Skills", "Sources"]) {
    await tap(page, nav.getByRole("button", { name, exact: true }));
    await check(name);
  }
  // Sources and Archive arrive together. Moving to Archive needs no further list read.
  await page.locator(".phone-sources li").first().waitFor();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL?: object }).__ORE_FAIL = { ls: "Unexpected list read" }));
  await tap(page, page.getByRole("button", { name: "Archive", exact: true }));
  await page.getByRole("heading", { level: 1, name: "Archive" }).waitFor();
  const opening = page.locator(".phone-sublist [role=status]").filter({ hasText: "Opening" });
  const content = page.locator(".phone-sublist li, .phone-sublist .phone-empty:not(.phone-opening)").first();
  await content.waitFor();
  if (await opening.count() || await page.getByText("Unexpected list read").count()) throw new Error("Archive discarded the loaded list");
  if (await nav.count()) throw new Error("The underlying bar remains reachable while reading Archive");
  // F1510: when a saved Archive opens cold, the message belongs to the visible page.
  await page.addInitScript(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { ls: 1600 }));
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Archive" }).waitFor();
  await opening.waitFor({ timeout: 3000 });
  await page.evaluate(() => delete (window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW);
  await opening.waitFor({ state: "detached" });
  await content.waitFor();
  await swipe(page, [6, 300], [270, 300]);
  await check("Sources");
  await tap(page, nav.getByRole("button", { name: "Search", exact: true }));
  await page.locator(".palette-field").waitFor();
  await tap(page, page.locator(".palette-close"));
  await check("Sources");
}, "phone");

journey("phone: each list keeps its scroll when he goes to another and back", async (page) => {
  // The lists share one scroller, so a list came back where Today had left it. A short screen stands in for a long library.
  await page.setViewportSize({ width: 390, height: 360 });
  const main = page.locator("main.phone-page");
  await phoneTab(page, "Sources");
  await page.locator(".phone-sources li").first().waitFor();
  const end = await main.evaluate((m) => ((m.scrollTop = m.scrollHeight), m.scrollTop));
  if (end < 50) throw new Error(`Sources is too short to scroll (${end}px)`);
  await Bun.sleep(400); // kept a moment after he stops
  // Today has no place kept yet: it opens at its top, not where Sources was.
  await phoneTab(page, "Today");
  await until("Today opens at its top", async () => (await main.evaluate((m) => m.scrollTop)) === 0);
  await Bun.sleep(400);
  await phoneTab(page, "Sources");
  await until(`Sources comes back at ${end}px`, async () => Math.abs((await main.evaluate((m) => m.scrollTop)) - end) <= 1);
  await tap(page, page.getByRole("navigation", { name: "Library" }).getByRole("button", { name: "Sources" }));
  await until("tapping Sources again returns to its top", async () => (await main.evaluate((m) => m.scrollTop)) === 0);
}, "phone");

// iOS takes a first tap as a hover when the hover shows or hides something, and clicks only on the second (F54).
journey("phone: a hover on a Today row shows or hides nothing, so one tap opens it", async (page) => {
  await readToday(page, AGENTS);
  const row = page.locator(".home-read").first();
  await row.waitFor();
  await row.hover();
  const read = await row.evaluate((el) => ({ more: getComputedStyle(el.querySelector(".more")!).display, time: getComputedStyle(el.querySelector(".home-time")!).visibility }));
  if (read.more !== "none" || read.time !== "visible") throw new Error(`a hover on a Today row changes it: ⋯ ${read.more}, how long is left ${read.time}`);
  await tap(page, row.locator(".home-open"));
  await page.locator(".phone-reader").waitFor();
}, "phone");

journey("phone: Source actions offers no Reimport, which needs the Mac", async (page) => {
  // The phone can't fetch a page or reread an original (its CSP and its library leave both to the Mac, D78):
  // offered, Reimport failed blaming the connection. Like Listen, it isn't offered.
  await phoneSource(page, AGENTS);
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  await page.locator(".action-sheet").waitFor();
  if (await page.locator(".action-sheet button").filter({ hasText: "Reimport" }).count()) throw new Error("Reimport is offered on the phone");
}, "phone");

journey("phone: a recording plays from a bar above the bottom bar, its timestamps on screen", async (page) => {
  // Hold the file while the extra loading line is on screen, then check the shorter bar too.
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/library-file\/.*\.wav/, async (route) => { await held; await route.continue(); });
  await phoneSource(page, "Lecture 4");
  const bar = page.locator(".player-pin:has(.player.audio)");
  const placement = async () => {
    const b = (await bar.boundingBox())!;
    const tools = (await page.locator(".phone-tools").boundingBox())!;
    if (b.y + b.height > tools.y || b.y < 844 / 2) throw new Error(`the recording's bar is at ${Math.round(b.y)}–${Math.round(b.y + b.height)}, not just above the bottom bar at ${Math.round(tools.y)}`);
    // The confirmation on opening a just-added episode covered Play. The live region stays mounted
    // even between messages, so this checks its placement regardless of how quickly an import lands.
    const toast = await page.locator(".toasts").evaluate((el) => el.getBoundingClientRect().bottom);
    if (toast > b.y) throw new Error(`a toast ends at ${Math.round(toast)}, over the player at ${Math.round(b.y)}`);
  };
  try {
    await bar.getByText("Loading the recording…").waitFor();
    await placement();
  } finally { release(); }
  await bar.locator(".ctl.play:enabled").waitFor();
  await bar.locator(".video-error").waitFor({ state: "detached" });
  await placement();
  await fits44(page, ".player.audio .ctl.play", "Play");
  const left = await page.locator(".doc .ts").first().evaluate((e) => e.getBoundingClientRect().left);
  if (left < 0) throw new Error(`a timestamp starts at x ${Math.round(left)}, off the screen`);
}, "phone");

journey("phone: a toast is swiped away, down or to a side; and a small drag leaves it where it was (D317)", async (page) => {
  await phoneSource(page, TESTING);
  // A change that worked says nothing on the iPhone (D398): the toast here is the one that says what a shake took back.
  const toast = page.locator(".toast").filter({ hasText: "Undone" });
  const raise = async () => {
    await tap(page, page.getByRole("button", { name: "Source actions" }));
    await tap(page, page.locator(".action-sheet button").filter({ hasText: "Skills" }));
    await tap(page, page.locator(".action-sheet button[aria-checked]").first());
    await Bun.sleep(400);
    if (await page.locator(".toast").count()) throw new Error("a change that worked raised a toast on the iPhone");
    if (await page.locator(".action-sheet").count()) await page.touchscreen.tap(195, 40);
    await page.locator(".action-sheet").waitFor({ state: "detached" });
    await page.keyboard.press("Meta+z");
    await toast.waitFor();
    if (await toast.getByRole("button", { name: /Undo|Redo/ }).count()) throw new Error("a toast on the iPhone has an Undo or Redo button");
    const b = (await toast.boundingBox())!;
    return [b.x + 30, b.y + b.height / 2] as [number, number];
  };
  // A small drag is no swipe: it comes back.
  let at = await raise();
  await swipe(page, at, [at[0] + 20, at[1]], 300);
  await Bun.sleep(300);
  if (!(await toast.count())) throw new Error("a 20pt drag closed the toast");
  if (Math.abs((await toast.boundingBox())!.x + 30 - at[0]) > 1) throw new Error("the toast did not come back to its place");
  // To the side.
  await swipe(page, at, [at[0] + 120, at[1]]);
  await toast.waitFor({ state: "detached", timeout: 1500 });
  // Down.
  at = await raise();
  await swipe(page, at, [at[0], at[1] + 70]);
  await toast.waitFor({ state: "detached", timeout: 1500 });
}, "phone");

journey("iPhone Skills: every skill's name starts on one line, with an icon or without one (F386)", async (page) => {
  await phoneTab(page, "Skills");
  const rows = page.locator(".phone-skills section button");
  await rows.first().waitFor();
  // Compare all the leading edges in the same frame (F391).
  const at = await rows.evaluateAll((all) => all.map((b) => ({ name: b.textContent, x: Math.round(b.querySelector(".phone-title")!.getBoundingClientRect().left), dot: !!b.querySelector(".skill-icon.dot") })));
  if (!at.some((r) => r.dot) || !at.some((r) => !r.dot)) throw new Error(`the menu needs a skill with an icon and one without: ${JSON.stringify(at)}`);
  const off = at.filter((r) => r.x !== at[0]!.x);
  if (off.length) throw new Error(`names start at ${at[0]!.x}px, but: ${JSON.stringify(off)}`);
  await phoneTab(page, "Today");
}, "phone");

/** Notes each full screen as it is added: whether it was sliding in the moment it appeared. */
const WATCH_PUSHES = `window.__pushes = []; new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains("phone-full")) window.__pushes.push(n.getAnimations().length > 0); }).observe(document, { childList: true, subtree: true });`;

const pushes = (page: Page) => page.evaluate(() => (window as unknown as { __pushes: boolean[] }).__pushes);

journey("phone: Back hands focus and the first exposed tap to the tabs during the slide", async (page) => {
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  await slid(page);
  // Hold the slide with Sources exposed and Settings still over the right edge.
  const point = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>(".phone-back")!.click();
    for (const el of document.querySelectorAll(".phone-full, .phone-shell")) {
      for (const a of el.getAnimations()) {
        a.pause();
        a.currentTime = 80;
      }
    }
    const r = document.querySelector(".phone-tabs button:nth-child(3)")!.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (!await page.locator(".phone-tabs [aria-current=page]:focus").count()) throw new Error("Back left focus off the tabs");
  await page.touchscreen.tap(point.x, point.y);
  await page.locator(".phone-full, .phone-shell").evaluateAll((els) => els.forEach((e) => e.getAnimations().forEach((a) => a.finish())));
  await page.locator(".phone-full").waitFor({ state: "detached" });
  if (await page.locator(".phone-tabs [aria-current=page]").innerText() !== "Sources") throw new Error("the first tap on Sources was lost");
}, "phone");

journey("phone: a screen he opens slides in from the right and Back slides it away; the one he left open is just there at launch (D331)", async (page) => {
  await readToday(page, AGENTS);
  await page.addInitScript(WATCH_PUSHES);
  await page.reload();
  await page.locator(".phone-opening").waitFor({ state: "detached" });
  await tap(page, page.locator(".home-read .home-open").first());
  await page.locator(".phone-source .doc").first().waitFor();
  if (String(await pushes(page)) !== "true") throw new Error(`a source opened with a tap did not slide in: ${await pushes(page)}`);
  await slid(page);
  // Back: the screen is still there, on its way out, then gone, and Today is back where it was.
  await tap(page, page.locator(".phone-full .phone-back"));
  const leaving = await page.evaluate(() => document.querySelector(".phone-full")?.getAnimations().length ?? 0);
  if (!leaving) throw new Error("Back took the source away at once, with no slide out");
  await page.locator(".phone-full").waitFor({ state: "detached" });
  await until("Today is back in place", () => page.evaluate(() => { const s = document.querySelector<HTMLElement>(".phone-shell")!; return !s.getAnimations().length && s.getBoundingClientRect().x === 0; }));
  // Relaunched on a source: no slide, it is where he left it.
  await tap(page, page.locator(".home-read .home-open").first());
  await page.locator(".phone-source .doc").first().waitFor();
  await Bun.sleep(600); // The place is saved.
  await page.reload();
  await page.locator(".phone-source .doc").first().waitFor();
  if (String(await pushes(page)) !== "false") throw new Error(`the source he left open slid in at launch: ${await pushes(page)}`);
  if (await page.evaluate(() => document.querySelector(".phone-full")!.getBoundingClientRect().x) !== 0) throw new Error("the restored source is not in place");
}, "phone");

journey("phone: a sheet rises from the foot of the screen and a tap outside lets it down (D331)", async (page) => {
  await phoneSource(page, TESTING);
  await page.evaluate(() => new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.querySelector(".sheet")) (window as unknown as { __rose: string }).__rose = n.querySelector(".sheet")!.getAnimations().map((a) => (a as CSSAnimation).animationName).join(); }).observe(document.body, { childList: true }));
  await tap(page, page.getByRole("button", { name: "Source actions" }));
  const sheet = page.locator(".action-sheet");
  await sheet.waitFor();
  const rose = await page.evaluate(() => (window as unknown as { __rose: string }).__rose);
  if (rose !== "sheet-up") throw new Error(`the ⋯ sheet did not rise (animations: "${rose}")`);
  await until("the sheet is up", async () => { const b = (await sheet.boundingBox())!; return Math.abs(b.y + b.height - 844) < 1; });
  await page.touchscreen.tap(195, 120);
  await Bun.sleep(60);
  const going = await page.evaluate(() => { const s = document.querySelector<HTMLElement>(".action-sheet"); return !!s && s.style.transform.startsWith("translateY"); });
  if (!going) throw new Error("a tap outside took the sheet away at once, with no slide down");
  await sheet.waitFor({ state: "detached" });
}, "phone");

journey("phone: the long-press menu grows from its row, which stays lit while the menu is open (D331)", async (page) => {
  await readToday(page, AGENTS);
  const row = page.locator(".home-read").first();
  await row.waitFor();
  // The animations that start on the menu are written down as they start: asking the menu what is running once
  // the press has ended found nothing on a slow runner, where the 520 ms press outlasts the growing (F453).
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { __menuGrew: string[] }).__menuGrew = []);
    document.addEventListener("animationstart", (e) => { if ((e.target as Element).matches?.(".menu-list")) seen.push(e.animationName); }, true);
  });
  await press(page, row, 520);
  await page.getByRole("menu").waitFor();
  const grew = await page.evaluate(() => (window as unknown as { __menuGrew: string[] }).__menuGrew.join());
  if (grew !== "menu-grow") throw new Error(`the long-press menu did not grow from its row (animations: "${grew}")`);
  const lit = await row.evaluate((el) => { const at = el.closest("[data-menu-row]") ?? el; return getComputedStyle(at).backgroundColor !== getComputedStyle(document.body).backgroundColor && getComputedStyle(at).backgroundColor !== "rgba(0, 0, 0, 0)"; });
  if (!lit) throw new Error("the row he pressed is not lit while its menu is open");
}, "phone");

journey("phone: a switch's knob slid off its track flips it, and a slide that ends on it doesn't flip it back (Codex native scout)", async (page) => {
  // Radix's switch took only a click: a slide that ended past the track's end left it as it was (iOS's flips).
  await phoneTab(page, "Today");
  await tap(page, page.getByRole("button", { name: "Settings", exact: true }));
  const sw = page.getByRole("switch", { name: "Weekdays only" });
  const state = () => sw.getAttribute("aria-checked");
  const slide = (from: number, to: number, click: boolean) =>
    sw.evaluate((el, [from, to, click]) => {
      const r = el.getBoundingClientRect();
      const y = r.top + r.height / 2;
      const at = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y }));
      at("pointerdown", r.left + r.width * (from as number));
      for (let i = 1; i <= 6; i++) at("pointermove", r.left + r.width * ((from as number) + (((to as number) - (from as number)) * i) / 6));
      // Back and forth once on the way, as a finger may: one save, at the lift, not one per pass.
      if (Math.abs((to as number) - (from as number)) > 1) for (const f of [from, to]) at("pointermove", r.left + r.width * (f as number));
      at("pointerup", r.left + r.width * (to as number));
      // A lift on the track also sends a click; off it, none.
      if (click) el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }, [from, to, click] as const);
  const was = await state();
  if (was === "true") await tap(page, sw);
  await until("starts off", async () => (await state()) === "false");
  await slide(0.25, 0.9, true); // across the track, lifted on it
  await until("a slide right turns it on, and the lift's click doesn't turn it off again", async () => (await state()) === "true");
  await Bun.sleep(500);
  if ((await state()) !== "true") throw new Error("the lift's click flipped it back off");
  await slide(0.75, -1.5, false); // left and off the track's end, as a thumb does
  await until("a slide left past the track turns it off", async () => (await state()) === "false");
  await Bun.sleep(500);
  await tap(page, sw);
  await until("a tap still flips it", async () => (await state()) === "true");
}, "phone");

journey("phone Skills: the skills in no collection come first with no heading, as in the Mac's sidebar (F442)", async (page) => {
  await phoneTab(page, "Skills");
  const sections = await page.locator(".phone-skills section").evaluateAll((all) => all.map((s) => s.querySelector("h2")?.textContent ?? ""));
  if (sections.length < 2 || sections[0] !== "" || sections.slice(1).some((h) => !h || h === "Other")) throw new Error(`the groups in Skills are headed ${JSON.stringify(sections)}`);
}, "phone");

journey("phone: on a small phone the end screen opens at its top, its first lines in sight (Codex UX sweep)", async (page) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.reload(); // a phone this size from the start: a window shrunk after load reads as the keyboard coming up
  await tap(page, page.getByRole("button", { name: "Choose skills" }).first());
  await tap(page, page.getByRole("button", { name: /^Start review/ }).last());
  for (let i = 0; ; i++) {
    if (i > 20) throw new Error("the review never ended");
    const sure = page.locator(".phone-full button:visible").filter({ hasText: /^Think so/ });
    await sure.or(page.locator(".phone-full .review-end")).first().waitFor();
    if (!(await sure.count())) break;
    const field = page.locator(".phone-full .quiz-answer:visible");
    if (await field.count()) (await tap(page, field), await page.keyboard.type("Retrieval makes the memory stronger."));
    await tap(page, sure);
    const check = page.locator(".phone-full button:visible").filter({ hasText: /^Check/ });
    if (await check.count()) await tap(page, check);
    // A short Fact answered wrong gets its second try first (D372): Check again shows the answer.
    if (await page.locator(".phone-full .review-retry").count()) await tap(page, check);
    const rating = page.locator(".phone-full button:visible").filter({ hasText: /^Good/ });
    await rating.waitFor();
    await tap(page, rating);
    await rating.waitFor({ state: "detached" }).catch(() => {});
  }
  const end = page.locator(".phone-full .review-end");
  await end.waitFor();
  await Bun.sleep(1500); // its rise and the count settle
  const top = await end.evaluate((e) => {
    let s: HTMLElement | null = e as HTMLElement;
    while (s && s.scrollHeight <= s.clientHeight + 1) s = s.parentElement;
    return { scrolled: s?.scrollTop ?? 0, first: (e.firstElementChild as HTMLElement | null)?.getBoundingClientRect().top ?? 0 };
  });
  if (top.scrolled > 1 || top.first < 0) throw new Error(`the end screen opened scrolled ${top.scrolled} pt down, its first line at y ${top.first}`);
}, "phone");

journey("phone: the skill editor in Skills has 44 pt colours, name and collection (Codex UX sweep 3)", async (page) => {
  await phoneTab(page, "Skills");
  await press(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }).first());
  await tap(page, page.getByRole("menuitem", { name: "Edit skill…" }));
  const edit = page.locator(".skill-edit");
  await edit.waitFor();
  const small = await edit.evaluate((root) => [...root.querySelectorAll<HTMLElement>(".swatch, .skill-name button, .select-button")].flatMap((e) => {
    const r = e.getBoundingClientRect();
    let [w, h] = [r.width, r.height];
    const cs = getComputedStyle(e, "::after");
    if (cs.content !== "none" && cs.position === "absolute") { const o = (v: string) => Math.max(0, -parseFloat(v) || 0); w += o(cs.left) + o(cs.right); h += o(cs.top) + o(cs.bottom); }
    return w < 44 || h < 44 ? [`${e.getAttribute("aria-label") ?? e.textContent?.trim()} ${Math.round(w)}×${Math.round(h)}`] : [];
  }));
  if (small.length) throw new Error(`taps under 44 pt in the skill editor: ${small.join(", ")}`);
  await page.keyboard.press("Escape");
}, "phone");

journey("phone: a collection in Skills renames, moves and deletes from a long press on its heading, each with Undo (parity, Codex UX sweep 4)", async (page) => {
  await phoneTab(page, "Skills");
  const heads = () => page.locator(".phone-skills h2").allInnerTexts();
  const first = (await heads())[0]!;
  const head = page.locator(".phone-skills h2", { hasText: first }).first();
  // A 44 pt target round its 12 pt line.
  const h = await head.evaluate((e) => { const r = e.getBoundingClientRect(); const a = getComputedStyle(e, "::after"); return r.height + Math.max(0, -parseFloat(a.top) || 0) + Math.max(0, -parseFloat(a.bottom) || 0); });
  if (h < 44) throw new Error(`a collection heading is a ${h} pt tap`);
  await press(page, head);
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  const field = page.getByRole("textbox", { name: "Collection name" });
  await field.fill("Renamed on the bus");
  // A save that fails keeps what he typed in the field.
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { skills: "disk full" }));
  await field.press("Enter");
  await until("the field is back with his words", async () => (await field.count()) > 0 && (await field.inputValue()) === "Renamed on the bus");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  await field.press("Enter");
  await page.locator(".phone-skills h2", { hasText: "Renamed on the bus" }).waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".phone-skills h2", { hasText: first }).waitFor();
  // Move down, then Delete (its skills stay), each undone.
  const all = await heads();
  if (all.length > 1) {
    await press(page, page.locator(".phone-skills h2", { hasText: first }).first());
    await tap(page, page.getByRole("menuitem", { name: "Move down" }));
    await until("it moved down", async () => (await heads())[1] === first);
    await page.keyboard.press("Meta+z");
    await until("Undo put it back", async () => (await heads())[0] === first);
  }
  await press(page, page.locator(".phone-skills h2", { hasText: first }).first());
  // Delete asks first, in the same menu (D398): one tap deletes nothing.
  await tap(page, page.getByRole("menuitem", { name: "Delete collection" }));
  const sure = page.getByRole("menuitem", { name: `Delete “${first}”` });
  await sure.waitFor();
  if (!(await heads()).includes(first)) throw new Error("Delete collection deleted it before he said he was sure");
  await tap(page, sure);
  await until("it is gone", async () => !(await heads()).includes(first));
  if (await page.locator(".toast").filter({ hasText: "Deleted" }).count()) throw new Error("a delete that worked raised a toast on the iPhone");
  await page.keyboard.press("Meta+z");
  await until("Undo brought it back", async () => (await heads()).includes(first));
  // A shake reports the change in Skills and leaves all the tab buttons reachable (real-use round 10).
  const said = page.locator(".toast").filter({ hasText: "Undone: Deleted" });
  await said.waitFor();
  const onTop = await said.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const nav = document.querySelector(".phone-tabs")!.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.bottom <= nav.top;
  });
  if (!onTop) throw new Error("Skills covers the Undo toast or the toast covers a tab");
}, "phone");

journey("phone: a skill's long-press menu lists each action once, with Move up and Move down (Codex UX sweep 4)", async (page) => {
  await phoneTab(page, "Skills");
  await press(page, page.locator(".phone-skills section button").nth(1));
  const names = await page.getByRole("menuitem").allInnerTexts();
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) throw new Error(`the menu lists ${twice.join(", ")} twice`);
  if (!names.some((n) => /Move up|Move down/.test(n))) throw new Error("no Move up or Move down");
  await page.keyboard.press("Escape");
}, "phone");

journey("phone: a pinned source moves up among the pinned from its long press, with Undo (parity, Codex UX sweep 4)", async (page) => {
  await phoneTab(page, "Sources");
  const row = (t: string) => page.locator(".phone-sources li").filter({ hasText: t }).first();
  const pinIt = async (t: string) => { await press(page, row(t)); await tap(page, page.getByRole("menuitem", { name: "Pin to top" })); };
  await pinIt(AGENTS);
  await pinIt(TESTING);
  const order = async () => (await page.locator(".phone-sources li").allInnerTexts()).map((x) => (x.includes(AGENTS) ? "A" : x.includes(TESTING) ? "T" : "")).filter(Boolean).slice(0, 2).join("");
  await until("pinned in the order pinned", async () => (await order()) === "AT");
  await press(page, row(TESTING));
  await tap(page, page.getByRole("menuitem", { name: "Move up" }));
  await until("it moved up", async () => (await order()) === "TA");
  await page.keyboard.press("Meta+z");
  await until("Undo put it back", async () => (await order()) === "AT");
}, "phone");

journey("phone: Undo of a filing under an archived skill archives the skill again, as on the Mac (F620)", async (page) => {
  // Architecture review 2026-11-24 (2): the phone's own copy of the Mac's refile left the skill it had brought back.
  type Core = { run: <T>(args: string[], input: string | null) => Promise<T> };
  const run = <T,>(...args: string[]) => page.evaluate(async (args) => ((await import("/src/phone/core.ts" as string)) as Core).run<unknown>([...args, "--json"], null), args) as Promise<T>;
  const shelved = await run<{ id: string }>("skills", "add", "Shelved skill");
  try {
    await run("skills", "archive", shelved.id);
    const archived = async () => !!(await run<{ id: string; archived?: boolean }[]>("skills")).find((k) => k.id === shelved.id)?.archived;
    await Bun.sleep(1000); // the page's writes reach IndexedDB in the background
    await page.reload();
    await phoneTab(page, "Sources");
    const row = page.locator(".phone-sources li").filter({ hasText: AGENTS }).first();
    await press(page, row);
    await tap(page, page.getByRole("menuitem", { name: "Skills" }));
    await tap(page, page.getByRole("menuitemcheckbox", { name: "Shelved skill" }));
    await until("filing under it brought the skill back", async () => !(await archived()));
    await page.keyboard.press("Meta+z");
    await until("Undo archived the skill again", archived);
    await Bun.sleep(400);
    if (!(await archived())) throw new Error("the skill came back after Undo archived it");
  } finally {
    await run("skills", "rm", shelved.id);
  }
}, "phone");
journey("phone: Sources narrows by kind and skill from Filter, each a tag under the title that a tap lets go (F493, D286)", async (page) => {
  await phoneTab(page, "Sources");
  const rows = () => page.locator(".phone-sources li").count();
  const all = await rows();
  const value = async (field: string, name: RegExp) => {
    await tap(page, page.getByRole("button", { name: /^Filter by/ }));
    await tap(page, page.locator(".action-sheet .pick-row").filter({ hasText: field }));
    // The row that steps back is a 44 pt tap, as the rows under it are (F545: it was 36).
    const back = (await page.locator(".action-sheet .sheet-back").boundingBox())!.height;
    if (back < 44) throw new Error(`the sheet's back row is a ${back} pt tap`);
    const row = page.locator(".action-sheet").getByRole("checkbox", { name });
    await tap(page, row);
    // The sheet stays, ticked, so several can be picked.
    await until(`the ${field} value is ticked and the sheet stays`, async () => (await row.getAttribute("aria-checked")) === "true");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.locator(".action-sheet").waitFor({ state: "detached" });
  };
  await value("Kind", /^Audio/);
  await phoneTab(page, "Today");
  await phoneTab(page, "Sources");
  await until("only the audio lecture is listed", async () => (await rows()) === 1 && (await page.locator(".phone-sources li").innerText()).includes("Lecture 4"));
  await value("Skill", /^AI/);
  // Fields narrow together: the one audio lecture isn't filed under AI.
  await page.getByText("No sources here match these filters.").waitFor();
  // Its Clear them is a 44 pt tap round its line (Codex UX sweep 10).
  const clear = await page.getByRole("button", { name: "Clear them" }).evaluate((e) => { const r = e.getBoundingClientRect(); const a = getComputedStyle(e, "::after"); return a.content !== "none" && a.position === "absolute" ? r.height + Math.max(0, -parseFloat(a.top) || 0) + Math.max(0, -parseFloat(a.bottom) || 0) : r.height; });
  if (clear < 44) throw new Error(`Clear them is a ${clear} pt tap`);
  const tags = page.locator(".phone-filter-tag");
  if ((await tags.count()) !== 2) throw new Error(`${await tags.count()} filter tags, not 2`);
  const box = (await tags.first().boundingBox())!;
  if (box.height < 44) throw new Error(`a filter tag is a ${box.height} pt tap`);
  await tap(page, tags.filter({ hasText: "Audio" }));
  await until("AI's source alone", async () => (await rows()) === 1 && (await page.locator(".phone-sources li").innerText()).includes(AGENTS));
  await tap(page, tags.first());
  await until("every source is back", async () => (await rows()) === all);
}, "phone");

journey("phone: a swipe finishing Archive leaves the source opened just above it in the Reader", async (page) => {
  await phoneTab(page, "Sources");
  const rows = page.locator(".phone-sources li button:has(.phone-lined)");
  const archived = await rows.nth(1).locator(".phone-lined > span").innerText();
  const first = (await rows.first().boundingBox())!;
  const second = (await rows.nth(1).boundingBox())!;
  const y = second.y + second.height / 2;
  await swipe(page, [320, y], [80, y]);
  await page.touchscreen.tap(195, first.y + first.height / 2);
  await page.locator(".phone-source").waitFor();
  await slid(page);
  await tap(page, page.locator(".phone-source .phone-back"));
  await page.locator(".phone-source").waitFor({ state: "detached" });
  await rows.filter({ hasText: archived }).waitFor({ state: "detached" });
  await page.keyboard.press("Meta+z");
  await rows.filter({ hasText: archived }).waitFor();
}, "phone");

journey("phone: Select picks several sources and the bar at the foot archives them as one step, with one Undo (F494, D283)", async (page) => {
  await phoneTab(page, "Sources");
  const row = (t: string) => page.locator(".phone-sources li").filter({ hasText: t }).first();
  const bar = page.locator(".pick-bar");
  // From the title's Select: none picked yet, and the bar says what a tap does.
  await tap(page, page.getByRole("button", { name: "Select", exact: true }));
  await bar.getByText("Tap sources to pick them").waitFor();
  await tap(page, row(AGENTS));
  await bar.getByText("1 picked").waitFor();
  if (await page.locator(".phone-reader").count()) throw new Error("a tap while picking opened the source");
  await tap(page, bar.getByRole("button", { name: "Clear the pick" }));
  await bar.waitFor({ state: "detached" });
  // From a row's long press: that row is picked.
  await press(page, row(AGENTS));
  await tap(page, page.getByRole("menuitem", { name: "Select" }));
  await bar.getByText("1 picked").waitFor();
  await tap(page, row(TESTING));
  await bar.getByText("2 picked").waitFor();
  const b = (await bar.boundingBox())!;
  const tabs = (await page.locator(".phone-tabs").boundingBox())!;
  if (b.y + b.height > tabs.y) throw new Error("The pick bar covers the tabs");
  if (b.x < 0 || b.x + b.width > 390) throw new Error(`the bar runs off the screen: ${Math.round(b.x)} to ${Math.round(b.x + b.width)}`);
  for (const btn of await bar.locator("button").all()) {
    const k = (await btn.boundingBox())!;
    if (k.width < 44 || k.height < 44) throw new Error(`a bar button is a ${Math.round(k.width)}×${Math.round(k.height)} pt tap`);
  }
  // A change that leaves them in the list keeps them picked for the next one (real-use round 11: three taps to pick the pair again).
  await tap(page, bar.getByRole("button", { name: "Mark done" }));
  await bar.getByRole("button", { name: "To read" }).waitFor();
  await bar.getByText("2 picked").waitFor();
  await tap(page, bar.getByRole("button", { name: "To read" }));
  await bar.getByRole("button", { name: "Mark done" }).waitFor();
  await bar.getByText("2 picked").waitFor();
  // Pin and importance for the pair, from the bar's ⋯: the iPhone has no right-click (real-use rounds 8 to 13).
  await tap(page, bar.getByRole("button", { name: "More actions" }));
  await tap(page, page.getByRole("dialog", { name: "More actions" }).getByRole("button", { name: "Pin 2 sources to top" }));
  await until("both are pinned, so they lead the list", async () => {
    const top = (await page.locator(".phone-sources li").allInnerTexts()).slice(0, 2).join("\n");
    return top.includes(AGENTS) && top.includes(TESTING);
  });
  if (await page.locator(".toast").count()) throw new Error("a pin that worked raised a toast on the iPhone");
  await bar.getByText("2 picked").waitFor();
  await tap(page, bar.getByRole("button", { name: "More actions" }));
  await tap(page, page.getByRole("dialog", { name: "More actions" }).getByRole("checkbox", { name: "Importance: Focus" }));
  await page.getByRole("dialog", { name: "More actions" }).waitFor({ state: "detached" });
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone: 2 sources: Focus" }).waitFor();
  await page.keyboard.press("Meta+z");
  await page.locator(".toast").filter({ hasText: "Undone: Pinned 2 sources" }).waitFor();
  // F1237: the toast may be as wide as the screen less its margins. Placed from the middle it
  // could be half the screen at most, and these four words wrapped onto two lines.
  const lines = await page.locator(".toast").filter({ hasText: "Undone: Pinned 2 sources" }).locator(".toast-msg").evaluate((m) => Math.round(m.getBoundingClientRect().height / parseFloat(getComputedStyle(m).lineHeight)));
  if (lines > 1) throw new Error(`the iPhone's toast is cut to half the screen: "Undone: Pinned 2 sources" took ${lines} lines`);
  await tap(page, bar.getByRole("button", { name: "Archive" }));
  await until("both left the list and the pick ended", async () => !(await row(AGENTS).count()) && !(await row(TESTING).count()) && !(await bar.count()));
  await page.keyboard.press("Meta+z");
  await until("one Undo brought both back", async () => (await row(AGENTS).count()) === 1 && (await row(TESTING).count()) === 1);
}, "phone");

journey("phone: the every-control sweep sees a small tap, a field that zooms, an unseen and an unnamed control, a ring round a page and a dead press", async (page) => {
  // The sweep (e2e/controls.ts) runs in every journey; here it is shown one of each thing it is for, and must name each.
  // The buttons carry what the app's own do and the sweep must not be put off by: a shut tooltip's data-state, a
  // pressed look that fades back, an entrance that has ended and holds its last frame.
  await page.evaluate(() => {
    const host = document.querySelector(".phone-app")!.appendChild(document.createElement("div"));
    host.id = "sw-host";
    host.style.cssText = "position: fixed; inset: 0; z-index: 99999; background: #000";
    host.innerHTML = `
      <style>#sw-dead { transition: background-color 150ms; background: #333 } #sw-dead:active { background: #999 } @keyframes sw-in { from { opacity: 0.5 } to { opacity: 1 } } #sw-card { animation: sw-in 50ms both }</style>
      <div id="sw-card">
      <button id="sw-small" data-state="closed" style="position:absolute;left:100px;top:100px;width:20px;height:20px">x</button>
      <input id="sw-zoom" type="email" aria-label="zoom" style="position:absolute;left:100px;top:200px;width:200px;height:44px">
      <button id="sw-unseen" style="position:absolute;left:100px;top:300px;width:60px;height:60px;opacity:0">hidden</button>
      <button id="sw-unnamed" style="position:absolute;left:100px;top:400px;width:60px;height:60px"></button>
      <button id="sw-dead" style="position:absolute;left:100px;top:500px;width:60px;height:60px">dead</button>
      <button id="sw-lift" style="position:absolute;left:200px;top:500px;width:60px;height:60px">lift</button>
      <button id="sw-menu" aria-haspopup="menu" aria-expanded="false" onpointerdown="this.setAttribute('aria-expanded', 'true')" style="position:absolute;left:200px;top:400px;width:60px;height:60px">menu</button>
      <div id="sw-page" tabindex="-1" style="position:absolute;inset:0;z-index:-1"></div>
      </div>`;
    host.querySelector<HTMLElement>("#sw-zoom")!.style.setProperty("font-size", "12px", "important");
    document.documentElement.dataset.keys = ""; // a ring is drawn only once a key was pressed
    host.querySelector<HTMLElement>("#sw-page")!.focus();
  });
  await Bun.sleep(300);
  await tap(page, page.locator("#sw-dead"));
  await Bun.sleep(1300);
  // The finger lifting after a hold, over the menu the hold opened under it: the app takes that click on purpose
  // (holdMenu in Menu.tsx), so it is no press and nothing dead (F945).
  await page.evaluate(() => addEventListener("click", (e) => (e.preventDefault(), e.stopPropagation()), { capture: true, once: true }));
  await tap(page, page.locator("#sw-lift"));
  await Bun.sleep(1300);
  // A menu opens as the button goes down, so nothing is left to change once it comes up (F3274).
  await tap(page, page.locator("#sw-menu"));
  await Bun.sleep(1300);
  const seen = await page.evaluate(async () => {
    const w = window as unknown as { __controlsCheck: () => Promise<string[]>; __controls: Map<string, string> };
    const found = (await w.__controlsCheck()).filter((f) => /“(x|zoom|hidden|dead|lift|menu)”|button in page|div in page/.test(f));
    document.querySelector<HTMLElement>(".phone-app button")?.focus(); // focus goes back to the app before its holder leaves
    document.querySelector("#sw-host")!.remove();
    delete document.documentElement.dataset.keys;
    for (const k of [...w.__controls.keys()]) if (found.some((f) => f.startsWith(k))) w.__controls.delete(k);
    return found;
  });
  for (const [rule, what] of [["small tap", "“x”"], ["zoom field", "“zoom”"], ["unseen", "“hidden”"], ["no name", "button in"], ["dead press", "“dead”"], ["stray ring", "div in"]] as const)
    if (!seen.some((f) => f.startsWith(rule + ":") && f.includes(what))) throw new Error(`the sweep did not report the ${rule} (${what}); it saw: ${seen.join(" | ") || "nothing"}`);
  const lift = seen.find((f) => f.includes("“lift”"));
  if (lift) throw new Error(`the sweep called the lift after a hold a press: ${lift}`);
  const menu = seen.find((f) => f.includes("“menu”"));
  if (menu) throw new Error(`the sweep called a menu that opened on the way down a dead press: ${menu}`);
}, "phone");

journey("every-control sweep: a control cut by the side of the screen only for a moment (a slide's last frames) is no finding, under a faked clock and at the last check too; one left cut is (F951)", async (page) => {
  // Twice on CI the sweep caught Review in the last frames of its slide over Today and called their buttons cut. Cut
  // for a moment is on its way somewhere; a bug is a control still cut once a slide would have ended. The review
  // journeys fake the clock, which fires the page's own timers early, so the clock is faked here too.
  await ownClock(page);
  await page.reload();
  await page.locator(".phone-app").waitFor();
  const put = (name: string, top: number) => page.evaluate(([name, top]) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.style.cssText = `position: fixed; left: -60px; top: ${top}px; width: 120px; height: 48px; z-index: 99999`;
    document.body.appendChild(b);
  }, [name, top] as const);
  // Seen cut, then a jump of the clock (as the review journeys make) while it is still on its way. It comes home 350 ms
  // after it was put, on the page's real time like a slide: the sweep first looks at it on the jump and checks again
  // 400 ms later, so home lands first however slow the runner. Sent home from here after the jump, a busy runner's
  // round trip outlasted the 400 ms and the journey failed, not the sweep (F981).
  await page.evaluate(() => {
    const b = document.body.appendChild(document.createElement("button"));
    b.textContent = "probe moving in";
    b.style.cssText = "position: fixed; left: -60px; top: 300px; width: 120px; height: 48px; z-index: 99999";
    const dot = document.documentElement.appendChild(document.createElement("i"));
    void dot.animate([{ opacity: 0 }, { opacity: 0 }], 350).finished.then(() => { dot.remove(); b.style.left = "20px"; });
  });
  await put("probe left cut", 400);
  await page.clock.fastForward("00:02");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "probe moving in")?.style.left === "20px");
  const seen = await page.evaluate(async () => {
    const w = window as unknown as { __controlsCheck: () => Promise<string[]>; __controls: Map<string, string> };
    // One cut as the journey's last check starts, and one not yet drawn, as a held row's menu is on its first frame
    // (CI on #1009): both home just after. Put here, not from the runner: its round trips can outlast the 400 ms (F981).
    const put = (name: string, css: string) => {
      const b = document.body.appendChild(document.createElement("button"));
      b.textContent = name;
      b.style.cssText = `position: fixed; width: 120px; height: 48px; z-index: 99999; ${css}`;
      return b;
    };
    const end = put("probe at the end", "left: -60px; top: 500px");
    const fading = put("probe fading in", "left: 20px; top: 600px; opacity: 0");
    const last = w.__controlsCheck();
    // 100 ms on real time (the page's timers are the faked clock's).
    await document.documentElement.appendChild(document.createElement("i")).animate([{ opacity: 0 }, { opacity: 0 }], 100).finished;
    end.style.left = "20px";
    fading.style.opacity = "1";
    const found = (await last).filter((f) => f.includes("probe "));
    for (const k of [...w.__controls.keys()]) if (k.includes("probe ")) w.__controls.delete(k);
    for (const b of document.querySelectorAll("button")) if (b.textContent?.startsWith("probe ")) b.remove();
    return found.join("; ");
  });
  for (const brief of ["probe moving in", "probe at the end", "probe fading in"]) if (seen.includes(brief)) throw new Error(`a button cut or unseen only on its way into place was a finding: ${seen}`);
  if (!seen.includes("probe left cut")) throw new Error(`a button left cut by the screen was no finding: ${seen || "none"}`);
}, "phone");


journey("phone: Edit exercises… in a source's held menu lists its exercises, and one is reworded there (F1163)", async (page) => {
  await page.evaluate(() => localStorage.setItem("ore-phone-place", JSON.stringify({ tab: "sources", skill: null, openId: null, review: null })));
  await page.reload();
  await press(page, page.locator(".phone-sources li button", { hasText: TESTING }).first());
  await tap(page, page.getByRole("menuitem", { name: "Edit exercises…" }));
  const box = page.getByRole("dialog", { name: "Exercises" });
  const row = box.locator(".exercise-row", { hasText: "hypercorrection" });
  await row.waitFor();
  await fits44(page, ".exercise-row", "an exercise's row");
  await tap(page, row);
  await box.getByLabel("Question").fill("What is hypercorrection?");
  await tap(page, box.getByRole("button", { name: "Save" }));
  await box.locator(".exercise-row", { hasText: "What is hypercorrection?" }).waitFor();
  // A tap outside the sheet closes it.
  await page.touchscreen.tap(195, 20);
  await box.waitFor({ state: "detached" });
}, "phone");

journey("phone: a skill's icon picker fits the screen, and its icons, colours, filter and Remove are 44 pt taps (F1346)", async (page) => {
  // The Mac's picker, 392 px wide with 32 px cells, opened as it was on the phone: Remove was cut by the screen's edge.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills button").filter({ hasText: "Learning" }));
  await tap(page, page.getByRole("button", { name: "Change icon" }));
  const picker = page.locator(".picker");
  await picker.waitFor();
  await Bun.sleep(400);
  const box = (await picker.boundingBox())!;
  if (box.x < 0 || box.x + box.width > 390) throw new Error(`the icon picker runs from ${box.x} to ${box.x + box.width} on a 390 pt screen`);
  await fits44(page, ".picker-cell", "an icon");
  await fits44(page, ".picker .swatch", "a colour");
  await fits44(page, ".picker-search", "the picker's filter");
  await fits44(page, ".picker-tool", "Random icon");
  await fits44(page, ".picker-remove", "Remove");
  // A tap on an icon picks it and puts the picker away.
  await tap(page, page.getByRole("button", { name: "flask", exact: true }));
  await picker.waitFor({ state: "detached" });
}, "phone");

journey("phone: a skill sheet's search opens as a 44 pt field across the head, clear of the grab, in Sources and Questions, and Close gives focus back to its button (F2290, F2291)", async (page) => {
  // It was the Mac's 26px field squeezed beside "Sources", and the grab's 44 pt reach lay over its middle.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  for (const name of ["Reading", "Questions"] as const) {
    const sheet = await skillSheet(page, name);
    await tap(page, sheet.getByRole("button", { name: `Search ${name === "Reading" ? "sources" : "questions"}` }));
    const field = sheet.getByRole("searchbox").or(sheet.locator(".head-search input")).first();
    await field.waitFor();
    const got = await field.evaluate((f) => {
      const r = f.getBoundingClientRect(), sheet = f.closest(".phone-sheet")!.getBoundingClientRect();
      const grab = document.querySelector(".phone-sheet .sheet-grab");
      const title = document.querySelector(".phone-sheet .sheet-head h2");
      const shown = (e: Element | null) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
      return { h: Math.round(r.height), w: Math.round(r.width), inside: r.right <= sheet.right + 1, grab: shown(grab), title: shown(title) };
    });
    if (got.h < 42 || got.w < 150 || !got.inside || got.grab || got.title) throw new Error(`${name}: the open search is ${JSON.stringify(got)}`);
    // Closed, focus goes back to the button that opened it, not to the page (F2291).
    await tap(page, sheet.locator(".sheet-close"));
    await sheet.waitFor({ state: "detached" });
    await until(`focus is back on ${name} after its sheet closes`, () => page.evaluate((n) => document.activeElement?.textContent?.trim() === n, name));
  }
}, "phone");

journey("phone: a skill's name being renamed keeps its size and place (F2375)", async (page) => {
  // The phone's 16 px floor for fields (no zoom on focus) shrank the 34 px name to 16 as he renamed it.
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  const name = page.locator(".phone-full .skill-name button");
  await name.waitFor();
  await slid(page);
  const size = (of: Locator) => of.evaluate((el) => getComputedStyle(el).fontSize);
  const goalAt = () => page.locator(".phone-full .skill-goal").evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const field = page.locator(".phone-full .skill-name input");
  for (const t of [1, MAX_TYPE]) {
    await page.evaluate((t) => document.documentElement.style.setProperty("--type", String(t)), t);
    const [was, at] = [await size(name), await goalAt()];
    await tap(page, name);
    await field.waitFor();
    if ((await size(field)) !== was) throw new Error(`the skill's name is ${was}; renamed, it is typed at ${await size(field)}`);
    if ((await goalAt()) !== at) throw new Error(`at text ×${t.toFixed(2)} renaming moved the line under the name from ${at} to ${await goalAt()}`);
    await fits44(page, ".phone-full .skill-name input", "the skill's name being renamed");
    await page.keyboard.press("Escape");
    await name.waitFor();
  }
}, "phone");

journey("phone: filing sources out of a filter takes them out of Archive's targets (PARITY-01)", async (page) => {
  await phoneTab(page, "Sources");
  await tap(page, page.getByRole("button", { name: /^Filter by/ }));
  await tap(page, page.locator(".action-sheet .pick-row").filter({ hasText: "Skill" }));
  await tap(page, page.locator(".action-sheet").getByRole("checkbox", { name: /^Learning/ }));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await tap(page, page.getByRole("button", { name: "Select", exact: true }));
  const rows = page.locator(".phone-sources li button");
  for (const title of ["Lecture 4", TESTING]) await tap(page, rows.filter({ hasText: title }).first());
  const bar = page.locator(".pick-bar");
  await bar.getByText("2 picked").waitFor();
  await tap(page, bar.getByRole("button", { name: "Skills" }));
  await tap(page, page.locator(".action-sheet .pick-row").filter({ hasText: "Learning" }));
  await page.locator(".action-sheet").waitFor({ state: "detached" });
  await page.getByText("No sources here match these filters.").waitFor();
  if (await bar.getByRole("button", { name: "Archive" }).count()) throw new Error("Archive still targets hidden sources");
  await settled(page);
  await page.keyboard.press("Meta+z");
  await rows.filter({ hasText: TESTING }).first().waitFor();
  await tap(page, rows.filter({ hasText: TESTING }).first());
  await bar.getByText("1 picked").waitFor();
  if (await rows.filter({ hasText: "Lecture 4" }).first().getAttribute("aria-pressed") !== "false") throw new Error("Undo revived a hidden pick");
  // A move the library refuses puts the rows back in this part, still picked.
  await tap(page, rows.filter({ hasText: "Lecture 4" }).first());
  await bar.getByText("2 picked").waitFor();
  await page.evaluate(() => Object.assign(window, { __ORE_FAIL: { status: "Busy" } }));
  await tap(page, bar.getByRole("button", { name: "Mark done" }));
  await page.locator(".toast").filter({ hasText: "Busy" }).waitFor();
  await settled(page);
  await bar.getByText("2 picked").waitFor({ timeout: 3000 });
}, "phone");

journey("phone: Reading hands focus to Edit exercises and keeps Select inside its sheet (PARITY-14)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Reading");
  const sheet = page.locator(".phone-sheet");
  const row = sheet.locator("li button").filter({ hasText: TESTING });
  await row.scrollIntoViewIfNeeded();
  await press(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Edit exercises…" }));
  await tap(page, page.locator(".exercises").getByRole("button", { name: "Close" }));
  await sheet.waitFor();
  await atRest(sheet);
  await row.scrollIntoViewIfNeeded();
  await press(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Select" }));
  const bar = sheet.locator(".pick-bar");
  await bar.getByText("1 picked").waitFor();
  await tap(page, row);
  await bar.getByText("Tap sources to pick them").waitFor();
  await tap(page, row);
  await tap(page, bar.getByRole("button", { name: "Clear the pick" }));
  await tap(page, sheet.getByRole("button", { name: "Search sources" }));
  await sheet.locator("input").fill("Testing");
  await row.scrollIntoViewIfNeeded();
  await press(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Select" }));
  await bar.getByText("1 picked").waitFor();
  // A source found by its text alone is picked and counted too (PARITY-01, PARITY-07).
  await tap(page, bar.getByRole("button", { name: "Clear the pick" }));
  await sheet.locator("input").fill("strengthens the route back");
  const passage = sheet.locator("li button").filter({ has: page.locator(".palette-passage") }).first();
  await passage.scrollIntoViewIfNeeded();
  await press(page, passage);
  await tap(page, page.getByRole("menuitem", { name: "Select" }));
  await bar.getByText("1 picked").waitFor();
  await tap(page, sheet.getByRole("button", { name: "Close", exact: true }));
  await sheet.waitFor({ state: "detached" });
  await skillSheet(page, "Reading");
  if (await page.locator(".pick-bar").count()) throw new Error("A pick outlived its Reading sheet");
}, "phone");

journey("phone: Rename on Up next keeps a refused title and returns focus to the source (PARITY-15)", async (page) => {
  await phoneTab(page, "Skills");
  await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
  await skillSheet(page, "Reading");
  const cover = page.locator(".phone-shelf button").filter({ hasText: TESTING });
  const field = page.locator(".phone-shelf input");
  await cover.scrollIntoViewIfNeeded();
  await press(page, cover);
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  await field.fill("Why retrieval helps");
  await page.evaluate(() => Object.assign(window, { __ORE_FAIL: { edit: "Busy" } }));
  await field.press("Enter");
  await page.locator(".toast").filter({ hasText: "Busy" }).waitFor();
  if (await field.inputValue() !== "Why retrieval helps") throw new Error("Lost the refused title");
  await page.evaluate(() => Object.assign(window, { __ORE_FAIL: {} }));
  await field.press("Escape");
  await until("Escape returns focus to the cover", () => cover.evaluate((e) => e === document.activeElement));
  await cover.scrollIntoViewIfNeeded();
  await press(page, cover);
  await tap(page, page.getByRole("menuitem", { name: "Rename…" }));
  await field.fill("Why retrieval helps");
  await field.press("Enter");
  await page.locator(".phone-shelf button").filter({ hasText: "Why retrieval helps" }).waitFor();
  if (await page.locator(".phone-reader").count()) throw new Error("Return opened the source");
}, "phone");

journey("phone: Reading names the open question a source may answer on its shelf and in search (PARITY-27)", async (page) => {
  const { createItem, listQuestions, matchQuestion, openLibrary } = await import("../../../../packages/core/src/index");
  const lib = openLibrary(PHONE_LIB);
  const question = listQuestions(lib, { skill: "learning" }).find((q) => q.note === "Does this hold for kids?")!;
  await phoneWith(page, async () => {
    const source = await createItem(lib, { type: "article", title: "Childhood recall", body: "Testing in classrooms.", skills: ["learning"] });
    await matchQuestion(lib, source.meta.id, question.id);
    return source.dir;
  }, async () => {
    await phoneTab(page, "Skills");
    await tap(page, page.locator(".phone-skills section button").filter({ hasText: "Learning" }));
    await skillSheet(page, "Reading");
    const sheet = page.locator(".phone-sheet");
    const row = sheet.getByRole("button", { name: /Childhood recall.*Does this hold for kids\?/ });
    await row.waitFor();
    await tap(page, sheet.getByRole("button", { name: "Search sources" }));
    await sheet.locator("input").fill("Childhood");
    await sheet.locator(".phone-lined").waitFor();
    await row.waitFor();
  });
}, "phone");

journey("phone: Sources names a pin on its row through Unpin and Undo", async (page) => {
  await phoneTab(page, "Sources");
  const row = page.locator(".phone-sources li > button", { hasText: AGENTS }).first();
  const pin = row.getByLabel("Pinned");
  await row.scrollIntoViewIfNeeded();
  await press(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Pin to top" }));
  await pin.waitFor();
  if (!/\bPinned\b/.test((await row.ariaSnapshot()).split("\n")[0]!)) throw new Error("Pinned runs into the reading time");
  await press(page, row);
  await tap(page, page.getByRole("menuitem", { name: "Unpin" }));
  await pin.waitFor({ state: "detached" });
  await page.keyboard.press("Meta+z");
  await pin.waitFor();
}, "phone");
