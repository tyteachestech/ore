import { expect, test } from "bun:test";
import { importQueued, queueLink, queuedLinks, removeQueuedLink } from "../src/inbox.ts";
import { archiveSkill } from "../src/skills.ts";
import { commands } from "../../cli/src/commands.ts";
import { tempLibrary } from "./helpers.ts";

test("inbox retries report every attempted error while announcing only changed errors", async () => {
  const lib = await tempLibrary();
  const bad = queueLink(lib, "https://example.com/missing");
  const fail = async () => { throw new Error("Still offline"); };
  await importQueued(lib, fail);
  const again = await importQueued(lib, fail);
  expect(again).toMatchObject({ added: [], failed: [], errors: [{ id: bad.id, error: "Still offline" }] });
  queueLink(lib, "https://example.com/works");
  const mixed = await importQueued(lib, async (url) => {
    if (url === bad.url) return fail();
    return { id: "saved", title: "Saved" };
  });
  expect(mixed).toMatchObject({ added: [{ id: "saved" }], failed: [], errors: [{ id: bad.id, error: "Still offline" }] });
  expect(queuedLinks(lib).map((l) => l.id)).toEqual([bad.id]);
});

test("the inbox command names an unchanged failed retry in errors, and exits 0 so the Mac does not repeat it", async () => {
  const lib = await tempLibrary();
  const savedLibrary = process.env.ORE_LIBRARY;
  const savedFetch = globalThis.fetch;
  let requests = 0;
  try {
    process.env.ORE_LIBRARY = lib.root;
    globalThis.fetch = Object.assign(async () => {
      requests++;
      return new Response("Not found", { status: 404 });
    }, { preconnect: savedFetch.preconnect });
    const link = queueLink(lib, "https://example.com/missing");
    const first = await commands.inbox!.run([], { import: true, json: true });
    expect(first.exitCode).toBe(1);
    const retry = await commands.inbox!.run([], { import: true, json: true });
    expect(retry.exitCode).toBe(0);
    expect(requests).toBe(2);
    expect(retry.data).toMatchObject({ failed: [], errors: [{ id: link.id, error: expect.stringContaining("404") }] });
    expect(retry.text).toContain("404");
    expect(queuedLinks(lib)).toHaveLength(1);
  } finally {
    globalThis.fetch = savedFetch;
    if (savedLibrary === undefined) delete process.env.ORE_LIBRARY;
    else process.env.ORE_LIBRARY = savedLibrary;
  }
});

test("a link removed on the iPhone while it was importing is not an error", async () => {
  const lib = await tempLibrary();
  const gone = queueLink(lib, "https://example.com/removed");
  const r = await importQueued(lib, async () => {
    removeQueuedLink(lib, gone.id);
    throw new Error("cancelled");
  });
  expect(r).toMatchObject({ added: [], failed: [], errors: [] });
});

// F-new-share-playlist-retry
test("a partial shared playlist keeps its failure and retries only the missing lesson", async () => {
  const { writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { listItems } = await import("../src/items.ts");
  const lib = await tempLibrary();
  const before = { PATH: process.env.PATH, ORE_LIBRARY: process.env.ORE_LIBRARY, ORE_NO_ENRICH: process.env.ORE_NO_ENRICH };
  const web = globalThis.fetch;
  const plan = { title: "Memory", entries: [{ id: "abcdefghijk", title: "Spacing" }, { id: "abcdefghijl", title: "Recall" }] };
  const lesson = (part: number) => JSON.stringify({ title: "Practice", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/" + part }] } });
  writeFileSync(join(lib.root, "yt-dlp"), `#!/bin/sh
case "$*" in
  *--flat-playlist*) echo '${JSON.stringify(plan)}';;
  *abcdefghijk*) echo '${lesson(1)}';;
  *) echo '${lesson(2)}';;
esac
`, { mode: 0o755 });
  try {
    process.env.ORE_LIBRARY = lib.root;
    process.env.ORE_NO_ENRICH = "1";
    process.env.PATH = lib.root;
    const requests: string[] = [];
    let down = true;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (!url.startsWith("https://captions.test/")) return new Response(null, { status: 404 });
      requests.push(url.slice(-1));
      if (down && url.endsWith("2")) return new Response(null, { status: 503 });
      return new Response("WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nSpacing reviews out beats cramming them together.\n");
    }) as typeof fetch;
    await archiveSkill(lib, "learning", true);
    const shared = queueLink(lib, "https://www.youtube.com/playlist?list=PLabc", ["learning"]);
    const run = () => commands.inbox!.run([], { import: true, json: true });
    const first = await run();
    expect(first.data).toMatchObject({ added: [{ lessons: [{ part: 1 }], failed: [{ part: 2 }], revived: ["learning"], retryCapture: { id: shared.id, key: expect.any(String) } }] });
    expect(queuedLinks(lib)).toMatchObject([{ id: shared.id, error: expect.stringMatching(/Lesson 2.*503/) }]);
    expect(first.text).toMatch(/Lesson 2.*503/);
    const again = await run();
    expect(again.data).toMatchObject({ added: [], failed: [], errors: [{ id: shared.id }] });
    down = false;
    expect((await run()).data).toMatchObject({ added: [{ lessons: [{ part: 2 }] }], failed: [], errors: [] });
    expect(requests).toEqual(["1", "2", "2", "2"]);
    expect(listItems(lib)).toHaveLength(2);
    expect(queuedLinks(lib)).toEqual([]);
  } finally {
    globalThis.fetch = web;
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
