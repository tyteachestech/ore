import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claimTeach, teachDue, teachPending, teachRunning, writeTeachLines } from "../src/ai/teach.ts";
import { feedView, followFeed, markRead, parseFeed, readTeach, refreshFeeds } from "../src/feeds.ts";
import { addSkill, setSkillLook } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";

// One line per Feed post on what it would teach him (D-new-feed-teach-line), written in one AI call for every
// unread post that has none. A fake `claude` on PATH replays canned outputs, as in ai.test.ts.
let binDir = "";
const savedPath = process.env.PATH;
function fakeClaude(outputs: unknown[]) {
  writeFileSync(join(binDir, "queue.json"), JSON.stringify(outputs));
  writeFileSync(join(binDir, "count"), "0");
  writeFileSync(join(binDir, "claude"), `#!/usr/bin/env bun
const fs = require("fs");
const dir = ${JSON.stringify(binDir)};
const n = Number(fs.readFileSync(dir + "/count", "utf8"));
fs.writeFileSync(dir + "/count", String(n + 1));
fs.appendFileSync(dir + "/args.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");
const out = JSON.parse(fs.readFileSync(dir + "/queue.json", "utf8"))[n];
if (out === undefined) process.exit(1);
console.log(JSON.stringify({ type: "result", is_error: false, structured_output: out, modelUsage: { "claude-fake-1": { outputTokens: 10 } } }));
`);
  chmodSync(join(binDir, "claude"), 0o755);
}
const calls = () => Number(readFileSync(join(binDir, "count"), "utf8"));
const sent = (call: number) => {
  const text = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[call]!)[1] as string;
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { skills: { name: string; goal: string | null }[]; posts: { n: number; title: string; feed: string; summary?: string; skills: string[] }[] };
};

const day = 86400_000;
const ago = (d: number) => new Date(Date.now() - d * day).toUTCString();
const item = (n: number, title: string, summary = "") => `<item><title>${title}</title><link>https://biz.example.com/p/${n}</link><pubDate>${ago(n)}</pubDate>${summary ? `<description><![CDATA[${summary}]]></description>` : ""}</item>`;
const feedXml = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Creator Economics</title><link>https://biz.example.com</link>${items}</channel></rss>`;
const LONG = `<p>Three pricing tests on a <b>small</b> list.</p> ${"What each showed about willingness to pay. ".repeat(20)}`;
const FIRST = item(1, "Pricing a newsletter", LONG) + item(2, "Open rates lie") + item(3, "Office hours");

const realFetch = globalThis.fetch;
let xml = feedXml(FIRST);
beforeEach(() => {
  binDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
  process.env.PATH = `${binDir}:${savedPath}`;
  process.env.ORE_AI = "claude";
  xml = feedXml(FIRST);
  globalThis.fetch = (async (input: string | URL | Request) =>
    String(input) === "https://biz.example.com/feed" ? new Response(xml, { headers: { "content-type": "application/rss+xml" } }) : new Response("not found", { status: 404 })) as typeof fetch;
});
afterEach(() => {
  process.env.PATH = savedPath;
  delete process.env.ORE_AI;
  globalThis.fetch = realFetch;
});

const followed = async () => {
  const lib = await tempLibrary();
  const skill = await addSkill(lib, "Newsletter craft");
  await setSkillLook(lib, skill.id, { goal: "Earn a living from a newsletter" });
  await followFeed(lib, "https://biz.example.com/feed", { skills: [skill.id] });
  await refreshFeeds(lib);
  return lib;
};
const lines = (lib: Parameters<typeof feedView>[0]) => Object.fromEntries(feedView(lib).posts.map((p) => [p.title, p.teach]));

describe("one line per post on what it would teach him (D-new-feed-teach-line)", () => {
  test("one AI call writes a line for every unread post without one, from its title, its feed's own summary and his skills; the Feed carries them", async () => {
    const lib = await followed();
    markRead(lib, ["https://biz.example.com/p/3"]);
    expect(teachPending(lib).map((p) => p.title)).toEqual(["Pricing a newsletter", "Open rates lie"]);
    expect(teachDue(lib)).toBe(true);
    fakeClaude([{ lines: [{ n: 1, line: "How to pick a first price for a paid newsletter: for Newsletter craft" }, { n: 2, line: null }] }]);
    expect(await writeTeachLines(lib)).toEqual({ written: 1, asked: 2 });
    expect(calls()).toBe(1);
    const input = sent(0);
    expect(input.skills).toEqual(expect.arrayContaining([{ name: "Newsletter craft", goal: "Earn a living from a newsletter" }]));
    expect(input.posts.map((p) => [p.n, p.title, p.feed, p.skills])).toEqual([[1, "Pricing a newsletter", "Creator Economics", ["Newsletter craft"]], [2, "Open rates lie", "Creator Economics", ["Newsletter craft"]]]);
    // The feed's own words about the post, as text, cut short: enough to say what it teaches, never the article.
    expect(input.posts[0]!.summary).toStartWith("Three pricing tests on a small list. What each showed");
    expect(input.posts[0]!.summary!.length).toBeLessThanOrEqual(300);
    expect(input.posts[1]!.summary).toBeUndefined();
    expect(lines(lib)).toEqual({ "Pricing a newsletter": "How to pick a first price for a paid newsletter: for Newsletter craft", "Open rates lie": undefined, "Office hours": undefined });
    // What the app is sent is the line, never the summary the AI read.
    expect(JSON.stringify(feedView(lib))).not.toContain("willingness to pay");
    // Each line is kept with who wrote it, in the disposable index.
    const kept = JSON.parse(readFileSync(join(lib.root, ".index", "feed-teach.json"), "utf8"));
    expect(kept.lines["https://biz.example.com/p/1"]).toMatchObject({ line: "How to pick a first price for a paid newsletter: for Newsletter craft", ai: { vendor: "claude", model: "claude-fake-1", prompt_version: "teach-line@1" } });
  });

  test("a post is asked about once: nothing is due until a new post comes, and then only that one is sent", async () => {
    const lib = await followed();
    fakeClaude([{ lines: [{ n: 1, line: "First" }, { n: 2, line: null }, { n: 3, line: "Third" }] }, { lines: [{ n: 1, line: "How a welcome email earns the second open" }] }]);
    await writeTeachLines(lib);
    // The one with nothing true to say is not asked again either.
    expect(teachPending(lib)).toEqual([]);
    expect(teachDue(lib)).toBe(false);
    expect(await writeTeachLines(lib)).toEqual({ written: 0, asked: 0 });
    expect(calls()).toBe(1);
    xml = feedXml(item(0.5, "Welcome emails") + FIRST);
    await refreshFeeds(lib);
    expect(teachPending(lib).map((p) => p.title)).toEqual(["Welcome emails"]);
    await writeTeachLines(lib);
    expect(calls()).toBe(2);
    expect(sent(1).posts.map((p) => p.title)).toEqual(["Welcome emails"]);
    expect(lines(lib)).toMatchObject({ "Welcome emails": "How a welcome email earns the second open", "Pricing a newsletter": "First", "Office hours": "Third" });
    // A post that left the Feed takes its line with it.
    xml = feedXml(item(0.5, "Welcome emails"));
    await refreshFeeds(lib);
    await writeTeachLines(lib);
    expect(Object.keys(JSON.parse(readFileSync(join(lib.root, ".index", "feed-teach.json"), "utf8")).lines)).toEqual(["https://biz.example.com/p/0.5"]);
  });

  test("with no AI to ask, the Feed is as it was: no line, no error on a post, and the next refresh may try again", async () => {
    const lib = await followed();
    fakeClaude([]); // every run fails
    await expect(writeTeachLines(lib)).rejects.toThrow();
    expect(lines(lib)).toEqual({ "Pricing a newsletter": undefined, "Open rates lie": undefined, "Office hours": undefined });
    expect(teachDue(lib)).toBe(true);
    // The cache is disposable: thrown away, the Feed still reads.
    rmSync(join(lib.root, ".index", "feed-teach.json"), { force: true });
    expect(existsSync(join(lib.root, ".index", "feed-teach.json"))).toBe(false);
    expect(feedView(lib).posts.length).toBe(3);
  });

  test("one line too long for a row's hint is left out and the rest of the batch is kept; a line for a post never asked about is refused", async () => {
    const lib = await followed();
    fakeClaude([{ lines: [{ n: 1, line: "x".repeat(121) }, { n: 2, line: "Why opens overcount readers" }, { n: 3, line: null }] }]);
    expect(await writeTeachLines(lib)).toEqual({ written: 1, asked: 3 });
    expect(calls()).toBe(1); // no second, paid try for one long line
    expect(lines(lib)).toEqual({ "Pricing a newsletter": undefined, "Open rates lie": "Why opens overcount readers", "Office hours": undefined });
    expect(teachPending(lib)).toEqual([]); // the long one is not asked about again

    const other = await followed();
    fakeClaude([{ lines: [{ n: 9, line: "No such post" }] }, { lines: [{ n: 9, line: "No such post" }] }]);
    await expect(writeTeachLines(other)).rejects.toThrow(/invalid teach-line output twice/);
    expect(teachDue(other)).toBe(true); // the failed run cleared its own mark
  });

  test("one run at a time: a claim is the check and the mark in one step, a second claim or a run by hand waits, and a run clears only its own mark", async () => {
    const lib = await followed();
    const run = await claimTeach(lib);
    expect(run.run).toBeString();
    expect(await claimTeach(lib)).toEqual({ busy: true }); // two refreshes close together start one run
    expect(teachDue(lib)).toBe(false);
    expect(teachRunning(lib)).toBe(true);
    // `ore feed teach` by hand while that run is in flight asks nothing and leaves its mark alone.
    fakeClaude([{ lines: [{ n: 1, line: "First" }, { n: 2, line: null }, { n: 3, line: null }] }]);
    expect(await writeTeachLines(lib)).toEqual({ written: 0, asked: 0, busy: true });
    expect(calls()).toBe(0);
    expect(readTeach(lib).started).toBe(run.run!);
    // A run told a mark that is no longer the one standing does nothing either.
    expect(await writeTeachLines(lib, { run: "2026-01-01T00:00:00.000Z" })).toEqual({ written: 0, asked: 0, busy: true });
    expect(readTeach(lib).started).toBe(run.run!);
    // The run that holds the mark writes, and clears it.
    expect(await writeTeachLines(lib, { run: run.run })).toEqual({ written: 1, asked: 3 });
    expect(teachRunning(lib)).toBe(false);
    expect(await claimTeach(lib)).toEqual({}); // nothing left to ask about: no mark is set
    expect(readTeach(lib).started).toBeUndefined();
    // A run that died doesn't block the next for long.
    const dead = await followed();
    await claimTeach(dead);
    expect((await claimTeach(dead, Date.now() + 11 * 60_000)).run).toBeString();
  });

  test("a post's summary is its words only: a script or style goes with what is in it, and markup written out as text stays text", async () => {
    const xml = feedXml(`<item><title>T</title><link>https://biz.example.com/p/9</link><description><![CDATA[<style>p { color: red }</style><p>Tom &amp; Ann on the &lt;details&gt; tag.</p><script>track("x < y")</script> After.]]></description></item>`);
    expect((await parseFeed(xml, "https://biz.example.com/feed")).posts[0]!.summary).toBe("Tom & Ann on the <details> tag. After.");
  });
});
