import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { keepKeysIn } from "../src/keys";

// A field or popover that stops every key press also stops ⌘Z on its way to the app history: adding two
// skills in the skill picker and pressing ⌘Z did nothing (2026-11-12). Such handlers use keepKeysIn.
// The diagram editor (its sheet too) and the shortcut recorder own every key on purpose.
const OWN_KEYS = ["draw/", "Diagram.tsx", "Shortcuts.tsx"];
const src = join(import.meta.dir, "../src");
const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !OWN_KEYS.some((o) => f.startsWith(o)));

describe("key presses kept in a field or popover", () => {
  test("never stop ⌘Z: a keydown handler that stops every key uses keepKeysIn", () => {
    const blanket = /onKeyDown=\{\(e\) => \{\s*e\.stopPropagation\(\);|onKeyDown=\{\(e\) => e\.stopPropagation\(\)\}|onKeyDown=\{stop\}|\(e: (?:React)?KeyboardEvent(?:<\w+>)?\) => \{\s*e\.stopPropagation\(\);/g;
    const hits = files.flatMap((f) => [...readFileSync(join(src, f), "utf8").matchAll(blanket)].map(() => f));
    expect(hits).toEqual([]);
  });

  // ⌘K in a question's answer box did nothing, and the title he typed next became his answer (month rehearsal, food M27).
  test("⌘K and ⌘N pressed in a field reach the app; its own keys, and ⌘K in an open menu, stay", () => {
    const reaches = (tagName: string, key: object) => {
      let out = true;
      const nativeEvent = { key: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: { tagName }, ...key } as unknown as KeyboardEvent;
      keepKeysIn({ stopPropagation: () => (out = false), nativeEvent });
      return out;
    };
    const [k, n, z] = ["KeyK", "KeyN", "KeyZ"].map((code) => ({ code, key: code.at(-1)!.toLowerCase(), metaKey: true }));
    expect([k, n, z].map((key) => reaches("TEXTAREA", key!))).toEqual([true, true, true]);
    expect([k, n, z].map((key) => reaches("DIV", key!))).toEqual([false, false, true]);
    expect(reaches("TEXTAREA", { code: "KeyK", key: "k" })).toBe(false);
    // ⌘0 to Home did nothing from a plan's or a question's field (month 7).
    expect(["Digit0", "Digit1", "Digit2", "Digit3"].map((code) => reaches("TEXTAREA", { code, key: code.at(-1)!, metaKey: true }))).toEqual([true, true, true, true]);
  });
});
