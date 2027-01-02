import { type Locator, type Page } from "playwright";
import { ownClock, atRest, slid, AGENTS, fits44, journey, PHONE_LIB, phoneSource, phoneWith, press, readToday, settled, swipe, tap, TESTING, until, phoneTab, skillSheet } from "../harness";
import { MAX_TYPE } from "../../src/phone/dynamic-type";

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
  // A save that fails says why on the sheet, which stands over the toasts.
  await page.evaluate(() => void ((window as unknown as { __ORE_FAIL?: Record<string, string> }).__ORE_FAIL = { card: "The disk is full." }));
  await tap(page, box.getByRole("button", { name: "Save" }));
  await box.getByText("The disk is full.").waitFor();
  await page.evaluate(() => void delete (window as unknown as { __ORE_FAIL?: Record<string, string> }).__ORE_FAIL);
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
