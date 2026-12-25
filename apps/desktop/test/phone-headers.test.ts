import { expect, test } from "bun:test";
import { parse } from "yaml";
import { parseHeader } from "../src/phone/headers";

const header = `id: 01M9YTS9T2WASRXZXDRGCD3A4H
kind: card
item: 01M9YTS89FDYFMRXGTA51EP3AX
skills:
  - focus-attention
  - ai
topics: []
content_type: fact
state: draft
created: 2026-12-16T07:06:36.738Z
`;

// F1886
test("the iPhone reads plain exercise headers and hand edits with the same values as its original reader", () => {
  for (const extra of [
    "", "other: True", "number: 4E9309", "number: 49e403029", "number: 49393.e390",
    "id_like: 01E99999999999999999999999", "odd: 0o12", "alias: &a [one, two]\ncopy: *a",
    "tagged: !!str 111", "nested:\n  marker: yes", 'title: "a: b"', "text: |\n  日本語\n  Español",
    // A source's header (F-new-phone-headers-slow): its title, link, author and hash.
    "title: Don't panic, C# (part 2)", "title: C # not", "title: ends:", "title: null", "title: 'it''s'", 'title: ""', 'title: "a \\"b\\" \\u00e9"', 'title: "a" b: c',
    "url: https://www.youtube.com/watch?v=1257atmx#t=3", "author: Zoë Ruiz", "archived_at: 2026-09-09T18:22:01Z",
    `text_sha256: 5${"0a".repeat(31)}b`, `text_sha256: ${"5".repeat(62)}e4`, "none:", "none:\nother: a", "list:\n  - true\n  - b", "list:\n  - a: b",
  ]) {
    const text = header + (extra && extra + "\n");
    const read = (f: (t: string) => unknown) => { try { return f(text); } catch { return "refused"; } };
    expect(read(parseHeader)).toStrictEqual(read(parse));
  }
  for (const extra of ["item: duplicate", "other: !!str 1: 1", "incomplete: [one", "unknown: *unbound"]) {
    const text = header + extra + "\n";
    expect(() => parse(text)).toThrow();
    expect(() => parseHeader(text)).toThrow();
  }
});
