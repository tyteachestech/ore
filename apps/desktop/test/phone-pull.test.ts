import { expect, test } from "bun:test";
import { byFolder, compare, storageText } from "../../phone/scripts/pull";

test("compare sorts files into same, differ, only on the phone and only on the Mac", () => {
  const c = compare(["cards/a.md", "cards/b.md", "chats/x.json"], ["cards/a.md", "cards/b.md", "topics/t.md"], (f) => f !== "cards/b.md");
  expect(c).toEqual({ same: 1, differ: ["cards/b.md"], onlyPhone: ["chats/x.json"], onlyMac: ["topics/t.md"] });
});

test("the phone's sync state reads from WebKit's UTF-16 localStorage value", () => {
  const json = JSON.stringify({ seq: 104, files: {} });
  const utf16 = new Uint8Array(json.length * 2);
  for (let i = 0; i < json.length; i++) utf16[i * 2] = json.charCodeAt(i);
  expect(JSON.parse(storageText(utf16))).toEqual({ seq: 104, files: {} });
});

test("byFolder counts by top folder", () => {
  expect(byFolder(["items/a/doc.md", "items/b/doc.md", "topics/t.md", "feeds.yaml"])).toBe("items 2, topics 1, feeds.yaml 1");
});
