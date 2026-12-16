import { type Locator, type Page } from "playwright";
import { journey, press, settled, slid, swipe, tap, until, phoneTab } from "../harness";

// The Feed on the iPhone (D387). The phone reads feeds and posts itself (the shell's fetch on the
// device; here the page's, answered by the journey), so each journey serves a small blog of its own.

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const para = "Spacing a second look at an idea a few days out costs little and keeps it far longer than a second look the same night. ";

/** A blog at example.com/notes: its feed of `titles` (newest first, a day apart from yesterday) and each post's page.
 *  Returns how many times the feed was read. */
async function blog(page: Page, titles: string[]) {
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const item = (t: string, n: number) => `<item><title>${t}</title><link>https://example.com/notes/${slug(t)}</link><pubDate>${new Date(Date.now() - (n + 1) * 864e5).toUTCString()}</pubDate></item>`;
  const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>Field Notes</title><link>https://example.com/notes/</link>${titles.map(item).join("")}</channel></rss>`;
  const reads = { n: 0 };
  await page.route("https://example.com/notes/feed.xml", (r) => (reads.n++, r.fulfill({ status: 200, contentType: "application/rss+xml", headers: cors, body: feed })));
  for (const t of titles)
    await page.route(`https://example.com/notes/${slug(t)}`, (r) =>
      r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: cors, body: `<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${`<p>${para.repeat(4)}</p>`.repeat(4)}</article></body></html>` }),
    );
  return reads;
}

async function openFeed(page: Page) {
  await phoneTab(page, "Feed");
  await page.getByRole("heading", { name: "Feed", level: 1 }).waitFor();
}

/** Follows the journey's blog from the Feed's own sheet. */
async function follow(page: Page) {
  await openFeed(page);
  await tap(page, page.locator(".phone-feed-empty").getByRole("button", { name: "Follow" }));
  await page.locator(".add-link .field").fill("https://example.com/notes/feed.xml");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Follow", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
}

const posts = (page: Page) => page.locator(".phone-feed .phone-post");
const post = (page: Page, title: string) => posts(page).filter({ hasText: title });
const titles = (page: Page) => posts(page).locator(".phone-lined > span").allTextContents();

/** A finger dragged across a row: past 40% of it, so letting go acts. */
async function swipeRow(page: Page, row: Locator, to: "left" | "right") {
  const b = (await row.boundingBox())!;
  const y = b.y + b.height / 2;
  await swipe(page, to === "right" ? [b.x + 60, y] : [b.x + b.width - 40, y], to === "right" ? [b.x + 280, y] : [b.x + 60, y], 250);
}

const view = async (page: Page, pick: string) => {
  await tap(page, page.locator(".phone-feed .phone-head-tool"));
  await tap(page, page.locator(".action-sheet .pick-row").filter({ hasText: new RegExp(`^${pick}$`) }));
  await page.locator(".action-sheet").waitFor({ state: "detached" });
};

journey("phone Feed: Follow from the Feed's sheet lists the blog's posts, each a picture, its title, and its feed and day; a link that is no link is refused in the sheet (D387)", async (page) => {
  await blog(page, ["Spacing in practice", "Why rereading feels like learning", "A week of recall"]);
  await openFeed(page);
  await page.locator(".phone-feed-empty").getByText("only one you highlight or write a note on is saved").waitFor();
  await tap(page, page.locator(".phone-feed-empty").getByRole("button", { name: "Follow" }));
  // Words that are no link are never saved as a source from here (the Mac's Follow box, F385).
  await page.locator(".add-link .field").fill("spacing and recall");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Follow", exact: true }));
  await page.locator(".add-link .phone-error").filter({ hasText: "Paste the link" }).waitFor();
  if (await page.locator(".add-link-file").count()) throw new Error("the Follow sheet offers a file or a photo: it only follows a link");
  await page.locator(".add-link .field").fill("https://example.com/notes/feed.xml");
  await tap(page, page.locator(".add-link").getByRole("button", { name: "Follow", exact: true }));
  await page.locator(".add-link").waitFor({ state: "detached" });
  await page.getByText("Following Field Notes").waitFor();
  await until("the three posts are listed, newest first", async () => (await titles(page)).join("|") === "Spacing in practice|Why rereading feels like learning|A week of recall");
  const row = post(page, "Spacing in practice");
  if ((await row.locator("small").textContent()) !== "Field Notes · Yesterday") throw new Error(`the row's line is “${await row.locator("small").textContent()}”, not its feed and day`);
  if (!(await row.locator(".phone-thumb").count())) throw new Error("the row has no picture");
  const b = (await row.locator("button").boundingBox())!;
  if (b.height < 44) throw new Error(`a post's row is ${b.height} pt tall: under a 44 pt tap`);
  // Nothing is in the library yet: following adds no source.
  await phoneTab(page, "Sources");
  await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
  if (await page.locator(".phone-sources").getByText("Spacing in practice").count()) throw new Error("a followed feed's post is listed in Sources");
}, "phone");

journey("phone Feed: a tap opens the post to read, not saved; Back drops it and its row stays, read; a highlight would keep it (the Mac's preview)", async (page) => {
  await blog(page, ["Spacing in practice", "Why rereading feels like learning"]);
  await follow(page);
  await post(page, "Spacing in practice").waitFor();
  await tap(page, post(page, "Spacing in practice").locator("button"));
  await page.locator(".phone-reader .doc").getByText("Spacing a second look").first().waitFor();
  await slid(page);
  await page.locator(".phone-reader .unsaved").waitFor();
  await tap(page, page.locator(".phone-source > .phone-bar .phone-back"));
  await page.locator(".phone-reader").waitFor({ state: "detached" });
  // Read now, and still in its place while he is on the Feed (Mail keeps the list still).
  await until("the post he read stays in the list, dimmed", async () => (await post(page, "Spacing in practice").getAttribute("class"))?.includes("read") ?? false);
  // Left with no highlight or note: nothing was kept.
  const kept = await page.evaluate(async () => {
    const core = (await import("/src/phone/core.ts" as string)) as { run: <T>(args: string[], input: string | null) => Promise<T> };
    const feed = await core.run<{ posts: { title: string; preview?: string; read: boolean }[] }>(["feed", "--json"], null);
    const all = await core.run<{ title: string }[]>(["ls", "--json"], null);
    return { preview: feed.posts.some((p) => p.preview), read: feed.posts.find((p) => p.title === "Spacing in practice")?.read, listed: all.some((i) => i.title === "Spacing in practice") };
  });
  if (kept.preview || kept.listed || !kept.read) throw new Error(`after Back the post is ${JSON.stringify(kept)}: want read, with no preview left and no source`);
}, "phone");

journey("phone Feed: a late post stays closed after Search, choosing Sources or returning to Feed", async (page) => {
  const names = ["Search and cancel", "Choose Sources", "Leave and return"];
  await blog(page, names);
  await follow(page);
  const search = page.getByRole("button", { name: "Search", exact: true });
  for (const name of names) {
    await openFeed(page);
    await page.evaluate(() => ((window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW = { feed: 1500 }));
    await tap(page, post(page, name).locator("button"));
    if (name === "Leave and return") {
      await phoneTab(page, "Today");
      await openFeed(page);
    } else {
      await tap(page, search);
      await page.locator(".palette-field").waitFor();
    }
    await settled(page);
    await page.evaluate(() => delete (window as unknown as { __ORE_SLOW?: object }).__ORE_SLOW);
    if (name === "Search and cancel") await tap(page, page.locator(".palette-close"));
    if (name === "Choose Sources") {
      await page.locator(".palette-field input").fill("Sources");
      await tap(page, page.locator("[cmdk-item]").filter({ hasText: /^Sources$/ }));
    }
    await page.locator(".palette-field").waitFor({ state: "detached" });
    if (await page.locator(".phone-reader").count()) throw new Error(`${name}: the slow post opened over another destination`);
    await page.getByRole("heading", { level: 1, name: name === "Choose Sources" ? "Sources" : "Feed", exact: true }).waitFor();
  }
  const late = await page.evaluate(async () => {
    const core = (await import("/src/phone/core.ts" as string)) as { run: <T>(args: string[], input: string | null) => Promise<T> };
    return (await core.run<{ posts: { preview?: string; read: boolean }[] }>(["feed", "--json"], null)).posts;
  });
  if (late.length !== names.length || late.some((p) => p.preview || !p.read)) throw new Error("a late post was not read or its preview was left in the library");
}, "phone");

journey("phone Feed: swipe right marks a post read, swipe left keeps it for Later; the view sheet shows Later and All; a long press has the Mac's row menu, each step with Undo", async (page) => {
  await blog(page, ["Spacing in practice", "Why rereading feels like learning", "A week of recall"]);
  await follow(page);
  await post(page, "A week of recall").waitFor();
  // Mail's leading swipe: read. In Unread it leaves the list.
  await swipeRow(page, post(page, "Spacing in practice").locator("button"), "right");
  await page.getByText("Marked read").first().waitFor();
  await until("the read post left Unread", async () => (await titles(page)).join("|") === "Why rereading feels like learning|A week of recall");
  // The trailing swipe: Later. It leaves Recent for the Later view.
  await swipeRow(page, post(page, "A week of recall").locator("button"), "left");
  await page.getByText("Kept it for later").first().waitFor();
  await until("the post kept for later left Recent", async () => (await titles(page)).join("|") === "Why rereading feels like learning");
  await view(page, "Later");
  await until("Later lists it", async () => (await titles(page)).join("|") === "A week of recall");
  if ((await page.locator(".phone-feed .phone-head-tool").textContent()) !== "Later") throw new Error("the view's button doesn't name the view it shows");
  // Its long press is the Mac's row menu.
  await press(page, post(page, "A week of recall").locator("button"));
  for (const name of ["Open", "Mark read", "Remove from Later", "Open original", "Copy as Markdown", "Mute words in Field Notes…", "Unfollow Field Notes"]) await page.getByRole("menuitem", { name, exact: true }).waitFor();
  await tap(page, page.getByRole("menuitem", { name: "Remove from Later" }));
  await page.locator(".phone-feed .phone-empty").filter({ hasText: "Nothing kept for later" }).waitFor();
  // All shows the read one again, dimmed; a swipe right on it marks it unread.
  await view(page, "Recent");
  await view(page, "All");
  await until("All lists the three", async () => (await titles(page)).length === 3);
  if (!(await post(page, "Spacing in practice").getAttribute("class"))!.includes("read")) throw new Error("the read post isn't dimmed in All");
  await swipeRow(page, post(page, "Spacing in practice").locator("button"), "right");
  await until("a swipe right on a read post marks it unread", async () => !(await post(page, "Spacing in practice").getAttribute("class"))!.includes("read"));
  // By feed: under its feed's name, without the name on each row.
  await view(page, "By feed");
  await page.locator(".phone-feed section h2").filter({ hasText: "Field Notes" }).waitFor();
  // Its date only: a post from yesterday reads "2 days ago" once the run crosses midnight (F1260).
  if ((await post(page, "Spacing in practice").locator("small").textContent())!.includes("Field Notes")) throw new Error("a By feed row repeats its feed's name");
}, "phone");

journey("phone Feed: unfollowing the last feed keeps what he kept for Later in reach: the view button stays and Later lists it (D385, F982)", async (page) => {
  await blog(page, ["Spacing in practice", "A week of recall"]);
  await follow(page);
  await swipeRow(page, post(page, "A week of recall").locator("button"), "left");
  await page.getByText("Kept it for later").first().waitFor();
  await press(page, post(page, "Spacing in practice").locator("button"));
  // Unfollow asks first, in the same menu (D398): one tap unfollows nothing.
  await tap(page, page.getByRole("menuitem", { name: "Unfollow Field Notes" }));
  const sure = page.getByRole("menuitem", { name: "Unfollow", exact: true });
  await sure.waitFor();
  if (await page.locator(".phone-feed-empty").count()) throw new Error("Unfollow unfollowed before he said he was sure");
  if (!(await sure.evaluate((e) => e.classList.contains("danger")))) throw new Error("the row that unfollows is not the red one");
  await tap(page, sure);
  await page.locator(".phone-feed-empty").waitFor();
  await view(page, "Later");
  await until("Later still lists the post kept for later", async () => (await titles(page)).join("|") === "A week of recall");
  // Taken off Later too, nothing is left: the way to follow a feed comes back, never an empty Later with no way out.
  await swipeRow(page, post(page, "A week of recall").locator("button"), "left");
  await page.getByText("Took it off Later").first().waitFor();
  await page.locator(".phone-feed-empty").waitFor();
}, "phone");

journey("phone Feed: Mute words in a feed, from a post's long press, hides its posts with the word; Remove brings them back; pulling the list down checks for new posts", async (page) => {
  const reads = await blog(page, ["Spacing in practice", "Sponsor: a new notes app", "A week of recall"]);
  await follow(page);
  await post(page, "Sponsor: a new notes app").waitFor();
  await press(page, post(page, "A week of recall").locator("button"));
  await tap(page, page.getByRole("menuitem", { name: "Mute words in Field Notes…" }));
  const sheet = page.locator(".mute-sheet");
  await sheet.locator(".field").fill("sponsor");
  const size = await sheet.locator(".field").evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  if (size < 16) throw new Error(`the mute field is ${size}px: iOS zooms a field under 16`);
  await tap(page, sheet.getByRole("button", { name: "Mute", exact: true }));
  await sheet.locator(".mute-word").filter({ hasText: "sponsor" }).waitFor();
  await until("the sponsor post is out of the Feed", async () => !(await titles(page)).some((t) => t.startsWith("Sponsor")));
  await page.getByText("Muted “sponsor” in Field Notes").first().waitFor();
  await tap(page, sheet.getByRole("button", { name: "Remove sponsor" }));
  await until("the word taken off, its post is back", async () => (await titles(page)).some((t) => t.startsWith("Sponsor")));
  await page.mouse.click(195, 80); // a tap on the dimmed page lets the sheet down
  await sheet.waitFor({ state: "detached" });
  // Pull to refresh (Mail, News): the feed is read again; Search keeps its button.
  const before = reads.n;
  await swipe(page, [195, 260], [195, 420], 250, true);
  await until("the pull read the feed again", async () => reads.n > before);
  if (await page.locator(".palette-field").count()) throw new Error("pulling the Feed down opened Search, not a check for new posts");
}, "phone");

// F1050: the Mac's ⌘K rows for a link, in the phone's Search.
journey("phone Search: a feed's link offers Follow by the feed's name, not a search for its letters, and a tap follows it", async (page) => {
  await blog(page, ["Spacing in practice"]);
  await tap(page, page.getByRole("button", { name: "Search" }));
  await page.locator("[cmdk-input]").fill("https://example.com/notes/feed.xml");
  const row = page.locator("[cmdk-item]").first();
  await until("the first row follows Field Notes", async () => /^Follow Field Notes/.test((await row.textContent()) ?? ""));
  await tap(page, row);
  await page.getByText(/ollowing Field Notes/).first().waitFor();
  await openFeed(page);
  await post(page, "Spacing in practice").waitFor();
}, "phone");

// F-new-phone-cache, F-new-phone-update-feed
journey("phone Feed: downloaded posts survive a relaunch with no network", async (page) => {
  await blog(page, ["Saved while online"]);
  await follow(page);
  await post(page, "Saved while online").waitFor();
  await settled(page);
  let attempted = 0;
  await page.route("https://example.com/notes/feed.xml", (r) => (attempted++, r.abort("internetdisconnected")));
  await page.reload();
  await openFeed(page);
  await post(page, "Saved while online").waitFor({ timeout: 4000 });
  if (attempted) throw new Error("a newly checked feed was requested again on launch");

  // Exercise the native folder adapter too. Only this WebKit store is real. Each import gets
  // a new in-memory filesystem as if the app had quit. No network or native folder is used.
  await page.evaluate(async () => {
    const writes: string[] = [];
    const folder = async (label: string, root: string, relative?: string) => {
      const fs = (await import(/* @vite-ignore */ "/src/phone/fs.ts?feed=" + label)) as typeof import("../../src/phone/fs");
      await fs.mountDisk("/test", root, async <T,>(cmd: string) => {
        if (cmd !== "library_scan") writes.push(cmd);
        return { files: [], waiting: [], other: [] } as T;
      }, { local: !!relative, syncing: false, relative });
      await fs.saved();
      return fs;
    };
    const key = "/test/.index/feeds.json";
    const first = await folder("first", "/one");
    first.writeFileSync(key + ".tmp", "saved");
    first.renameSync(key + ".tmp", key);
    await first.saved();
    await first.flush();
    const next = await folder("next", "/one");
    if (next.readFileSync(key, "utf8") !== "saved") throw new Error("native posts lost on restart");
    const listed = await next.syncFiles("/test", (f) => f()).list();
    if (writes.length || listed.some((p) => p.startsWith(".index/"))) throw new Error("cache escaped to a library");
    if ((await folder("other", "/two")).existsSync(key)) throw new Error("cache leaked across libraries");
    const local = await folder("local", "/before/library", "library");
    local.writeFileSync(key, "local posts");
    await local.saved();
    const updated = await folder("updated", "/after/library", "library");
    if (!updated.existsSync(key) || updated.readFileSync(key, "utf8") !== "local posts") throw new Error("iOS update lost the cached Feed");
    if ((await folder("different", "/after/second", "second")).existsSync(key)) throw new Error("cache leaked across local libraries");
  });
}, "phone");

// F-new-phone-check
journey("phone Feed: a stalled check leaves Later and local library reads usable", async (page) => {
  await blog(page, ["Keep this offline"]);
  await follow(page);
  const row = post(page, "Keep this offline");
  await row.waitFor();
  await settled(page);
  let resume!: () => void, asked = false;
  const response = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("https://example.com/notes/feed.xml", async (r) => {
    asked = true;
    await response;
    await r.abort("internetdisconnected");
  });
  try {
    await swipe(page, [195, 260], [195, 420], 250, true);
    await until("the pull started a check", () => Promise.resolve(asked));
    await page.evaluate(async () => {
      const core = (await import("/src/phone/core.ts" as string)) as { run: (args: string[], input: string | null) => Promise<unknown> };
      await Promise.race([
        (async () => {
          await core.run(["feed", "later", "https://example.com/notes/keep-this-offline", "--json"], null);
          const items = await core.run(["ls", "--json"], null);
          if (!Array.isArray(items) || !items.length) throw new Error("no local sources");
        })(),
        new Promise((_, fail) => setTimeout(() => fail(new Error("the download held local edits")), 3000)),
      ]);
    });
  } finally {
    resume();
  }
  await settled(page);
  await view(page, "Later");
  await row.waitFor();
}, "phone");

// F-new-phone-feed-progress
journey("phone Feed: a slow first read and a retry both show progress until the local answer arrives", async (page) => {
  type W = { __ORE_SLOW?: object; __ORE_FAIL?: object };
  await page.evaluate(() => {
    (window as unknown as W).__ORE_SLOW = { feed: 1400 };
    (window as unknown as W).__ORE_FAIL = { feed: "Library temporarily unavailable" };
  });
  const feed = page.locator(".phone-feed");
  const opening = feed.getByRole("status").filter({ hasText: "Opening your feeds…" });
  const alert = feed.getByRole("alert").filter({ hasText: "Library temporarily unavailable" });
  const issues: string[] = [];
  try {
    await openFeed(page);
    await opening.or(alert).first().waitFor();
    if (!(await opening.isVisible())) issues.push("a slow first read left Feed blank");
    if (await feed.locator(".phone-feed-empty").count()) throw new Error("Feed said it was empty before it was read");
    await alert.waitFor();
    await page.evaluate(() => delete (window as unknown as W).__ORE_FAIL);
    await tap(page, alert.getByRole("button", { name: "Try again" }));
    const retrying = alert.getByRole("status").filter({ hasText: "Trying again…" });
    const empty = feed.locator(".phone-feed-empty");
    await retrying.or(empty).first().waitFor();
    if (!(await retrying.isVisible())) issues.push("Try again gave no feedback while the retry ran");
    // F-new-feed-reread-name
    if (!(await alert.getByRole("button", { name: "Trying again…" }).isVisible())) issues.push("Feed retry lost its button name while checking");
    await empty.waitFor();
    if (issues.length) throw new Error(issues.join(". "));
    if (await feed.getByRole("alert").count() || await feed.getByRole("status").count()) throw new Error("a successful retry kept an error or wait");
  } finally {
    await page.evaluate(() => {
      delete (window as unknown as W).__ORE_SLOW;
      delete (window as unknown as W).__ORE_FAIL;
    });
  }
}, "phone");
