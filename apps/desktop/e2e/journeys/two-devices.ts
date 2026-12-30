// The Mac and the iPhone open at once on one library (D222): the journey's page is the Mac, `phoneOnMacLibrary()` the
// phone, and both write the same folder, as both apps do on his iCloud library.
import { type Page } from "playwright";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { phoneFeedSite } from "../../scripts/mock/phone-shell";
import { testSyncEnv } from "../../scripts/mock/sync-env";
import { AGENTS, TESTING, FIXTURES, journey, LIB, ore, openSource, phoneOnMacLibrary, phoneReaderReady, phoneSource, phoneTab, press, skillSheet, tap, until } from "../harness";

const STORY = "The Story Spine";
const idOf = async (title: string) => ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === title)!.id;
const noteOf = async (id: string) => ((await ore("notes", id)) as { text: string }).text;

/** The phone's writes, in the folder. */
const phoneSaved = (phone: Page) => until("the phone's writes are in the folder", () => phone.evaluate(async (fs) => (await import(fs)).syncState().unsent === 0, "/src/phone/fs.ts"));
/** Until the phone's last scan is older than `fresh`'s spacing, so its next command reads the folder first. */
const scanDue = (phone: Page) => until("the phone's next command scans the folder", () => phone.evaluate(async (fs) => { const m = await import(fs); return Date.now() - m.syncState().scanned >= m.FRESH_MS; }, "/src/phone/fs.ts"), 3000);
/** An `ore` command run in the phone's own core, as its screens run them. */
const phoneOre = (phone: Page, ...args: string[]) => phone.evaluate(async ([core, args]) => (await import(core!)).run(args, null), ["/src/phone/core.ts", args] as const);

journey("two devices: a note line the Mac wrote is kept when the phone, open on that note, types in it before its next scan (F765)", async (mac) => {
  const id = await idOf(AGENTS);
  const phone = await phoneOnMacLibrary();
  try {
    await phoneSource(phone, AGENTS);
    await tap(phone, phone.locator(".phone-tools button").filter({ hasText: "Note" }));
    const note = phone.locator(".phone-reader [contenteditable=true]").first();
    await note.waitFor();
    // The Mac writes a line in the source note. The phone, on screen, scans the folder only every 30 s.
    await openSource(mac, AGENTS);
    await mac.locator(".note-editor [contenteditable=true]").first().click();
    await mac.keyboard.type("Mac wrote this line");
    await until("the Mac's line is saved", async () => (await noteOf(id)).includes("Mac wrote this line"), 8000);
    // A scan more than a second old is read again before the phone's next command (fs.ts `fresh`).
    await scanDue(phone);
    await note.click();
    await phone.keyboard.type("Phone typed this");
    await phoneSaved(phone);
    await until("the folder's note keeps both lines", async () => /Mac wrote this line[\s\S]*Phone typed this|Phone typed this[\s\S]*Mac wrote this line/.test(await noteOf(id)), 8000);
  } finally {
    await phone.close();
  }
});

journey("two devices: a rename and an archive made on the Mac aren't undone by the phone's next tap on that source (F765)", async (mac) => {
  const { id, path } = ((await ore("ls")) as { id: string; title: string; path: string }[]).find((i) => i.title === STORY)!;
  const phone = await phoneOnMacLibrary();
  try {
    await phone.locator(".home-read").first().waitFor();
    // After an idle second, Search should still be able to preview a listed source without a
    // folder scan. The next write must still see any changes the Mac has made.
    // Home's own reads may scan in the same moment, so a scan counts against the preview only when every one brings it.
    const preview = () => phone.evaluate(async ([core, fs, path]) => {
      const [{ run }, { syncState }] = await Promise.all([import(core!), import(fs!)]);
      const before = syncState().scanned;
      const [opening] = await run(["excerpt", path], null);
      return { opening, scanned: syncState().scanned !== before };
    }, ["/src/phone/core.ts", "/src/phone/fs.ts", path] as const);
    for (let n = 1; ; n++) {
      await scanDue(phone);
      const { opening, scanned } = await preview();
      if (opening?.id !== id || !opening.text) throw new Error("missing phone preview for the listed source");
      if (!scanned) break;
      if (n === 3) throw new Error("previewing one source scanned the whole folder");
    }
    // On the Mac: renamed, then archived, while the phone shows Today.
    await ore("edit", id, "--title", "Spine, renamed on the Mac");
    await ore("archive", id);
    await mac.reload();
    await scanDue(phone);
    // On the phone: Pin, which writes the same source.md.
    await phoneOre(phone, "pin", id);
    await phoneSaved(phone);
    const shown = (await ore("show", id)) as { title: string; archived_at?: string; pinned_at?: string };
    if (shown.title !== "Spine, renamed on the Mac") throw new Error(`the phone's write put the title back to “${shown.title}”`);
    if (!shown.archived_at) throw new Error("the phone's write brought the archived source back");
    if (!shown.pinned_at) throw new Error("the phone's pin was lost");
  } finally {
    await ore("archive", id, "--undo").catch(() => {});
    await phone.close();
  }
});

// F1661, F1662, F1666
// F1733
journey("two devices: a shared file opens on the iPhone before a stalled sync returns and survives turning sync off", async () => {
  // The phone's native tests cover the App Group move and durable choice. Here the shell hands over
  // a real inbox item and a local folder. A sync that can't reach Ore Cloud never answers.
  const phone = await phoneOnMacLibrary(`
    const shell = window.__TAURI_INTERNALS__, native = shell.invoke;
    const syncing = () => !sessionStorage.getItem("off");
    shell.invoke = async (cmd, args, opts) => {
      if (cmd === "library_dir") return { ...await native(cmd), local: true, syncing: syncing() };
      if (cmd === "sync_key") return syncing() ? "0".repeat(52) : null;
      if (cmd === "sync_set_key") {
        document.body.dataset.changing = "yes";
        await new Promise(resolve => addEventListener("finish-switch", resolve, { once: true }));
        if (args.code) {
          if (sessionStorage.getItem("joined")) throw new Error("Retried the key instead of the last save");
          sessionStorage.setItem("joined", "yes");
          sessionStorage.removeItem("off");
        } else sessionStorage.setItem("off", "yes");
        return true;
      }
      if (cmd === "library_apply" && document.body.dataset.diskFull) throw new Error("Disk full");
      if (cmd === "sync_call") { document.body.dataset.stalled = "yes"; return new Promise(() => {}); }
      if (cmd === "http_fetch") throw new Error("Offline");
      if (cmd === "cloud_signed_in") return true;
      if (cmd === "share_inbox") {
        const ready = !!document.body.dataset.shared;
        delete document.body.dataset.shared;
        return Number(ready);
      }
      return native(cmd, args, opts);
    };
  `);
  try {
    await phone.locator('body[data-stalled="yes"]').waitFor();
    const file = join(FIXTURES, "math-note.md");
    await $`bun ${join(import.meta.dir, "../../../../packages/cli/src/ore.ts")} inbox --add-file ${file} --json`
      .env({ ...process.env, ...testSyncEnv(LIB), ORE_LIBRARY: LIB, ORE_DEVICE: "iphone", ORE_NO_ENRICH: "1" }).quiet();
    await phone.evaluate(() => {
      document.body.dataset.shared = "yes";
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    });
    await phoneSource(phone, "Memory models");
    await phone.locator(".phone-reader .doc").getByText("This line ends the note.").waitFor();
    await phoneSaved(phone);
    await tap(phone, phone.locator(".phone-back").first());
    await phoneTab(phone, "Today");
    await tap(phone, phone.getByRole("button", { name: "Settings", exact: true }));
    const change = async (name: "Turn off" | "Join") => {
      const button = phone.getByRole("button", { name, exact: true });
      await tap(phone, button);
      await phone.locator('body[data-changing="yes"]').waitFor();
      const disabled = [button, phone.locator(".phone-back").first(), phone.getByRole("button", { name: "Sign out" })];
      if (name === "Join") disabled.push(phone.locator("#sync-code"));
      for (const control of disabled) if (!(await control.isDisabled())) throw new Error(`${name} left ${await control.innerText()} enabled`);
      await phone.getByRole("status").filter({ hasText: name === "Join" ? "Turning on" : "Turning off" }).waitFor({ timeout: 1800 });
      if (name === "Join") await phone.evaluate(async (fs) => {
        document.body.dataset.diskFull = "yes";
        (await import(fs)).writeFileSync("/lib/skills/ai/last-edit.md", "Last line during Join");
      }, "/src/phone/fs.ts");
      await phone.evaluate(() => window.dispatchEvent(new Event("finish-switch")));
    };
    await change("Turn off");
    await phone.getByRole("button", { name: "Turn on", exact: true }).waitFor();
    await phone.getByRole("searchbox", { name: "Search settings" }).fill("icloud");
    if (await phone.getByRole("listitem").filter({ hasText: "Library" }).count()) throw new Error("Settings search offers an iCloud row on a local phone");
    await phone.getByRole("searchbox", { name: "Search settings" }).fill("");
    if (await phone.locator(".phone-settings h2").filter({ hasText: "iCloud" }).count()) throw new Error("A local phone showed iCloud after turning sync off");
    await tap(phone, phone.locator(".phone-back").first());
    await phoneSource(phone, "Memory models");
    const saved = (await phoneOre(phone, "ls")).filter((s: { title: string }) => s.title === "Memory models");
    if (saved.length !== 1 || (await phoneOre(phone, "inbox")).length) throw new Error("A share replayed or is still in the inbox after restart");
    await tap(phone, phone.locator(".phone-back").first());
    await phoneTab(phone, "Today");
    await phoneOre(phone, "inbox", "--add", "http://127.0.0.1:1/reading");
    await phone.evaluate(() => {
      document.body.dataset.shared = "yes";
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    });
    const waiting = phone.locator(".phone-waiting").filter({ hasText: "127.0.0.1" });
    await waiting.getByRole("button", { name: "Try again" }).waitFor();
    if (/your Mac/i.test(await waiting.innerText())) throw new Error("A local share promised delivery to the Mac while sync was off");
    await tap(phone, waiting.getByRole("button", { name: "Remove" }));
    await waiting.waitFor({ state: "hidden" });
    await tap(phone, phone.getByRole("button", { name: "Settings", exact: true }));
    await tap(phone, phone.getByRole("button", { name: "Turn on", exact: true }));
    await phone.locator("#sync-code").fill("0".repeat(52));
    await change("Join");
    const retry = phone.getByRole("button", { name: "Try again", exact: true });
    await retry.waitFor();
    if (!(await phone.locator(".phone-back").first().isDisabled())) throw new Error("Join allowed more edits before restarting");
    await phone.evaluate(() => { delete document.body.dataset.diskFull; });
    await tap(phone, retry);
    await phone.getByRole("button", { name: "Turn off", exact: true }).waitFor();
    const last = await phone.evaluate(async (fs) => (await import(fs)).readFileSync("/lib/skills/ai/last-edit.md", "utf8"), "/src/phone/fs.ts");
    if (last !== "Last line during Join") throw new Error("Restart discarded the last edit");
  } finally {
    await phone.close();
  }
});

// F1693, F1727, F1728
// F1729, F1730, F1788
// F1789
journey("two devices: an article the scan couldn't check holds only itself, and Try again reads it locally", async () => {
  const source = ((await ore("ls")) as { id: string; title: string }[]).find((i) => i.title === TESTING)!;
  const phone = await phoneOnMacLibrary(`
    const bridge = window.__TAURI_INTERNALS__, invoke = bridge.invoke;
    const scanGate = new Promise(done => addEventListener("release-scan", done, { once: true }));
    bridge.invoke = async (cmd, ...args) => {
      const out = await invoke(cmd, ...args);
      if (cmd === "library_scan" && sessionStorage.getItem("holdScan")) await scanGate;
      if (cmd === "library_scan" && sessionStorage.getItem("scanInterrupted")) {
        await scanGate;
        throw new Error("Local read interrupted");
      }
      if (cmd === "library_scan" && sessionStorage.getItem("missingReviews")) {
        out.files = out.files.filter(([p]) => !p.startsWith("reviews/"));
        out.blocked = ["reviews"];
      }
      if (cmd === "library_scan" && !sessionStorage.getItem("arrived")) {
        const file = out.files.find(([p]) => p.endsWith("-${source.id}/doc.md"));
        if (!file) throw new Error("missing fixture");
        if (sessionStorage.getItem("blocked")) {
          const folder = file[0].slice(0, -"/doc.md".length);
          out.files = out.files.filter(([p]) => !p.startsWith(folder + "/"));
          out.blocked = [folder];
        } else {
          out.files = out.files.filter((f) => f !== file);
          out.blocked = [...(out.blocked ?? []), file[0]];
        }
      }
      return out;
    };
  `);
  try {
    await phoneTab(phone, "Sources");
    const row = (name: string) => phone.locator(".phone-sources button").filter({ hasText: name });
    await row(AGENTS).waitFor({ timeout: 4500 });
    const retry = phone.getByRole("button", { name: "Try again", exact: true });
    await retry.waitFor({ timeout: 3000 });
    const message = await phone.getByRole("alert").filter({ hasText: /on this iPhone/ }).innerText();
    if (message.includes(source.id) || /Finder/.test(message)) throw new Error("the phone showed a file path or Mac instructions");
    if (await row(TESTING).count()) throw new Error("an unavailable article was listed as ready");
    await phone.evaluate(() => {
      sessionStorage.setItem("arrived", "yes");
      sessionStorage.setItem("holdScan", "yes");
    });
    await tap(phone, retry);
    const listCheck = phone.getByRole("button", { name: "Checking…" });
    await listCheck.waitFor();
    // F1799: Sources announces the held local read.
    const listStatus = await listCheck.locator('[role="status"]').isVisible();
    await phone.evaluate(() => {
      sessionStorage.removeItem("holdScan");
      dispatchEvent(new Event("release-scan"));
    });
    await row(TESTING).waitFor({ timeout: 3500 });
    await retry.waitFor({ state: "detached" });
    await phoneSource(phone, TESTING);
    await tap(phone, phone.locator(".phone-tools button").filter({ hasText: "Note" }));
    const note = phone.locator(".phone-reader [contenteditable=true]").first();
    await note.waitFor();
    await phone.evaluate(() => {
      sessionStorage.removeItem("arrived");
      sessionStorage.setItem("blocked", "yes");
    });
    await phone.reload();
    const alert = phone.locator(".phone-reader [role=alert]");
    await alert.waitFor({ timeout: 3500 });
    if (/back to sources|Finder/i.test(await alert.innerText())) throw new Error("The phone reader showed Mac instructions");
    // Sources, behind the reader, has said so too, on the source's row when it still knows its title from last time: the
    // reader's Try again takes that back as well, as he sees on going Back (its rows wait for that behind the reader).
    const said = phone.locator(".phone-root").getByText(/could not be read on this iPhone|^Unavailable$/).first();
    await said.waitFor({ state: "attached" });
    await phone.evaluate(() => sessionStorage.setItem("arrived", "yes"));
    const again = alert.getByRole("button", { name: "Try again" });
    const target = (await again.boundingBox())!;
    if (target.height < 44 || target.width < 44) throw new Error(`Reader Try again measures ${target.width} × ${target.height} pt`);
    const text = await alert.locator("p").evaluate((p) => getComputedStyle(p).color);
    const ink = await phone.locator(".phone-source > .phone-bar").evaluate((bar) => getComputedStyle(bar).color);
    if (text !== ink) throw new Error(`The reader's message uses ${text} on a page with ${ink} text`);
    await tap(phone, again);
    await note.waitFor();
    await tap(phone, phone.locator(".phone-source .phone-back"));
    await tap(phone, phone.locator(".phone-source .phone-back"));
    await said.waitFor({ state: "detached" });

    // A saved Review this source needs the same confirmation before it's discarded.
    await phone.evaluate((id) => {
      sessionStorage.removeItem("arrived");
      localStorage.setItem("ore-phone-place", JSON.stringify({ tab: "sources", review: { pick: null, source: id } }));
    }, source.id);
    await phone.reload();
    await retry.waitFor();
    await phone.evaluate(() => sessionStorage.setItem("arrived", "yes"));
    await tap(phone, retry);
    await phone.locator(".phone-full .review #review-check").waitFor({ timeout: 3500 });

    // With a saved source row, it is Review itself that offers Try again. Reach that
    // control even on a fast reload where the disposable index didn't finish saving.
    await phone.evaluate(() => sessionStorage.setItem("missingReviews", "yes"));
    await phone.reload();
    const reviewRetry = phone.locator(".review").getByRole("button", { name: "Try again" });
    await reviewRetry.waitFor();
    await phone.evaluate(() => sessionStorage.setItem("scanInterrupted", "yes"));
    await tap(phone, reviewRetry);
    const checking = phone.locator(".review").getByRole("button", { name: "Checking…" });
    await checking.waitFor();
    // F1802: Review announces the held local read.
    const reviewStatus = await checking.locator('[role="status"]').isVisible();
    if (await checking.isEnabled()) throw new Error("Another retry could interrupt the local read");
    await phone.evaluate(() => dispatchEvent(new Event("release-scan")));
    await phone.locator(".review .err").filter({ hasText: "Local read interrupted" }).waitFor({ timeout: 3500 });
    const hit = (await reviewRetry.boundingBox())!;
    if (hit.height < 44 || hit.width < 44) throw new Error(`Review Try again measures ${hit.width} × ${hit.height} pt`);
    await phone.evaluate(() => {
      sessionStorage.removeItem("scanInterrupted");
      sessionStorage.removeItem("missingReviews");
    });
    await tap(phone, reviewRetry);
    await phone.locator(".phone-full .review #review-check").waitFor({ timeout: 3500 });
    if (!listStatus || !reviewStatus) throw new Error(`Local read status missing: Sources=${listStatus}, Review=${reviewStatus}`);

    // Today needs the same recovery before the learner starts a review.
    await phone.evaluate(() => {
      sessionStorage.setItem("missingReviews", "yes");
      localStorage.removeItem("ore-phone-place");
    });
    await phone.reload();
    const today = phone.locator(".home");
    const againToday = today.getByRole("button", { name: "Try again", exact: true });
    await againToday.waitFor();
    const area = (await againToday.boundingBox())!;
    const why = await today.getByRole("alert").innerText();
    const problems: string[] = [];
    if (area.width < 44 || area.height < 44) problems.push(`Today Try again measures ${area.width} × ${area.height} pt`);
    // F1800
    if (!/review history/i.test(why)) problems.push(`Today didn't name the unavailable review history: ${why}`);
    await phone.evaluate(() => {
      sessionStorage.removeItem("missingReviews");
      sessionStorage.setItem("holdScan", "yes");
    });
    await tap(phone, againToday);
    const retrying = today.getByRole("button", { name: "Trying again…" });
    await retrying.waitFor();
    // F1801
    if (await retrying.isEnabled() || !await retrying.getByRole("status").isVisible()) problems.push("Today needs a single, announced retry");
    await phone.evaluate(() => {
      sessionStorage.removeItem("holdScan");
      dispatchEvent(new Event("release-scan"));
    });
    await today.getByRole("button", { name: "Start review" }).waitFor({ timeout: 3500 });
    if (problems.length) throw new Error(problems.join(", "));
  } finally {
    await phone.close();
  }
});

// F1888, F1919, F1940
journey("two devices: the phone shows the last Sources list during a slow read, then shows the Mac edit", async () => {
  const { createItem, findItem, updateItemMeta } = await import("../../../../packages/core/src/items");
  const lib = { root: LIB };
  const id = await idOf(AGENTS);
  const original = findItem(lib, id).meta;
  const edited = "Ω Renamed on the Mac while Ore was closed";
  const ready = await idOf(TESTING);
  const url = "https://example.org/field/rss.xml";
  const publication = `<rss version="2.0"><channel><title>Field Notes</title><link>https://example.org/field/</link>
    <item><title>Spring planting</title><link>https://example.org/field/spring</link></item>
    <item><title>Winter planting</title><link>https://example.org/field/winter</link></item>
    <item><title>Autumn planting</title><link>https://example.org/field/autumn</link></item>
    <item><title>Summer planting</title><link>https://example.org/field/summer</link></item>
  </channel></rss>`;
  const phone = await phoneOnMacLibrary(`
    ${phoneFeedSite({ url, publication })}
    const shell = window.__TAURI_INTERNALS__, native = shell.invoke;
    const held = new Promise(resolve => window.releaseRead = resolve);
    const delayed = path => path.endsWith("-${id}/doc.md");
    shell.invoke = async (cmd, args, opts) => {
      if (!sessionStorage.getItem("hold")) return native(cmd, args, opts);
      // Hold only reads that actually need the slow document. The other
      // article is in the same native batch on this small library.
      if (cmd === "library_read" && args.paths.some(delayed)) {
        window.readingFiles = true;
        await held;
        window.readingFiles = false;
      }
      // The first attempt to open just the selected article fails. Try
      // again should read it afresh without waiting for the unrelated file.
      if (cmd === "library_read" && !window.tried && args.paths.every(p => p.includes("-${ready}/"))) {
        window.tried = true;
        return args.paths.map(() => null);
      }
      if (cmd === "library_apply" && window.readingFiles) window.wroteEarly = true;
      return native(cmd, args, opts);
    };
  `);
  const row = (name: string) => phone.locator(".phone-sources button").filter({ hasText: name });
  try {
    await phone.locator(".home-go").waitFor();
    await phoneTab(phone, "Sources");
    await row(AGENTS).waitFor();
    await until("the phone saved the first index", () => phone.evaluate(async (path) => {
      const { openStore, stored } = await import(path);
      const db = await openStore("ore-phone-index");
      try { return !!(await stored(db, "last")); } finally { db.close(); }
    }, "/src/phone/device-store.ts"));
    await phoneOre(phone, "feed", "follow", url);
    await phoneSaved(phone);
    await phone.evaluate(async (fs) => (await import(fs)).saved(), "/src/phone/fs.ts");
    await updateItemMeta(lib, id, m => ({ ...m, title: edited, url: "https://example.org/field/summer" }));
    const saved = await createItem(lib, { type: "article", title: "Archived planting", url: "https://example.org/field/autumn", body: "Fall planting tips." });
    await ore("archive", saved.meta.id);
    await ore("feed", "read", "https://example.org/field/winter");
    // F1924: reopen Today first, then ask for a list.
    await phoneTab(phone, "Today");
    await phone.evaluate(() => { sessionStorage.hold = "1"; sessionStorage.offline = "1"; });
    await phone.reload();
    await phone.waitForFunction(() => (window as Window & { readingFiles?: boolean }).readingFiles);
    if (await phone.getByRole("button", { name: "Today", exact: true }).getAttribute("aria-current") !== "page") throw new Error("didn't reopen Today");
    await phoneTab(phone, "Sources");
    await row(AGENTS).waitFor({ timeout: 3500 });
    if (await row(edited).count()) throw new Error("the phone applied an edit through a held read");
    // F1902: read the other article, including the highlights on disk.
    const answered: string[] = [];
    const pending = Promise.all([["skills"], ["today"], ["show", id, "--annotations"], ["feed"]].map((args) =>
      phoneOre(phone, ...args).catch(String).finally(() => answered.push(args[0]!))));
    // A request to try a failed read again must not take the write queue
    // while the first scan is still waiting on that same file.
    await phone.evaluate(async (core) => { void (await import(core)).rereadLocal(); }, "/src/phone/core.ts");
    // F1923: use downloaded posts and today's read marks even while offline.
    await phoneTab(phone, "Feed");
    const posts = phone.locator(".phone-feed .phone-post");
    await posts.filter({ hasText: "Spring planting" }).waitFor({ timeout: 3500 });
    if (await posts.filter({ hasText: "Winter planting" }).count()) throw new Error("the phone ignored what the Mac read");
    const returned = await posts.filter({ hasText: /Autumn planting|Summer planting/ }).allInnerTexts();
    if (returned.length) throw new Error("Saved posts returned while the library was opening: " + returned.join(", "));
    // F1925: a skill only needs its own label and known sources to open.
    await phoneTab(phone, "Skills");
    const learning = phone.locator(".phone-skills button").filter({ hasText: "Learning" });
    await learning.waitFor({ timeout: 3500 });
    await tap(phone, learning);
    // Its sources are a sheet from the page's toolbar (D438).
    const sources = await skillSheet(phone, "Reading");
    await sources.locator(".shelf-card, .phone-sources button").filter({ hasText: TESTING }).first().waitFor({ timeout: 3500 });
    await phone.keyboard.press("Escape");
    await sources.waitFor({ state: "detached" });
    await tap(phone, phone.locator(".phone-full:has(.phone-skill) .phone-back"));
    await phoneTab(phone, "Sources");
    await tap(phone, row(TESTING));
    const retry = phone.locator(".phone-reader").getByRole("alert").getByRole("button", { name: "Try again" });
    await retry.waitFor();
    await tap(phone, retry);
    await phoneReaderReady(phone);
    const show = ["show", ready, "--annotations"];
    const expected = await ore(...show) as { body: string; annotations: unknown[]; skills: string[] };
    const opened = await phoneOre(phone, ...show);
    if (opened.body !== expected.body || !expected.annotations.length || JSON.stringify(opened.annotations) !== JSON.stringify(expected.annotations)
      || JSON.stringify(opened.skills) !== JSON.stringify(expected.skills)) throw new Error("the phone opened an incomplete article");
    if (await phone.evaluate(() => (window as Window & { wroteEarly?: boolean }).wroteEarly)) throw new Error("the phone wrote to a partial library");
    await tap(phone, phone.locator(".phone-source > .phone-bar .phone-back"));
    // F1901: a single letter checks the titles alone.
    await tap(phone, phone.getByRole("button", { name: "Search", exact: true }));
    const search = phone.getByRole("dialog", { name: "Search" });
    await search.locator("input").fill("Ω");
    const empty = search.locator("[cmdk-empty]");
    if (await empty.innerText() !== "Loading sources…") throw new Error("Search said “" + await empty.innerText() + "” against saved titles");
    if (answered.length) throw new Error("answered from a partial library: " + answered);
    await phone.evaluate(() => (window as Window & { releaseRead?: () => void }).releaseRead!());
    const [skills, today, other] = await pending;
    if (!Array.isArray(skills) || !skills.length || typeof today.due !== "number" || other.title !== edited) throw new Error("the full library failed to arrive");
    await search.locator("[cmdk-item]").filter({ hasText: edited }).waitFor();
    await search.locator("input").fill("Ж");
    await empty.filter({ hasText: "No matches" }).waitFor();
    await tap(phone, search.locator(".palette-close"));
    await row(edited).waitFor();
    await row(AGENTS).waitFor({ state: "detached" });
  } finally {
    await phone.close();
    await updateItemMeta(lib, id, m => ({ ...m, title: original.title, url: original.url }));
  }
});

// F1933, F1993
journey("two devices: moving two skills during launch keeps both moves when the library arrives", async () => {
  const id = await idOf(AGENTS);
  const skills = async () => await ore("skills") as { id: string; collection?: string }[];
  const before = await skills();
  const layout = [...new Set(before.map(s => s.collection ?? ""))].map(collection => ({
    collection, skills: before.filter(s => (s.collection ?? "") === collection).map(s => s.id),
  }));
  const phone = await phoneOnMacLibrary(`
    const shell = window.__TAURI_INTERNALS__, native = shell.invoke;
    const held = new Promise(resolve => window.releaseRead = resolve);
    shell.invoke = async (cmd, args, opts) => {
      if (sessionStorage.hold && cmd === "library_read" && args.paths.some(p => p.endsWith("-${id}/doc.md"))) await held;
      return native(cmd, args, opts);
    };
  `);
  try {
    await phoneTab(phone, "Skills");
    await phone.locator(".phone-skills section button").first().waitFor();
    await phone.evaluate(() => { sessionStorage.hold = "1"; });
    await phone.reload();
    const section = phone.locator(".phone-skills section").filter({ has: phone.locator("h2", { hasText: "Life" }) });
    const moves = ["Learning", "Teaching"];
    for (const name of moves) {
      const row = phone.locator(".phone-skills section button").filter({ hasText: name });
      await row.waitFor();
      await press(phone, row);
      await tap(phone, phone.getByRole("menuitem", { name: "Move to", exact: true }));
      await tap(phone, phone.getByRole("menuitem", { name: "Life", exact: true }));
      // A long press opens a context menu. Its action runs after focus returns,
      // so prove the row moved while the file read is still on hold.
      await section.locator("button").filter({ hasText: name }).waitFor({ timeout: 3500 });
    }
    const moved = async () => (await section.locator("button").allInnerTexts()).slice(-2);
    const during = await moved();
    await phone.evaluate(() => (window as Window & { releaseRead?: () => void }).releaseRead!());
    await until("the second move reached the Mac", async () => (await skills()).some(s => s.id === "teaching" && s.collection === "Life"));
    const saved = (await skills()).filter(s => s.collection === "Life").map(s => s.id).slice(-2);
    if (during.join() !== moves.join() || saved.join() !== "learning,teaching") {
      throw new Error(`Expected both moves to Life. During launch: ${during}. Saved: ${saved}.`);
    }
    await until("the confirmed list still shows both moves", async () => (await moved()).join() === moves.join());
  } finally {
    await phone.close();
    await ore("skills", "arrange", JSON.stringify(layout));
  }
});

journey("two devices: a source opens where he stopped on the other one, and one left open there goes on to that place, with the way back (D468)", async (mac) => {
  // Long enough to be drawn in slices, each paragraph with words of its own.
  const BOOK = "A book read on two devices";
  const file = join(tmpdir(), `ore-two-places-${process.pid}.md`);
  writeFileSync(file, `# ${BOOK}\n\n${Array.from({ length: 40 }, (_, c) => `## Chapter ${c + 1}\n\n${Array.from({ length: 8 }, (_, p) => `Paragraph ${p + 1} of chapter ${c + 1} goes on. ${"It says its one thing at length, so the page is long. ".repeat(5)}`).join("\n\n")}`).join("\n\n")}\n`);
  const { id } = (await ore("add", file, "--no-enrich")) as { id: string };
  rmSync(file);
  type Ways = { places: { id: string; pos: number }[] };
  const shared = async () => ((await ore("ls", "--all")) as unknown as Ways).places.find((p) => p.id === id)?.pos ?? 0;
  const top = (page: Page) => page.locator(".reader-scroll").evaluate((el) => {
    const y = el.getBoundingClientRect().top + 2;
    return [...el.querySelectorAll(".doc :is(p, li, h2, h3, blockquote)")].find((b) => b.getBoundingClientRect().bottom > y)?.textContent?.trim().slice(0, 60) ?? "";
  });
  /** Scrolls the text a share of its way down, and once that part is laid out and saved says which paragraph is at the top. */
  const readTo = async (page: Page, share: number) => {
    await page.locator(".reader-scroll").evaluate((el, share) => void (el.scrollTop = (el.scrollHeight - el.clientHeight) * share), share);
    await page.waitForTimeout(400);
    await until("the text there is laid out", async () => !!(await top(page)));
    return top(page);
  };
  /** The Mac's window left, and come back to a while later: the lists are read again. */
  const comeBack = () => mac.evaluate(() => {
    dispatchEvent(new Event("blur"));
    setTimeout(() => {
      const now = Date.now;
      Date.now = () => now() + 11_000;
      dispatchEvent(new Event("focus"));
      Date.now = now;
    }, 50);
  });
  const phone = await phoneOnMacLibrary();
  try {
    await phoneSource(phone, BOOK);
    const first = await readTo(phone, 0.4);
    await tap(phone, phone.getByRole("button", { name: "Back", exact: true }));
    await until("the phone's place is in the library", async () => (await shared()) > 0.3);
    await phoneSaved(phone);
    await mac.reload();
    await openSource(mac, BOOK);
    await until("the Mac opens at the phone's paragraph", async () => (await top(mac)) === first, 5000).catch(async (e) => { throw new Error(`${e}: “${await top(mac)}” for “${first}”`); });

    // It stays open on the Mac while he reads on, on the phone.
    await phoneSource(phone, BOOK);
    await until("the phone is back at its place", async () => (await top(phone)) === first);
    const second = await readTo(phone, 0.8);
    if (second === first) throw new Error("the phone did not move on");
    await phone.evaluate(() => dispatchEvent(new Event("pagehide")));
    await until("the phone's later place is in the library", async () => (await shared()) > 0.6);
    await comeBack();
    await until("the open page goes to the phone's paragraph", async () => (await top(mac)) === second, 5000).catch(async (e) => { throw new Error(`${e}: “${await top(mac)}” for “${second}”`); });
    await mac.getByRole("button", { name: "Back to where you were" }).click();
    await until("and back", async () => (await top(mac)) === first);
  } finally {
    await phone.close();
    await ore("archive", id);
  }
});
