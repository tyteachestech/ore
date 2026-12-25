// The ambience radio and the mole in their corners, over Review and the other screens (D254).
import { type Page } from "playwright";
import { journey, openSource, ore, startReview, TESTING, until } from "../harness";

journey("D254: palette plays and stops ambience; closing the panel keeps the sound, reopening keeps the channel", async (page) => {
  const command = async (name: string) => {
    await page.keyboard.press("Meta+KeyK");
    await page.keyboard.type(name);
    await page.getByRole("option", { name, exact: true }).click();
  };
  await command("Play Rain");
  const orb = page.getByRole("button", { name: "Ambience: Rain playing", exact: true });
  await orb.waitFor();
  await orb.click();
  const pop = page.locator(".popover.radio");
  await pop.waitFor();
  if ((await pop.getByRole("button", { name: "Rain", exact: true }).getAttribute("aria-pressed")) !== "true") throw new Error("the palette's playing channel is not selected");
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  await orb.waitFor();
  await orb.click();
  await pop.waitFor();
  if (!(await pop.getByRole("button", { name: "Rain", exact: true }).evaluate(el => el === document.activeElement))) throw new Error("reopening lost the selected channel's focus");
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  await command("Stop ambience");
  await page.getByRole("button", { name: "Ambience", exact: true }).waitFor();
});

journey("ambience radio: the mole's twin at the bottom left; its pads play a channel and stop it, Esc closes, ⌥⌘A opens, a missing file says so (D254)", async (page) => {
  const orb = page.getByRole("button", { name: /^Ambience/ });
  const vp = page.viewportSize()!;
  const b = (await orb.boundingBox())!;
  if (Math.abs(b.x - 16) > 1 || Math.abs(vp.height - (b.y + b.height) - 16) > 1) throw new Error(`the radio is not 16px in from the bottom left corner (${b.x}, ${b.y})`);
  // The whole scrolling area stops above the button, even when the last item is still far below.
  const room = vp.height - await page.locator(".sidebar").evaluate((el) => el.getBoundingClientRect().bottom);
  if (room < vp.height - b.y) throw new Error(`the sidebar keeps ${room}px at its foot, less than the radio's ${vp.height - b.y}px`);
  await orb.click();
  const pop = page.locator(".popover.radio");
  await pop.waitFor();
  const pads = pop.locator(".radio-pad");
  if ((await pads.count()) !== 5) throw new Error(`the radio has ${await pads.count()} pads, not 5`);
  if (!(await pads.first().evaluate((el) => el === document.activeElement))) throw new Error("opening the radio did not put focus on its first pad");
  const rain = pop.getByRole("button", { name: "Rain", exact: true });
  await rain.click();
  await until("Rain plays", async () => (await rain.getAttribute("aria-pressed")) === "true" && (await page.getByRole("button", { name: "Ambience: Rain playing" }).count()) === 1);
  await rain.click();
  await until("Rain stops", async () => (await rain.getAttribute("aria-pressed")) === "false");
  // A number key picks a channel while the radio is open.
  await page.keyboard.press("5");
  await until("5 plays Focus", async () => (await pop.getByRole("button", { name: "Focus", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  if (!(await orb.evaluate((el) => el === document.activeElement))) throw new Error("Esc did not give focus back to the radio");
  await page.keyboard.press("Meta+Alt+KeyA");
  await pop.waitFor();
  // A channel whose file is not on this Mac stays off and says so.
  await page.route("**/sounds/lamp.mp3", (r) => r.fulfill({ status: 404, body: "" }));
  const lamp = pop.getByRole("button", { name: "Lamp", exact: true });
  await lamp.click();
  await until("Lamp says it has no file", async () => (await lamp.getAttribute("class"))!.includes("missing") && (await pop.getByRole("img", { name: "Lamp has no sound file" }).count()) === 1);
  if ((await lamp.getAttribute("aria-pressed")) !== "false") throw new Error("a channel with no file shows as playing");
  await page.unroute("**/sounds/lamp.mp3");
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  // ⌘K's "Ambience…" opens it and it stays open (the palette handing focus back must not close it).
  await page.keyboard.press("Meta+KeyK");
  await page.keyboard.type("Ambience");
  await page.keyboard.press("Enter");
  await pop.waitFor();
  await page.waitForTimeout(300);
  if (!(await pop.isVisible())) throw new Error("⌘K's Ambience opened the radio and it closed again");
  await page.keyboard.press("5");
  await page.keyboard.press("Escape");
});

journey("ambience radio over Review: Esc closes the radio only, and its number keys pick channels, never rate (F93)", async (page) => {
  await startReview(page, null);
  const q = page.locator(".review-q");
  const first = await q.innerText();
  await page.keyboard.press("Meta+Alt+KeyA");
  const pop = page.locator(".popover.radio");
  await pop.waitFor();
  await page.keyboard.press("2");
  await until("2 plays Rain", async () => (await pop.getByRole("button", { name: "Rain", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.keyboard.press("2");
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if (!(await page.locator(".review").isVisible())) throw new Error("Esc in the radio ended the review");
  if ((await q.innerText()) !== first) throw new Error("a number key in the radio rated the exercise");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

journey("ambience radio over Review: its button stays at the bottom left and one click opens it (F95)", async (page) => {
  await startReview(page, null);
  const orb = page.getByRole("button", { name: /^Ambience/ });
  const b = (await orb.boundingBox())!;
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest(".radio-orb") != null, [b.x + b.width / 2, b.y + b.height / 2]);
  if (!top) throw new Error("Review covers the radio's button");
  await orb.click();
  const pop = page.locator(".popover.radio");
  await pop.waitFor();
  await page.keyboard.press("Escape");
  await pop.waitFor({ state: "detached" });
  if (!(await page.locator(".review").isVisible())) throw new Error("opening the radio from its button ended the review");
  await page.keyboard.press("Escape");
  await page.locator(".review").waitFor({ state: "detached" });
});

/** What the mole and ambience radio cover at the end of every scroll, or partway down just the sidebar:
 * text, a control or a picture
 * a person would need, drawn where the pointer would land on the round button instead (Notion's ? and Intercom's bubble
 * keep their corner clear the same way). */
async function underTheCorners(page: Page, sidebarAt?: number): Promise<string[]> {
  return page.evaluate((at) => {
    for (const el of document.querySelectorAll<HTMLElement>(at === undefined ? "*" : ".sidebar")) {
      const o = getComputedStyle(el).overflowY;
      if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) el.scrollTop = at === undefined ? el.scrollHeight : (el.scrollHeight - el.clientHeight) * at;
    }
    const corners = [...document.querySelectorAll<HTMLElement>(".tutor-bubble, .radio-orb")].filter((c) => c.getClientRects().length);
    const hit: string[] = [];
    for (const c of corners) {
      const r = c.getBoundingClientRect();
      for (let x = r.left + 4; x < r.right - 4; x += 6)
        for (let y = r.top + 4; y < r.bottom - 4; y += 6) {
          if (Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) > r.width / 2) continue;
          for (const el of document.elementsFromPoint(x, y)) {
            if (el === document.documentElement || el === document.body || c.contains(el) || el.closest(".radio-tag")) continue;
            if (at !== undefined && !el.closest(".sidebar")) continue;
            const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
            const thing = own || el.matches("button, a, input, textarea, img, svg, [role=button], [role=checkbox]");
            if (!thing || getComputedStyle(el).visibility === "hidden") continue;
            const name = `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
            if (!hit.includes(name)) hit.push(name);
          }
        }
    }
    return hit;
  }, sidebarAt);
}

journey("the mole and the ambience radio never cover the last of a screen: every scroller ends clear of the bottom corners (round 6 pick 11)", async (page) => {
  // At the usual size and at the smallest window the app allows (720 × 480).
  const check = async (where: string) => {
    const size = page.viewportSize()!;
    for (const [width, height] of [[size.width, size.height], [720, 480]] as const) {
      await page.setViewportSize({ width, height });
      // The app answers a new size when it has drawn again (a narrow window folds the sidebar and moves the radio into
      // the top bar, F450), which on a busy runner came after 300 ms and after two frames: read until the screen at this
      // size is clear, so what fails is a screen that stays covered, never one still moving.
      let hit: string[] = [];
      // At the end the padding always cleared the radio. Earlier rows still ran under it
      // as he scrolled the sidebar (F-new-sidebar-ambience-overlap).
      if (where === "Home" && width === 720) {
        await until("the skills have filled the sidebar", () => page.locator(".sidebar").evaluate((el) => el.scrollHeight > el.clientHeight));
        for (const at of [0, 0.5]) {
          await until(`sidebar at ${at * 100}% clears Ambience`, async () => !(hit = await underTheCorners(page, at)).length)
            .catch(() => { throw new Error(`Ambience covers the sidebar at ${at * 100}%: ${hit.join("; ")}`); });
        }
      }
      await until(`${where} at ${width} × ${height} ends clear of the corners`, async () => !(hit = await underTheCorners(page)).length).catch(() => {});
      if (hit.length) throw new Error(`${where} at ${width} × ${height}: under the corners at the end: ${hit.join("; ")}`);
    }
    await page.setViewportSize(size);
  };
  await page.getByRole("button", { name: /^Home/ }).click();
  await page.locator(".home").waitFor();
  await check("Home");
  await page.getByRole("button", { name: /^All sources/ }).click();
  await page.locator(".row").first().waitFor();
  await check("All sources");
  await page.locator(".sidebar .side-item").filter({ hasText: "Learning" }).first().click();
  await page.locator(".skill-col").first().waitFor();
  await check("a skill page");
  await openSource(page, TESTING);
  await check("a source");
  // Twenty posts, enough to scroll the Feed's list, with a post open beside it.
  const server = Bun.serve({ port: 0, fetch: (r: Request): Response => new URL(r.url).pathname === "/feed.xml"
    ? new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Corners</title><link>http://localhost/</link>${Array.from({ length: 20 }, (_, i) => `<item><title>Post number ${i + 1} on learning</title><link>http://localhost:${server.port}/p${i}.html</link><pubDate>${new Date(Date.now() - i * 864e5).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } })
    : new Response(`<html><head><title>Post</title></head><body><article><h1>Post on learning</h1>${"<p>Retrieval practice is the act of pulling information out of memory rather than putting it back in.</p>".repeat(12)}</article></body></html>`, { headers: { "content-type": "text/html" } }) });
  try {
    await ore("feed", "follow", `http://localhost:${server.port}/feed.xml`, "--skill=teaching");
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").first().waitFor();
    await check("the Feed");
    await page.locator(".row.post").nth(1).click();
    await page.locator(".reader .doc").waitFor();
    await check("a post beside the Feed");
  } finally {
    server.stop(true);
  }
  await startReview(page, null, true);
  await check("Review");
  await page.keyboard.press("Space");
  await check("Review, its answer shown");
  await page.keyboard.press("Escape");
});

// F450: with the sidebar folded in a narrow window the reading column starts at the window's edge, and the
// ambience radio's corner sat over the first letters of its lines.
journey("ambience: in a narrow window with the sidebar folded the radio sits in the top bar, clear of the source's text, and still opens (F450)", async (page) => {
  const size = page.viewportSize()!;
  await openSource(page, TESTING);
  await page.setViewportSize({ width: 760, height: 600 });
  // A window this narrow folds the sidebar by itself when the source has its side panel open (App.tsx autoHide),
  // a moment after the resize: he folds it only when it will not.
  const folded = (await page.locator(".app.collapsed").count()) > 0 || (await page.getByRole("tab", { name: "Source note" }).count()) > 0;
  if (!folded) await page.getByRole("button", { name: "Hide sidebar" }).click();
  try {
    await page.locator(".app.collapsed").waitFor();
    const orb = page.getByRole("button", { name: /^Ambience/ });
    const over = () => page.evaluate(() => {
      const o = document.querySelector(".radio-orb")!.getBoundingClientRect(), d = document.querySelector(".reader-scroll")!.getBoundingClientRect();
      const text = document.querySelector(".reader-scroll .doc")!.getBoundingClientRect();
      return o.bottom > d.top && o.right > text.left && o.left < text.right;
    });
    await until("the radio is clear of the reading column", async () => !(await over()));
    await orb.click();
    const screen = page.locator(".popover.radio");
    await screen.waitFor();
    const box = (await screen.boundingBox())!;
    if (box.x < 0 || box.y < 0 || box.x + box.width > 760 || box.y + box.height > 600) throw new Error(`the radio's screen opens off the window: ${JSON.stringify(box)}`);
    await page.keyboard.press("Escape");
    await screen.waitFor({ state: "detached" });
  } finally {
    if (!folded) await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.setViewportSize(size);
  }
});
