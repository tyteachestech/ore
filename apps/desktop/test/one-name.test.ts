// One thing keeps one name wherever it shows (round 8's consistency pass, F166, F167).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BINDINGS } from "../src/keys";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("the Shortcuts row for ⌘C carries both names its menus use, so a search for either finds it", () => {
  const row = BINDINGS.find((k) => k.id === "copy")!.label;
  expect(row).toContain("Copy as Markdown"); // a source's menu
  expect(row).toContain("with the source"); // a highlight's button, "Copy with source"
});

test("Add's field and the empty lists say the same words", () => {
  const words = "Paste a link, a file or any text";
  expect(src("Add.tsx").includes(`"${words}…"`)).toBe(true); // the follow box (Feed's Follow) has its own
  expect(src("App.tsx").includes(words)).toBe(true);
  expect(src("Home.tsx").includes(words)).toBe(true);
});

test("showing a file in Finder has one name: Reveal in Finder, in Settings as in every menu", () => {
  expect(BINDINGS.find((k) => k.id === "reveal")!.label).toBe("Reveal in Finder");
  expect(src("Settings.tsx")).toContain("Reveal in Finder");
  for (const f of ["Settings.tsx", "App.tsx", "Reader.tsx"]) expect(src(f)).not.toContain("Show in Finder");
});
