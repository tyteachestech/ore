import { expect, test } from "bun:test";
import { alreadyHere } from "../src/link-peek";
import type { Item } from "../src/ore";

const item = (o: object) => ({ id: "a", title: "A", status: "inbox", skills: [], ...o }) as unknown as Item;

test("a pasted link already in the library says where it is, however the link is dressed", () => {
  const here = [item({ url: "https://www.youtube.com/watch?v=abcdefghijk", status: "done" }), item({ id: "b", url: "https://nfx.com/post/fast" }), item({ id: "c", url: "https://a.com/x", archived_at: "2027-01-01" })];
  const said = (url: string | null) => alreadyHere(url, here)?.said;
  expect(said("https://youtu.be/abcdefghijk?t=40")).toBe("Already in Done");
  expect(said("https://nfx.com/post/fast?utm_source=x")).toBe("Already in To read");
  expect(said("https://a.com/x")).toBe("Already in Archived");
  expect([said("https://nfx.com/post/slow"), said(null), said("not a link")]).toEqual([undefined, undefined, undefined]);
});

test("a course's lesson, or a preview, is no source he already added", () => {
  const url = "https://a.com/x";
  expect(alreadyHere(url, [item({ url, course: { title: "C", part: 1 } }), item({ url, preview: true })])).toBeNull();
});
