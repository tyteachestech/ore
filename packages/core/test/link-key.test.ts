import { expect, test } from "bun:test";
import { linkKey } from "../src/link-key.ts";

// The app asks this of a link before it is added, and `ore add` as it is: one answer for both.
test("one source has one key: a video by its id, a paper by its number, a page without its tracking", () => {
  for (const same of [
    ["https://www.youtube.com/watch?v=abcdefghijk&t=40", "https://youtu.be/abcdefghijk"],
    ["https://arxiv.org/abs/1706.03762", "https://arxiv.org/pdf/1706.03762"],
    ["https://nfx.com/post/fast?utm_source=x", "https://nfx.com/post/fast"],
  ]) expect(new Set(same.map((u) => linkKey(u))).size).toBe(1);
  expect(linkKey("https://nfx.com/post/fast")).not.toBe(linkKey("https://nfx.com/post/slow"));
});
