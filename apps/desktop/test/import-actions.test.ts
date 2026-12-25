import { afterEach, expect, test } from "bun:test";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { commands, errorLine } from "../../../packages/cli/src/commands";
import { tempLibrary } from "../../../packages/core/test/helpers";
import { writeCardMeta, writeNewCard } from "../../../packages/core/src/cards";
import { importQueued, queueLink, queuedLinks } from "../../../packages/core/src/inbox";
import { importOnPhone } from "../../../packages/core/src/ingest";
import { addCourse } from "../../../packages/core/src/ingest/course";
import { clearPreviews, feedView, markLater, restoreFeed, unfollowFeed } from "../../../packages/core/src/feeds";
import { setNotes } from "../../../packages/core/src/notes";
import { createItem, findItem, markOpened, updateItemMeta } from "../../../packages/core/src/items";
import { fileItemSkills, itemCardSkills, loadSkills } from "../../../packages/core/src/skills";
import { ensureTopic, readTopic, writeTopic } from "../../../packages/core/src/topics";
import { addedAgain, importHistory, keptPostHistory } from "../src/import-actions";
import { Stale } from "../src/history";
import { inOrder } from "../src/util";
import type { AddedSource, InboxImports, KeptPost } from "../src/ore";

const scratch: string[] = [];
afterEach(() => {
  for (const root of scratch.splice(0)) rmSync(root, { recursive: true, force: true });
});

// Only one direct command can own ORE_LIBRARY. Any overlapping request gets
// its own process with its own environment.
let inProcess = false;

// Keep every command and flag combination in a real CLI case, including
// refusals and overlapping writes. For repeated Undo and Redo scenarios use
// the phone's approach: the same command table and JSON boundary, without
// a new Bun process and a git snapshot check on each press.
async function library(mode: "direct" | "cli" = "direct") {
  const lib = await tempLibrary();
  scratch.push(lib.root);
  const ore = async <T,>(...args: string[]): Promise<T> => {
    if (mode === "direct" && !inProcess) {
      const [name, ...rest] = args;
      const command = commands[name ?? ""];
      if (!command) throw new Error(`unknown command "${name}"`);
      const { positionals, values } = parseArgs({
        args: [...rest, "--json"], options: { json: { type: "boolean" }, ...command.options }, allowPositionals: true, strict: true,
      });
      const root = process.env.ORE_LIBRARY, enrich = process.env.ORE_NO_ENRICH;
      inProcess = true;
      try {
        process.env.ORE_LIBRARY = lib.root;
        process.env.ORE_NO_ENRICH = "1";
        const out = await command.run(positionals, values);
        if (out.exitCode) throw new Error(JSON.stringify(out.data));
        return JSON.parse(JSON.stringify(out.data));
      } catch (e) {
        throw new Error("ore: " + errorLine(e));
      } finally {
        inProcess = false;
        if (root === undefined) delete process.env.ORE_LIBRARY;
        else process.env.ORE_LIBRARY = root;
        if (enrich === undefined) delete process.env.ORE_NO_ENRICH;
        else process.env.ORE_NO_ENRICH = enrich;
      }
    }
    const child = Bun.spawn(["bun", join(import.meta.dir, "../../../packages/cli/src/ore.ts"), ...args, "--json"], {
      env: { ...process.env, ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" }, stdout: "pipe", stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code) throw new Error(err || out);
    return JSON.parse(out);
  };
  const add = async (name: string, ...skills: string[]) => {
    const path = join(lib.root, name + ".md");
    await Bun.write(path, `# ${name}\n\nRecall ${name} the following day.\n`);
    return ore<AddedSource>("add", path, "--no-enrich", ...skills.map((id) => "--skill=" + id));
  };
  // Bun's toMatchObject can replace a matched value with expect.any(String).
  // Never let a matcher edit the item that the next command reads from cache.
  const show = async (id: string) => structuredClone(findItem(lib, id).meta);
  return { lib, ore, add, show };
}

// F1627
test("import Undo and Redo keep later filings and the exercise's original skill", async () => {
  const { lib, ore, add, show } = await library("cli");
  const { id } = await add("Rehearsal", "ai");
  const exercise = writeNewCard(lib, { kind: "card", item: id, skills: ["learning"], topics: [], content_type: "fact", question: "When?", answer: "Tomorrow", rubric: [] });
  await ore("archive", id);
  const receipt = await add("Rehearsal", "learning");
  const step = importHistory([receipt], ore, async () => {});
  await ore("edit", id, "--skills=ai,learning,teaching");
  await step.undo!();
  expect(await show(id)).toMatchObject({ skills: ["ai", "teaching"], archived_at: expect.any(String) });
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["learning", "teaching"]);
  await ore("edit", id, "--skills=teaching");
  await step.redo!();
  const again = await show(id);
  expect(again.skills).toEqual(["teaching", "learning"]);
  expect(again.archived_at).toBeUndefined();
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["learning", "teaching"]);
});

test("a malformed import filing refuses the entire change", async () => {
  const { ore, add, show } = await library("cli");
  const { id } = await add("Filing", "ai");
  for (const filing of [{ filed: ["learning", "missing"] }, { filed: ["learning"], preserved: { xyz: false } }]) {
    await expect(ore("edit", id, "--filing=" + JSON.stringify(filing))).rejects.toThrow(/filing|unknown skill/);
    expect((await show(id)).skills).toEqual(["ai"]);
  }
});

for (const device of ["Mac", "iPhone"]) {
  // F1745
  test(`import Undo and Redo touch only the topic skills added by sharing on ${device}`, async () => {
    const { lib, ore, add } = await library();
    const { id } = await add("Shared topic", "ai");
    const topic = (slug: string, skills: string[]) => ensureTopic(lib, { slug, name: slug, status: "active", skills }).topic;
    const a = topic("practice", ["ai"]), b = topic("timing", ["learning"]);
    await updateItemMeta(lib, id, (meta) => ({ ...meta, topics: [a.slug, b.slug] }));
    await ore("inbox", "--add-file", join(lib.root, "Shared topic.md"), "--skill=learning");
    const result = device === "Mac"
      ? await ore<InboxImports>("inbox", "--import")
      : await importOnPhone(lib, async (run) => run());
    const step = importHistory(result.added, ore, async () => {});
    const filed = readTopic(lib, a.slug)!;
    expect(filed.meta.skills).toEqual(["ai", "learning"]);
    writeTopic({ ...filed, body: "Later notes.\n", meta: { ...filed.meta, skills: [...filed.meta.skills, "teaching"] } });
    const later = topic("later", ["ai"]);
    await updateItemMeta(lib, id, (meta) => ({ ...meta, topics: [...meta.topics, later.slug] }));
    await step.undo!();
    expect(readTopic(lib, a.slug)).toMatchObject({ body: "Later notes.\n", meta: { skills: ["ai", "teaching"] } });
    expect(readTopic(lib, b.slug)!.meta.skills).toEqual(["learning"]);
    await step.redo!();
    expect(readTopic(lib, a.slug)!.meta.skills).toEqual(["ai", "teaching", "learning"]);
    expect(readTopic(lib, later.slug)!.meta.skills).toEqual(["ai"]);
  });

  test(`a shared file carries both changes back to ${device} Undo`, async () => {
    const { lib, ore, add, show } = await library(device === "Mac" ? "cli" : "direct");
    const { id } = await add("Shared", "ai");
    await ore("archive", id);
    await ore("inbox", "--add-file", join(lib.root, "Shared.md"), "--skill=learning");
    const result = device === "Mac"
      ? await ore<InboxImports>("inbox", "--import")
      : await importOnPhone(lib, async (run) => run());
    expect(result.added[0]).toMatchObject({ id, kept: true, restored: true, filed: ["learning"] });
    const step = importHistory(result.added, ore, async () => {});
    await step.undo!();
    expect(await show(id)).toMatchObject({ skills: ["ai"], archived_at: expect.any(String) });
    await step.redo!();
    const again = await show(id);
    expect(again.skills).toEqual(["ai", "learning"]);
    expect(again.archived_at).toBeUndefined();
  });
}

// F1746
for (const filed of [false, true]) test(`Undo and Redo restore the playlist order ${filed ? "with" : "without"} new skills`, async () => {
  const { lib, ore } = await library();
  const course = { id: "practice", title: "Practice", url: "http://127.0.0.1:9/playlist" };
  const lessons = ["One", "Two"].map((title) => ({ title, url: course.url + "/" + title }));
  const ids: string[] = [];
  for (const [index, lesson] of lessons.entries()) {
    const item = await createItem(lib, { ...lesson, type: "article", body: lesson.title, course: { ...course, part: index + 1 }, skills: ["ai"] });
    ids.push(item.meta.id);
  }
  const read = () => ids.map((id) => findItem(lib, id).meta);
  const order = () => read().map((m) => m.course!.part);
  const result = await addCourse(lib, { ...course, lessons: lessons.reverse() }, { skills: filed ? ["learning"] : [] });
  const step = importHistory([{ ...result, lessons: [] }], ore, async () => {});
  expect(order()).toEqual([2, 1]);
  expect(step.undo).toBeDefined();
  if (!filed) expect(addedAgain(course.title, [], false, [], [], false, result.filings)).toBe("Updated the lesson order in “Practice”");
  await ore("edit", ids[0]!, "--title=Edited");
  await step.undo!();
  expect(order()).toEqual([1, 2]);
  expect(read()[0]).toMatchObject({ title: "Edited", skills: ["ai"] });
  await step.redo!();
  expect(order()).toEqual([2, 1]);
  expect(read()[0]!.skills).toEqual(filed ? ["ai", "learning"] : ["ai"]);
  // Another device has already put One back and moved Two elsewhere.
  for (const [i, id] of ids.entries()) await updateItemMeta(lib, id, (m) => ({ ...m, course: { ...m.course!, part: i ? 5 : 1 } }));
  await step.undo!();
  expect(order()).toEqual([1, 5]);
  await step.redo!();
  expect(order()).toEqual([1, 5]);
});

test("Undo and Redo of a new lesson leave an exercise created after import alone (F1820)", async () => {
  const { lib, ore, show } = await library();
  const url = "https://example.org/course", title = "Practice";
  const page = `<html><body><article><h1>${title}</h1>${"<p>Leave time between attempts so you learn how to recall what you read.</p>".repeat(6)}</article></body></html>`;
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: string | URL | Request) => new Response(page, { headers: { "content-type": "text/html" } })) as typeof fetch;
  const added = await addCourse(lib, { title, url, lessons: [{ title, url: url + "/first" }] }, { skills: ["learning"] })
    .finally(() => { globalThis.fetch = real; });
  expect(added.failed).toEqual([]);
  const { id, type } = added.added[0]!.meta;
  expect(added.filings).toEqual([{ id, filed: ["learning"], preserved: {} }]);
  const step = importHistory([{ ...added, lessons: [{ id, type, title, part: 1 }] }], ore, async () => {});
  const exercise = writeNewCard(lib, { kind: "card", item: id, skills: ["learning"], topics: [], content_type: "fact", question: "When?", answer: "Tomorrow", rubric: [] });
  await step.undo!();
  expect(await show(id)).toMatchObject({ skills: [], archived_at: expect.any(String) });
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["learning"]);
  writeCardMeta(exercise, { ...exercise.meta, skills: ["teaching"] });
  await step.redo!();
  expect((await show(id)).skills).toEqual(["learning"]);
  expect(itemCardSkills(lib, id)[exercise.meta.id]).toEqual(["teaching"]);
});

// F1735
test("Undo pauses automatic retrieval of a partial shared playlist until Redo", async () => {
  const { lib, ore, add, show } = await library("cli");
  const { id, title, type } = await add("Spacing", "learning");
  const shared = queueLink(lib, "https://www.youtube.com/playlist?list=PLabc", ["learning"]);
  const first = await importQueued(lib, async () => ({
    id, title, lessons: [{ id, title, type, part: 1 }], restored: [], filings: [], revived: [], retry: "Lesson 2 failed",
  }));
  const blocked = async <T,>(...args: string[]) => {
    if (args[0] === "archive") throw new Error("Disk full");
    return ore<T>(...args);
  };
  await expect(importHistory(first.added, blocked, async () => {}).undo!()).rejects.toThrow("Disk full");
  expect(queuedLinks(lib)).toEqual([{ ...shared, error: "Lesson 2 failed" }]);
  const step = importHistory(first.added, ore, async () => {});
  // Like addCourse, scanning an existing lesson for the shared link restores it.
  const automatic = () => importQueued(lib, async () => {
    if ((await show(id)).archived_at) await ore("archive", id, "--undo");
    return { id, title };
  });
  await step.undo!();
  expect((await automatic()).added).toEqual([]);
  expect((await show(id)).archived_at).toBeDefined();
  await step.redo!();
  expect(queuedLinks(lib)).toEqual([{ ...shared, error: "Lesson 2 failed" }]);
  expect((await show(id)).archived_at).toBeUndefined();
  expect((await automatic()).added).toHaveLength(1);
  expect(queuedLinks(lib)).toEqual([]);

  // A newer share can use the same filename. Neither direction owns it.
  const replacement = { ...shared, url: "https://example.com/new" };
  writeFileSync(join(lib.root, "inbox", shared.id + ".link.json"), JSON.stringify(replacement));
  await step.undo!();
  expect(queuedLinks(lib)).toEqual([replacement]);
  await step.redo!();
  expect(queuedLinks(lib)).toEqual([replacement]);
});

async function openFeedPost(skills: string[] = [], mode: "direct" | "cli" = "direct") {
  const { lib, ore, show } = await library(mode);
  const feed = "http://127.0.0.1:9/feed", url = "http://127.0.0.1:9/post", title = "Spacing";
  await restoreFeed(lib, { url: feed, title: "Learning", followed_at: new Date().toISOString(), skills }, 0);
  await Bun.write(join(lib.root, ".index", "feeds.json"), JSON.stringify({
    feeds: { [feed]: { checked_at: new Date().toISOString(), posts: [{ feed, url, title }] } },
  }));
  const { meta: { id } } = await createItem(lib, { title, type: "article", url, body: "Space your practice sessions.", preview: true, skills });
  return { lib, ore, show, feed, url, id };
}

// F1805
test("Undo of Keep as source survives opening the post and a later enrichment stamp", async () => {
  const { lib, ore, show, id } = await openFeedPost();
  const kept = await ore<KeptPost>("feed", "keep", id);
  const replay = keptPostHistory(id, kept.previewVersion!, ore);
  await markOpened(lib, id);
  expect(await replay(false)).toBe(true);
  expect((await show(id)).preview).toBeDefined();
  expect(await replay(true)).toBe(true);
  await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: new Date().toISOString() }));
  expect(await replay(false)).toBe(true);
  expect((await show(id)).preview).toBeDefined();
});

// F1810
test("Redo of Keep as source survives leaving the Reader after Undo", async () => {
  const { lib, ore, show, id, url } = await openFeedPost([], "cli");
  const kept = await ore<KeptPost>("feed", "keep", id);
  const search = () => ore<{ item: string }[]>("search", "practice");
  expect(await search()).toMatchObject([{ item: id }]);
  const replay = keptPostHistory(id, kept.previewVersion!, ore);
  await replay(false);
  await ore("feed", "close", id);
  expect(feedView(lib).posts.map((p) => p.url)).toEqual([url]);
  // F1818
  expect(await search(), "a Feed preview kept for Redo stays out of Search").toEqual([]);
  await replay(true);
  expect((await show(id)).preview).toBeUndefined();
  expect(await search()).toMatchObject([{ item: id }]);
  await replay(false);
  await ore("feed", "close", id);
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect(() => findItem(lib, id)).toThrow(/no item matches/);
  await expect(replay(true)).rejects.toBeInstanceOf(Stale);
});

// F1736
for (const path of ["Mac Add", "Mac share", "iPhone share"]) test(`adding an open Feed preview by ${path} can be undone until it has work of its own`, async () => {
  const { lib, ore, show, url, id } = await openFeedPost(["ai"]);
  const receipt = path === "Mac Add" ? await ore<AddedSource>("add", url, "--skill=learning", "--no-enrich") : await (async () => {
    queueLink(lib, url, ["learning"]);
    const result = path === "Mac share" ? await ore<InboxImports>("inbox", "--import") : await importOnPhone(lib, async (run) => run());
    return result.added[0]!;
  })();
  expect((await show(id)).preview).toBeUndefined();
  const step = importHistory([receipt], ore, async () => {});
  expect(step.undo).toBeDefined();
  expect(receipt).toMatchObject({ id, fromFeed: true });
  expect(receipt.kept).toBeFalsy(); // report a new save, not “Already here”
  await markOpened(lib, id);
  await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: new Date().toISOString() }));
  await step.undo!();
  // F1806
  expect((await show(id)).preview, "Undo returns an automatically opened import to Feed").toBeDefined();
  expect((await show(id)).skills).toEqual(["ai"]); // inherited from the feed
  expect((await show(id)).archived_at).toBeUndefined();
  await ore("feed", "close", id);
  await step.redo!();
  // F1811
  expect((await show(id)).preview, "Redo keeps a Feed import after leaving the Reader").toBeUndefined();
  expect((await show(id)).skills).toEqual(["ai", "learning"]);
  await setNotes(lib, id, "A note worth keeping");
  await expect(step.undo!()).rejects.toBeInstanceOf(Stale);
  expect((await show(id)).skills).toEqual(["ai", "learning"]);
  expect((await show(id)).preview).toBeUndefined();
  expect((await show(id)).archived_at).toBeUndefined();
});

// F1812
test("Redo of a Feed import with a filing leaves history when its preview has expired", async () => {
  const { lib, ore, url, id } = await openFeedPost();
  const receipt = await ore<AddedSource>("add", url, "--skill=learning", "--no-enrich");
  const step = importHistory([receipt], ore, async () => {});
  await step.undo!();
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect(() => findItem(lib, id)).toThrow(/no item matches/);
  await expect(step.redo!()).rejects.toBeInstanceOf(Stale);
});

// F1813
test("Redo never adopts a Finder edit made after Feed Undo", async () => {
  const { lib, ore, id } = await openFeedPost();
  const kept = await ore<KeptPost>("feed", "keep", id);
  const replay = keptPostHistory(id, kept.previewVersion!, ore);
  await replay(false);
  const path = findItem(lib, id).docPath;
  writeFileSync(path, readFileSync(path, "utf8") + "\nMy correction.");
  await expect(replay(true)).rejects.toBeInstanceOf(Stale);
  await ore("feed", "close", id);
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect(findItem(lib, id).body).toContain("My correction.");
});

for (const action of ["close", "cleanup"]) test(`a synced post edited after Feed Undo survives ${action} without a local receipt (F1822)`, async () => {
  const { lib, ore, id } = await openFeedPost();
  const kept = await ore<KeptPost>("feed", "keep", id);
  await keptPostHistory(id, kept.previewVersion!, ore)(false);
  const path = findItem(lib, id).docPath;
  const released = readFileSync(path, "utf8").replaceAll("\n", "\r\n");
  // Only the post travels with sync. The other device has no local Undo history.
  for (const edited of [false, true]) {
    const other = await library();
    const copy = join(other.lib.root, relative(lib.root, path));
    await Bun.write(copy, edited ? released + "\r\nMy correction." : released);
    if (action === "close") await other.ore("feed", "close", id);
    else await clearPreviews(other.lib, Date.now() + 2 * 86_400_000);
    if (!edited) expect(() => findItem(other.lib, id)).toThrow(/no item matches/);
    else {
      const saved = findItem(other.lib, id);
      expect(saved.body).toContain("My correction.");
      expect(saved.meta.preview).toBeUndefined();
    }
  }
});

test("leaving an ordinary Feed preview still discards it immediately", async () => {
  const { lib, ore, id } = await openFeedPost();
  expect(await ore("feed", "close", id)).toEqual({ result: "dropped" });
  expect(() => findItem(lib, id)).toThrow(/no item matches/);
});

test("a note arriving after Undo outlives the Feed preview and its Redo", async () => {
  const { lib, ore, show, id } = await openFeedPost();
  const kept = await ore<KeptPost>("feed", "keep", id);
  const replay = keptPostHistory(id, kept.previewVersion!, ore);
  await replay(false);
  await ore("feed", "close", id);
  const dir = findItem(lib, id).dir;
  const pending = join(dir, ".notes.md.icloud");
  writeFileSync(pending, "waiting");
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect(readFileSync(pending, "utf8")).toBe("waiting");
  rmSync(pending);
  writeFileSync(join(dir, "notes.md"), "A note from another device.");
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect((await show(id)).preview).toBeUndefined();
  await expect(replay(true)).rejects.toBeInstanceOf(Stale);
  expect(readFileSync(join(dir, "notes.md"), "utf8")).toBe("A note from another device.");
});

// F1776
test("Undo of a Feed import leaves a post filed later safe from close and cleanup", async () => {
  const { lib, ore, show, url, id } = await openFeedPost();
  const receipt = await ore<AddedSource>("add", url, "--no-enrich");
  const step = importHistory([receipt], ore, async () => {});
  // Another device files the saved post without first writing a note or highlighting it.
  await fileItemSkills(lib, id, ["learning"]);
  await markOpened(lib, id);
  await expect(step.undo!()).rejects.toBeInstanceOf(Stale);
  expect((await show(id)).preview).toBeUndefined();
  expect(await ore("feed", "close", id)).toEqual({ result: "source" });
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  await expect(step.redo!()).rejects.toBeInstanceOf(Stale);
  await expect(step.undo!()).rejects.toBeInstanceOf(Stale);
  expect((await show(id)).skills).toEqual(["learning"]);
  expect((await show(id)).preview).toBeUndefined();
});

test("a kept source with nothing new has no Undo", async () => {
  const { ore, add } = await library();
  await add("Kept", "ai");
  const kept = await add("Kept", "ai");
  expect(importHistory([kept], ore, async () => {})).toEqual({});
});

test("a failed batch Undo or Redo leaves every source as it was and permits retry", async () => {
  const { ore, add, show } = await library();
  const fresh = await add("New");
  const { id } = await add("Again", "ai");
  await ore("archive", id);
  const restored = await add("Again", "learning");
  const closed: string[] = [];
  let reads = 0;
  let blocked = true;
  const run = async <T,>(...args: string[]): Promise<T> => {
    if (blocked && args[0] === "archive" && args[1] === id) throw new Error("Disk full");
    return ore<T>(...args);
  };
  const step = importHistory([fresh, restored], run, async () => { reads++; }, (id) => closed.push(id));
  const check = async (archived: boolean) => {
    expect(!!(await show(fresh.id)).archived_at).toBe(archived);
    const r = await show(id);
    expect(!!r.archived_at).toBe(archived);
    expect(r.skills).toEqual(archived ? ["ai"] : ["ai", "learning"]);
  };
  await expect(step.undo!()).rejects.toThrow("Disk full");
  await check(false);
  expect(closed).toEqual([]);
  blocked = false;
  await step.undo!();
  await check(true);
  expect(closed).toEqual([fresh.id, id]);
  blocked = true;
  await expect(step.redo!()).rejects.toThrow("Disk full");
  await check(true);
  blocked = false;
  await step.redo!();
  await check(false);
  expect(reads).toBe(4);
});

test("overlapping filing and import Undo settle in the order asked", async () => {
  const { ore, add, show } = await library("cli");
  const { id } = await add("Overlap", "ai");
  const receipt = await add("Overlap", "learning");
  let release!: () => void;
  const released = new Promise<void>((done) => { release = done; });
  const slow = inOrder(id, async () => {
    await released;
    await ore("edit", id, "--skills=ai,learning,teaching");
  });
  const step = importHistory([receipt], ore, async () => {});
  const undo = step.undo!();
  const next = inOrder(id, () => show(id));
  release();
  await Promise.all([slow, undo]);
  expect((await next).skills).toEqual(["ai", "teaching"]);
  await step.redo!();
  expect((await show(id)).skills).toEqual(["ai", "teaching", "learning"]);
});

// F1709, F2062
test("a refused source save rolls back exercise, topic and archived skill edits before import retry", async () => {
  const { lib, ore, add } = await library("cli");
  const { id } = await add("Group practice", "ai");
  const topic = ensureTopic(lib, { slug: "group", name: "Group", status: "active", skills: ["ai"] }).topic;
  await updateItemMeta(lib, id, (meta) => ({ ...meta, topics: [topic.slug] }));
  const exercises = [["ai"], ["learning"]].map((skills) =>
    writeNewCard(lib, { kind: "card", item: id, skills, topics: [], content_type: "fact", question: "When?", answer: "Tomorrow", rubric: [] }));
  await ore("skills", "archive", "learning");
  const source = findItem(lib, id);
  const before = [source.docPath, topic.path, ...exercises.map((c) => c.path)].map((path) => [path, readFileSync(path, "utf8")] as const);
  // Finder may already have supplied the text but still refuse its replacement.
  const blocked = join(source.dir, ".doc.md.icloud");
  writeFileSync(blocked, "unavailable");
  await expect(add("Group practice", "learning")).rejects.toThrow(/iCloud/);
  expect(() => findItem(lib, id)).toThrow(/iCloud/);
  expect(await ore("show", id)).toMatchObject({ skills: ["ai"] });
  expect(itemCardSkills(lib, id)[exercises[0]!.meta.id]).toEqual(["ai"]);
  for (const [path, text] of before) expect(readFileSync(path, "utf8")).toBe(text);
  expect(loadSkills(lib).skills.find((s) => s.id === "learning")!.archived).toBe(true);
  rmSync(blocked);
  const retry = await add("Group practice", "learning");
  await importHistory([retry], ore, async () => {}).undo!();
  expect(readTopic(lib, topic.slug)!.meta.skills).toEqual(["ai"]);
  expect(itemCardSkills(lib, id)).toEqual(Object.fromEntries(exercises.map((c) => [c.meta.id, c.meta.skills])));
});

// F1711
for (const kind of ["new source", "kept source", "iPhone share"]) test(`Undo and Redo restore only the skills revived by a ${kind}`, async () => {
  const { lib, ore, add } = await library("cli");
  if (kind !== "new source") await add("Revived", "ai");
  await ore("skills", "archive", "learning");
  await ore("skills", "archive", "teaching");
  const archived = () => loadSkills(lib).skills.filter((k) => k.archived).map((k) => k.id).sort();
  const before = archived();
  const receipt = kind === "iPhone share" ? await (async () => {
    await ore("inbox", "--add-file", join(lib.root, "Revived.md"), "--skill=ai", "--skill=learning");
    return (await importOnPhone(lib, async (run) => run())).added[0]!;
  })() : await add("Revived", "ai", "learning");
  const after = before.filter((id) => id !== "learning");
  expect(archived()).toEqual(after);
  const step = importHistory([receipt], ore, async () => {});
  await step.undo!();
  expect(archived()).toEqual(before);
  await step.redo!();
  expect(archived()).toEqual(after);
});

test("a failed import Redo restores the skill archive as well as the source", async () => {
  const { lib, ore, add, show } = await library();
  const { id } = await add("Archived", "ai");
  await ore("archive", id);
  await ore("skills", "archive", "learning");
  const receipt = await add("Archived", "learning");
  const run = async <T,>(...args: string[]): Promise<T> => {
    if (args[0] === "archive" && args.includes("--undo")) throw new Error("Disk full");
    return ore<T>(...args);
  };
  const step = importHistory([receipt], run, async () => {});
  await step.undo!();
  await expect(step.redo!()).rejects.toThrow("Disk full");
  expect(loadSkills(lib).skills.find((k) => k.id === "learning")!.archived).toBe(true);
  expect(await show(id)).toMatchObject({ skills: ["ai"], archived_at: expect.any(String) });
});

// F1780
test("import Redo leaves a later filing to its owner on the next Undo", async () => {
  const { lib, ore, add, show } = await library();
  const { id } = await add("Practice", "ai");
  const step = importHistory([await add("Practice", "learning", "teaching")], ore, async () => {});
  await step.undo!();
  await fileItemSkills(lib, id, ["ai", "learning"]); // filed elsewhere
  await step.redo!();
  expect((await show(id)).skills).toEqual(["ai", "learning", "teaching"]);
  await step.undo!();
  expect((await show(id)).skills).toEqual(["ai", "learning"]);
});

// F1781
test("a failed batch Undo leaves a filing another device already removed alone", async () => {
  const { lib, ore, add, show } = await library();
  const { id } = await add("Practice", "ai");
  const receipt = await add("Practice", "learning");
  const other = await add("Another");
  const run = async <T,>(...args: string[]) => {
    if (args[0] === "archive") throw new Error("Disk full");
    return ore<T>(...args);
  };
  const step = importHistory([receipt, other], run, async () => {});
  await fileItemSkills(lib, id, ["ai"]);
  await expect(step.undo!()).rejects.toThrow("Disk full");
  expect((await show(id)).skills).toEqual(["ai"]);
});

// F1782
test("import Redo preserves independent exercise and topic filings on the next Undo", async () => {
  const { lib, ore, add, show } = await library();
  const { id } = await add("Practice", "ai");
  const topic = ensureTopic(lib, { slug: "practice", name: "Practice", status: "active", skills: ["ai"] }).topic;
  const exercise = writeNewCard(lib, { kind: "card", item: id, skills: ["ai"], topics: [], content_type: "fact", question: "When?", answer: "Tomorrow", rubric: [] });
  await updateItemMeta(lib, id, (meta) => ({ ...meta, topics: [topic.slug] }));
  const step = importHistory([await add("Practice", "learning", "teaching")], ore, async () => {});
  await step.undo!();
  writeCardMeta(exercise, { ...exercise.meta, skills: ["ai", "learning"] });
  writeTopic({ ...topic, meta: { ...topic.meta, skills: ["ai", "teaching"] } });
  const exerciseSkills = () => itemCardSkills(lib, id)[exercise.meta.id];
  const topicSkills = () => readTopic(lib, topic.slug)!.meta.skills;
  await step.redo!();
  expect(exerciseSkills()).toEqual(["ai", "learning", "teaching"]);
  expect(topicSkills()).toEqual(["ai", "teaching", "learning"]);
  await step.undo!();
  expect((await show(id)).skills).toEqual(["ai"]);
  expect({ exercise: exerciseSkills(), topic: topicSkills() }).toEqual({ exercise: ["ai", "learning"], topic: ["ai", "teaching"] });
});

// F1783
for (const other of ["archived", "restored"]) test(`an import leaves a source and skill ${other} on another device alone`, async () => {
  const { lib, ore, add, show } = await library();
  await ore("skills", "archive", "learning");
  const receipt = await add("Shared practice", "learning");
  const step = importHistory([receipt], ore, async () => {});
  const archived = other === "archived";
  if (!archived) await step.undo!();
  const flags = archived ? [] : ["--undo"];
  await ore("archive", receipt.id, ...flags);
  await ore("skills", "archive", "learning", ...flags);
  if (archived) await step.undo!();
  await step.redo!();
  if (!archived) await step.undo!();
  const skill = loadSkills(lib).skills.find((s) => s.id === "learning")!;
  expect({ source: !!(await show(receipt.id)).archived_at, skill: !!skill.archived }).toEqual({ source: archived, skill: archived });
});

// F1784
test("replaying a filing does not revive a skill archived after the import", async () => {
  const { lib, ore, add } = await library();
  await add("Practice", "ai");
  const step = importHistory([await add("Practice", "learning")], ore, async () => {});
  await step.undo!();
  await ore("skills", "archive", "learning");
  await step.redo!();
  expect(loadSkills(lib).skills.find((s) => s.id === "learning")!.archived).toBe(true);
});

for (const edit of ["rename", "archive", "pin", "text", "rename with an enrichment stamp"]) {
  // F1785
  test(`Undo of a Feed import keeps the other device’s ${edit} through close and cleanup`, async () => {
    const { lib, ore, url, id } = await openFeedPost([], edit === "rename" || edit === "pin" ? "cli" : "direct");
    const receipt = await ore<AddedSource>("add", url, "--no-enrich");
    const step = importHistory([receipt], ore, async () => {});
    const path = findItem(lib, id).docPath;
    await markOpened(lib, id);
    if (edit === "rename") await ore("edit", id, "--title=My version");
    else if (edit === "rename with an enrichment stamp") await updateItemMeta(lib, id, (m) => ({ ...m, title: "My version", enriched_at: new Date().toISOString() }));
    else if (edit === "text") writeFileSync(path, readFileSync(path, "utf8") + "\nA correction in Finder.");
    else await ore(edit, id);
    await markOpened(lib, id, new Date(Date.now() + 3600_000));
    const saved = readFileSync(path, "utf8");
    // F1809
    await expect(step.undo!(), "An edited Feed import reports that Undo could not apply").rejects.toBeInstanceOf(Stale);
    await expect(step.redo!()).rejects.toBeInstanceOf(Stale);
    await expect(step.undo!()).rejects.toBeInstanceOf(Stale);
    expect(await ore("feed", "close", id)).toEqual({ result: "source" });
    await clearPreviews(lib, Date.now() + 2 * 86_400_000);
    expect(readFileSync(path, "utf8")).toBe(saved);
  });
}

// F1786
for (const cached of [false, true]) test(`Undo of a Later-only post keeps it reachable after unfollowing (cached: ${cached})`, async () => {
  const { lib, ore, show, feed, url, id } = await openFeedPost();
  markLater(lib, [url]);
  await unfollowFeed(lib, feed);
  if (!cached) rmSync(join(lib.root, ".index", "feeds.json"));
  expect(feedView(lib).posts).toMatchObject([{ url, later: true }]);
  const receipt = await ore<AddedSource>("add", url, "--no-enrich");
  const step = importHistory([receipt], ore, async () => {});
  await expect(step.undo!()).rejects.toBeInstanceOf(Stale);
  expect(await ore("feed", "close", id)).toEqual({ result: "source" });
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect((await show(id)).preview).toBeUndefined();
  expect(feedView(lib).posts).toEqual([]);
});

// F1787
test("Undo of Keep as source protects a rename made on another device", async () => {
  const { lib, ore, show, id } = await openFeedPost();
  const kept = await ore<KeptPost>("feed", "keep", id);
  const replay = keptPostHistory(id, kept.previewVersion!, ore);
  expect(await replay(false)).toBe(true);
  expect(await replay(true)).toBe(true);
  await ore("edit", id, "--title=Keep this title");
  await expect(replay(false)).rejects.toBeInstanceOf(Stale);
  expect(await ore("feed", "close", id)).toEqual({ result: "source" });
  await clearPreviews(lib, Date.now() + 2 * 86_400_000);
  expect((await show(id)).title).toBe("Keep this title");
});
