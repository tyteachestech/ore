import { expect, test } from "bun:test";
import { held, zoomTo } from "../src/FigureZoom";
import { momentUrl, objectMenu, passageUrl, sourceFor } from "../src/reader-object";

const o = { open: () => {}, browse: () => {}, copied: () => {} };
const labels = (at: Parameters<typeof objectMenu>[0], more = {}) => objectMenu(at, { ...o, ...more }).map((a) => a.label);

test("a link's menu opens the source he has, else adds it, and an address is no web page", () => {
  const link = { kind: "link" as const, href: "https://example.com/a" };
  expect(labels(link, { add: () => {} })).toEqual(["Add to Ore", "Open in browser", "Copy link"]);
  expect(labels(link, { have: { id: "x" }, add: () => {} })).toEqual(["Open in Ore", "Open in browser", "Copy link"]);
  expect(labels({ kind: "link", href: "mailto:a@example.com" }, { add: () => {} })).toEqual(["Write an email", "Copy address"]);
});

test("a source is found by its link, whatever its tracking and www", () => {
  const items = [{ id: "a", url: "https://www.example.com/post" }, { id: "b" }];
  expect(sourceFor(items, "https://www.example.com/post?utm_source=x")?.id).toBe("a");
  expect(sourceFor(items, "https://example.com/other")).toBeUndefined();
});

test("a moment's link carries its time where the site takes one", () => {
  expect(momentUrl("https://www.youtube.com/watch?v=abc", 83.6)).toBe("https://www.youtube.com/watch?v=abc&t=83s");
  expect(momentUrl("https://youtu.be/abc?t=5", 83)).toBe("https://youtu.be/abc?t=83s");
  expect(momentUrl("https://vimeo.com/123", 9)).toBe("https://vimeo.com/123#t=9s");
  expect(momentUrl("https://example.com/talk", 9)).toBe("https://example.com/talk");
  expect(momentUrl("https://youtu.be/abc", null)).toBe("https://youtu.be/abc");
  expect(labels({ kind: "moment", t: 9 }, { moment: () => undefined })).toEqual([]);
});

test("a figure zooms where the pointer is and never leaves the window", () => {
  const size = { w: 800, h: 400 }, win = { w: 1000, h: 600 };
  const v = zoomTo({ k: 1, x: 0, y: 0 }, 2, { x: 100, y: 50 }, size, win);
  expect(v).toEqual({ k: 2, x: -100, y: -50 });
  expect(held({ k: 2, x: -900, y: 900 }, size, win)).toEqual({ k: 2, x: -324, y: 124 });
  expect(zoomTo(v, 0.5, { x: 0, y: 0 }, size, win)).toEqual({ k: 1, x: 0, y: 0 });
});

test("a passage's link scrolls the page to its words, and a page with none keeps its address", () => {
  const at = "https://example.com/a";
  expect(passageUrl(at, "spaced repetition")).toBe(`${at}#:~:text=spaced%20repetition`);
  expect(passageUrl(`${at}#part`, "self-testing, again")).toBe(`${at}#part:~:text=self%2Dtesting%2C%20again`);
  expect(passageUrl(at, "one two three four five six seven eight nine ten eleven twelve thirteen")).toBe(`${at}#:~:text=one%20two%20three%20four%20five,nine%20ten%20eleven%20twelve%20thirteen`);
  expect(passageUrl(at, "First line\nsecond line")).toBe(`${at}#:~:text=First%20line`);
  for (const [url, words] of [["https://example.com/a.pdf", "some words"], [at, "where $x^2$ grows"], [undefined, "words"]] as const) expect(passageUrl(url, words)).toBe(url!);
});
