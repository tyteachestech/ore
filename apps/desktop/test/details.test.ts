import { expect, test } from "bun:test";
import { byline, detailsOf, siteOf, withDetails } from "../src/details";

test("each list keeps its own details; an unset list starts with Author plus the old Mac-wide columns", () => {
  const store = withDetails(withDetails(null, "all/toread", ["author", "site"]), "math/done", []);
  expect(detailsOf(store, null, "all/toread")).toEqual(["author", "site"]);
  expect(detailsOf(store, null, "math/done")).toEqual([]);
  expect(detailsOf(store, null, "math/toread")).toEqual(["author"]);
  expect(detailsOf(store, '["added","author"]', "math/toread")).toEqual(["author", "added"]);
  // Junk in storage reads as unset, and unknown ids drop out.
  expect(detailsOf("{oops", "nope", "x")).toEqual(["author"]);
  expect(detailsOf('{"x":["site","bogus"]}', null, "x")).toEqual(["site"]);
});

test("author for every kind of source, else the web page's site, else nothing", () => {
  expect(byline({ author: " Anthropic ", url: "https://www.youtube.com/watch?v=1" }, false)).toEqual({ text: "Anthropic", site: false });
  expect(byline({ url: "https://www.developer.mozilla.org/en-US/docs" }, false)).toEqual({ text: "developer.mozilla.org", site: true });
  // Site shown beside it already: no repeat.
  expect(byline({ url: "https://example.com" }, true)).toBeNull();
  expect(byline({ author: "  " }, false)).toBeNull();
  expect(siteOf("not a url")).toBeUndefined();
  expect(siteOf(undefined)).toBeUndefined();
});

// F509 put this right under a source's title; its row on Home and in the lists still read "d3o9bzvr1aje7d.cloudfront.net".
test("a file kept on a storage host has no site: the host's random letters name nobody", () => {
  expect(siteOf("https://d3o9bzvr1aje7d.cloudfront.net/ebooks/Values-Guide.pdf")).toBeUndefined();
  expect(siteOf("https://my-bucket.s3.us-east-1.amazonaws.com/a/paper.pdf")).toBeUndefined();
  expect(siteOf("https://www.markmanson.net/values")).toBe("markmanson.net");
});
