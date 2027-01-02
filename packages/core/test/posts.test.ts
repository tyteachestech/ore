import { afterEach, describe, expect, test } from "bun:test";
import { addSource } from "../src/index.ts";
import { tempLibrary } from "./helpers.ts";

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));
const answers = (by: Record<string, unknown>) => {
  globalThis.fetch = (async (to: string | URL | Request) => {
    const url = String(to instanceof Request ? to.url : to), key = Object.keys(by).find((k) => url.includes(k));
    return key ? Response.json(by[key]) : new Response("<html><body></body></html>", { status: 200, headers: { "content-type": "text/html" } });
  }) as typeof fetch;
};

describe("a thread of posts", () => {
  const ann = { did: "did:plc:ann", handle: "ann.example", displayName: "Ann Learner" };
  const post = (key: string, text: string, at: string, more: object = {}) => ({ uri: `at://did:plc:ann/app.bsky.feed.post/${key}`, author: ann, record: { text, createdAt: `2026-05-0${at}T10:00:00Z` }, ...more });
  const first = post("a", "🧵 Spacing beats cramming. Here is why:", "1");
  const second = { ...post("b", "Forgetting a little is the point, see example.org/stud...", "2"), embed: { $type: "app.bsky.embed.recordWithMedia#view", media: { $type: "app.bsky.embed.images#view", images: [] }, record: { record: { author: { did: "x", handle: "lee.example", displayName: "Lee Marsh" }, value: { text: "I crammed and passed!" } } } } };
  Object.assign(second.record, { facets: [{ index: { byteStart: 38, byteEnd: 57 }, features: [{ $type: "app.bsky.richtext.facet#link", uri: "https://example.org/study" }] }] });
  const third = post("c", "Café notes: wait a day, then try.", "3");
  const other = { post: { ...post("z", "Great thread!", "2"), author: { did: "did:plc:bo", handle: "bo.example" } }, replies: [] };

  test("Bluesky: the whole thread comes in from any of its posts, with its links, and no one else's replies", async () => {
    answers({
      resolveHandle: { did: "did:plc:ann" },
      getPostThread: { thread: { post: second, parent: { post: first }, replies: [other, { post: third, replies: [] }] } },
    });
    const { meta, body } = await addSource(await tempLibrary(), "https://bsky.app/profile/ann.example/post/b");
    expect([meta.title, meta.author, meta.published]).toEqual(["Spacing beats cramming", "Ann Learner", "2026-05-01"]);
    expect(body).toMatch(/Here is why:\s+Forgetting a little is the point, see \[example\.org\/stud\.\.\.\]\(https:\/\/example\.org\/study\)/);
    expect(body).toMatch(/> \*\*Lee Marsh\*\*\n>\s*\n> I crammed and passed!/);
    expect(body).toContain("Café notes: wait a day, then try.");
    expect(body).not.toContain("Great thread");
  });

  test("Bluesky: a post its author shows only to signed-in readers is refused with the next step", async () => {
    answers({ resolveHandle: { did: "did:plc:ann" }, getPostThread: { thread: { post: { ...first, author: { ...ann, labels: [{ val: "!no-unauthenticated" }] } } } } });
    await expect(addSource(await tempLibrary(), "https://bsky.app/profile/ann.example/post/a")).rejects.toThrow(/browser/);
  });

  test("Mastodon: a thread comes in from its middle, its addresses whole, no one else's replies", async () => {
    const toot = (id: string, to: string | null, content: string, who = "1") => ({ id, created_at: `2026-04-0${id}T09:00:00Z`, content, visibility: "public", in_reply_to_id: to, account: { id: who, username: "ann", display_name: "Ann Learner :verified:" }, media_attachments: [] });
    answers({
      "files.example": {},
      "statuses/2/context": { ancestors: [toot("1", null, "<p>Sleep fixes memories.</p>")], descendants: [toot("4", "2", "<p>Wow</p>", "9"), { ...toot("3", "2", "<p>So nap.</p>"), media_attachments: [{ type: "image", url: "https://files.example/nap.png", description: "A nap" }] }] },
      "statuses/2": toot("2", "1", '<p>The study: <a href="https://example.org/a/long/paper"><span class="invisible">https://</span><span class="ellipsis">example.org/a/lo</span><span class="invisible">ng/paper</span></a></p>'),
    });
    const { meta, body } = await addSource(await tempLibrary(), "https://social.example/@ann/2");
    expect([meta.title, meta.author, meta.published]).toEqual(["Sleep fixes memories", "Ann Learner", "2026-04-01"]);
    expect(body.replace(/\s+/g, " ").trim()).toBe("Sleep fixes memories. The study: [https://example.org/a/long/paper](https://example.org/a/long/paper) So nap. ![A nap](https://files.example/nap.png)");
  });

  test("Mastodon: a thread longer than one answer holds comes in from its first post to its last", async () => {
    const toot = (n: number) => ({ id: `${n}`, created_at: new Date(Date.UTC(2026, 3, 1, 0, n)).toISOString(), content: `<p>Point ${n}.</p>`, visibility: "public", in_reply_to_id: n > 1 ? `${n - 1}` : null, account: { id: "1", username: "ann" }, media_attachments: [] });
    const all = Array.from({ length: 150 }, (_, i) => toot(i + 1)), noise = Array.from({ length: 55 }, (_, i) => ({ ...toot(900 + i), in_reply_to_id: "70", account: { id: "9", username: "bo" } }));
    globalThis.fetch = (async (to: string) => {
      const m = /statuses\/(\d+)(\/context)?$/.exec(String(to)), n = Number(m?.[1]);
      // As the server answers someone not signed in: 40 before, 60 after, others' replies among them.
      return Response.json(!m?.[2] ? all[n - 1] : { ancestors: all.slice(Math.max(0, n - 41), n - 1), descendants: n === 70 ? [...noise, ...all.slice(n, n + 5)] : all.slice(n, n + 60) });
    }) as unknown as typeof fetch;
    const { body } = await addSource(await tempLibrary(), "https://social.example/@ann/70");
    expect([...body.matchAll(/Point (\d+)\./g)].map((m) => Number(m[1]))).toEqual(all.map((_, i) => i + 1));
  });
});
