import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dots } from "../src/dots";
import { FIXES } from "../src/skill-icon-fixes";
import { SKILL_COLORS } from "../src/ore";
import { shareList } from "../src/phone/share-skills";

test("the share card gets each skill's icon as the dots the app draws, and its colour", () => {
  const [brain, plain, gone] = shareList([
    { id: "learning", name: "Learning", icon: "mc:brain", color: "green" },
    { id: "plain", name: "Plain" },
    { id: "old", name: "Old", icon: "📚", color: "nope" },
  ]);
  expect(brain!.color).toBe("#21e3ac");
  // The same cells, in the same places, as the app's own path for this icon.
  const path = dots(FIXES.brain!);
  expect(brain!.dots!.length / 2).toBe(path.split("M").length - 1);
  for (let i = 0; i < brain!.dots!.length; i += 2) expect(path).toContain(`M${brain!.dots![i]! + 0.5} `);
  expect(plain).toEqual({ id: "plain", name: "Plain" });
  expect(gone).toEqual({ id: "old", name: "Old" });
});

test("an icon only in the automatic set comes through too", () => {
  const [s] = shareList([{ id: "a", name: "A", icon: "mc:anchor" }]);
  expect(s!.dots!.length).toBeGreaterThan(20);
});

// F-new-share-colours: the share sheet kept the colours retro.css had replaced (D406), because this read styles.css alone.
test("the card's colours are the skill colours the app shows", () => {
  const css = ["styles.css", "retro.css"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
  for (const c of SKILL_COLORS) {
    const hex = [...css.matchAll(new RegExp(`--c-${c}: (#[0-9a-f]{6});`, "g"))].at(-1)![1]!; // retro.css loads last, so its value wins
    expect(shareList([{ id: "a", name: "A", color: c }])[0]!.color).toBe(hex);
  }
});
