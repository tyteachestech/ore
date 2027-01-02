import { type Route } from "playwright";
import { join } from "node:path";
import { ownClock, atRest, AGENTS, fits44, journey, keyboardUp, PHONE_LIB, pictureOpen, phoneSource, phoneWith, press, readToday, settled, swipe, tap, TESTING, until, tapFact, phoneTab, skillSheet } from "../harness";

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
    // Put in place as the page starts: set from outside, the page before it could still keep its own question's room
    // over it on its way out (CI on #1031).
    const room = localStorage.getItem("testRoom");
    if (room !== null) (localStorage.removeItem("testRoom"), localStorage.setItem("ore.today-room", room));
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
    if (room !== null) await page.evaluate((r) => localStorage.setItem("testRoom", r), room);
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
