import { afterEach, expect, test } from "bun:test";
import { addSource } from "../src/index.ts";
import { tempLibrary } from "./helpers.ts";

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));

test("a page of Apple's guidelines comes in from the file its script draws: headings, tables, tabs, pictures, links, code", async () => {
  const text = (t: string) => ({ type: "text", text: t }), p = (...inlineContent: object[]) => ({ type: "paragraph", inlineContent });
  const file = {
    metadata: { title: "Typography", customMetadata: { "alert-date": "2025-12-16" } }, abstract: [text("Type carries meaning.")],
    primaryContentSections: [{ kind: "content", content: [
      { type: "heading", level: 2, text: "Ensuring legibility" },
      p({ type: "strong", inlineContent: [text("Use sizes people can read.")] }, text(" See "), { type: "reference", identifier: "doc://a" }, text(" and "), { type: "codeVoice", code: "Font" }, text(".")),
      { type: "table", header: "row", rows: [[[p(text("Platform"))], [p(text("Size"))]], [[p(text("iOS"))], [p(text("17 pt"))]]] },
      { type: "tabNavigator", tabs: [{ title: "macOS", content: [{ type: "unorderedList", items: [{ content: [p(text("Use 13 pt."))] }] }] }] },
      p({ type: "image", identifier: "sketch" }),
      { type: "aside", name: "Note", content: [p(text("Weights differ."))] },
      { type: "codeListing", syntax: "swift", code: ["Text(\"Hi\")", "  .font(.body)"] },
    ] }],
    references: { sketch: { type: "image", alt: "A sketch of a letter", variants: [{ url: "/images/a-dark.png", traits: ["2x", "dark"] }, { url: "/images/a.png", traits: ["2x", "light"] }] }, "doc://a": { type: "topic", title: "Accessibility", url: "/design/human-interface-guidelines/accessibility" } },
  };
  const asked: string[] = [];
  globalThis.fetch = (async (to: string) => (asked.push(String(to)), Response.json(file))) as unknown as typeof fetch;
  const { meta, body } = await addSource(await tempLibrary(), "https://developer.apple.com/design/human-interface-guidelines/typography");
  expect(asked[0]).toBe("https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json");
  expect([meta.title, meta.author, meta.published]).toEqual(["Typography", "Apple", "2025-12-16"]);
  expect(body).toStartWith("Type carries meaning.\n\n## Ensuring legibility\n\n**Use sizes people can read.** See [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) and `Font`.");
  expect(body).toContain("| Platform | Size |\n| --- | --- |\n| iOS | 17 pt |");
  expect(body).toContain("**macOS**\n\n- Use 13 pt.");
  expect(body).toContain("![A sketch of a letter](https://developer.apple.com/tutorials/images/a.png)");
  expect(body).toContain("> **Note**\n> \n> Weights differ.");
  expect(body).toContain("```swift\nText(\"Hi\")\n  .font(.body)\n```");
});
