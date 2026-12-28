import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { type Locator, type Page } from "playwright";
import { AGENTS, answered, atRest, awayAndBack, BRIDGE, failNext, foundOnScreen, hasCaret, hold, inLibrary, isHeld, journey, LIB, loaded, openSource, ore, oreCalls, pickWithKeys, release, settled, TESTING, textFile, toRead, unhold, until } from "../harness";

/** The text of the focused control, or null with focus on <body>. */
const focusedOn = (page: Page) => page.evaluate(() => (document.activeElement === document.body ? null : (document.activeElement?.textContent ?? "").trim()));

journey("sidebar: a collection renamed from its menu keeps focus on its name; deleting it, or archiving a skill, puts focus on the next one", async (page) => {
  const label = (t: RegExp) => page.locator(".side-head").filter({ hasText: t });
  await label(/^Craft$/i).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  await page.getByLabel("Collection name").fill("Craft works");
  await page.keyboard.press("Enter");
  await until("focus is on the renamed collection", async () => /^craft works$/i.test((await focusedOn(page)) ?? ""));
  await page.keyboard.press("Meta+z");
  await label(/^Craft$/i).waitFor();
  const heads = (await page.locator(".side-head .side-label-text").allInnerTexts()).map((t) => t.trim());
  const next = heads[heads.findIndex((t) => /^craft$/i.test(t)) + 1]!;
  const rows = async () => (await page.locator(".sidebar div.side-item .label").allInnerTexts()).map((t) => t.trim());
  const before = await rows();
  await label(/^Craft$/i).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete collection" }).click();
  try {
    await until(`focus moves to “${next}” (of ${heads.join(", ")})`, async () => (await focusedOn(page)) === next).catch(async (e) => {
      throw new Error(`${(e as Error).message}, not “${await focusedOn(page)}”`);
    });
  } finally {
    // Back as it was, so the journeys after this one find Craft.
    await page.keyboard.press("Meta+z");
    await label(/^Craft$/i).waitFor();
  }
  // The Undo's write has landed and the sidebar read it back: Craft's skills, which sat at the top with no
  // collection while it was gone, are in it again. A menu opened on a row still on its way back closes under the click.
  await until("the skills are back in their order", async () => (await rows()).join("|") === before.join("|"));
  const skills = await rows();
  await page.locator(".sidebar div.side-item").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive skill" }).click();
  try {
    await until(`focus moves to “${skills[1]}”`, async () => (await focusedOn(page)) === skills[1]).catch(async (e) => {
      throw new Error(`${(e as Error).message}, not “${await focusedOn(page)}”`);
    });
  } finally {
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings the skill back", async () => (await page.locator(".sidebar div.side-item .label").allInnerTexts()).map((t) => t.trim()).includes(skills[0]!));
  }
});

journey("All sources: a row dragged onto a sidebar skill is filed there, and ⌘Z takes it back off (F22)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row", { hasText: TESTING }).first();
  await row.waitFor();
  await loaded(page);
  const under = ((await ore("ls")) as { id: string; title: string; skills: string[] }[]).find((i) => i.title === TESTING)!;
  const targets = page.locator(".sidebar .side-item[data-drop-skill]:not([data-drop-skill=''])");
  const ids = await targets.evaluateAll((els) => els.map((el) => el.getAttribute("data-drop-skill")!));
  const k = ids.findIndex((id) => !under.skills.includes(id));
  const name = (await targets.nth(k).innerText()).trim();
  // Scroll even a plain off-screen row into reach. OnScreen replaces it with the row with menus,
  // so a scroll that holds the first node while it waits for a stable box can lose it mid-scroll.
  await row.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await row.and(page.locator("[data-menu-row]")).waitFor();
  await atRest(row);
  const from = (await row.boundingBox())!;
  const to = (await targets.nth(k).boundingBox())!;
  await page.mouse.move(from.x + 26, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 100, from.y + from.height / 2, { steps: 4 });
  await page.locator(".row-ghost").waitFor();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  // A real write takes a moment: ⌘Z pressed at once, before it lands, still takes the drop back.
  await page.evaluate(() => ((window as { __ORE_SLOW?: Record<string, number> }).__ORE_SLOW = { edit: 600 }));
  await page.mouse.up();
  await page.keyboard.press("Meta+KeyZ");
  await page.evaluate(() => delete (window as { __ORE_SLOW?: unknown }).__ORE_SLOW);
  const on = async () => ((await ore("show", under.id)) as { skills: string[] }).skills.includes(ids[k]!);
  await page.getByText(`Undone: Filed “${TESTING}” under ${name}`).first().waitFor();
  // Once both writes have answered: the undo's waits for the drop's, 824 ms on a slow runner (F2422).
  await loaded(page);
  if (await on()) throw new Error("the drop's write landed after its undo");
});
journey("All sources: a change to several picked sources that fails keeps them picked, so the same press tries again (real-use round 10)", async (page) => {
  type W = { __ORE_FAIL?: Record<string, string> };
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".list .row");
  await rows.nth(2).waitFor();
  await rows.nth(0).click({ modifiers: ["Meta"] });
  await rows.nth(2).click({ modifiers: ["Shift"] });
  const bar = page.locator(".pick-bar");
  await bar.filter({ hasText: "3 picked" }).waitFor();
  try {
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { status: "Disk temporarily unavailable" }));
    await bar.getByRole("button", { name: "Mark done" }).click();
    await page.locator(".toast").filter({ hasText: "Disk temporarily unavailable" }).waitFor();
    await until("the three are picked again, nothing having changed", async () => (await bar.filter({ hasText: "3 picked" }).count()) === 1, 4000);
    await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
    await bar.getByRole("button", { name: "Mark done" }).click();
    await page.locator(".toast").filter({ hasText: "Moved 3 sources to Done" }).waitFor();
    await until("a change that lands ends the pick", async () => (await bar.count()) === 0);
  } finally {
    await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
    await page.keyboard.press("Meta+z");
    await page.locator(".toast").filter({ hasText: /Undid|Undo/ }).first().waitFor({ timeout: 4000 }).catch(() => {});
  }
});

journey("All sources: several picked sources are pinned and given an importance at once, from the right-click and ⌥⌘P; each is one step ⌘Z takes back (real-use rounds 8 to 13)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".list .row");
  await rows.nth(2).waitFor();
  const titles = async () => (await rows.locator(".title").allInnerTexts()).slice(0, 4).join(" | ");
  const was = await titles();
  await rows.nth(1).click({ modifiers: ["Meta"] });
  await rows.nth(2).click({ modifiers: ["Meta"] });
  const bar = page.locator(".pick-bar");
  await bar.filter({ hasText: "2 picked" }).waitFor();
  const calls = oreCalls(page);
  try {
    await rows.nth(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Pin 2 sources to top" }).click();
    await page.locator(".toast").filter({ hasText: "Pinned 2 sources" }).waitFor();
    await until("the two lead the list, in the order they had", async () => (await titles()).startsWith(was.split(" | ").slice(1, 3).join(" | ")));
    await bar.filter({ hasText: "2 picked" }).waitFor();
    // ⌥⌘P on the pick unpins them: all are pinned now.
    await page.keyboard.press("Alt+Meta+p");
    await page.locator(".toast").filter({ hasText: "Unpinned 2 sources" }).waitFor();
    await until("the list is as it was", async () => (await titles()) === was);
    await rows.nth(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Importance" }).hover();
    await page.getByRole("menuitemcheckbox", { name: "Focus" }).click();
    await page.locator(".toast").filter({ hasText: "2 sources: Focus" }).waitFor();
    await until("each was written", async () => calls.calls.filter((c) => c[0] === "edit" && c.includes("--priority=P1")).length === 2);
  } finally {
    await page.keyboard.press("Meta+z");
    await page.locator(".toast").filter({ hasText: /2 sources: Focus/ }).filter({ hasText: /Undid|Undone/ }).waitFor({ timeout: 3000 }).catch(() => {});
    await page.keyboard.press("Escape");
  }
});
journey("sidebar: renaming a collection to a name another one has is refused in place; Esc keeps the old name", async (page) => {
  const head = page.locator(".side-head").filter({ hasText: /^Craft$/i });
  await head.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  const field = page.getByLabel("Collection name");
  await field.fill("life");
  await page.keyboard.press("Enter");
  await page.getByRole("alert").filter({ hasText: "is taken" }).waitFor();
  await until("the field stays open", () => field.isVisible());
  // "Other" names the skills in no collection: a collection by that name would be a second, twin header.
  await field.fill("other");
  await page.keyboard.press("Enter");
  await page.getByRole("alert").filter({ hasText: "“other” is taken" }).waitFor();
  await field.fill("Making");
  await until("typing clears the refusal", async () => (await page.getByRole("alert").filter({ hasText: "is taken" }).count()) === 0);
  await page.keyboard.press("Escape");
  await until("Esc keeps the old name, and Life is still its own", async () => (await page.locator(".side-label-text").allInnerTexts()).filter((t) => /^(craft|life)$/i.test(t)).length === 2);
});

journey("⌘K finds a collection by its name: its row goes to it in the sidebar, and Rename opens its name there (real-use rounds 8 to 13)", async (page) => {
  const focusOn = (name: string) => page.evaluate((n) => !!document.activeElement?.matches("button.side-label") && document.activeElement.textContent?.trim().toLowerCase() === n, name.toLowerCase());
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("life");
  await page.locator("[cmdk-item]").filter({ hasText: /^Life\s*collection$/i }).click();
  await until("the keys are on Life in the sidebar", () => focusOn("Life"));
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("rename craft");
  await page.locator("[cmdk-item]").filter({ hasText: "Rename collection “Craft”…" }).click();
  const field = page.getByLabel("Collection name");
  await until("its name is open to type over", async () => (await field.inputValue().catch(() => "")).toLowerCase() === "craft" && (await field.evaluate((e) => e === document.activeElement)));
  await page.keyboard.press("Escape");
  await until("Esc keeps the name", async () => (await page.locator(".side-label-text").allInnerTexts()).some((t) => /^craft$/i.test(t)));
});

journey("All sources: a row dragged from a long list he has scrolled down still lands on the sidebar skill under the pointer (real-use round 5)", async (page) => {
  const size = page.viewportSize()!;
  const made: string[] = [];
  try {
    // A long list: a dozen more sources, in a short window.
    for (let n = 1; n <= 12; n++) made.push(((await ore("add", await textFile(`long-list-${n}.md`, `# Long list source ${n}\n\nOne of many.`), "--no-enrich")) as { id: string }).id);
    await page.reload();
    await page.setViewportSize({ width: size.width, height: 460 });
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator(".row").first().waitFor();
    // The list first shows the library as it was last read, then the fresh read replaces it, and a row only the old
    // read had goes: measured before that, the last row had no box (F2247), or the press landed under the last one.
    await loaded(page);
    // An answer is drawn a moment after it comes, longer on a busy machine: the rows that left then went while the last
    // one was being measured, and the list glides (F2423).
    const live = new Set(((await ore("ls")) as { title: string }[]).map((i) => i.title));
    const shown = () => page.locator(".row:not(.course, .lesson) .title").allInnerTexts();
    await until("the list is the library as it is now", async () => {
      const now = (await shown()).map((x) => x.trim());
      return now.every((x) => live.has(x)) && now.filter((x) => x.startsWith("Long list source")).length === made.length;
    });
    await atRest(page.locator(".list"));
    const row = page.locator(".row:not(.lesson)").last();
    // Scrolled with the wheel, as he does: a scroll from script is not his, so the list's own putting back of
    // where it was left (a place kept by a journey above, the list still loading) takes it back in WebKit.
    await page.locator(".list").hover();
    await until("the list is scrolled to its last row", async () => {
      const was = await row.boundingBox();
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(100);
      const r = await row.boundingBox();
      // And stands there: WebKit takes a wheel's turn over 200 ms.
      return !!r && r.y === was?.y && r.y + r.height <= (page.viewportSize()?.height ?? 0);
    });
    const title = (await row.locator(".title").first().innerText()).trim();
    const under = ((await ore("ls")) as { id: string; title: string; skills: string[] }[]).find((i) => i.title === title)!;
    const id = under.id;
    const targets = page.locator(".sidebar .side-item[data-drop-skill]:not([data-drop-skill=''])");
    const ids = await targets.evaluateAll((els) => els.map((el) => el.getAttribute("data-drop-skill")!));
    const k = ids.findIndex((x) => !under.skills.includes(x));
    const from = (await row.boundingBox())!;
    const to = (await targets.nth(k).boundingBox())!;
    const scrolled = () => row.evaluate((el) => {
      for (let up = el.parentElement; up; up = up.parentElement) if (up.scrollTop > 0) return up.scrollTop;
      return 0;
    });
    const was = await scrolled();
    if (!was) throw new Error("the list is not scrolled: the window is too tall for this journey");
    await page.mouse.move(from.x + 26, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 100, from.y + from.height / 2, { steps: 4 });
    await page.locator(".row-ghost").waitFor();
    // Up the list first, as a hand does on its way to a skill near the top: near the list's top edge the list
    // scrolls under the drag, and the drag's own count of how far it moved takes that scroll in.
    const top = await row.evaluate((el) => {
      for (let up = el.parentElement; up; up = up.parentElement) if (up.scrollTop > 0) return up.getBoundingClientRect().top;
      return 0;
    });
    await page.mouse.move(from.x + 100, top + 12, { steps: 6 });
    await page.waitForTimeout(500);
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.waitForTimeout(150);
    if ((await scrolled()) === was) throw new Error("the list did not scroll under the drag: the journey shows nothing");
    await page.mouse.up();
    await until("the source is filed under the skill it was dropped on", async () => ((await ore("show", id)) as { skills: string[] }).skills.includes(ids[k]!), 5000);
    await page.keyboard.press("Meta+KeyZ");
    await until("⌘Z takes the drop back", async () => !((await ore("show", id)) as { skills: string[] }).skills.includes(ids[k]!));
  } finally {
    await page.mouse.up().catch(() => {});
    await page.setViewportSize(size);
    for (const id of made) await ore("archive", id).catch(() => {});
  }
});

journey("All sources, scrolled to its end: a source archived there leaves the rows under it where they are, never down and back up (F2441)", async (page) => {
  const size = page.viewportSize()!;
  try {
    await page.setViewportSize({ width: size.width, height: 300 });
    await page.getByRole("button", { name: /^All sources/ }).click();
    await loaded(page);
    const rows = page.locator(".list .row");
    await page.locator(".list").hover();
    await until("the list is scrolled to its end", async () => {
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(100);
      return page.locator(".list").evaluate((l) => l.scrollTop > 0 && l.scrollTop + l.clientHeight >= l.scrollHeight - 1);
    });
    await atRest(page.locator(".list"));
    await rows.nth(-2).click({ button: "right" });
    // The last row's lowest place in each frame from here on.
    const low = await rows.last().evaluateHandle((el) => {
      const seen = { id: el.id, from: el.getBoundingClientRect().top, low: 0 };
      const look = () => ((seen.low = Math.max(seen.low, document.getElementById(seen.id)?.getBoundingClientRect().top ?? 0)), requestAnimationFrame(look));
      look();
      return seen;
    });
    await page.getByRole("menuitem", { name: "Archive" }).click();
    await page.locator(".toast").filter({ hasText: /^Archived/ }).waitFor();
    await page.waitForTimeout(400); // The glide's own time, and a little.
    const { from, low: lowest } = await low.jsonValue();
    if (lowest > from + 1) throw new Error(`the last row went from ${from} down to ${lowest}`);
    await page.keyboard.press("Meta+KeyZ");
    await page.getByText(/^Undone: Archived/).first().waitFor();
  } finally {
    await page.setViewportSize(size);
  }
});

journey("pinned sources: Move up and a drag put them in his order; ⌘Z takes a move back", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = (t: string) => page.locator(".row").filter({ hasText: t }).first();
  const menu = async (t: string, item: string) => {
    await row(t).click({ button: "right" });
    await page.getByRole("menuitem", { name: item }).click();
  };
  const pinned = () => page.locator(".row.pinned .title").allInnerTexts();
  try {
    // A list read that answers after the move was read before it: it must not undo the move on screen.
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW: object }).__ORE_SLOW = { ls: 1200 }));
    await menu(AGENTS, "Pin to top");
    await menu(TESTING, "Pin to top");
    await until("pinned in the order pinned", async () => (await pinned()).join("|") === [AGENTS, TESTING].join("|"));
    // A pinned row says so with a mark beside its title, and only a pinned row does.
    if ((await page.getByRole("img", { name: "Pinned" }).count()) !== 2 || (await page.locator(".row:not(.pinned) .pin-mark").count()) !== 0) throw new Error("a pinned row has no pin mark, or an unpinned one has it");
    await menu(TESTING, "Move up");
    await loaded(page, 15_000); // every slowed read has answered (one after the other on a slow machine): one read before the move would have landed by now
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = undefined));
    await until("Move up puts it first", async () => (await pinned()).join("|") === [TESTING, AGENTS].join("|"));
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z puts it back", async () => (await pinned()).join("|") === [AGENTS, TESTING].join("|"));
    const from = (await row(TESTING).boundingBox())!;
    const to = (await row(AGENTS).boundingBox())!;
    await page.mouse.move(from.x + 26, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 26, to.y + 4, { steps: 8 });
    await page.locator(".row-drop").waitFor();
    await page.mouse.up();
    await until("the drag puts it first", async () => (await pinned()).join("|") === [TESTING, AGENTS].join("|")).catch(async (e) => {
      throw new Error(`${(e as Error).message} (drop line: ${await page.locator(".row-drop").count()}, carried title: ${await page.locator(".row-ghost").count()})`);
    });
    await menu(TESTING, "Unpin");
    await menu(AGENTS, "Unpin");
    await until("unpinned again", async () => (await pinned()).length === 0);
  } finally {
    // Unpinned for the journeys after this one, whatever happened above: left pinned, they failed two more (CI, F943).
    await page.mouse.up().catch(() => {});
    for (const i of (await ore("ls")) as { id: string; title: string; pinned_at?: string }[]) if (i.pinned_at && (i.title === AGENTS || i.title === TESTING)) await ore("pin", i.id, "--undo");
  }
});

journey("pinned sources: one let go quickly lands where he let go, and the line that showed the place goes (F2436)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = (t: string) => page.locator(".row").filter({ hasText: t }).first();
  const pinned = async () => (await page.locator(".row.pinned .title").allInnerTexts()).join("|");
  const ids = ((await ore("ls")) as { id: string; title: string }[]).filter((i) => i.title === AGENTS || i.title === TESTING);
  try {
    for (const t of [AGENTS, TESTING]) await ore("pin", ids.find((i) => i.title === t)!.id);
    await awayAndBack(page);
    await until("both are pinned", async () => (await pinned()) === [AGENTS, TESTING].join("|"));
    await settled(page);
    const from = (await row(TESTING).boundingBox())!, to = (await row(AGENTS).boundingBox())!;
    const x = from.x + 26, y = from.y + from.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 10, { steps: 4 });
    await page.locator(".row-drop").waitFor();
    // The last move and the release, before the page has drawn the move: a quick hand, or a busy machine (CI).
    await page.evaluate(({ x, y }) => {
      const at = { clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerId: 1 };
      document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("pointermove", { ...at, buttons: 1 }));
      document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("pointerup", at));
    }, { x, y: to.y + 4 });
    await until("it lands where he let go", async () => (await pinned()) === [TESTING, AGENTS].join("|"));
    await until("the line has gone", async () => (await page.locator(".row-drop").count()) === 0);
    await settled(page);
    await page.mouse.up(); // The real button, which the release above didn't lift.
    // A flick, over before the page has drawn that it began, and let go lower than its only move.
    const low = (await row(AGENTS).boundingBox())!;
    await page.mouse.move(x, to.y + to.height / 2);
    await page.mouse.down();
    await page.evaluate(({ x, moved, up }) => {
      const at = (y: number) => ({ clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerId: 1 });
      document.elementFromPoint(x, moved)!.dispatchEvent(new PointerEvent("pointermove", { ...at(moved), buttons: 1 }));
      document.elementFromPoint(x, up)!.dispatchEvent(new PointerEvent("pointerup", at(up)));
    }, { x, moved: to.y + to.height / 2 + 8, up: low.y + low.height - 4 });
    await until("a flick lands where he let go", async () => (await pinned()) === [AGENTS, TESTING].join("|"));
    await until("nothing is carried any more", async () => (await page.locator(".row-drop, .row-ghost").count()) === 0);
    // Given up just as fast: Esc before the drag's start is drawn.
    await page.mouse.up();
    await page.mouse.move(x, to.y + to.height / 2);
    await page.mouse.down();
    await page.evaluate(({ x, y }) => {
      document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, buttons: 1, bubbles: true, isPrimary: true, pointerId: 1 }));
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    }, { x, y: to.y + to.height / 2 + 8 });
    await page.waitForTimeout(100); // Long enough to be drawn, if it were carried.
    if (await page.locator(".row-ghost").count()) throw new Error("Esc left the title carried");
  } finally {
    await page.mouse.up().catch(() => {});
    await settled(page).catch(() => {}); // A move still being written would pin it again after this.
    for (const i of ids) await ore("pin", i.id, "--undo").catch(() => {});
  }
});

journey("row menu by keyboard: ↓ and ↵ stay in the menu, never move or open the list under it; Rename… opens the title in place", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".row");
  await rows.nth(2).waitFor();
  await rows.nth(1).click({ button: "right" });
  await page.getByRole("menu").waitFor();
  await pickWithKeys(page, "Rename…");
  await until("the title field has the caret", () => hasCaret(page, ".row-rename"));
  await page.waitForTimeout(300);
  if (!(await hasCaret(page, ".row-rename"))) throw new Error("the title field lost the caret");
  if (await page.locator(".doc-head").count()) throw new Error("↵ in the menu also opened a source");
  if (await page.locator(".row[aria-selected=true]").count()) throw new Error("↓ in the menu moved the list's selection");
  await page.keyboard.press("Escape");
});

journey("sidebar: New collection “Other” names a skill among the ungrouped ones, in the sidebar and in ⌘K", async (page) => {
  const box = (await page.locator(".sidebar").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 20, { button: "right" });
  await page.getByRole("menuitem", { name: "New collection" }).click();
  await page.getByLabel("New collection name").fill("Other");
  await page.keyboard.press("Enter");
  await page.locator('.sidebar [role=group][aria-label="Other"]').getByLabel("New skill name").waitFor();
  await page.keyboard.press("Escape");
  // In ⌘K, naming it Other adds a skill to the skills in no collection, as an existing name joins that one.
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("New collection");
  await page.keyboard.press("Enter");
  await page.keyboard.type("other");
  await page.getByRole("option", { name: "Add a skill to “Other”" }).waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // The skills in no collection are one group with no heading (Tyler, 2026-11-20), so no collection is headed Other.
  await until("one Other group, with no heading", async () => (await page.locator('.sidebar [role=group][aria-label="Other"]').count()) === 1 && !(await page.locator(".side-label-text").allInnerTexts()).some((t) => /^other$/i.test(t)));
});

journey("a row's ⋯ menu in a short window stays inside it, scrolling, as its right-click twin does", async (page) => {
  await page.setViewportSize({ width: 900, height: 480 }); // Tauri's smallest window
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".row");
  await rows.nth(2).waitFor();
  const last = rows.last();
  const menu = page.locator(".menu-list").last();
  // A row first renders lite and is redrawn in full once it is on screen (Lite.tsx's OnScreen), so the row
  // found a moment ago can be gone by the time it is scrolled to: try again on the row that replaced it.
  await until("the last row's ⋯ opens its menu", async () => {
    try {
      await last.scrollIntoViewIfNeeded({ timeout: 1000 });
      await last.hover({ timeout: 1000 });
      await last.getByRole("button", { name: /^Actions for/ }).click({ timeout: 1000 });
      await menu.waitFor({ timeout: 1000 });
      return true;
    } catch {
      return false;
    }
  });
  await page.waitForTimeout(200);
  const box = (await menu.boundingBox())!;
  if (box.y < 0 || box.y + box.height > 480) throw new Error(`the menu runs out of the window: top ${box.y}, bottom ${box.y + box.height}`);
  await page.keyboard.press("Escape");
});

journey("peeked sidebar: it stays while its own menu is open, and slides away once nothing holds it, after Esc from a new skill too", async (page) => {
  const shown = () => page.locator(".sidebar").evaluate((s) => !(s as HTMLElement).hidden);
  const peek = async () => {
    await page.mouse.move(600, 400);
    await page.mouse.move(1, 400, { steps: 5 });
    await until("it peeks out", shown);
  };
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await until("the sidebar hides", async () => !(await shown()));
  await peek();
  await page.locator(".sidebar .side-item", { hasText: "Habits" }).first().click({ button: "right" });
  const menu = page.getByRole("menu");
  const m = (await menu.boundingBox())!;
  await page.mouse.move(m.x + m.width - 10, m.y + m.height - 6, { steps: 5 }); // off the sidebar
  await page.waitForTimeout(900);
  if (!(await shown())) throw new Error("the sidebar slid away under its own menu");
  await page.keyboard.press("Escape");
  await page.mouse.move(900, 400, { steps: 5 });
  await until("it slides away once the menu is closed", async () => !(await shown()));
  await peek();
  await page.locator(".side-section", { hasText: "Life" }).hover();
  await page.getByRole("button", { name: "New skill in Life" }).click();
  await page.keyboard.type("Peek skill");
  await page.mouse.move(900, 400, { steps: 5 });
  await page.waitForTimeout(700);
  if (!(await shown())) throw new Error("the sidebar slid away from the field he is typing in");
  await page.keyboard.press("Escape");
  await until("it slides away after Esc, with the pointer gone", async () => !(await shown()));
  // A menu opened in the page doesn't hold it: only its own menus do.
  await peek();
  const row = page.locator(".home-read").first();
  const r = (await row.boundingBox())!;
  await page.mouse.move(r.x + 40, r.y + r.height / 2, { steps: 5 });
  await row.click({ button: "right" });
  await page.getByRole("menu").waitFor();
  await until("it slides away under a menu of the page", async () => !(await shown()));
  await page.keyboard.press("Escape");
  await peek();
  await page.locator(".sidebar").getByRole("button", { name: "Search" }).click();
  await page.getByRole("dialog", { name: "Command palette" }).waitFor();
  await page.mouse.move(900, 400, { steps: 5 });
  await until("it slides away while Search is open", async () => !(await shown()));
  await page.keyboard.press("Escape");
  await until("Esc from a hidden Search gives the keys back to Home", () => page.evaluate(() => !!document.activeElement?.closest(".home")));
  await page.getByRole("button", { name: "Show sidebar" }).click();
});

journey("sidebar: a new skill named like one he has is refused in place, in words, as a taken collection name is", async (page) => {
  await page.locator(".side-section", { hasText: "Craft" }).hover();
  await page.getByRole("button", { name: "New skill in Craft" }).click();
  await page.keyboard.type("  learning  ");
  await page.keyboard.press("Enter");
  await until("it says the name is taken", async () => (await page.locator(".side-new-foot").innerText()) === "“Learning” is taken");
  if (!(await page.getByLabel("New skill name").isVisible())) throw new Error("the field closed");
  await page.keyboard.press("Escape");
});

journey("sidebar: a skill dragged into another collection, ⌘Z puts it back", async (page) => {
  const inGroup = (group: string, skill: string) => page.locator(`.sidebar [role=group][aria-label="${group}"] .side-item`, { hasText: skill }).count();
  await until("Habits is in Life", async () => (await inGroup("Life", "Habits")) === 1);
  const from = (await page.locator(".sidebar .side-item", { hasText: "Habits" }).first().boundingBox())!;
  const to = (await page.locator(".sidebar .side-item", { hasText: "Storytelling" }).first().boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y - 10, { steps: 4 });
  // The last move and the release, before the page has drawn the move: a quick hand, or a busy machine (CI on #921).
  await page.evaluate(({ x, y }) => {
    const at = { clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerId: 1 };
    document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("pointermove", { ...at, buttons: 1 }));
    document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("pointerup", at));
  }, { x: to.x + 40, y: to.y + to.height * 0.75 });
  await page.mouse.up();
  await until("it moved to Craft", async () => (await inGroup("Craft", "Habits")) === 1);
  await page.waitForTimeout(300);
  await page.keyboard.press("Meta+z");
  await until("⌘Z puts it back in Life", async () => (await inGroup("Life", "Habits")) === 1);
});

journey("Find narrowing a 10,000-line note answers each key in well under a second (Codex sweep 3, hostile)", async (page) => {
  const item = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id;
  const { text: was, dir } = (await ore("notes", item)) as { text: string; dir: string };
  // Too long for a command line: written as a text editor would.
  writeFileSync(join(dir, "notes.md"), Array.from({ length: 10000 }, (_, i) => `Line ${i + 1}: a note about learning.`).join("\n\n") + "\n");
  try {
    await openSource(page, TESTING);
    await page.getByRole("tab", { name: "Source note" }).click();
    await page.getByText("Line 10000: a note about learning.").waitFor({ timeout: 20000 });
    await page.keyboard.press("Meta+f");
    const count = page.locator(".find-count");
    // Toggling a repaint class on every paragraph Find let go made ProseMirror redraw the whole note:
    // seconds per key in Chromium, a freeze in WebKit.
    let before = "";
    for (const ch of "2999") {
      const t = Date.now();
      await page.keyboard.type(ch);
      await until(`"${ch}" counts its matches again`, async () => /\/\d+$/.test(await count.innerText()) && (await count.innerText()) !== before);
      before = await count.innerText();
      if (Date.now() - t > 1500) throw new Error(`typing "${ch}" took ${Date.now() - t} ms`);
    }
    await page.keyboard.press("Escape");
  } finally {
    await ore("notes", item, `--set=${was}`);
  }
});

journey("All sources' Filter by keys alone: Enter picks the field, Enter picks its first value, and a search that matches no field says so (F218)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
  const menu = page.locator(".filter-menu");
  await page.keyboard.type("zzz");
  await menu.getByText("No filters match").waitFor();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await menu.getByPlaceholder("Find kinds…").waitFor();
  await until("the first kind is highlighted, as Linear's is", async () => (await menu.locator("[cmdk-item][data-selected=true]").count()) === 1);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Kind: Text" }).waitFor();
});

// F1939, F1946
journey("search: when searching the text fails, ⌘K and the sources filter say so instead of “no matches”", async (page) => {
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { search: "The index is busy." }));
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("plausible");
  await page.locator(".panel-foot .err").filter({ hasText: "Couldn’t search the text: The index is busy." }).waitFor();
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  const retry = dialog.getByRole("button", { name: "Try again" });
  await page.keyboard.press("Tab");
  if (!(await retry.isVisible()) || !(await retry.evaluate(el => el === document.activeElement))) throw new Error("Tab did not reach Try again for the failed text search");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: {} }); });
  await page.keyboard.press("Enter");
  await dialog.locator("[cmdk-item]").filter({ hasText: TESTING }).first().waitFor();
  if (!await dialog.locator("input").evaluate(el => el === document.activeElement)) throw new Error("After Try again, keyboard focus left the field");
  if (await dialog.locator(".err").count() || await dialog.locator("input").inputValue() !== "plausible") throw new Error("Return did not recover the current search");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { search: "The index is busy." } }); });
  // F1949: a source still owns Tab, and the warning still has a keyboard route.
  const input = dialog.locator("input");
  const titled = async () => {
    await input.fill("The Testing");
    await retry.waitFor();
    await dialog.locator("[cmdk-item][data-selected=true]").filter({ hasText: TESTING }).waitFor();
  };
  await titled();
  await page.keyboard.press("ArrowDown");
  await dialog.locator("[cmdk-item][data-selected=true]").filter({ hasText: "Lecture 4" }).waitFor();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Tab");
  if (!await dialog.getByPlaceholder(`Do what with “${TESTING}”?`).isVisible()) throw new Error("Tab lost the selected source’s actions during a passage failure");
  await page.keyboard.press("Escape");
  await titled();
  await page.keyboard.press("Shift+Tab");
  if (!await retry.evaluate(el => el === document.activeElement)) throw new Error("Shift+Tab did not reach Try again beside a title");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: {} }); });
  // F1957: a title keeps the empty-list status out of view.
  await hold(page, "search");
  const checking = dialog.getByRole("status").filter({ hasText: "Checking" });
  try {
    await page.keyboard.press("Enter");
    await until("the retried passage is still loading", () => isHeld(page, "search"));
    if (!await checking.isVisible()) throw new Error("Retry stopped showing progress before the passage arrived");
  } finally {
    await unhold(page, "search");
  }
  await checking.waitFor({ state: "detached" });
  if (await retry.isVisible() || await input.inputValue() !== "The Testing" || !await input.evaluate(el => el === document.activeElement)) throw new Error("Retry lost the field or opened the source");
  await page.evaluate(() => { Object.assign(window, { __ORE_FAIL: { search: "The index is busy." } }); });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.keyboard.press("Meta+f");
  await page.getByLabel("Search sources").fill("plausible");
  await page.getByRole("alert").filter({ hasText: "Couldn’t search the text: The index is busy." }).waitFor();
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
});

/** The titles of the rows picked in the list (⇧-click, ⌘-click or the box), in list order. */
const pickedRows = (page: Page) => page.locator(".list .row.sel .title").allInnerTexts();

/** The titles of the list's rows at these places. */
const rowTitles = (page: Page, ...at: number[]) => Promise.all(at.map((i) => page.locator(".list .row").nth(i).locator(".title").innerText()));

/** Presses at (x, y), drags to (x2, y2) and, unless told not to, lets go. */
async function boxDrag(page: Page, x: number, y: number, x2: number, y2: number, release = true) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  if (release) await page.mouse.up();
}

journey("list drag to select: a drag from beside the rows boxes the ones it crosses, back up lets them go, ⇧ adds, Esc mid-drag puts the selection back, ⋯ acts on them all, a click on blank space clears; a drag from a row still carries the row (D194)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".list .row");
  await rows.nth(3).waitFor();
  const list = (await page.locator(".list").boundingBox())!;
  /** Row i's box, once it is drawn (the list redraws as a filter's text search comes back). */
  const at = async (i: number) => {
    let b: Awaited<ReturnType<Locator["boundingBox"]>> = null;
    await until(`row ${i} is drawn`, async () => !!(b = await rows.nth(i).boundingBox()));
    return b!;
  };
  const mid = async (i: number) => (await at(i)).y + (await at(i)).height / 2;
  // The list's own space left of its rows, past the sidebar's resize strip (D193), where Finder starts one too.
  const edge = (await page.locator(".side-divider").boundingBox())!;
  const x = (edge.x + edge.width + (await at(0)).x) / 2;
  // A press on that strip resizes the sidebar and never draws the box.
  await boxDrag(page, edge.x + edge.width / 2, (await at(0)).y + 10, edge.x + 60, await mid(2), false);
  if ((await page.locator(".marquee").count()) || (await pickedRows(page)).length) throw new Error("a drag from the sidebar's edge drew the box");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await boxDrag(page, x, (await at(0)).y + 10, x + 240, await mid(2), false);
  await page.locator(".marquee").waitFor();
  await until("the rows it crosses are selected as it goes", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1, 2)).join());
  await page.mouse.move(x + 240, await mid(0), { steps: 4 });
  await until("back up, the rows it left are let go", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0)).join());
  await page.keyboard.press("Escape");
  await until("Esc mid-drag puts back the selection there was (none) and takes the box away", async () => !(await pickedRows(page)).length && !(await page.locator(".marquee").count()));
  await page.mouse.move(x + 240, await mid(2), { steps: 4 });
  if ((await pickedRows(page)).length) throw new Error("the drag went on after Esc");
  await page.mouse.up();
  await boxDrag(page, x, (await at(0)).y + 10, x + 240, await mid(1));
  await until("released, the selection stays and the box goes", async () => (await pickedRows(page)).length === 2 && !(await page.locator(".marquee").count()));
  // ⇧ held at the start adds to what was there.
  await page.keyboard.down("Shift");
  await boxDrag(page, x, (await at(3)).y + 10, x + 240, await mid(3));
  await page.keyboard.up("Shift");
  await until("⇧ adds the row it crosses", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1, 3)).join());
  await page.keyboard.down("Shift");
  await boxDrag(page, x, (await at(2)).y + 10, x + 240, await mid(2), false);
  await until("a ⇧ drag takes the row in as it goes", async () => (await pickedRows(page)).length === 4);
  await page.keyboard.press("Escape");
  await page.keyboard.up("Shift");
  await page.mouse.up();
  await until("Esc puts back the three", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1, 3)).join());
  // The selection is one made with ⇧-click: the ⋯ of any row in it acts on all three.
  await rows.nth(1).hover();
  await rows.nth(1).getByRole("button", { name: "Actions for 3 sources" }).click();
  await page.getByRole("menuitem", { name: /^Move 3 sources to/ }).waitFor();
  await page.keyboard.press("Escape");
  await until("the menu closed", async () => !(await page.getByRole("menu").count()));
  // A press on blank space with no drag clears it, as in Finder.
  await page.mouse.click(x, (await at(1)).y + 10);
  await until("a click on blank space clears the selection", async () => !(await pickedRows(page)).length);
  // Below the last row: up over it. A filter leaves one row, so there is room below it whatever the library holds.
  await page.getByLabel("Search sources").fill("Retrieval Beats Rereading");
  await until("the filter leaves one row", async () => (await rows.count()) === 1);
  const only = await at(0);
  const room = list.y + list.height - (only.y + only.height);
  if (room < 60) throw new Error(`no room below the last row (${Math.round(room)}px)`);
  await boxDrag(page, x + 300, only.y + only.height + 30, x + 320, await mid(0));
  await until("a drag from below the last row selects it", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0)).join());
  await page.getByLabel("Search sources").fill("");
  await rows.nth(3).waitFor();
  // A key that leaves the view mid-drag ends it: no box over the next view, and nothing picked carried back.
  await boxDrag(page, x, (await at(0)).y + 10, x + 240, await mid(1), false);
  await until("two picked", async () => (await pickedRows(page)).length === 2);
  await page.keyboard.press("Meta+0");
  await page.locator(".home-goal").waitFor();
  await page.mouse.move(x + 260, 400, { steps: 4 });
  if (await page.locator(".marquee").count()) throw new Error("the box followed the pointer over Home");
  await page.mouse.up();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await rows.nth(3).waitFor();
  await page.mouse.move(x + 200, await mid(2), { steps: 4 });
  if ((await pickedRows(page)).length || (await page.locator(".marquee").count())) throw new Error("the drag left over from before Home picked rows on coming back");
  // One click on a row still opens it, and back, the list is as it was.
  await rows.nth(1).click();
  await page.locator(".doc-head").waitFor();
  await page.keyboard.press("Escape");
  await rows.nth(3).waitFor();
  // A drag that starts on a row carries the row (to file it on a skill), and boxes nothing.
  await boxDrag(page, (await at(0)).x + 26, await mid(0), (await at(0)).x + 26, await mid(3), false); // on its picture
  await page.locator(".row-ghost").waitFor();
  if ((await page.locator(".marquee").count()) || (await pickedRows(page)).length) throw new Error("a drag from a row drew the box");
  await page.mouse.up();
  await until("dropped on no skill, nothing is picked", async () => !(await page.locator(".row-ghost").count()) && !(await pickedRows(page)).length);
});

journey("list drag to select survives a refresh of the same list landing mid-drag: the box goes on and picks the rows it reaches (D194)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".list .row");
  await rows.nth(2).waitFor();
  await loaded(page);
  const at = async (i: number) => (await rows.nth(i).boundingBox())!;
  const mid = async (i: number) => (await at(i)).y + (await at(i)).height / 2;
  const edge = (await page.locator(".side-divider").boundingBox())!;
  const x = (edge.x + edge.width + (await at(0)).x) / 2;
  // Pinning a row reads the list again after it writes (`ls` and `ls --archived`); those reads are held until the
  // box is being dragged, then let go, so they land mid-drag.
  await hold(page, "ls", 2);
  const pinned = (await rowTitles(page, 2))[0]!;
  try {
    await rows.nth(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Pin to top" }).click();
    await until("pinned on screen at once", async () => (await rowTitles(page, 0))[0] === pinned);
    await boxDrag(page, x, (await at(0)).y + 10, x + 240, await mid(1), false);
    await until("two picked", async () => (await pickedRows(page)).length === 2);
    await until("the list's read again is waiting", () => isHeld(page, "ls"));
    const landed = answered(page, "ls");
    await release(page, "ls");
    await landed;
    await loaded(page); // and drawn
    await page.mouse.move(x + 240, await mid(2), { steps: 4 });
    await until("the box goes on to the third row", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1, 2)).join());
    if ((await page.locator(".marquee").count()) !== 1) throw new Error("the box went with the refresh");
    await page.mouse.up();
    await until("released, the three stay", async () => (await pickedRows(page)).length === 3 && !(await page.locator(".marquee").count()));
  } finally {
    // Unpinned for the journeys after this one, whatever happened above.
    await page.mouse.up().catch(() => {});
    await release(page, "ls").catch(() => {});
    const row = ((await ore("ls")) as { id: string; title: string; pinned_at?: string }[]).find((i) => i.title === pinned);
    if (row?.pinned_at) await ore("pin", row.id, "--undo");
  }
});

journey("list drag to select on a skill page: a drag from the margin beside its sources selects the ones it crosses; a click there clears (D194)", async (page) => {
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await toRead(page);
  const rows = page.locator(".skill-page .list .row");
  await rows.nth(1).waitFor();
  await loaded(page);
  const list = (await page.locator(".skill-page .list").boundingBox())!;
  const r0 = (await rows.nth(0).boundingBox())!;
  const r1 = (await rows.nth(1).boundingBox())!;
  // Left of the rows, in the page's margin: right of them is the resize strip before the side panel (D415).
  const x = list.x - 6;
  await boxDrag(page, x, r0.y + 8, x + 200, r1.y + r1.height / 2);
  await until("both rows are selected", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1)).join());
  // Read again: the page above the list settles as it loads.
  await page.mouse.click(x, (await rows.nth(0).boundingBox())!.y + 8);
  await until("a click beside them clears", async () => !(await pickedRows(page)).length);
});

journey("list drag to select in WebKit: the box selects the rows it crosses without their text, and the list has the keys after it: ⇧↓ goes on, Esc clears (D194)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const rows = page.locator(".list .row");
  await rows.nth(2).waitFor();
  await loaded(page); // the list as read, not mid-redraw (a row once had no box here)
  const list = (await page.locator(".list").boundingBox())!;
  const r0 = (await rows.nth(0).boundingBox())!;
  const r1 = (await rows.nth(1).boundingBox())!;
  const edge = (await page.locator(".side-divider").boundingBox())!;
  const x = (edge.x + edge.width + r0.x) / 2; // left of the rows, past the sidebar's resize strip
  await boxDrag(page, x, r0.y + 10, list.x + 200, r1.y + r1.height / 2);
  await until("both rows are selected", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1)).join());
  if (await page.evaluate(() => !!window.getSelection()?.toString())) throw new Error("the drag selected the rows' text");
  await page.keyboard.press("Shift+ArrowDown");
  await until("⇧↓ goes on from the row the box reached, as after a ⇧-click", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1, 2)).join());
  await page.keyboard.press("Escape");
  await until("Esc clears it", async () => !(await pickedRows(page)).length);
  // (Words selected in a skill's note used to share the page with its sources, so a press on the list's blank space
  // had to let them go. Since D437 the note and the sources are separate tabs: no list's blank
  // space sits beside a note on any screen.)
}, "webkit");

journey("list drag to select on a narrow skill page (one column, the sources under the note): one box, the list's, and the list keeps the keys (D194)", async (page) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
  await toRead(page);
  const rows = page.locator(".skill-page .list .row");
  await rows.nth(1).waitFor();
  // The note and stats above load after the rows and push them down: measure once they have.
  await loaded(page);
  await rows.nth(1).scrollIntoViewIfNeeded();
  const list = (await page.locator(".skill-page .list").boundingBox())!;
  const r0 = (await rows.nth(0).boundingBox())!;
  const r1 = (await rows.nth(1).boundingBox())!;
  const x = list.x - 4; // left of the rows, in the column's padding, under the note's gutter
  await boxDrag(page, x, r0.y + 8, x + 200, r1.y + r1.height / 2, false);
  await until("both rows are selected", async () => (await pickedRows(page)).join() === (await rowTitles(page, 0, 1)).join());
  const boxes = await page.locator(".marquee").count();
  await page.mouse.up();
  if (boxes !== 1) throw new Error(`${boxes} boxes drawn`);
  if (!(await page.evaluate(() => document.activeElement?.classList.contains("list")))) throw new Error("focus is not on the list after the drag");
  await page.keyboard.press("Escape");
  await until("Esc clears the rows", async () => !(await pickedRows(page)).length);
});

journey("sidebar: New skill says Saving… while it is made, and Esc meanwhile leaves its page unopened (Codex UX sweep 5)", async (page) => {
  const name = `Left while saving ${Date.now() % 100000}`;
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("New skill");
  await page.keyboard.press("Enter");
  const field = page.locator('[aria-label="New skill name"]');
  await field.fill(name);
  await hold(page, "skills add");
  await page.keyboard.press("Enter");
  await until("its write is out", () => isHeld(page, "skills add"));
  await page.locator(".side-new-foot").filter({ hasText: "Saving…" }).waitFor({ timeout: 2000 });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await release(page, "skills add");
  await page.locator(".sidebar .side-item", { hasText: name }).waitFor();
  await Bun.sleep(500);
  try {
    if (await page.locator(".skill-hero").count()) throw new Error("the skill's page opened over Home after he left its field");
  } finally {
    const made = ((await ore("skills")) as { id: string; name: string }[]).find((k) => k.name === name);
    if (made) await ore("skills", "rm", made.id);
  }
});

journey("sidebar: a collection rename that is refused opens its field again with the name he typed (Codex UX sweep 5)", async (page) => {
  const head = page.locator(".sidebar .side-label", { hasText: "Craft" }).first();
  await head.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  const field = page.getByLabel("Collection name");
  await field.fill("Workshop shelf");
  await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { "skills arrange": "Test: collection write refused" }));
  try {
    await field.press("Enter");
    await until("the field is back with his words", async () => (await field.count()) > 0 && (await field.inputValue()) === "Workshop shelf");
  } finally {
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
  }
  // The name it had, saved as it was: nothing changes.
  await field.fill("Craft");
  await field.press("Enter");
  await head.waitFor();
});

journey("archive a source from its row, then Undo from the toast; VoiceOver hears the toast", async (page) => {
  // The live region is there before the toast, so a screen reader reads the toast when it comes.
  const live = page.locator(".toasts[aria-live=polite]");
  await live.waitFor({ state: "attached" });
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator(".row").filter({ hasText: AGENTS }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: /Archive/ }).click();
  await until("the row leaves the list", async () => !(await row.isVisible()));
  await until("the toast lands in it", async () => (await live.locator(".toast").count()) > 0);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await row.waitFor();
  // An Undo pressed while the archive still saves runs after it, so the file ends restored (the two
  // `ore` runs used to race, and the archive could land last).
  await until("the library has it back", async () => ((await ore("ls")) as { title: string }[]).some((i) => i.title === AGENTS));
  await page.waitForTimeout(1000);
  if (!((await ore("ls")) as { title: string }[]).some((i) => i.title === AGENTS)) throw new Error("the archive landed after its Undo");
  await row.waitFor();
});

journey("sidebar: closing a hover-only ⋯ or + gives focus to its row, and ⇧⌘S from the sidebar puts it on the list", async (page) => {
  const focused = () => page.evaluate(() => { const el = document.activeElement as HTMLElement | null; return el ? `${el.className} ${el.innerText.trim()}` : ""; });
  const row = page.locator(".sidebar .side-item").filter({ has: page.locator(".side-more") }).first();
  const name = (await row.locator(".side-main .label").innerText()).trim();
  await row.hover();
  await row.locator(".side-more").click();
  await page.getByRole("menu").waitFor();
  await page.keyboard.press("Escape");
  await until(`the ⋯'s menu gives focus to “${name}”`, async () => (await focused()).startsWith("side-main") && (await focused()).endsWith(name));
  const head = page.locator(".sidebar .side-head").filter({ has: page.locator(".side-tool[aria-label^='New skill in']") }).first();
  const group = (await head.locator(".side-label-text").innerText()).trim();
  await head.hover();
  await head.locator(".side-tool[aria-label^='New skill in']").click();
  await page.getByRole("textbox", { name: "New skill name" }).waitFor();
  await page.keyboard.press("Escape");
  await until(`the + gives focus to “${group}”`, async () => (await focused()).startsWith("side-label") && (await focused()).includes(group));
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list").waitFor();
  await page.getByRole("button", { name: /^All sources/ }).focus();
  await page.keyboard.press("Shift+Meta+KeyS");
  await until("⇧⌘S puts focus on the list", () => page.evaluate(() => document.activeElement?.classList.contains("list") === true));
  await page.keyboard.press("Shift+Meta+KeyS");
  await page.locator(".sidebar .side-item").first().waitFor();
  // In a source there is no list: the text takes it.
  await openSource(page, AGENTS);
  await page.getByRole("button", { name: /^All sources/ }).focus();
  await page.keyboard.press("Shift+Meta+KeyS");
  await until("⇧⌘S in a source puts focus on the text", () => page.evaluate(() => document.activeElement?.classList.contains("reader-scroll") === true));
  await page.keyboard.press("Shift+Meta+KeyS");
  await page.locator(".sidebar .side-item").first().waitFor();
  // Every hover-only ⋯ does the same, not only the sidebar's: Home's skill tiles.
  await page.getByRole("button", { name: /^Home/ }).click();
  const tile = page.locator(".home-skill[data-id=ai]");
  // F2150. Restored focus and a returning pointer should share one slow preview read.
  const { calls } = oreCalls(page);
  await page.evaluate(() => void ((window as { __ORE_SLOW?: Record<string, number> }).__ORE_SLOW = { due: 450 }));
  // F2978. The press lands as the questions open, before they listen for one outside them.
  await page.evaluate(() => {
    const press = new MutationObserver(() => {
      if (!document.querySelector(".skill-fan")) return;
      press.disconnect();
      document.querySelector(".home-skill[data-id=ai] .more")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }));
    });
    press.observe(document.body, { childList: true, subtree: true });
  });
  await tile.hover();
  await page.getByRole("menu").waitFor();
  await until("the questions give way to the menu", async () => (await page.locator(".skill-fan").count()) === 0);
  // F2149. Move back across the skill while its menu is open.
  // A preview that opens after the menu takes Escape and strands focus in the menu.
  await page.mouse.move(0, 0);
  await tile.locator(".home-open").hover();
  await page.waitForTimeout(400); // deliberately hold the pointer past the 300 ms preview delay
  if (await page.locator(".skill-fan").isVisible()) throw new Error("The upcoming exercises opened over the skill menu");
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await until("Home's tile ⋯ gives focus to its tile's name", () => tile.locator(".home-open").evaluate((el) => el === document.activeElement));
  await tile.hover();
  await page.locator('.skill-fan[aria-label="Next due in AI"] .skill-fan-q').first().waitFor();
  const reads = calls.filter((args) => args[0] === "due" && args.includes("--skill=ai")).length;
  if (reads !== 1) throw new Error(`One visit read the upcoming exercises ${reads} times`);
});

journey("sidebar: a header's New skill and toggle are enabled buttons, not dimmed by the drag handle", async (page) => {
  const plus = page.getByRole("button", { name: /^New skill in / }).first();
  await plus.hover();
  // A click's checks, without the click: an aria-disabled ancestor makes it "not enabled".
  await plus.click({ trial: true, timeout: 2000 });
  const dimmed = await page.evaluate(() => [...document.querySelectorAll(".side-head")].filter((h) => h.closest("[aria-disabled=true]")).length);
  if (dimmed) throw new Error(`${dimmed} section header(s) read as disabled`);
});

journey("list type-select: typing a title's first letters selects its row, as Finder does; the same letter again steps to the next; after a pause it starts over; ↵ opens it", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const titles = () => page.locator(".list .row .title").allInnerTexts();
  const selected = () => page.locator(".list .row[aria-selected=true] .title").innerText();
  await until("All sources lists three sources", async () => (await titles()).length >= 3);
  const all = await titles();
  await page.locator(".list").focus();
  // The last row, by the first letters of its title that no row above it shares.
  const low = all.map((t) => t.toLowerCase());
  const at = low.findLastIndex((t) => /^[a-z]/.test(t));
  if (at < 1) throw new Error(`no row past the first to type to: ${all.join(" / ")}`);
  let n = 1;
  while (n < low[at]!.length && low.findIndex((t) => t.startsWith(low[at]!.slice(0, n))) !== at) n++;
  if (low.findIndex((t) => t.startsWith(low[at]!.slice(0, n))) !== at) throw new Error(`“${all[at]}” has no prefix of its own (a row above starts with it)`);
  await page.keyboard.type(low[at]!.slice(0, n), { delay: 60 });
  await until(`typing “${low[at]!.slice(0, n)}” selects “${all[at]}”`, async () => (await selected()) === all[at]);
  // A letter starting a row higher up, typed after a pause, starts over.
  const first = low.findIndex((t) => /^[a-z]/.test(t));
  await page.waitForTimeout(1200);
  await page.keyboard.type(low[first]![0]!);
  await until(`after a pause “${low[first]![0]}” selects “${all[first]}”`, async () => (await selected()) === all[first]);
  const twin = low.findIndex((t, i) => i > first && t[0] === low[first]![0]);
  if (twin > 0) {
    await page.keyboard.type(low[first]![0]!);
    await until(`the same letter again steps to “${all[twin]}”`, async () => (await selected()) === all[twin]);
  }
  const want = await selected();
  await page.keyboard.press("Enter");
  await until(`↵ opens “${want}”`, async () => (await page.locator(".doc-head").innerText()).includes(want));
});

journey("list archive: ⇧⌘A selects the row after the archived one, so a second ⇧⌘A archives that row; ⌘Z brings each back", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const titles = () => page.locator(".list .row .title").allInnerTexts();
  const selected = () => page.locator(".list .row[aria-selected=true] .title").innerText();
  await until("To read lists three sources", async () => (await titles()).length >= 3);
  const before = await titles();
  await page.locator(".list").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  if ((await selected()) !== before[1]) throw new Error(`↓↓ selected “${await selected()}”, not the second row`);
  // Finder, Mail and Linear: the row after the one that went takes the selection.
  await page.keyboard.press("Shift+Meta+KeyA");
  await until(`“${before[2]}” is selected after the archive`, async () => (await selected()) === before[2]);
  await page.keyboard.press("Shift+Meta+KeyA");
  await until("the second A archives the row after", async () => !(await titles()).includes(before[2]!));
  const after = await titles();
  if (!after.includes(before[0]!)) throw new Error(`the second A archived “${before[0]}”, which he never picked`);
  await page.waitForTimeout(500);
  await page.keyboard.press("Meta+z");
  await page.keyboard.press("Meta+z");
  await until("⌘Z ⌘Z bring both back", async () => (await titles()).length === before.length);
  for (const t of before) if (!(await titles()).includes(t)) throw new Error(`“${t}” did not come back`);
  await inLibrary(page, before);
});

journey("list archive Undo selects the source it put back, as Finder does, though the row was never selected", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const titles = () => page.locator(".list .row .title").allInnerTexts();
  const selected = () => page.locator(".list .row[aria-selected=true] .title").innerText();
  await until("All sources lists three sources", async () => (await titles()).length >= 3);
  const before = await titles();
  // Nothing picked: the first row stands for the selection. Archive the third from its menu.
  const row = page.locator(".list .row").filter({ has: page.locator(".title", { hasText: before[2]! }) }).first();
  // Undo while the archive still saves, and the undo slower than a list read: a read begun after
  // the archive saved, before the undo reached the library, used to land and move the selection on.
  let release = () => {};
  let undone = () => {};
  const undoSaved = new Promise<void>((ok) => (undone = ok));
  await page.route(/\/ore$/, async (route) => {
    const body = route.request().postData() ?? "";
    if (route.request().method() !== "POST" || !body.includes('"archive",')) return route.fallback();
    if (body.includes('"--undo"')) {
      await new Promise((ok) => setTimeout(ok, 1500));
      await route.fallback();
      return undone();
    }
    await new Promise<void>((ok) => (release = ok));
    await route.fallback();
  });
  try {
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: /Archive/ }).click();
    await until("the row leaves the list", async () => !(await titles()).includes(before[2]!));
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await until("Undo brings it back", async () => (await titles()).includes(before[2]!));
    release();
    await undoSaved;
  } finally {
    release();
    await page.unroute(/\/ore$/);
  }
  await until("the library has it back", async () => ((await ore("ls")) as { title: string }[]).some((i) => i.title === before[2]));
  await page.waitForTimeout(300);
  // The first ↓ shows the selection where it is.
  await page.locator(".list").focus();
  await page.keyboard.press("ArrowDown");
  await until(`“${before[2]}” is selected`, async () => (await selected()) === before[2]);
});

journey("list: back from a source opened low in To read, its row is selected and in view, though opening moved it up", async (page) => {
  await page.setViewportSize({ width: 1280, height: 220 });
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list .row").nth(2).waitFor();
  await page.locator(".list").focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowDown");
  const title = await page.locator(".list .row[aria-selected=true] .title").innerText();
  await page.keyboard.press("Enter");
  await page.locator(".doc-head").filter({ hasText: title }).waitFor();
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  const row = page.locator(".list .row[aria-selected=true]");
  await until(`“${title}” is selected again`, async () => (await row.locator(".title").innerText()) === title);
  await page.waitForTimeout(300);
  const seen = await row.evaluate((r) => {
    const a = r.getBoundingClientRect(), b = r.closest(".list")!.getBoundingClientRect();
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  });
  if (!seen) throw new Error(`the selected row “${title}” is scrolled out of the list`);
});

journey("sidebar: scrolled to the end, its rows stop under the title bar, never behind the toggle and Back", async (page) => {
  await page.setViewportSize({ width: 1280, height: 260 });
  const side = page.locator(".sidebar");
  await side.locator(".side-item", { hasText: "Habits" }).waitFor({ state: "attached" });
  // The strip left of the sidebar toggle, under the title bar: what it shows at the top of the list is
  // the plain sidebar, and scrolled to the end it must show the same, with no row showing through.
  const strip = { x: 8, y: 2, width: 64, height: 30 };
  await side.evaluate((s) => (s.scrollTop = 0));
  const clear = await page.screenshot({ clip: strip });
  if (!(await side.evaluate((s) => ((s.scrollTop = s.scrollHeight), s.scrollTop > 0)))) throw new Error("the sidebar didn't scroll at this height");
  await page.waitForTimeout(100);
  if (!clear.equals(await page.screenshot({ clip: strip }))) throw new Error("sidebar rows show under the title bar");
});

journey("stacked Undo: each ⌘Z's toast comes to the front and names the source it put back", async (page) => {
  // A ⌘Z whose write runs late, as one did on a stalled CI runner (F190): the library has
  // all three back only once the app's writes have answered, past any fixed wait.
  await page.getByRole("button", { name: /^All sources/ }).click();
  const titles = () => page.locator(".list .row .title").allInnerTexts();
  await until("All sources lists three sources", async () => (await titles()).length >= 3);
  const before = await titles();
  // The first one archived is the last one put back: its archive saves at once, its ⌘Z's write runs 6 s late.
  const first = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === before[0])!;
  await page.evaluate((key) => void ((window as unknown as { __ORE_HOLD?: Record<string, number[]> }).__ORE_HOLD = { [key]: [0, 6000] }), `archive ${first.id}`);
  await page.locator(".list").focus();
  await page.keyboard.press("ArrowDown");
  for (const t of before.slice(0, 3)) {
    await page.keyboard.press("Shift+Meta+KeyA");
    await until(`“${t}” is archived`, async () => !(await titles()).includes(t));
  }
  const front = () => page.locator(".toasts .toast").last().locator(".toast-msg").innerText();
  await page.keyboard.press("Meta+z");
  await until("the first ⌘Z names the last one archived", async () => (await front()) === `Undone: Archived “${before[2]}”`);
  await page.keyboard.press("Meta+z");
  await until("the second ⌘Z's toast is in front, naming the one it put back", async () => (await front()) === `Undone: Archived “${before[1]}”`);
  await page.keyboard.press("Meta+z");
  // The held write lands 6 s after this ⌘Z. Its row is back at once, but a list read still on its way from the ⌘Z
  // before can take it off again until then (F392), so the wait outlasts the hold.
  await until("all three are back", async () => (await titles()).length === before.length, 15_000);
  await inLibrary(page, before);
});

journey("list: an archive whose save hangs never freezes the list; a read started after it still lands", async (page) => {
  type W = { __ORE_SLOW?: Record<string, number> };
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = { archive: 20000 }));
  const row = page.locator(".list .row").filter({ hasText: AGENTS }).first();
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Archive/ }).click();
  await until("the row leaves at once", async () => !(await row.isVisible()));
  // Added outside the app while the archive's answer hangs: coming back to Ore after a while away reads the lists
  // again (opening a source no longer does: it reads that source's row, F932).
  const made = (await fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich"], stdin: "# Added while a save hangs\n\nThe list still reads." }) }).then((r) => r.json())) as { id: string };
  try {
    // The app notes when he left in a timer of its own (App.tsx `away`): this resolves on a timer queued after it, so
    // that moment is noted before he comes back. A fixed 100 ms wait lost the race on a busy runner once: no read.
    await page.evaluate(() => new Promise((r) => (dispatchEvent(new Event("blur")), setTimeout(r))));
    // Ten seconds away count as an absence (App.tsx): the clock says so for the moment he is back.
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 11_000;
      dispatchEvent(new Event("focus"));
      Date.now = now;
    });
    await page.locator(".list .row").filter({ hasText: "Added while a save hangs" }).first().waitFor({ timeout: 4000 });
    if (await row.isVisible()) throw new Error("the archived row came back while its save hung");
  } finally {
    await page.evaluate(() => void ((window as unknown as W).__ORE_SLOW = {}));
    await release(page, "archive"); // its answer comes in now, and the list reads it before the page closes
    await loaded(page);
    await ore("archive", made.id);
    await ore("archive", ((await ore("ls", "--archived")) as { id: string; title: string }[]).find((i) => i.title === AGENTS)!.id, "--undo");
  }
});

// F1758
journey("course: a rename from its menu goes on the history; ⌘Z puts the old name back, ⇧⌘Z renames it again", async (page) => {
  // A course needs a course site to add. Stand in three lessons, including an archived one.
  if (!LIB) throw new Error("this journey edits the library: set ORE_LIBRARY to the running mock's");
  // Core by path, so the desktop's typecheck doesn't take in core's sources.
  const { updateItemMeta } = (await import(join(import.meta.dir, "../../../../packages/core/src/items.ts"))) as { updateItemMeta: (lib: { root: string }, id: string, patch: (m: object) => object) => Promise<unknown> };
  const made = await Promise.all(["One", "Two", "Three"].map((n) => fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: `# Lesson ${n}\n\nA lesson.` }) }).then((r) => r.json() as Promise<{ id: string }>)));
  const setLessonTitles = async (title: string) => {
    for (const [i, m] of made.entries()) await updateItemMeta({ root: LIB }, m.id, (x) => ({ ...x, course: { id: "spacing-course", title, part: i + 1 } }));
  };
  try {
    await setLessonTitles("Old course title");
    await ore("archive", made[2]!.id);
    await ore("ls", "--all");
    await setLessonTitles("Spacing course");
    await page.addInitScript('window.__ORE_HOLD = { "ls --all": Array(8).fill("manual") }');
    await page.reload();
    await until("checking the course lessons", () => isHeld(page, "ls --all"));
    await page.getByRole("button", { name: /^All sources/ }).click();
    const row = page.locator(".list .row.course");
    // A name from the cache cannot become Undo's inverse after an outside rename.
    await row.filter({ hasText: "Old course title" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Rename…" }).click();
    await row.getByRole("textbox", { name: "Course title" }).fill("Stale rename");
    const calls = oreCalls(page);
    await page.keyboard.press("Enter");
    await until("the cached lessons are verified before Rename", async () => calls.calls.some((a) => a[0] === "course" || a.includes("--ids")));
    const checked = calls.calls.find((a) => a.includes("--ids"))?.[2]?.split(",");
    if (!made.every(({ id }) => checked?.includes(id))) throw new Error("Rename did not check all the course’s lessons");
    await page.getByText(/This source changed/).first().waitFor();
    if (calls.calls.some((a) => a[0] === "course")) throw new Error("Rename used a stale course title");
    await page.keyboard.press("Escape");
    await unhold(page, "ls --all");
    await row.filter({ hasText: "Spacing course" }).waitFor();
    await row.filter({ hasText: "Spacing course" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Rename…" }).click();
    await page.locator(".list .row.course").getByLabel("Title").fill("Spacing, renamed");
    await page.keyboard.press("Enter");
    await row.filter({ hasText: "Spacing, renamed" }).waitFor();
    await loaded(page);
    await page.keyboard.press("Meta+z");
    await until("⌘Z puts the old name back", async () => (await row.filter({ hasText: "Spacing course" }).count()) === 1);
    await page.keyboard.press("Meta+Shift+z");
    await until("⇧⌘Z renames it again", async () => (await row.filter({ hasText: "Spacing, renamed" }).count()) === 1);
  } finally {
    await unhold(page, "ls --all");
    for (const m of made) await ore("archive", m.id).catch(() => {});
  }
});

journey("course: ⌘Z of a skill filed on it gives each lesson back its own skills; ⌘Z of Archive course brings back only what it archived", async (page) => {
  if (!LIB) throw new Error("this journey edits the library: set ORE_LIBRARY to the running mock's");
  const { updateItemMeta } = (await import(join(import.meta.dir, "../../../../packages/core/src/items.ts"))) as { updateItemMeta: (lib: { root: string }, id: string, patch: (m: object) => object) => Promise<unknown> };
  const made = (await Promise.all(["A", "B"].map((n) => fetch(`http://localhost:${BRIDGE}/ore`, { method: "POST", body: JSON.stringify({ args: ["add", "--stdin", "--no-enrich", "--json"], stdin: `# Part ${n}\n\nA lesson.` }) }).then((r) => r.json())))) as { id: string }[];
  for (const [i, m] of made.entries()) await updateItemMeta({ root: LIB }, m.id, (x) => ({ ...x, course: { id: "mixed-course", title: "Mixed course", part: i + 1 } }));
  await ore("edit", made[0]!.id, "--skills", "learning");
  await ore("edit", made[1]!.id, "--skills", "teaching");
  const skillsOf = async () => {
    const all = (await ore("ls")) as { id: string; skills: string[] }[];
    return made.map((m) => [...(all.find((i) => i.id === m.id)?.skills ?? [])].sort().join("+")).join(" / ");
  };
  const archivedOf = async () => {
    const gone = (await ore("ls", "--archived")) as { id: string }[];
    return made.map((m) => gone.some((i) => i.id === m.id)).join("/");
  };
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    const row = page.locator(".list .row.course").filter({ hasText: "Mixed course" });
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Skills" }).hover();
    await page.getByRole("menuitemcheckbox", { name: "Habits" }).or(page.getByRole("menuitem", { name: "Habits" })).first().click();
    await until("both lessons are under Habits, keeping their own", async () => (await skillsOf()) === "habits+learning / habits+teaching");
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z gives each lesson back its own skills", async () => (await skillsOf()) === "learning / teaching");
    // From a skill's page, where the row lists only that skill's lessons, the course is still the whole course.
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click();
    await toRead(page);
    await page.locator(".row.course").filter({ hasText: "Mixed course" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Skills" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("menuitemcheckbox", { name: "Habits" }).or(page.getByRole("menuitem", { name: "Habits" })).first().click();
    await until("filed from a skill page, every lesson is under Habits", async () => (await skillsOf()) === "habits+learning / habits+teaching");
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("and ⌘Z takes it off both", async () => (await skillsOf()) === "learning / teaching");
    // One lesson archived first, then the course: ⌘Z of the course brings back only the other.
    await ore("archive", made[1]!.id);
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator(".list .row").filter({ hasText: /Mixed course|Part A/ }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: /^Archive/ }).click();
    await until("the course is archived", async () => (await archivedOf()) === "true/true");
    await page.waitForTimeout(300);
    await page.keyboard.press("Meta+z");
    await until("⌘Z brings back only the lesson it archived", async () => (await archivedOf()) === "false/true");
    await page.waitForTimeout(400);
    if ((await archivedOf()) !== "false/true") throw new Error("⌘Z of Archive course also restored a lesson archived before it");
  } finally {
    for (const m of made) await ore("archive", m.id).catch(() => {});
  }
});

journey("sidebar: its edge drags to resize between a min and a max, Esc puts it back, double-click resets, and the width is remembered", async (page) => {
  const side = page.locator("nav.sidebar");
  const edge = page.getByRole("separator", { name: "Resize the sidebar" });
  const width = async () => Math.round((await side.boundingBox())!.width);
  const content = async () => Math.round((await page.locator("main.main").boundingBox())!.x);
  const near = (a: number, b: number) => Math.abs(a - b) <= 2;
  /** Presses the edge, drags it to `x`, then lets go (or presses Esc first). */
  const drag = async (x: number, esc = false) => {
    const d = (await edge.boundingBox())!;
    await page.mouse.move(d.x + d.width / 2, d.y + 300);
    await page.mouse.down();
    await page.mouse.move(x, d.y + 300, { steps: 5 });
    if (esc) await page.keyboard.press("Escape");
    await page.mouse.up();
  };
  const settle = (what: string, w: number) => until(what, async () => near(await width(), w) && near(await content(), w));
  await settle("the sidebar starts at 216", 216);
  await drag(300);
  await settle("dragged wider, the sidebar and the content follow", 300);
  await drag(1000);
  await settle("it stops at its max (360 in a 1280 window)", 360);
  await drag(120);
  await settle("it stops at its min (180), short of where it folds (D304)", 180);
  const sideways = await side.evaluate((n) => n.scrollWidth - n.clientWidth);
  if (sideways > 0) throw new Error(`at its min the sidebar scrolls ${sideways}px sideways`);
  await drag(300);
  await settle("dragged back out", 300);
  await drag(340, true);
  await settle("Esc mid-drag puts it back", 300);
  if (!(await side.isVisible())) throw new Error("Esc during the drag hid the sidebar");
  await page.reload();
  await side.waitFor();
  await settle("the width survives a reload", 300);
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await side.waitFor({ state: "hidden" });
  if (await edge.count()) throw new Error("the edge stays with the sidebar hidden");
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await settle("hidden and shown again, it keeps its width", 300);
  await edge.dblclick();
  await settle("double-click resets it", 216);
  await page.reload();
  await side.waitFor();
  await settle("the reset is remembered", 216);
  await drag(1000);
  await settle("back at its max", 360);
  await page.setViewportSize({ width: 720, height: 700 });
  await settle("a narrow window clamps it (40% of 720)", 288);
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle("widened again, it comes back to the width he chose", 360);
  // The strip leaves the title bar (the window drags there) and the sidebar's scrollbar to them.
  const hit = (x: number, y: number) => page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest(".side-divider, .titlebar, .sidebar")?.className ?? "", [x, y]);
  if (!(await hit(360, 10)).includes("titlebar")) throw new Error(`the title bar over the sidebar's edge is covered by: ${await hit(360, 10)}`);
  if (!(await hit(358, 300)).includes("sidebar")) throw new Error(`the sidebar's scrollbar is covered by: ${await hit(358, 300)}`);
  // Dragged past its max, the pointer keeps the resize cursor over the content, and no text gets selected.
  const d = (await edge.boundingBox())!;
  await page.mouse.move(d.x + d.width / 2, d.y + 300);
  await page.mouse.down();
  await page.mouse.move(900, d.y + 300, { steps: 5 });
  const under = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [900, d.y + 300]);
  await page.mouse.up();
  if (under !== "col-resize") throw new Error(`past the max the cursor over the content is ${under}`);
  // A wide sidebar and the note panel dragged to its max: the reader keeps what it had with the sidebar at 216.
  await page.setViewportSize({ width: 1100, height: 800 });
  await openSource(page, AGENTS);
  await page.getByRole("tab", { name: "Source note" }).click().catch(() => {});
  const note = page.getByRole("separator", { name: "Resize the side panel" });
  const n = (await note.boundingBox())!;
  await page.mouse.move(n.x + n.width / 2, n.y + 300);
  await page.mouse.down();
  await page.mouse.move(20, n.y + 300, { steps: 6 });
  await page.mouse.up();
  const reader = async () => Math.round((await page.locator(".mynotes").boundingBox())!.x - (await side.boundingBox())!.width);
  await until("the reader column keeps at least 224px at 1100", async () => (await reader()) >= 222);
  await page.waitForTimeout(200);
  if ((await reader()) < 222) throw new Error(`the reader column is ${await reader()}px`);
});

journey("all sources: a filter is a tag in the search; closing its list leaves the keys there, and ⌫ takes it off", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
  await page.getByRole("option", { name: "Kind" }).click();
  await page.locator(".filter-menu [cmdk-item]").first().click();
  await page.keyboard.press("Escape");
  const tag = page.locator(".filter .filter-tag");
  await tag.waitFor();
  const search = page.getByRole("textbox", { name: "Search sources" });
  await until("the search has the keys after the list closes", () => search.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Backspace");
  await until("⌫ in the empty search takes the tag off", async () => (await tag.count()) === 0);
  // × takes a tag off and leaves the keys in the search, so ⌫ and typing still work.
  await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
  await page.getByRole("option", { name: "Kind" }).click();
  await page.locator(".filter-menu [cmdk-item]").first().click();
  await page.keyboard.press("Escape");
  await page.locator(".filter-tag-x").click();
  await until("× takes the tag off", async () => (await tag.count()) === 0);
  await until("the search keeps the keys after ×", () => search.evaluate((el) => el === document.activeElement));
});

// F544, F543, F542 (Impeccable round 10): the filter tag's × drew 2px wider than its
// button and past the tag's edge; a highlighted filter row's count stayed faint on the highlight (3.97:1); and in a
// 720px window with a tag in the search the open tab's name was cut mid-letter ("To re").
journey("all sources: a filter tag's × fits its button, a highlighted filter row's count is readable, and a narrow window never cuts the open tab's name", async (page) => {
  // One source archived, so the Archived tab stands beside To read and Done: the three tabs are what ran out of room.
  const put = ((await ore("ls")) as { id: string }[])[0]!.id;
  await ore("archive", put);
  try {
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
  await page.getByRole("option", { name: "Kind" }).click();
  const row = page.locator(".filter-menu [cmdk-item][data-selected=true]").first();
  await row.locator(".filter-n").waitFor();
  const ratio = await row.locator(".filter-n").evaluate((n) => {
    const rgb = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const a = lum(rgb(getComputedStyle(n).color)), b = lum(rgb(getComputedStyle(n.closest("[cmdk-item]")!).backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  await row.click();
  await page.keyboard.press("Escape");
  const x = page.locator(".filter-tag-x");
  await x.waitFor();
  const over = await x.evaluate((b) => b.querySelector("svg")!.getBoundingClientRect().right - b.getBoundingClientRect().right);
  await page.setViewportSize({ width: 720, height: 800 });
  await page.waitForTimeout(400);
  const cut = await page.locator(".head-tab.on .head-tab-name > *").evaluate((h) => h.scrollWidth - h.clientWidth);
  if (process.env.ORE_E2E_SHOT) await page.screenshot({ path: process.env.ORE_E2E_SHOT });
  await x.click();
  const wrong = [ratio < 4.5 && `the highlighted row's count is ${ratio.toFixed(2)}:1`, over > 0.5 && `the × overhangs its button by ${over}px`, cut > 0 && `the open tab's name is cut by ${cut}px at 720`].filter(Boolean);
  if (wrong.length) throw new Error(wrong.join("; "));
  } finally {
    await ore("archive", put, "--undo");
  }
});

journey("sidebar: a skill dropped on the page outside the sidebar stays where it was (sweep 5, F308)", async (page) => {
  const order = () => page.locator(".sidebar [role=group] .side-item").allInnerTexts();
  await until("the skills are in the sidebar", async () => (await order()).includes("Creativity"));
  const before = await order();
  const from = (await page.locator(".sidebar .side-item", { hasText: "Creativity" }).first().boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2 + 10, { steps: 4 });
  await page.mouse.move(900, 720, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await settled(page);
  const after = await order();
  if (JSON.stringify(after) !== JSON.stringify(before)) throw new Error(`the skills moved: ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
});

journey("all sources: a search that matches nothing offers Clear the search, and the rows stop at 1120px on a wide window (F297, F298)", async (page) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.getByRole("button", { name: /^All sources/ }).click();
  const row = page.locator("main .list .row").first();
  // OnScreen replaces a lightweight row with its full controls after the list reads have
  // finished. Measure both live elements in one layout pass, never a detached row handle.
  await loaded(page, 20_000);
  await row.waitFor();
  const { x, width, barX } = await page.evaluate(() => {
    const row = document.querySelector("main .list .row")!.getBoundingClientRect();
    const bar = document.querySelector("main .list-bar")!.getBoundingClientRect();
    return { x: row.x, width: row.width, barX: bar.x };
  });
  if (!width || width > 1144) throw new Error(`a row is ${width}px wide on a 1920px window`);
  if (Math.abs(barX - (x + 12)) > 1) throw new Error(`the head starts at ${barX}, the rows' text column at ${x + 12}`);
  await page.keyboard.press("Meta+f");
  const search = page.getByRole("textbox", { name: "Search sources" });
  await until("⌘F puts the keys in the search", () => search.evaluate((el) => el === document.activeElement));
  await page.keyboard.type("zzqqzz");
  await page.getByRole("button", { name: "Clear the search" }).click();
  await row.waitFor();
});

journey("sidebar and side panel: an edge dragged past half its narrowest dims what it will hide, and letting go hides it; it comes back at the width it had (D304)", async (page) => {
  const side = page.locator("nav.sidebar");
  /** Presses `edge`, drags it to `x`, checks the dimmed look there, then lets go (or presses Esc first). */
  const drag = async (edge: Locator, x: number, dim: string, esc = false) => {
    const d = (await edge.boundingBox())!;
    await page.mouse.move(d.x + d.width / 2, d.y + 300);
    await page.mouse.down();
    await page.mouse.move(x, d.y + 300, { steps: 6 });
    await until("what will hide shows dimmed", () => page.evaluate((sel) => !!document.querySelector(sel), dim));
    if (esc) await page.keyboard.press("Escape");
    await page.mouse.up();
  };
  const sideEdge = page.getByRole("separator", { name: "Resize the sidebar" });
  const before = Math.round((await side.boundingBox())!.width);
  await drag(sideEdge, 60, ".app.folding", true);
  if (!(await side.isVisible())) throw new Error("Esc mid-fold hid the sidebar");
  if (await page.locator(".app.folding").count()) throw new Error("Esc left the sidebar dimmed");
  await drag(sideEdge, 60, ".app.folding");
  await side.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await until("shown again, the sidebar has its old width", async () => Math.abs((await side.boundingBox())!.width - before) <= 2);
  // The side panel folds from its own edge, toward the right.
  await openSource(page, AGENTS);
  await page.getByRole("tab", { name: "Source note" }).click().catch(() => {});
  const panel = page.locator(".mynotes");
  await panel.waitFor();
  const wide = Math.round((await panel.boundingBox())!.width);
  const right = page.viewportSize()!.width;
  await drag(page.getByRole("separator", { name: "Resize the side panel" }), right - 100, ".mynotes.folding");
  await panel.waitFor({ state: "hidden" });
  await page.keyboard.press("n");
  await until("opened again, the panel has its old width", async () => (await panel.count()) > 0 && Math.abs((await panel.boundingBox())!.width - wide) <= 2);
});

// —— Codex sweep 6, round C: finding things (docs/reviews/2026-11-15-codex-sweep-6/organize-report.md) ——

journey("list search: every source in the tab and its filters that holds the words is found, however many others hold them too (F335)", async (page) => {
  const word = `zircon${Date.now()}`;
  // 36 sources and their highlights hold the word, 72 matches; the one under Habits holds it once, deep in a longer text, so it ranks last.
  const made: string[] = [];
  try {
    for (let i = 0; i < 36; i += 9) {
      const batch = await Promise.all(Array.from({ length: 9 }, (_, j) => ore("snippet", `--text=${word} note ${i + j} on durable practice.`, "--no-enrich") as Promise<{ id: string }>));
      made.push(...batch.map((b) => b.id));
    }
    const habit = (await ore("snippet", `--text=Habits form slowly when a cue predicts a reward, and the routine runs on its own long after. ${"A loop like this takes weeks to build. ".repeat(8)}Then ${word}.`, "--skill=habits", "--no-enrich")) as { id: string; title: string };
    made.push(habit.id);
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
    await page.getByRole("option", { name: "Skill" }).click();
    await page.locator(".filter-menu [cmdk-item]").filter({ hasText: "Habits" }).first().click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Skill: Habits" }).waitFor();
    await page.getByLabel("Search sources").fill(word);
    await until("the Habits source that holds the word is listed", async () => (await page.locator(".row.hit").count()) === 1, 8000);
    if (await page.locator(".empty-state").count()) throw new Error(`the list says ${await page.locator(".empty-state").innerText()}`);
  } finally {
    for (const id of made) await ore("archive", id).catch(() => {});
  }
});

// F344 (review of #440): only the library's best 60 matches got their line, so a row past
// them (here the oldest source, whose match ranks last) showed none.
journey("list search: every row found in its text shows its line, past the first 60 too, as it scrolls into view", async (page) => {
  const word = `quillwort${Date.now()}`;
  const made: string[] = [];
  try {
    const last = (await ore("snippet", `--text=Practice note zero on durable recall, kept for the list. ${"A loop like this takes weeks to build. ".repeat(8)}Then ${word}.`, "--no-enrich")) as { id: string; title: string };
    made.push(last.id);
    for (let i = 0; i < 66; i += 11) {
      const batch = await Promise.all(Array.from({ length: 11 }, (_, j) => ore("snippet", `--text=Practice note ${i + j + 1} on durable recall, kept for the list. Then ${word}.`, "--no-enrich") as Promise<{ id: string }>));
      made.push(...batch.map((b) => b.id));
    }
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.getByLabel("Search sources").fill(word);
    const rows = page.locator(".row").filter({ hasText: "Practice note" });
    await until("all 67 are listed by their text", async () => (await rows.count()) === 67, 8000);
    await until("the first screen's rows show their lines", async () => (await rows.evaluateAll((rs) => rs.slice(0, 8).every((r) => r.querySelector(".snip")))), 5000);
    const row = page.locator(`#row-${last.id}`);
    await row.scrollIntoViewIfNeeded();
    await until("the last row found in its text shows its line", async () => (await row.locator(".snip").count()) === 1 && (await row.locator(".snip").innerText()).includes(word), 5000);
  } finally {
    for (const id of made) await ore("archive", id).catch(() => {});
  }
});

journey("list search: a match in a highlight's note opens that highlight; ↵ on one in the source note opens the note on it, as ⌘K does (F336)", async (page) => {
  // Into the search before the list's next frame (a slow one, on CI) and before its start-up reads land: neither
  // may take the keys from it, or the words he types go nowhere (F2226).
  await page.evaluate(async () => {
    [...document.querySelectorAll<HTMLElement>(".sidebar button, .sidebar [role=button]")].find((b) => /^All sources/.test(b.textContent ?? ""))!.click();
    // React draws the list in a microtask after the click; the list's own focus waits for the next frame.
    let field = null;
    for (let n = 0; n < 20 && !(field = document.querySelector<HTMLInputElement>('input[aria-label="Search sources"]')); n++) await Promise.resolve();
    field!.focus();
  });
  await loaded(page);
  const keys = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? `${document.activeElement?.tagName}.${document.activeElement?.className}`);
  if (keys !== "Search sources") throw new Error(`the list took the keys from the search he went to (${keys})`);
  const search = page.getByLabel("Search sources");
  await search.fill("hold for kids");
  await page.locator(".row.hit").filter({ hasText: TESTING }).click();
  const note = page.getByRole("dialog", { name: "Highlight" }).getByRole("textbox", { name: "Question", exact: true });
  await until("the highlight's popup is open on its question", async () => (await note.isVisible()) && (await note.inputValue()) === "Does this hold for kids?");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^All sources/ }).click();
  await search.fill("just a measurement");
  await page.locator(".row.hit").filter({ hasText: TESTING }).waitFor();
  await search.press("Enter");
  await foundOnScreen(page, "just a measurement", ".mynotes-text");
  await page.keyboard.press("Escape");
});

journey("list search: Back to the list brings its search and filters back (F338)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.getByRole("button", { name: "Filter by kind, skill or author" }).click();
  await page.getByRole("option", { name: "Skill" }).click();
  await page.locator(".filter-menu [cmdk-item]").filter({ hasText: "AI" }).first().click();
  await page.keyboard.press("Escape");
  const search = page.getByRole("textbox", { name: "Search sources" });
  await search.fill("Effective Agents");
  await page.locator(".row").filter({ hasText: AGENTS }).first().click();
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
  await page.locator(".side-item").filter({ hasText: "Learning" }).first().click();
  await page.locator(".skill-page").waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await until("the search is back", async () => (await search.count()) === 1 && (await search.inputValue()) === "Effective Agents");
  await page.getByRole("button", { name: "Skill: AI" }).waitFor();
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  await page.locator(".doc-head").filter({ hasText: AGENTS }).waitFor();
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  await page.locator(".skill-page").waitFor();
  const field = page.getByRole("textbox", { name: "Search sources" });
  await until("the skill page's search is its own, empty", async () => (await field.count()) === 0 || (await field.inputValue()) === "");
});

journey("All sources: the list is one Tab stop, and ⌃↵ opens the row's actions, Skills among them (F381)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  const list = page.locator(".list");
  await list.locator(".row").first().waitFor();
  await list.focus();
  await page.keyboard.press("Tab");
  const inRow = await page.evaluate(() => document.activeElement?.closest(".list .row")?.textContent?.slice(0, 40) ?? null);
  if (inRow !== null) throw new Error(`Tab from the list stopped inside a row: ${inRow}`);
  await list.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Control+Enter");
  const menu = page.getByRole("menu");
  await menu.waitFor();
  await menu.getByRole("menuitem", { name: "Skills" }).waitFor();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
  await until("focus is back on the list, so the arrows go on", () => page.evaluate(() => document.activeElement?.classList.contains("list") ?? false));
});

journey("All sources: a source with no author and no skill has no empty line between its title and its kind (F384)", async (page) => {
  const made = (await ore("add", await textFile("bare-row.md", "# A bare row\n\nNo author, no skill."), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    const row = page.locator(".list .row").filter({ hasText: "A bare row" }).first();
    await row.waitFor();
    const gap = await row.evaluate((r) => r.querySelector(".kind-line")!.getBoundingClientRect().top - r.querySelector(".title")!.getBoundingClientRect().bottom);
    if (gap > 8) throw new Error(`${Math.round(gap)}px of nothing between the title and the kind`);
    // The + that files it is still there on hover, now on the kind's line.
    await row.hover();
    await row.getByRole("button", { name: "Skills for A bare row" }).click();
    await page.getByRole("dialog", { name: "Skills" }).waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await ore("archive", made.id).catch(() => {});
    await page.reload();
  }
});

journey("sidebar: a long skill name ends before the ⋯ that shows on its row, by pointer or keyboard (F438)", async (page) => {
  const row = page.locator(".sidebar .side-item", { hasText: "Distributed Systems and Consensus" });
  const gap = () => row.evaluate((e) => e.querySelector(".side-more")!.getBoundingClientRect().left - e.querySelector(".label")!.getBoundingClientRect().right);
  await row.locator(".side-main").hover();
  await until("the name ends before the ⋯ under the pointer", async () => (await gap()) >= 0);
  await page.mouse.move(700, 300);
  await row.locator(".side-main").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await until("and with the keyboard on the row", async () => (await gap()) >= 0);
});

// CI (F457): a read of the skills that began before an Undo answered after it, and put the
// deleted collection's skills back out of it until the next read.
journey("sidebar: a collection brought back with ⌘Z stays back when an earlier read of the skills answers late (F457)", async (page) => {
  const slow = (ms: number | null) => page.evaluate((ms) => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = ms ? { skills: ms } : undefined), ms);
  const craft = page.locator(".side-head").filter({ hasText: /^Craft$/i });
  await craft.waitFor();
  await settled(page);
  await slow(60_000);
  await craft.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete collection" }).click();
  try {
    // The delete's write answers; the read after it has the library without Craft, and is kept waiting.
    await until("the delete's write is out", () => isHeld(page, "skills"));
    await release(page, "skills");
    await until("the read after it is out", () => isHeld(page, "skills"));
    await slow(null);
    await page.keyboard.press("Meta+z");
    await craft.waitFor();
    await until("the Undo's write and its read have answered", () => page.evaluate(() => (window as unknown as { __ORE_INFLIGHT: string[] }).__ORE_INFLIGHT.filter((c) => c.startsWith("skills")).length === 1));
    await release(page, "skills");
    await settled(page);
    await Bun.sleep(200);
    if (!(await craft.count())) throw new Error("the late read took Craft away again");
  } finally {
    await slow(null);
    await release(page, "skills");
    await settled(page);
    if (!(await craft.count())) await page.reload();
  }
});

journey("All sources: a search that finds nothing in this tab says which other tab holds a source by that name, and a press goes there (real-use rounds 8 to 13)", async (page) => {
  const made = (await ore("add", await textFile("quokka-field-notes.txt", "Quokka field notes\n\nQuokkas are small wallabies of Rottnest Island.\n"), "--no-enrich")) as { id: string };
  await ore("archive", made.id);
  try {
    await page.reload();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.keyboard.press("Meta+f");
    await page.getByLabel("Search sources").fill("quokka");
    const empty = page.locator(".empty-state", { hasText: "Nothing in To read matches “quokka”." });
    await empty.waitFor();
    await empty.getByRole("button", { name: "1 in Archived" }).click();
    await page.locator(".list .row .title", { hasText: /quokka/i }).waitFor();
    if ((await page.getByLabel("Search sources").inputValue()) !== "quokka") throw new Error("going to the other tab dropped the search");
    // A word no source is named by offers no tab.
    await page.getByLabel("Search sources").fill("zzqxv");
    await page.locator(".empty-state", { hasText: "matches “zzqxv”." }).waitFor();
    if (await page.locator(".empty-state button", { hasText: " in " }).count()) throw new Error("a tab was offered for a word nothing matches");
  } finally {
    await page.getByLabel("Search sources").fill("").catch(() => {});
    await page.reload(); // it stays archived, out of the other journeys' lists
  }
});

journey("All sources: Edit exercises… on a source lists its exercises, one is reworded or retired there, and each step is taken back (F1163)", async (page) => {
  type C = { id: string; state: string; question: string };
  const before = ((await ore("cards", "--item", ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!.id)) as C[]).filter((c) => c.state !== "retired");
  const one = before.find((c) => /hypercorrection/.test(c.question))!;
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list .row", { hasText: TESTING }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit exercises…" }).click();
  const box = page.getByRole("dialog", { name: "Exercises" });
  const rows = box.locator(".exercise-row");
  await until("its exercises are listed", async () => (await rows.count()) === before.length);
  // Reworded in place, with Review's own editor.
  await rows.filter({ hasText: one.question }).click();
  await box.getByLabel("Question").fill("What is hypercorrection?");
  await box.getByRole("button", { name: "Save" }).click();
  await rows.filter({ hasText: "What is hypercorrection?" }).waitFor();
  if (((await ore("card", "show", one.id)) as C).question !== "What is hypercorrection?") throw new Error("the new wording was not saved");
  await page.keyboard.press("Meta+z");
  await rows.filter({ hasText: one.question }).waitFor();
  await until("⌘Z put the old wording back", async () => ((await ore("card", "show", one.id)) as C).question === one.question);
  // Retired from its row's menu, and brought back.
  await rows.filter({ hasText: one.question }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Retire exercise" }).click();
  await until("the retired one leaves the list", async () => (await rows.count()) === before.length - 1);
  await until("it is retired", async () => ((await ore("card", "show", one.id)) as C).state === "retired");
  await page.keyboard.press("Meta+z");
  await until("⌘Z brings it back", async () => (await rows.count()) === before.length);
  await until("in the state it had", async () => ((await ore("card", "show", one.id)) as C).state === one.state);
  await page.keyboard.press("Escape");
  await box.waitFor({ state: "detached" });
});

journey("Edit exercises…: a rewording whose save failed is there after Ore reopens, a press beside the sheet keeps it, and Cancel throws it away (F1076 in the sheet, real-use round 16)", async (page) => {
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  const openSheet = async () => {
    await page.locator(".list .row", { hasText: TESTING }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Edit exercises…" }).click();
  };
  await openSheet();
  const box = page.getByRole("dialog", { name: "Exercises" });
  const rows = box.locator(".exercise-row");
  await rows.first().waitFor();
  // It says what it is and closes with a button (the phone has no Esc).
  await box.getByRole("heading", { name: "Exercises" }).waitFor();
  const was = (await rows.first().locator(".exercise-q").textContent())!;
  await rows.first().click();
  await box.getByLabel("Question").fill("A rewording the disk refused");
  await failNext(page, "card set", "Disk temporarily unavailable");
  await box.getByRole("button", { name: "Save" }).click();
  await page.locator(".toast", { hasText: "Disk temporarily unavailable" }).waitFor();
  await failNext(page, "card set", null);
  // A press beside the sheet does not close it over his words.
  await page.mouse.click(4, 4);
  await page.waitForTimeout(200);
  if (!(await box.getByLabel("Question").count())) throw new Error("a press beside the sheet closed it over an unsaved rewording");
  await page.reload();
  await page.getByRole("button", { name: /^All sources/ }).click();
  await openSheet();
  await rows.filter({ hasText: was }).first().click();
  await until("the rewording is back in the field", async () => (await box.getByLabel("Question").inputValue()) === "A rewording the disk refused");
  // Cancel throws it away.
  await box.getByRole("button", { name: /Cancel/ }).click();
  await rows.filter({ hasText: was }).first().click();
  await until("the saved wording is back", async () => (await box.getByLabel("Question").inputValue()) === was);
  await page.keyboard.press("Escape");
  await box.getByRole("button", { name: "Close" }).click();
  await box.waitFor({ state: "detached" });
});

journey("Edit exercises…: a slow read says it is opening, a failed one offers Try again in place, and a skill's rows name their source (real-use round 16)", async (page) => {
  await page.reload();
  await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().waitFor();
  const openSheet = async () => {
    await page.locator(".sidebar .side-item", { hasText: "Learning" }).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Edit exercises…" }).click();
  };
  const box = page.getByRole("dialog", { name: "Exercises" });
  await page.evaluate(() => void ((window as unknown as { __ORE_SLOW?: Record<string, number> }).__ORE_SLOW = { cards: 1500 }));
  await openSheet();
  await box.getByRole("status").filter({ hasText: "Opening…" }).waitFor();
  await page.evaluate(() => void ((window as unknown as { __ORE_SLOW?: Record<string, number> }).__ORE_SLOW = {}));
  await box.locator(".exercise-row").first().waitFor();
  await box.locator(".exercise-row .exercise-from", { hasText: TESTING }).first().waitFor();
  await box.getByRole("button", { name: "Close" }).click();
  await box.waitFor({ state: "detached" });
  await failNext(page, "cards", "Disk temporarily unavailable");
  await openSheet();
  await box.getByRole("alert").filter({ hasText: "Disk temporarily unavailable" }).waitFor();
  await failNext(page, "cards", null);
  await box.getByRole("button", { name: "Try again" }).click();
  await box.locator(".exercise-row").first().waitFor();
  await box.getByRole("button", { name: "Close" }).click();
});

journey("All sources: a source with no picture shows its kind's icon bare, in the picture's place (D447)", async (page) => {
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".list .row .thumb.none").first().waitFor();
  const look = await page.evaluate(() => {
    const none = document.querySelector<HTMLElement>(".list .row:not(.lesson) .thumb.none")!, picture = document.querySelector<HTMLElement>(".list .row:not(.lesson) img.thumb");
    return { fill: getComputedStyle(none).backgroundColor, edge: getComputedStyle(none).outlineStyle, width: none.getBoundingClientRect().width, picture: picture?.getBoundingClientRect().width ?? null };
  });
  if (look.fill !== "rgba(0, 0, 0, 0)" || look.edge !== "none") throw new Error(`a source with no picture still sits in a box: ${JSON.stringify(look)}`);
  // Beside a picture it keeps the picture's width, so titles line up (D77.3); in a list with no picture at all it
  // takes only its own, so the title sits beside it.
  if (Math.abs(look.width - (look.picture ?? 28)) > 1) throw new Error(`titles no longer line up: ${JSON.stringify(look)}`);
});

journey("All sources: scrolled down, he stays where he is when the library is read again (F2402)", async (page) => {
  const made: string[] = [];
  try {
    for (let n = 1; n <= 12; n++) made.push(((await ore("add", await textFile(`stay-${n}.md`, `# Stay put ${n}\n\nOne of many.`), "--no-enrich")) as { id: string }).id);
    await page.reload();
    await page.setViewportSize({ width: 1280, height: 460 });
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.locator(".row").first().waitFor();
    await loaded(page);
    const top = () => page.locator(".list").evaluate((el) => Math.round(el.scrollTop));
    await page.locator(".list").hover();
    await page.mouse.wheel(0, 400);
    await atRest(page.locator(".list"));
    await until("the list is scrolled", async () => (await top()) === 400);
    // A source renamed elsewhere (the terminal, the iPhone) while he looks.
    await ore("edit", made[3]!, "--title=Renamed elsewhere");
    await awayAndBack(page);
    await page.locator(".row", { hasText: "Renamed elsewhere" }).waitFor({ state: "attached" });
    await settled(page);
    if ((await top()) !== 400) throw new Error(`reading the library again took him from 400 px down to ${await top()}`);
    // The row he chose stays in view when he sends it elsewhere himself: pinned it goes to the top, unpinned back down.
    await page.mouse.move(5, 5); // off the list: a move over it lets go of the chosen row
    for (let n = 0; n < 14; n++) await page.keyboard.press("ArrowDown");
    const chosen = () => page.locator(".row.on").evaluate((r) => {
      const at = r.getBoundingClientRect(), list = r.closest(".list")!.getBoundingClientRect();
      return `${r.classList.contains("pinned") ? "pinned" : "not pinned"}, ${at.top >= list.top - 1 && at.bottom <= list.bottom + 1 ? "in view" : "out of view"}`;
    });
    await until("a row far down is chosen", async () => (await top()) > 200 && (await chosen()) === "not pinned, in view");
    await page.keyboard.press("Alt+Meta+KeyP");
    await until("the row he pinned is in view", async () => (await chosen()) === "pinned, in view");
    await page.keyboard.press("Alt+Meta+KeyP");
    await until("the row he unpinned is in view", async () => (await chosen()) === "not pinned, in view");
  } finally {
    for (const id of made) await ore("archive", id).catch(() => {});
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

journey("sidebar: No skill pressed as Ore opens, before the sources are read, lists them on the tab that holds them (F2398)", async (page) => {
  const noSkill = page.locator(".sidebar .side-item", { hasText: "No skill" });
  const made = (await ore("add", await textFile("unfiled.md", "# An unfiled source\n\nNo skill yet."), "--no-enrich")) as { id: string };
  try {
    await page.reload();
    await noSkill.waitFor();
    await loaded(page);
    // A busy index can skip the optional save on launch. Seed the old list before changing it.
    await ore("ls", "--all");
    const saved = await ore("ls", "--cached", "--all") as { items: { id: string; status: string }[] } | null;
    if (!saved?.items.some((i) => i.id === made.id && i.status !== "done")) throw new Error("the saved list needs the unfinished source");
    // Finished since that list was saved (on the iPhone, or by an agent): the next launch shows the saved one first.
    await ore("status", made.id, "done");
    await page.addInitScript('window.__ORE_HOLD = { "ls --cached": Array(8).fill("manual"), "ls --all": Array(8).fill("manual") }');
    await page.reload();
    await noSkill.click();
    if (!(await isHeld(page, "ls --cached"))) throw new Error("the sources were already read: this step needs them on their way");
    await unhold(page, "ls --cached");
    await page.locator(".row", { hasText: "An unfiled source" }).waitFor();
    await unhold(page, "ls --all");
    await page.getByRole("tab", { name: "Done", selected: true }).waitFor();
    await page.locator(".row", { hasText: "An unfiled source" }).waitFor();
    // The tab moved by itself, so it is no step of his: one Back leaves the list.
    await page.keyboard.press("Meta+[");
    await page.locator(".home").waitFor();
    // A tab he picks himself while the sources are still being read stays his.
    await page.reload();
    await noSkill.click();
    await unhold(page, "ls --cached");
    await page.locator(".row", { hasText: "An unfiled source" }).waitFor();
    await page.getByRole("tab", { name: "To read" }).click();
    await unhold(page, "ls --all");
    await loaded(page);
    await page.getByRole("tab", { name: "To read", selected: true }).waitFor();
  } finally {
    await ore("archive", made.id).catch(() => {});
  }
});
