import { AGENTS, failNext, hold, isHeld, journey, LIB, loaded, openSource, ore, release, type Rigged, select, startReview, toRead, until, oreCalls } from "../harness";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Page } from "playwright";

journey("Feed: ⌘-click and ⇧-click pick posts, ⋯ marks them all read at once, ⇧⌘U marks the selected one, Esc clears (F9)", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const item = (n: number) => `<item><title>Pick post ${n}</title><link>http://localhost/pick-${n}.html</link><pubDate>${day}</pubDate></item>`;
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Pick Notes</title><link>http://localhost/</link>${[1, 2, 3].map(item).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = (n: number) => page.locator(".row.post", { hasText: `Pick post ${n}` });
    await post(3).waitFor();
    // In Unread a read post leaves the list; in All it stays, dimmed.
    const isRead = (n: number) => post(n).evaluateAll((els) => !els.length || els[0]!.classList.contains("read"));
    await post(1).click({ modifiers: ["Meta"] });
    await post(3).click({ modifiers: ["Shift"] });
    await until("⌘-click then ⇧-click pick three posts", async () => (await page.locator(".row.post.sel").count()) === 3);
    if (await page.locator(".post-view, .doc-head").count()) throw new Error("a ⌘-click opened the post");
    await page.keyboard.press("Escape");
    await until("Esc clears the pick", async () => (await page.locator(".row.post.sel").count()) === 0);
    await post(1).click({ modifiers: ["Meta"] });
    await post(2).click({ modifiers: ["Meta"] });
    await until("⌘-click picks two posts", async () => (await page.locator(".row.post.sel").count()) === 2);
    await post(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mark 2 read" }).click();
    await until("both are read", async () => (await isRead(1)) && (await isRead(2)));
    await page.getByText("Marked 2 posts read").first().waitFor();
    await page.keyboard.press("Meta+KeyZ");
    await until("⌘Z marks both unread again", async () => !(await isRead(1)) && !(await isRead(2)));
    await post(2).click({ modifiers: ["Meta"] });
    await post(1).click({ modifiers: ["Meta"] });
    await post(2).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mark 2 read" }).click();
    await until("both are read again", async () => (await isRead(1)) && (await isRead(2)));
    await until("the pick is cleared", async () => (await page.locator(".row.post.sel").count()) === 0);
    await page.locator(".feed-list").focus();
    for (let n = 0; n < 20 && !(await page.locator(".row.post.on", { hasText: "Pick post 3" }).count()); n++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+Meta+KeyU");
    await until("⇧⌘U marks the selected post read", async () => isRead(3));
  } finally {
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("Feed: ⇧↓ grows the pick, ⇧⌘U marks the whole pick read, a click on empty space drops it, and a title's first letters select its post (D232, D234)", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const titles = ["Keys alpha", "Keys beta", "Keys gamma", "Zebra keys"];
  const item = (t: string, n: number) => `<item><title>${t}</title><link>http://localhost/keys-${n}.html</link><pubDate>${day}</pubDate></item>`;
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Keys Notes</title><link>http://localhost/</link>${titles.map(item).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = (t: string) => page.locator(".row.post", { hasText: t });
    await post("Zebra keys").waitFor();
    const isRead = async (t: string) => !(await post(t).count()) || (await post(t).getAttribute("class"))!.includes("read");
    const sel = () => page.locator(".row.post.sel").count();
    await page.locator(".feed-list").focus();
    await page.keyboard.type("zeb");
    await until("typing a title's first letters selects its post", async () => (await page.locator(".row.post.on", { hasText: "Zebra keys" }).count()) === 1);
    await page.waitForTimeout(1100); // the typed prefix ends
    await page.keyboard.type("keys a");
    await until("a prefix with a space selects its post", async () => (await page.locator(".row.post.on", { hasText: "Keys alpha" }).count()) === 1);
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await until("⇧↓ twice picks three posts", async () => (await sel()) === 3);
    const list = (await page.locator(".feed-list").boundingBox())!;
    await page.mouse.click(list.x + list.width - 12, list.y + list.height - 12);
    await until("a click on empty space drops the pick", async () => (await sel()) === 0);
    await post("Keys alpha").click({ modifiers: ["Meta"] });
    await post("Keys beta").click({ modifiers: ["Meta"] });
    await until("⌘-click picks two posts", async () => (await sel()) === 2);
    await page.locator(".feed-list").focus();
    await page.keyboard.press("Shift+Meta+KeyU");
    await until("⇧⌘U marks both picked posts read", async () => (await isRead("Keys alpha")) && (await isRead("Keys beta")));
    if (await isRead("Keys gamma")) throw new Error("⇧⌘U marked a post outside the pick");
    await post("Keys gamma").click({ modifiers: ["Meta"] });
    await page.locator(".feed-list").focus();
    await page.keyboard.press("Shift+ArrowDown");
    await until("⇧↓ after a ⌘-click grows that pick", async () => (await sel()) === 2);
  } finally {
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("Home and Feed: ⌘C on the focused row copies it as Markdown with its link, as a list's selected row does", async (page) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  await openSource(page, AGENTS);
  await page.getByRole("button", { name: /^Home/ }).click();
  const row = page.locator(".home-read .home-open").filter({ hasText: AGENTS }).first();
  // A row focused quietly (after a click, no ring) copies nothing: ⌘C acts on a row he can see is focused.
  await page.evaluate(() => navigator.clipboard.writeText("before"));
  await row.focus();
  if (!(await row.evaluate((el) => el.matches(":focus-visible")))) {
    await page.keyboard.press("Meta+c");
    await page.waitForTimeout(300);
    if ((await clip()) !== "before") throw new Error("⌘C copied a row that showed no focus");
  }
  // Reached by the keyboard, its ring shows and ⌘C copies it.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await until("the row has keyboard focus", () => row.evaluate((el) => el === document.activeElement && el.matches(":focus-visible")));
  await page.keyboard.press("Meta+c");
  await until("Home's row is on the clipboard", async () => (await clip()) === `[${AGENTS}](https://www.anthropic.com/research/building-effective-agents)`);
  await page.locator(".toast").filter({ hasText: "Copied as Markdown" }).waitFor();
  const day = new Date(Date.now() - 864e5).toUTCString();
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Copy Notes</title><link>http://localhost/</link><item><title>A post to copy</title><link>http://localhost/a-post.html</link><pubDate>${day}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.getByRole("button", { name: /^Feed/ }).click();
    await page.locator(".row.post", { hasText: "A post to copy" }).waitFor();
    await page.locator(".feed-list").focus();
    for (let n = 0; n < 20 && !(await page.locator(".row.post.on", { hasText: "A post to copy" }).count()); n++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Meta+c");
    await until("the Feed's post is on the clipboard", async () => (await clip()) === "[A post to copy](http://localhost/a-post.html)");
  } finally {
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
}, "chromium"); // Chromium: Playwright can grant the clipboard only there

journey("Feed: a post its menu takes away (Mark read in Unread, Unfollow) leaves focus on the Feed's list", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const items = ["First to go", "Second post", "Third post"].map((t, i) => `<item><title>${t}</title><link>http://localhost/p${i}.html</link><pubDate>${day}</pubDate></item>`).join("");
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Gone Notes</title><link>http://localhost/</link>${items}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.evaluate(() => localStorage.setItem("ore.feed.show", "unread"));
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = (t: string) => page.locator(".row.post", { hasText: t });
    await post("First to go").waitFor();
    await post("First to go").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mark read" }).click();
    await until("the post goes from Unread", async () => (await post("First to go").count()) === 0);
    await until("focus is on the Feed's list", () => page.evaluate(() => !!document.activeElement?.matches(".feed-list")));
    // The cursor waits on the next post: ↵ by the keyboard would open it.
    await post("Second post").hover();
    await page.getByRole("button", { name: "Actions for Second post" }).click();
    await page.getByRole("menuitem", { name: /^Unfollow/ }).click();
    await until("its posts go", async () => (await post("Second post").count()) === 0);
    await until("focus is on the Feed's list again", () => page.evaluate(() => !!document.activeElement?.matches(".feed-list")));
  } finally {
    await page.evaluate(() => localStorage.removeItem("ore.feed.show"));
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("feed: a post that opens slowly never takes him away from where he went meanwhile; Forward goes dim once a preview is dropped", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => new URL(r.url).pathname === "/feed.xml" ? new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Slow Notes</title><link>http://localhost/</link><item><title>A slow post</title><link>http://localhost:${server.port}/a.html</link><pubDate>${day}</pubDate></item><item><title>Another post</title><link>http://localhost:${server.port}/b.html</link><pubDate>${day}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) : new Response(`<html><head><title>${r.url.endsWith("b.html") ? "Another post" : "A slow post"}</title></head><body><article><h1>${r.url.endsWith("b.html") ? "Another post" : "A slow post"}</h1>${"<p>Spacing beats cramming, as study after study has found over many decades of work.</p>".repeat(8)}</article></body></html>`, { headers: { "content-type": "text/html" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = page.locator(".row.post", { hasText: "A slow post" });
    await post.waitFor();
    const slow = (on: boolean) => page.evaluate((on) => void ((window as unknown as Rigged).__ORE_SLOW = on ? { feed: 1500 } : {}), on);
    await slow(true);
    await post.click();
    await page.getByRole("button", { name: /^Home/ }).click();
    // Only the post's own open is slowed: left on, the slow held back the `feed close` and the Feed's read after it
    // as well, 1.5 s each, one after the other, and on a slow runner the three outran the wait below (5.3 s of its 5 s).
    await until("the post's open is on its slow way back", () => isHeld(page, "feed"));
    await slow(false);
    await loaded(page); // the slowed post has answered
    if (await page.locator(".doc-head h1").count()) throw new Error("the post opened over Home after he went there");
    // Asked for again after leaving and coming back while it still loads, it opens.
    await page.getByRole("button", { name: /^Feed/ }).click();
    // (Read posts stay listed for this, as with the view's All.)
    await page.evaluate(() => localStorage.setItem("ore.feed.show", "all"));
    const other = page.locator(".row.post", { hasText: "Another post" });
    await loaded(page);
    const { calls } = oreCalls(page);
    // Its file is already here. Hold only the answer to that first open, until after a second open.
    await page.evaluate(() => { Object.assign(window, { __ORE_SLOW: { feed: 60000 } }); });
    await other.click();
    await until("the original open is on its way back", () => isHeld(page, "feed"));
    await slow(false);
    await page.getByRole("button", { name: /^Home/ }).click();
    await page.getByRole("button", { name: /^Feed/ }).click();
    await other.click();
    await page.locator(".doc-head h1", { hasText: "Another post" }).waitFor({ timeout: 6000 }).catch(() => {
      throw new Error("a post asked for again while its first open still loads never opens");
    });
    await release(page, "feed");
    await loaded(page);
    if (calls.some(([cmd, action]) => cmd === "feed" && action === "close"))
      throw new Error("the older answer closed the preview he is reading");
    // A preview he only looked at is dropped when he goes back, so Forward has nowhere to go and says so.
    await page.keyboard.press("Meta+BracketLeft");
    await page.locator(".feed, .row.post, .list").first().waitFor();
    const forward = page.locator(".nav-arrows button").nth(1);
    await page.waitForTimeout(600); // the preview is dropped
    if (await forward.isEnabled()) {
      await forward.click();
      await page.waitForTimeout(300);
      if (!(await page.locator(".doc-head h1").count()) && (await forward.isEnabled())) throw new Error("Forward stays lit and does nothing after a dropped preview");
    }
  } finally {
    await release(page, "feed");
    await page.evaluate(() => (void ((window as unknown as Rigged).__ORE_SLOW = undefined), localStorage.removeItem("ore.feed.show")));
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

// —— run ——

/** Original local articles: a fresh feed per journey, never a live publisher or a shared preview. The post's address holds the
 *  stamp too: a port handed out twice gave a later journey a post an earlier one had read, so its row never showed (F1407). */
function noteFeed() {
  const stamp = Date.now();
  const title = `Note persistence ${stamp}`;
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => new URL(r.url).pathname === "/feed.xml"
    ? new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title><link>http://localhost/</link><item><title>${title}</title><link>http://localhost:${server.port}/post-${stamp}.html</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } })
    : new Response(`<html><head><title>${title}</title></head><body><article><h1>${title}</h1>${"<p>Explain the principle before looking at the answer. Compare your prediction with the evidence, then try another example after a delay. Write what changed in your understanding.</p>".repeat(6)}</article></body></html>`, { headers: { "content-type": "text/html" } }) });
  return { title, server, url: `http://localhost:${server.port}/feed.xml` };
}

journey("Feed: ⇧⌘U marks a single ⌘-clicked post read before any arrow key", async (page) => {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url);
    await page.evaluate(() => localStorage.setItem("ore.feed.show", "unread"));
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = page.locator(".row.post", { hasText: feed.title });
    await post.click({ modifiers: ["Meta"] });
    await post.and(page.locator(".sel")).waitFor();
    await page.keyboard.press("Shift+Meta+KeyU");
    await until("⇧⌘U removes the single picked post from Unread", async () => (await post.count()) === 0);
    await page.keyboard.press("Meta+KeyZ");
    await post.waitFor();
  } finally {
    await ore("feed", "unfollow", feed.url).catch(() => {});
    feed.server.stop(true);
  }
});

journey("feed: reopening a post while its close waits gives the new note a real source", (page) => reopenPost(page, "left"));
journey("feed: reopening a post while a late opening is discarded also protects the new note", (page) => reopenPost(page, "late"));

async function reopenPost(page: Page, first: "left" | "late") {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    const row = page.locator(".row.post", { hasText: feed.title });
    const title = page.locator(".doc-head h1", { hasText: feed.title });
    const editor = page.getByRole("textbox", { name: "Source note", exact: true });
    await hold(page, "feed close");
    if (first === "late") {
      await hold(page, "feed open");
      await row.click();
      await until("the first open is waiting to run", () => isHeld(page, "feed open"));
      await page.getByRole("button", { name: "Home", exact: true }).click();
      await release(page, "feed open");
    } else {
      await row.click();
      await title.waitFor();
      await editor.waitFor();
      await page.keyboard.press("Escape");
    }
    await until("the close is waiting to run", () => isHeld(page, "feed close"));
    if (first === "late") await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.getByRole("button", { name: "Recent", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "All", exact: true }).click();
    await page.keyboard.press("Escape");

    // The old close must finish before the next open can reuse the very file it will drop.
    await hold(page, "feed open");
    await row.click();
    await row.getByRole("status").filter({ hasText: "Opening…" }).waitFor();
    if (await isHeld(page, "feed open")) throw new Error("the new open reached the library before the old close");
    await release(page, "feed close");
    await until("the reopen reaches the library", () => isHeld(page, "feed open"));
    await release(page, "feed open");
    await title.waitFor();
    await loaded(page);
    const { posts } = (await ore("feed")) as { posts: { title: string; preview?: string }[] };
    const id = posts.find((p) => p.title === feed.title)?.preview;
    if (!id) throw new Error("the open article has no preview on disk");
    const words = "Save these words on the reopened post.";
    await editor.fill(words);
    await until("the reopened article saves its note", async () => ((await ore("notes", id)) as { text: string }).text.includes(words));
  } finally {
    await release(page, "feed close");
    await release(page, "feed open");
    await ore("feed", "unfollow", feed.url);
    feed.server.stop();
  }
}

journey("feed: leaving and reopening waits for the pending note (F143)", async (page) => {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url, "--skill=teaching");
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    const editor = page.getByRole("textbox", { name: "Source note", exact: true });
    await editor.waitFor();
    const posts = (await ore("feed")) as { posts: { title: string; preview: string }[] };
    const id = posts.posts.find((p) => p.title === feed.title)!.preview;
    await hold(page, "notes");
    await editor.fill("Keep the words I just wrote before leaving.");
    await page.getByRole("button", { name: "Show sidebar" }).click(); // a post beside the Feed folds it away (D289)
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await until("the note write is held", () => isHeld(page, "notes"));
    // Let cleanup run while the write is held: it must not discard the source.
    await page.waitForTimeout(200);
    await release(page, "notes");
    await until("the original source has its note", async () => {
      const note = await ore("notes", id) as { text?: string };
      return !!note.text?.includes("Keep the words I just wrote");
    });
    // Kept posts leave Feed. Reload here isolates persistence from the separate list-refresh guard.
    await page.reload();
    await openSource(page, feed.title);
    await until("the reopened note has the original words", async () => (await editor.innerText()).includes("Keep the words I just wrote"));
    // The second mounted editor must also wait behind the previous editor's save.
    await hold(page, "notes");
    await editor.fill("A newer draft survives reopening while the write waits.");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await until("the second note write is held", () => isHeld(page, "notes"));
    await openSource(page, feed.title);
    await release(page, "notes");
    await until("the new editor loads after the old save", async () => (await editor.innerText()).includes("A newer draft survives reopening"));
  } finally {
    await release(page, "notes");
    await ore("feed", "unfollow", feed.url);
    feed.server.stop();
  }
});

journey("feed: Delete on a fresh selection in a post leaves it not saved, and leaving drops it (real-use round 10)", async (page) => {
  // The selection is saved as a highlight at once, which keeps the post; Esc removed the highlight and left the post
  // a source in his library, being enriched.
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    await page.getByText("Not saved", { exact: true }).waitFor();
    await select(page, "Compare your prediction with the evidence");
    await until("the selection keeps the post", async () => !(await page.getByText("Not saved", { exact: true }).count()));
    // Esc keeps a new highlight now (D393), so Delete on it, untouched, is what lets the post go.
    await page.keyboard.press("Backspace");
    await until("removed, the post is not saved again", async () => !!(await page.getByText("Not saved", { exact: true }).count()), 6000);
    await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await until("leaving drops it", async () => !((await ore("ls")) as { title: string }[]).some((i) => i.title === feed.title));
  } finally {
    await ore("feed", "unfollow", feed.url).catch(() => {});
    feed.server.stop();
  }
});

journey("feed: the highlight that kept a post, closed with Esc, opened again and removed, leaves the post not saved (F1168)", async (page) => {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    await page.getByText("Not saved", { exact: true }).waitFor();
    await select(page, "Compare your prediction with the evidence");
    await until("the selection keeps the post", async () => !(await page.getByText("Not saved", { exact: true }).count()));
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Highlight" }).waitFor({ state: "detached" });
    // Selected again, the same words open the highlight they already are; Delete takes it away.
    await select(page, "Compare your prediction with the evidence");
    await page.getByRole("dialog", { name: "Highlight" }).waitFor();
    await page.keyboard.press("Backspace");
    await until("with nothing of his left in it, the post is not saved again", async () => !!(await page.getByText("Not saved", { exact: true }).count()), 6000);
    await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await until("leaving drops it", async () => !((await ore("ls")) as { title: string }[]).some((i) => i.title === feed.title));
  } finally {
    const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === feed.title)?.id;
    if (id) await ore("archive", id).catch(() => {});
    await ore("feed", "unfollow", feed.url).catch(() => {});
    feed.server.stop();
  }
});

journey("feed: Keep as source saves a post with no highlight or note, Undo lets it go unsaved again, and kept it stays after he leaves (D107 as amended)", async (page) => {
  const feed = noteFeed();
  const listed = async () => ((await ore("ls")) as { title: string }[]).some((i) => i.title === feed.title);
  try {
    await ore("feed", "follow", feed.url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    await page.getByText("Not saved", { exact: true }).waitFor();
    const keep = page.getByRole("button", { name: "Keep as source" });
    await keep.click();
    await until("kept: Finish sits where Not saved was", async () => !(await page.getByText("Not saved", { exact: true }).count()) && !!(await page.getByRole("button", { name: "Finish", exact: true }).count()));
    await until("it is in his library", listed);
    await page.keyboard.press("Meta+z");
    await until("Undo: not saved again", async () => !!(await page.getByText("Not saved", { exact: true }).count()) && !(await listed()), 6000);
    // A narrow window's bar has no room for the button (it ran under the top bar's radio): the source's ⋯ keeps it.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 720, height: 480 });
    await until("the button is out of a narrow bar", async () => !(await keep.isVisible()));
    await page.getByRole("button", { name: "Source actions" }).click();
    await page.getByRole("menuitem", { name: "Keep as source" }).click();
    await until("kept from the menu", listed);
    await page.setViewportSize(size);
    await page.keyboard.press("Meta+z");
    await until("and taken back", async () => !(await listed()), 6000);
    await keep.click();
    await until("kept again", async () => !(await page.getByText("Not saved", { exact: true }).count()));
    await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: /^All sources/ }).click();
    await page.waitForTimeout(800);
    if (!(await listed())) throw new Error("leaving dropped a post he had kept");
    // A pin from another device keeps the post. Undo must tell him it stayed.
    const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === feed.title)!.id;
    await ore("pin", id);
    await page.keyboard.press("Meta+z");
    await page.locator(".toast").filter({ hasText: /Couldn’t undo.*post changed/ }).waitFor();
    // F1808
    if (!(await listed())) throw new Error("Undo dropped a post pinned after Keep");
  } finally {
    const id = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === feed.title)?.id;
    if (id) await ore("archive", id).catch(() => {});
    await ore("feed", "unfollow", feed.url).catch(() => {});
    feed.server.stop();
  }
});

journey("feed: a note keeps the reader and skill list current (F144)", async (page) => {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url, "--skill=teaching");
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    const editor = page.getByRole("textbox", { name: "Source note", exact: true });
    await editor.fill("Keep this post with my note and show it in Teaching.");
    await until("the reader shows that the post is saved", async () => !(await page.getByText("Not saved", { exact: true }).count()) && !!(await page.getByRole("button", { name: "Finish", exact: true }).count()));
    await page.getByRole("button", { name: "Show sidebar" }).click(); // a post beside the Feed folds it away (D289)
    await page.getByRole("navigation", { name: "Skills" }).getByRole("button", { name: "Teaching", exact: true }).click();
    await toRead(page);
    await page.getByRole("row").filter({ hasText: feed.title }).waitFor();
  } finally {
    await ore("feed", "unfollow", feed.url);
    feed.server.stop();
  }
});

journey("feed: a failed departing note keeps its preview for retry (F143)", async (page) => {
  const feed = noteFeed();
  try {
    await ore("feed", "follow", feed.url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    const editor = page.getByRole("textbox", { name: "Source note", exact: true });
    await editor.waitFor();
    const posts = (await ore("feed")) as { posts: { title: string; preview: string }[] };
    const id = posts.posts.find((p) => p.title === feed.title)!.preview;
    await failNext(page, "notes", "The disk is temporarily unavailable.");
    await editor.fill("Recover these words after a failed save.");
    await page.getByRole("button", { name: "Show sidebar" }).click(); // a post beside the Feed folds it away (D289)
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.locator(".toast").filter({ hasText: "Notes not saved" }).last().waitFor();
    await ore("show", id); // cleanup must not delete the only source the draft belongs to
    await failNext(page, "notes", null);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.getByRole("button", { name: "Recent", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "All", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.locator(".row.post").filter({ hasText: feed.title }).click();
    await until("the failed draft returns", async () => (await editor.innerText()).includes("Recover these words"));
    await until("the recovered draft is saved on its original source", async () => (await ore("notes", id) as { text: string }).text.includes("Recover these words"));
  } finally {
    await failNext(page, "notes", null);
    await ore("feed", "unfollow", feed.url);
    feed.server.stop();
  }
});

journey("feed: a post reads beside the list, J and K step through the posts, and Esc gives the list back (D289)", async (page) => {
  const stamp = Date.now();
  const titles = [`Split first ${stamp}`, `Split second ${stamp}`];
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const path = new URL(r.url).pathname;
    if (path === "/feed.xml") return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Split ${stamp}</title><link>http://localhost/</link>${titles.map((t, i) => `<item><title>${t}</title><link>http://localhost:${server.port}/p${i}.html</link><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
    const t = titles[Number(path.match(/p(\d)/)?.[1] ?? 0)]!;
    return new Response(`<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${"<p>Space the practice out, then test yourself before you look back at the page.</p>".repeat(6)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  } });
  const url = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    const first = page.locator(".row.post").filter({ hasText: titles[0] });
    await first.click();
    const open = page.locator(".feed-col .row.post.open");
    const secondHasKeys = () => page.evaluate((t) => document.activeElement?.getAttribute("aria-label") === t && !!document.activeElement.querySelector(".doc"), titles[1]!);
    await until("the post opens beside the list, the sidebar folded", async () => (await open.innerText().catch(() => "")).includes(titles[0]!) && (await page.locator(".app.collapsed").count()) === 1);
    // From J until the next post's text has the keys, focus is never nowhere for a painted frame: the post he left
    // had taken focus, and went with it (F962).
    await until("the first post's text has the keys", () => page.evaluate(() => document.activeElement?.matches(".feed-read .reader-scroll") ?? false));
    await page.evaluate(() => {
      const w = window as unknown as { __nowhere?: number };
      w.__nowhere = 0;
      addEventListener("focusout", () => requestAnimationFrame(() => requestAnimationFrame(() => void ((!document.activeElement || document.activeElement === document.body) && w.__nowhere!++))), true);
    });
    // The post's text takes the keys after his J, as it does when it is only then drawn (CI, a slow run).
    await page.locator(".feed-col .feed-list").focus();
    await page.keyboard.press("j");
    await page.evaluate(() => document.querySelector<HTMLElement>(".feed-read .reader-scroll")?.focus());
    await until("J in the list opens the next post", async () => (await open.innerText().catch(() => "")).includes(titles[1]!));
    await until("the next post's text has the keys", secondHasKeys);
    const nowhere = await page.evaluate(() => (window as unknown as { __nowhere?: number }).__nowhere);
    if (nowhere) throw new Error(`focus was nowhere for a frame ${nowhere} time(s) between J and the next post's text`);
    await page.locator(".feed-read p").filter({ hasText: "Space the practice" }).first().click();
    await page.keyboard.press("k");
    await until("K in the post opens the one before", async () => (await open.innerText().catch(() => "")).includes(titles[0]!));
    await until("a post read meanwhile stays in the list", async () => (await page.locator(".feed-col .row.post").filter({ hasText: titles[1] }).count()) === 1);
    await page.keyboard.press("Escape");
    await until("Esc gives the whole list back", async () => (await page.locator(".feed-split").count()) === 0 && (await page.locator(".feed-list").count()) === 1);
    // F-new-feed-sidebar-once. The preference and the post can both fold the sidebar.
    const show = page.getByRole("button", { name: "Show sidebar" });
    const hide = page.getByRole("button", { name: "Hide sidebar" });
    await hide.click();
    await first.click();
    await page.locator(".feed-read .reader-scroll").waitFor();
    await show.click();
    if (await show.count() || await page.locator(".app.collapsed").count()) throw new Error("Show sidebar took a second press inside the post");
    await hide.click();
    await page.keyboard.press("Shift+Meta+KeyS");
    await hide.waitFor();
    await page.keyboard.press("Escape");
    await until("leaving the feed split respects the explicit Show", async () => !await open.count() && await hide.isVisible());
    // F-new-feed-neighbors. The first line of a note keeps the post as a source, taking its row out of Feed.
    await first.click();
    await page.getByRole("textbox", { name: "Source note", exact: true }).fill("Practice before looking back.");
    await first.waitFor({ state: "detached" });
    await page.locator(".feed-read p").filter({ hasText: "Space the practice" }).first().click();
    await page.keyboard.press("j");
    await until("J from the saved post opens its neighbor", secondHasKeys);
    await page.keyboard.press("Escape");
  } finally {
    await ore("feed", "unfollow", url);
    server.stop();
  }
});

// F966: J pressed in the list before the first post had shown. That post then showed and took
// the keys, and when the next one arrived it left with them: focus sat on <body> until the next post had loaded
// (about half a second here), so a second J went nowhere. The D289 journey above passed or failed by how long that was.
journey("feed: a post that shows after J was pressed gives the keys to the list when the next post takes its place, never to <body> (F966)", async (page) => {
  const stamp = Date.now();
  const titles = [`Keys first ${stamp}`, `Keys second ${stamp}`];
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const path = new URL(r.url).pathname;
    if (path === "/feed.xml") return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Keys ${stamp}</title><link>http://localhost/</link>${titles.map((t, i) => `<item><title>${t}</title><link>http://localhost:${server.port}/p${i}.html</link><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
    const t = titles[Number(path.match(/p(\d)/)?.[1] ?? 0)]!;
    return new Response(`<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${"<p>Space the practice out, then test yourself before you look back at the page.</p>".repeat(6)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  } });
  const url = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", url);
    // The journey above ends on the Feed, which reads again only when something tells it (a follow made in the app, a
    // post closed, the window coming back), not on a follow from the CLI: Home first, so the Feed opens afresh (F1211).
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    const open = page.locator(".feed-col .row.post.open");
    // The first post's text waits, so J is pressed in the list before the post has shown; then the next post waits too.
    await hold(page, "show", 2);
    await page.locator(".row.post").filter({ hasText: titles[0] }).click();
    await until("the first post opens beside the list", async () => (await open.innerText().catch(() => "")).includes(titles[0]!));
    await until("its text is still on its way", () => isHeld(page, "show"));
    await hold(page, "feed open");
    await page.keyboard.press("j");
    await until("the next post is asked for", () => isHeld(page, "feed open"));
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD: Record<string, unknown[]> }).__ORE_HOLD.show = []));
    await release(page, "show");
    await until("the first post shows", async () => (await page.locator(".feed-read p").filter({ hasText: "Space the practice" }).count()) > 0);
    await page.waitForTimeout(100);
    // From here, wherever the keys are, they are never on <body>.
    await page.evaluate(() => {
      const w = window as unknown as { __fell?: string };
      addEventListener("focusout", (e) => setTimeout(() => { if (document.activeElement === document.body) w.__fell ??= (e.target as HTMLElement).className; }, 0), true);
    });
    await release(page, "feed open");
    await until("the next post takes its place", async () => (await open.innerText().catch(() => "")).includes(titles[1]!) && (await page.locator(".feed-read p").filter({ hasText: "Space the practice" }).count()) > 0);
    const fell = await page.evaluate(() => (window as unknown as { __fell?: string }).__fell);
    if (fell) throw new Error(`the keys fell to <body> when the first post (.${fell}) gave way to the next`);
    await page.keyboard.press("Escape");
    await until("Esc gives the whole list back", async () => (await page.locator(".feed-split").count()) === 0);
  } finally {
    await page.evaluate(() => ((window as unknown as { __ORE_HOLD?: Record<string, unknown[]> }).__ORE_HOLD = {}));
    await release(page, "show").catch(() => {});
    await release(page, "feed open").catch(() => {});
    await ore("feed", "unfollow", url);
    server.stop();
  }
});

// —— Codex sweep 5 (docs/reviews/2026-11-15-codex-sweep-5) ——

journey("feed: Esc back from a post low in a long list keeps that post in view (sweep 5, F303)", async (page) => {
  const stamp = Date.now();
  const titles = Array.from({ length: 30 }, (_, i) => `Long feed ${i + 1} ${stamp}`);
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const path = new URL(r.url).pathname;
    if (path === "/feed.xml") return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Long ${stamp}</title><link>http://localhost/</link>${titles.map((t, i) => `<item><title>${t}</title><link>http://localhost:${server.port}/p${i}.html</link><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
    const t = titles[Number(path.match(/p(\d+)/)?.[1] ?? 0)]!;
    return new Response(`<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${"<p>Space the practice out, then test yourself before you look back at the page.</p>".repeat(6)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  } });
  const url = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    const row = page.locator(".row.post").filter({ hasText: titles[24] });
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await until("the post opens beside the list", async () => (await page.locator(".feed-col .row.post.open").innerText().catch(() => "")).includes(titles[24]!));
    await page.locator(".feed-read p").filter({ hasText: "Space the practice" }).first().waitFor();
    await page.keyboard.press("Escape");
    await until("the whole list is back", async () => (await page.locator(".feed-split").count()) === 0);
    await page.waitForTimeout(200);
    const box = await row.boundingBox();
    if (!box || box.y < 0 || box.y + box.height > 800) throw new Error(`the post just read is out of view after Esc (top ${box?.y})`);
  } finally {
    await ore("feed", "unfollow", url);
    server.stop();
  }
});

journey("Feed: Follow opens a box that takes a link only, and never saves what is typed as a source (F385)", async (page) => {
  // The command keeps its own sheet even after the empty Feed gained a link field.
  for (const f of ((await ore("feed")) as { feeds: { url: string }[] }).feeds) await ore("feed", "unfollow", f.url);
  await page.reload();
  await page.getByRole("button", { name: "Feed", exact: true }).click();
  await page.keyboard.press("Meta+k");
  await page.locator("[cmdk-input]").fill("Follow a feed");
  await page.locator("[cmdk-item]", { hasText: "Follow a feed…" }).click();
  const box = page.getByRole("dialog", { name: "Follow a feed" });
  const field = box.getByLabel("Link", { exact: true });
  // ⌘O picks no file into a box that takes a link.
  await page.keyboard.press("Meta+o");
  if (!/blog, newsletter or YouTube channel/.test((await field.getAttribute("placeholder")) ?? "")) throw new Error("the follow box asks for a source, not a feed's link");
  if (await box.getByRole("button", { name: "Browser tab" }).count()) throw new Error("the follow box offers Browser tab, which adds a source");
  await field.fill("not a link at all");
  await page.keyboard.press("Enter");
  await box.getByRole("alert").filter({ hasText: "Following takes one link" }).waitFor();
  const saved = ((await ore("ls")) as { title: string }[]).some((i) => /not a link at all/i.test(i.title));
  if (saved) throw new Error("the typed words were saved as a source");
  await page.keyboard.press("Escape");
  await box.waitFor({ state: "detached" });
  // The ordinary add box is itself again.
  await page.getByRole("button", { name: "+ Add" }).click();
  if (!/any text/.test((await page.getByRole("dialog", { name: "Add a source", exact: true }).getByLabel("Link, file path or text").getAttribute("placeholder")) ?? "")) throw new Error("+ Add opened the follow box");
  await page.keyboard.press("Escape");
});

// F899
journey("Feed: following the first feed by keyboard gives the post list focus (run 7)", async (page) => {
  const title = "First post after following";
  const server = Bun.serve({ port: 0, fetch: (r: Request): Response => new URL(r.url).pathname === "/feed.xml"
    ? new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>First Feed</title><link>http://localhost/</link><item><title>${title}</title><link>http://localhost:${server.port}/p.html</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } })
    : new Response(`<html><head><title>${title}</title></head><body><article>${"<p>Spacing beats cramming for anything kept past a week.</p>".repeat(8)}</article></body></html>`, { headers: { "content-type": "text/html" } }) });
  const url = `http://localhost:${server.port}/feed.xml`;
  try {
    // Later stays saved even after its last post and subscription are gone (F1500).
    await page.evaluate(() => localStorage.setItem("ore.feed.view", "later"));
    await page.keyboard.press("Meta+3");
    await page.locator(".view-menu h2", { hasText: "Later" }).waitFor();
    const box = page.getByRole("form", { name: "Follow a publication" });
    const field = box.getByRole("textbox", { name: "Link", exact: true });
    await field.fill("not a blog URL");
    await box.getByRole("button", { name: "Follow", exact: true }).click();
    await box.getByRole("alert").filter({ hasText: "one link" }).waitFor();
    if ((await field.inputValue()) !== "not a blog URL") throw new Error("a refused link was lost");
    if (await page.getByRole("dialog", { name: "Follow a feed" }).count()) throw new Error("following on the page opened another box");
    await field.fill(url + "\n" + url);
    await page.keyboard.press("Enter");
    await box.getByRole("alert").filter({ hasText: "one link" }).waitFor();
    await field.fill(url);
    await failNext(page, "feed follow", "That publication could not be reached");
    await page.keyboard.press("Enter");
    await box.getByRole("alert").filter({ hasText: "could not be reached" }).waitFor();
    if ((await field.inputValue()) !== url) throw new Error("the request failed and lost the link");
    if ((await page.locator(".view-menu h2").innerText()) !== "Later") throw new Error("a failed follow changed the view");
    await failNext(page, "feed follow", null);
    const { calls } = oreCalls(page);
    await hold(page, "feed follow");
    await page.keyboard.press("Enter");
    await until("the follow is on the way", () => isHeld(page, "feed follow"));
    await box.getByText("Following…", { exact: true }).waitFor();
    await page.keyboard.press("Enter");
    // The Feed unmounts on Home. Return before the publication answers and try Enter again.
    await page.getByRole("button", { name: /^Home/ }).click();
    await page.locator(".home-goal").waitFor();
    if (!(await page.locator(".toast[data-kind=progress]", { hasText: "Following" }).isVisible())) throw new Error("going Home hid the pending follow");
    await page.keyboard.press("Meta+3");
    await box.getByText("Following…", { exact: true }).waitFor();
    if ((await field.inputValue()) !== url || await field.isEditable()) throw new Error("the pending link can be replaced on return");
    await field.press("Enter");
    await release(page, "feed follow");
    await box.waitFor({ state: "detached" });
    const list = page.getByRole("group", { name: "Feed", exact: true });
    if ((await page.locator(".view-menu h2").innerText()) !== "Recent") throw new Error("the new posts are hidden in Later");
    await list.getByText(title).waitFor();
    if (calls.filter((a) => a[0] === "feed" && a[1] === "follow").length !== 1) throw new Error("returning to Feed followed the same link twice");
    const focus = await list.evaluate((el) => el === document.activeElement ? "Feed list" : document.activeElement?.tagName);
    if (focus !== "Feed list") throw new Error(`After following, focus is on ${focus}`);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.locator(".reader .doc").getByText("Spacing beats cramming", { exact: false }).first().waitFor();
    await page.keyboard.press("Escape");
  } finally {
    // An early failure can leave nothing to unfollow. Keep the failure that explains why.
    await release(page, "feed follow");
    if (((await ore("feed")) as { feeds: { url: string }[] }).feeds.some((f) => f.url === url)) await ore("feed", "unfollow", url);
    server.stop();
  }
}, "webkit");

journey("Feed: a post open beside the Feed is still there after a review started over it (⌘R, then Esc)", async (page) => {
  // Starting Review over a post read beside the Feed dropped its preview (`feed close`), so leaving Review reopened a post
  // that was gone: `show` failed, the reader stayed empty and focus fell to <body> (CI, #580 shard 1, the corners journey).
  const server = Bun.serve({ port: 0, fetch: (r: Request): Response => new URL(r.url).pathname === "/feed.xml"
    ? new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Over review</title><link>http://localhost/</link><item><title>A post read before review</title><link>http://localhost:${server.port}/p.html</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } })
    : new Response(`<html><head><title>Post</title></head><body><article><h1>A post read before review</h1>${"<p>Spacing beats cramming for anything kept past a week.</p>".repeat(8)}</article></body></html>`, { headers: { "content-type": "text/html" } }) });
  const url = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", url, "--skill=teaching");
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page.locator(".row.post").first().click();
    await page.locator(".reader .doc").filter({ hasText: "Spacing beats cramming" }).first().waitFor();
    const calls: string[] = [];
    page.on("request", (r) => void (r.method() === "POST" && calls.push(r.postData() ?? "")));
    await startReview(page, null, true);
    // Long enough for the post's close to have landed, had it been sent.
    await page.waitForTimeout(1500);
    if (calls.some((c) => c.includes('"feed"') && c.includes('"close"'))) throw new Error("starting Review closed the post open beside the Feed");
    await page.keyboard.press("Escape");
    await page.locator(".reader .doc").filter({ hasText: "Spacing beats cramming" }).first().waitFor();
    // Given back, it closes as any post does once he leaves it.
    await page.keyboard.press("Escape");
    await until("leaving the post closes it", async () => calls.some((c) => c.includes('"feed"') && c.includes('"close"')));
  } finally {
    await ore("feed", "unfollow", url);
    server.stop();
  }
});

journey("Feed: Read later takes a post out of Recent into the Later view, on a pick and by ⇧⌘L too, with Undo; J and K read through Later; Remove from Later empties it (D385)", async (page) => {
  const stamp = Date.now();
  const titles = [`Later first ${stamp}`, `Later second ${stamp}`, `Later third ${stamp}`];
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const path = new URL(r.url).pathname;
    if (path === "/feed.xml") return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Later ${stamp}</title><link>http://localhost/</link>${titles.map((t, i) => `<item><title>${t}</title><link>http://localhost:${server.port}/p${i}.html</link><pubDate>${new Date(Date.now() - (i + 1) * 3600_000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
    const t = titles[Number(path.match(/p(\d)/)?.[1] ?? 0)]!;
    return new Response(`<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${"<p>Space the practice out, then test yourself before you look back at the page.</p>".repeat(6)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  } });
  const url = `http://localhost:${server.port}/feed.xml`;
  const links = titles.map((_, i) => `http://localhost:${server.port}/p${i}.html`);
  const post = (n: number) => page.locator(".row.post").filter({ hasText: titles[n] });
  const there = async (...ns: number[]) => (await Promise.all([0, 1, 2].map((n) => post(n).count()))).every((c, n) => c === (ns.includes(n) ? 1 : 0));
  const view = async (name: string) => {
    await page.locator(".view-menu").click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
    await until(`the list is ${name}`, async () => (await page.locator(".view-menu h2").innerText()) === name);
    // F1481: the menu's delayed focus return stole the very next ↓ from Recent.
    await until("changing view gives the keys to the posts", () => page.locator(".feed-list").evaluate((el) => document.activeElement === el));
  };
  const onLater = async () => ((await ore("feed")) as { posts: { url: string; later?: boolean }[] }).posts.filter((p) => p.later).map((p) => links.indexOf(p.url)).sort();
  try {
    await ore("feed", "follow", url);
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await post(2).waitFor();
    await post(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Read later" }).click();
    await until("the post leaves Recent", () => there(0, 2));
    await page.getByText("Kept it for later").first().waitFor();
    await until("the list keeps focus", () => page.evaluate(() => document.activeElement?.classList.contains("feed-list") ?? false));
    await page.keyboard.press("Meta+KeyZ");
    await until("⌘Z brings it back to Recent", () => there(0, 1, 2));
    await until("and takes it off Later in the library", async () => (await onLater()).length === 0);
    await post(0).click({ modifiers: ["Meta"] });
    await post(1).click({ modifiers: ["Meta"] });
    await post(1).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Read 2 later" }).click();
    await until("both picked posts leave Recent", () => there(2));
    await until("both are on Later in the library", async () => (await onLater()).join() === "0,1");
    await view("Later");
    await until("Later lists the two, not the third", () => there(0, 1));
    await page.locator(".view-menu").click();
    await page.getByRole("menuitemradio", { name: "Recent", exact: true }).waitFor();
    if (await page.getByRole("menuitemradio", { name: "Unread", exact: true }).count()) throw new Error("Later offers Unread / All, which it does not use");
    await page.keyboard.press("Escape");
    await until("dismissing the menu leaves its button focused", () => page.locator(".view-menu").evaluate((el) => document.activeElement === el));
    // Reading through Later: a post read stays on Later, and J opens the next.
    await post(0).click();
    const open = page.locator(".feed-col .row.post.open");
    await until("a Later post opens beside the list", async () => (await open.innerText().catch(() => "")).includes(titles[0]!));
    await page.keyboard.press("j");
    await until("J opens the next Later post", async () => (await open.innerText().catch(() => "")).includes(titles[1]!));
    await page.keyboard.press("Escape");
    await until("Esc gives the Later list back, both still on it", async () => (await page.locator(".feed-split").count()) === 0 && (await there(0, 1)));
    await page.locator(".feed-list").focus();
    for (let n = 0; n < 5 && !(await page.locator(".row.post.on").filter({ hasText: titles[1] }).count()); n++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+Meta+KeyL");
    await until("⇧⌘L takes the selected post off Later", () => there(0));
    await page.getByText("Took it off Later").first().waitFor();
    await post(0).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Remove from Later" }).click();
    await page.getByText("Nothing kept for later.").waitFor();
    await until("nothing is on Later in the library", async () => (await onLater()).length === 0);
    await view("Recent");
    // In Recent again, ⇧⌘L puts the selected post on Later.
    await post(2).waitFor();
    for (let n = 0; n < 5 && !(await page.locator(".row.post.on").filter({ hasText: titles[2] }).count()); n++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+Meta+KeyL");
    await until("⇧⌘L puts the selected post on Later", async () => (await post(2).count()) === 0 && (await onLater()).join() === "2");
  } finally {
    await page.evaluate(() => localStorage.removeItem("ore.feed.view")).catch(() => {});
    await ore("feed", "later", "--undo", ...links).catch(() => {});
    await ore("feed", "unfollow", url).catch(() => {});
    server.stop(true);
  }
});

journey("Feed: Mute words on a feed hides its posts with the word in their title; the word comes off from the same list, and ⌘Z takes each step back (D383)", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const items = ["Pricing a course", "Sponsored: a standing desk", "Weekly roundup 12", "Our sponsors, thanked"].map((t, i) => `<item><title>${t}</title><link>http://localhost/mute-${i}.html</link><pubDate>${day}</pubDate></item>`).join("");
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Mute Notes</title><link>http://localhost/</link>${items}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  try {
    await ore("feed", "follow", feed);
    await page.evaluate(() => (localStorage.setItem("ore.feed.show", "unread"), localStorage.setItem("ore.feed.view", "recent")));
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = (t: string) => page.locator(".row.post", { hasText: t });
    const shown = async (t: string) => (await post(t).count()) > 0;
    await post("Sponsored: a standing desk").waitFor();
    // From the post he doesn't want, in Recent, where no feed header is.
    await post("Sponsored: a standing desk").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mute words in Mute Notes…" }).click();
    const box = page.getByRole("dialog", { name: "Mute words in Mute Notes" });
    const field = box.getByPlaceholder("Mute a word or phrase…");
    await until("the field has the keys", () => field.evaluate((el) => el === document.activeElement));
    await page.keyboard.type("sponsored");
    await page.keyboard.press("Enter");
    await until("its post goes, the others stay: sponsors is another word", async () => !(await shown("Sponsored: a standing desk")) && (await shown("Our sponsors, thanked")) && (await shown("Pricing a course")));
    await page.getByText("Muted “sponsored” in Mute Notes").first().waitFor();
    await until("the list stays open on the word, ticked", async () => (await box.getByRole("option", { name: "sponsored" }).getAttribute("aria-checked")) === "true");
    await page.keyboard.type("Weekly  roundup");
    await page.keyboard.press("Enter");
    await until("a phrase mutes too", async () => !(await shown("Weekly roundup 12")));
    if (!((await ore("feed")) as { feeds: { title: string; mute?: string[] }[] }).feeds.some((f) => f.title === "Mute Notes" && f.mute?.join("|") === "sponsored|Weekly roundup")) throw new Error("the words were not saved to the feed");
    // ⌘Z from inside the list takes back the last word only.
    await page.keyboard.press("Meta+KeyZ");
    await until("⌘Z brings the roundup back", async () => (await shown("Weekly roundup 12")) && !(await shown("Sponsored: a standing desk")));
    await page.keyboard.press("Escape");
    await until("Esc closes it and the list has the keys", () => page.evaluate(() => !document.querySelector(".mute-words") && !!document.activeElement?.matches(".feed-list")));
    // By feed: the feed's own menu opens the same list; picking the word takes it off.
    await page.getByRole("button", { name: "Recent" }).click();
    await page.getByRole("menuitemradio", { name: "By feed" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("rowgroup", { name: "Mute Notes" }).locator(".feed-head").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mute words…" }).click();
    await box.getByRole("option", { name: "sponsored" }).click();
    await until("unmuted, the post is back", () => shown("Sponsored: a standing desk"));
    await page.getByText("Unmuted “sponsored” in Mute Notes").first().waitFor();
    await page.keyboard.press("Escape");
  } finally {
    await page.evaluate(() => (localStorage.removeItem("ore.feed.show"), localStorage.removeItem("ore.feed.view")));
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("Feed: hovering a post shows the AI's line on what it would teach him, and goes as the pointer leaves; a post with no line shows nothing (D384)", async (page) => {
  const day = new Date(Date.now() - 864e5).toUTCString();
  const items = ["Pricing a course", "Office hours"].map((t, i) => `<item><title>${t}</title><link>http://localhost/teach-${i}.html</link><pubDate>${day}</pubDate></item>`).join("");
  const server = Bun.serve({ port: 0, fetch: () => new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Teach Notes</title><link>http://localhost/</link>${items}</channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const feed = `http://localhost:${server.port}/feed.xml`;
  const cache = join(LIB, ".index", "feed-teach.json");
  try {
    await ore("feed", "follow", feed);
    // The lines as the background run leaves them (no AI runs here): one post has a line, the other was asked about and has none.
    const ai = { vendor: "claude", model: "test", prompt_version: "teach-line@1" };
    const at = new Date().toISOString();
    writeFileSync(cache, JSON.stringify({ lines: { "http://localhost/teach-0.html": { line: "How to pick a first price from three small tests", ai, at }, "http://localhost/teach-1.html": { line: "", ai, at } } }));
    await page.evaluate(() => (localStorage.setItem("ore.feed.show", "unread"), localStorage.setItem("ore.feed.view", "recent")));
    await page.getByRole("button", { name: /^Feed/ }).click();
    const post = (t: string) => page.locator(".row.post", { hasText: t });
    await post("Pricing a course").waitFor();
    const hint = page.locator(".hint", { hasText: "How to pick a first price from three small tests" });
    if ((await post("Pricing a course").innerText()).includes("How to pick")) throw new Error("the line is written on the row itself");
    await post("Pricing a course").locator(".post-title").hover();
    await hint.waitFor();
    // It lies over the row above and lets the pointer through, so it never blocks the next post.
    await post("Office hours").locator(".post-title").hover();
    await until("the line goes with the pointer", async () => (await hint.count()) === 0);
    await page.waitForTimeout(700);
    if (await page.locator(".hint.through").count()) throw new Error("a post with no line shows a hint");
    // The row still opens its menu by right-click under the hint's wrapper.
    await post("Pricing a course").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mark read" }).waitFor();
    await page.keyboard.press("Escape");
  } finally {
    rmSync(cache, { force: true });
    await page.evaluate(() => (localStorage.removeItem("ore.feed.show"), localStorage.removeItem("ore.feed.view")));
    await ore("feed", "unfollow", feed).catch(() => {});
    server.stop(true);
  }
});

journey("Feed: an OPML file follows its feeds with one Undo; an Undo whose writes fail says so and leaves them followed, and a second Undo takes them off (D377, F986)", async (page) => {
  const stamp = Date.now();
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const n = new URL(r.url).pathname.match(/f(\d)/)?.[1] ?? "0";
    return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>List ${n} ${stamp}</title><link>http://localhost/</link><item><title>Post ${n} ${stamp}</title><link>http://localhost:${server.port}/p${n}.html</link><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
  } });
  const urls = [1, 2].map((n) => `http://localhost:${server.port}/f${n}.xml`);
  const opml = join(tmpdir(), `list-${stamp}.opml`);
  writeFileSync(opml, `<?xml version="1.0"?><opml version="2.0"><head><title>Mine</title></head><body>${urls.map((u, i) => `<outline type="rss" text="Mine ${i + 1}" xmlUrl="${u}"/>`).join("")}</body></opml>`);
  const followed = async () => urls.filter((u) => { try { return readFileSync(join(LIB, "feeds.yaml"), "utf8").includes(u); } catch { return false; } }).length;
  try {
    await page.evaluate((p) => ((window as unknown as { __ORE_PICK: string[] }).__ORE_PICK = [p]), opml);
    await page.keyboard.press("Meta+o");
    await page.getByText("Following 2 feeds").first().waitFor();
    await until("both feeds are followed", async () => (await followed()) === 2);
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = { "feed unfollow": "The disk is read-only" }));
    await page.locator("body").click({ position: { x: 5, y: 400 } });
    await page.keyboard.press("Meta+z");
    await page.getByText("The disk is read-only").first().waitFor();
    if (await page.getByText("Undone: Following 2 feeds").count()) throw new Error("an Undo whose writes all failed said it was done");
    if ((await followed()) !== 2) throw new Error("the feeds aren't followed after a failed Undo");
    await page.evaluate(() => ((window as unknown as { __ORE_FAIL: Record<string, string> }).__ORE_FAIL = {}));
    await page.keyboard.press("Meta+z");
    await until("a second Undo unfollows both", async () => (await followed()) === 0);
  } finally {
    await page.evaluate(() => void delete (window as unknown as { __ORE_PICK?: string[] }).__ORE_PICK);
    server.stop(true);
  }
});

// F1050 (Tyler, 2026-11-30): a blog's link pasted into ⌘K offered only "Ask your library: <link>".
journey("⌘K: a blog's link leads with Follow, an article's with Add as a source, and neither offers Ask; a new follow lists its newest posts though they are a month old", async (page) => {
  const old = new Date(Date.now() - 40 * 864e5).toUTCString();
  const article = `<html><head><title>A linked post</title></head><body><article><h1>A linked post</h1>${"<p>Spacing beats cramming, as study after study has found over many decades of work.</p>".repeat(8)}</article></body></html>`;
  const server: ReturnType<typeof Bun.serve> = Bun.serve({ port: 0, fetch: (r: Request): Response => {
    const path = new URL(r.url).pathname;
    if (path === "/feed.xml") return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>Link Notes</title><link>http://localhost:${server.port}/</link><item><title>A month-old post</title><link>http://localhost:${server.port}/old.html</link><pubDate>${old}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } });
    if (path === "/") return new Response(`<html><head><title>Link Notes</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body>A blog</body></html>`, { headers: { "content-type": "text/html" } });
    return new Response(article, { headers: { "content-type": "text/html" } });
  } });
  const site = `http://localhost:${server.port}/`;
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const rows = () => palette.locator("[cmdk-item]").allTextContents();
  try {
    await page.keyboard.press("Meta+k");
    await palette.locator("input").fill(`${site}?reading=1#posts`);
    await until("Follow names the feed and what it holds, above Add as a source", async () => /^Follow Link Notes1 post.*\|Add as a source$/.test((await rows()).join("|")));
    if ((await rows()).some((r) => /Ask your library/.test(r))) throw new Error("a link is offered to Ask your library");
    await page.keyboard.press("Enter");
    await page.getByText(/^Following Link Notes/).first().waitFor();
    await page.getByRole("button", { name: /^Feed/ }).click();
    await page.locator(".row.post", { hasText: "A month-old post" }).waitFor();
    // An article: adding it is what ↵ does, and its blog can be followed from the row below.
    await page.keyboard.press("Meta+k");
    await palette.locator("input").fill(`${site}linked.html`);
    await until("Add as a source leads, Follow joins below", async () => /^Add as a source\|Follow Link Notes/.test((await rows()).join("|")));
    await page.keyboard.press("Enter");
    await until("the article is in the library", async () => ((await ore("ls")) as { title: string }[]).some((i) => i.title === "A linked post"));
    // Typing the word finds the box that follows a link.
    await page.keyboard.press("Meta+k");
    await palette.locator("input").fill("follow");
    await palette.locator("[cmdk-item]", { hasText: "Follow a feed…" }).click();
    await page.getByRole("dialog", { name: "Follow a feed" }).waitFor();
    await page.keyboard.press("Escape");
    // F1052: what opened the box (the palette) is gone, and the keys still have a place.
    await page.getByRole("dialog", { name: "Follow a feed" }).waitFor({ state: "detached" });
    await until("the box left with Esc gives the keys to the screen, not <body>", () => page.evaluate(() => document.activeElement !== document.body));
  } finally {
    await ore("feed", "unfollow", `${site}feed.xml`).catch(() => {});
    server.stop(true);
  }
});

journey("feed: a slow first read says it is opening, and Try again says it is trying while its read is out (real-use round 6)", async (page) => {
  type W = { __ORE_FAIL?: Record<string, string> };
  // Every read is held, not only the first: leaving the Feed asks it to read again once the post he left is put
  // away, and that second read, answered while the first was still held, drew the Feed before the line (F1066).
  const letGo = async () => {
    await page.evaluate(() => void delete (window as unknown as { __ORE_HOLD?: Record<string, unknown> }).__ORE_HOLD?.feed);
    await release(page, "feed");
  };
  await page.keyboard.press("Meta+1");
  await hold(page, "feed", 8);
  await page.keyboard.press("Meta+3");
  await until("the feed's read is out", () => isHeld(page, "feed"));
  await page.getByText("Opening your feeds…").waitFor();
  await letGo();
  await page.getByText("Opening your feeds…").waitFor({ state: "detached" });
  // It fails, and he tries again on a slow line.
  await page.keyboard.press("Meta+1");
  await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { feed: "The network is down." }));
  await page.keyboard.press("Meta+3");
  const again = page.getByRole("button", { name: "Try again" });
  await again.waitFor();
  await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
  await hold(page, "feed", 8);
  await again.click();
  await page.getByRole("button", { name: "Trying again…" }).waitFor();
  await letGo();
  await page.getByRole("alert").filter({ hasText: "The network is down." }).waitFor({ state: "detached" });
});

journey("feed: Check for new posts is in the Feed's view menu, and a check that fails stays said with Try again (real-use rounds 8 to 13)", async (page) => {
  type W = { __ORE_FAIL?: Record<string, string> };
  await page.keyboard.press("Meta+1");
  await page.keyboard.press("Meta+3");
  const menu = page.locator(".list-bar .view-menu");
  await menu.waitFor();
  const calls = oreCalls(page);
  try {
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { "feed --refresh": "The network is down." }));
    await menu.click();
    await page.getByRole("menuitem", { name: "Check for new posts" }).click();
    const said = page.getByRole("alert").filter({ hasText: "Couldn’t check for new posts: The network is down." });
    await said.waitFor();
    // Said in the Feed until a check works, not in a toast that goes: the posts he has stay under it.
    await page.waitForTimeout(600);
    await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
    const before = calls.calls.filter((c) => c[0] === "feed" && c.includes("--refresh")).length;
    await said.getByRole("button", { name: "Try again" }).click();
    await said.waitFor({ state: "detached" });
    if (calls.calls.filter((c) => c[0] === "feed" && c.includes("--refresh")).length !== before + 1) throw new Error("Try again did not check the feeds");
  } finally {
    await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
  }
});

journey("feed: ⌘K finds the view menu's Check for new posts, and it checks the feeds (F1207)", async (page) => {
  await page.keyboard.press("Meta+1");
  await page.keyboard.press("Meta+3");
  await page.locator(".list-bar .view-menu").waitFor();
  const calls = oreCalls(page);
  const checks = () => calls.calls.filter((c) => c[0] === "feed" && c.includes("--refresh")).length;
  await page.waitForTimeout(500);
  const before = checks();
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("Check for new posts");
  await page.locator("[cmdk-item]", { hasText: "Check for new posts" }).first().waitFor();
  await page.keyboard.press("Enter");
  await until("Check for new posts from ⌘K checks the feeds", async () => checks() === before + 1);
});

// F1622
journey("Feed: a saved post stays readable while the library is checked and after a failed check", async (page) => {
  const site = Bun.serve({ port: 0, fetch: () => new Response(`<rss version="2.0"><channel><title>Offline</title><link>http://localhost/</link><item><title>Read this offline</title><link>http://localhost/held-feed</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`, { headers: { "content-type": "application/rss+xml" } }) });
  const url = `http://localhost:${site.port}/feed.xml`;
  type W = { __ORE_HOLD?: Record<string, string[]>; __ORE_FAIL?: Record<string, string> };
  try {
    await ore("feed", "follow", url);
    await ore("ls", "--all");
    await page.keyboard.press("Meta+1");
    await page.evaluate(() => void ((window as unknown as W).__ORE_HOLD = { feed: Array(8).fill("manual"), "feed --cached": [] }));
    await page.keyboard.press("Meta+3");
    await until("checking which posts are already sources", () => isHeld(page, "feed"));
    const row = page.locator(".row.post", { hasText: "Read this offline" });
    await row.waitFor({ timeout: 3500 });
    await page.evaluate(() => void delete (window as unknown as W).__ORE_HOLD);
    await release(page, "feed");
    await page.keyboard.press("Meta+1");
    await page.evaluate(() => void ((window as unknown as W).__ORE_FAIL = { feed: "Library read failed.", "feed --cached": "" }));
    await page.keyboard.press("Meta+3");
    await page.getByRole("alert").filter({ hasText: "Library read failed." }).waitFor();
    await row.waitFor({ timeout: 3500 });
    await page.evaluate(() => void delete (window as unknown as W).__ORE_FAIL);
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("alert").filter({ hasText: "Library read failed." }).waitFor({ state: "detached" });
    await row.waitFor();
  } finally {
    await page.evaluate(() => { delete (window as unknown as W).__ORE_HOLD; delete (window as unknown as W).__ORE_FAIL; });
    await release(page, "feed");
    await ore("feed", "unfollow", url).catch(() => {});
    site.stop(true);
  }
});
