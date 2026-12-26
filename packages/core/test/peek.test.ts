import { describe, expect, test } from "bun:test";
import { addSource, peekLink } from "../src/ingest/index.ts";
import { wordCount } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";

// The Add box's look at a link before ↵ (Tyler 2026-12-09: "Link · nfx.com" said nothing about the page): what the
// source will be called, who wrote it and how long it is, read from the page the add would read, without saving anything.
const article = `<html><head><title>How to Move Fast | NFX</title><meta name="author" content="NFX"><meta property="og:title" content="How to Move Fast"></head><body><article><h1>How to Move Fast</h1>${"<p>Speed is the trait that predicts success for early-stage founders, more than any other one we measure.</p>".repeat(60)}</article></body></html>`;
const wall = `<html><head><title>Just a moment...</title></head><body><p>Checking your browser before accessing the site. Verify you are human.</p></body></html>`;

function site() {
  const server = Bun.serve({
    port: 0,
    fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === "/post") return new Response(article, { headers: { "content-type": "text/html" } });
      if (pathname === "/wall") return new Response(wall, { headers: { "content-type": "text/html" } });
      if (pathname === "/shell") return new Response(`<html><head><title>An interactive</title></head><body><div id="app"></div><script src="app.js"></script></body></html>`, { headers: { "content-type": "text/html" } });
      if (pathname === "/paper") return new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(1e5)) }), { headers: { "content-type": "application/pdf" } });
      if (pathname === "/list") return new Response(article.replace("</article>", `<ul>${"<li>Speed — more than any other trait.</li>".repeat(40)}</ul></article>`), { headers: { "content-type": "text/html" } });
      if (pathname === "/lecture") return new Response(`<html><head><title>Lecture 7: Confidence Intervals</title></head><body><article><h1>Lecture 7: Confidence Intervals</h1><p>Prof. Guttag on how sure a simulation can be.</p><iframe src="https://www.youtube.com/embed/oreLecture7"></iframe></article></body></html>`, { headers: { "content-type": "text/html" } });
      if (pathname === "/down") return new Response("Service unavailable", { status: 503 });
      return new Response("gone", { status: 404 });
    },
  });
  return { base: `http://localhost:${server.port}`, stop: () => server.stop(true) };
}

describe("peekLink", () => {
  test("an article: its title, author and length, as the add would read them", async () => {
    const s = site();
    try {
      const p = await peekLink(`${s.base}/post`);
      expect(p).toMatchObject({ title: "How to Move Fast", author: "NFX", type: "article" });
      expect(p && "words" in p && p.words).toBeGreaterThan(900);
    } finally {
      s.stop();
    }
  });

  // The box said "18 min", and Home "20 min" of the same page once it was in.
  test("its length is the one the lists count once it is in (month rehearsal, course M41)", async () => {
    const s = site();
    try {
      const { words } = (await peekLink(`${s.base}/list`)) as { words: number };
      expect(words).toBe(wordCount((await addSource(await tempLibrary(), `${s.base}/list`)).body));
    } finally {
      s.stop();
    }
  });

  test("a page Ore would refuse says why before he adds it", async () => {
    const s = site();
    try {
      expect(await peekLink(`${s.base}/wall`)).toMatchObject({ refused: expect.stringContaining("bot check") });
      expect(await peekLink(`${s.base}/missing`)).toMatchObject({ refused: expect.stringContaining("HTTP 404") });
    } finally {
      s.stop();
    }
  });

  test("a site that is down is said to be down, not a wrong link (month rehearsal, science M33)", async () => {
    const s = site();
    try {
      const { refused } = (await peekLink(`${s.base}/down`)) as { refused: string };
      expect(refused).toContain("isn’t working right now (HTTP 503). Try again later");
      expect(refused).not.toContain("Check the link");
    } finally {
      s.stop();
    }
  });

  // The box said "almost no text" to itself and showed the site's feed of 2,283 posts in the lecture's place.
  test("a page that is a video with a few lines about it is named as the video the add brings in (month rehearsal, course M39)", async () => {
    const s = site();
    try {
      expect(await peekLink(`${s.base}/lecture`)).toEqual({ title: "Lecture 7: Confidence Intervals", type: "youtube" });
    } finally {
      s.stop();
    }
  });

  // F1565: the FT's and Diffusion Explainer's pages are drawn by scripts; the look said nothing, then the add refused them.
  test("a page drawn by scripts, with no text in it, says why before he adds it", async () => {
    const s = site();
    try {
      expect(await peekLink(`${s.base}/shell`)).toMatchObject({ refused: expect.stringContaining("built in the browser") });
    } finally {
      s.stop();
    }
  });

  test("a file behind a link is not downloaded to look at it", async () => {
    const s = site();
    try {
      // Its body never ends: read, it would run to the size cap and answer "too big", not null.
      expect(await peekLink(`${s.base}/paper`)).toBeNull();
    } finally {
      s.stop();
    }
  });

  test("anything but a web link is left alone", async () => {
    expect(await peekLink("/tmp/notes.md")).toBeNull();
    expect(await peekLink("mailto:a@b.c")).toBeNull();
  });
});
