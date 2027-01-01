import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { boldFontWeights, MAX_TYPE, scaleFontSizes, typeScale } from "../src/phone/dynamic-type";

// F70: the phone app follows the iPhone's text size. Its CSS sizes text times --type, set from iOS's body size.
describe("the iPhone's text size", () => {
  test("every fixed font size and line height follows --type; relative ones are left alone", () => {
    const css = `.a { font-size: 13px; } .b { font: 600 13px/18px var(--font); } .c { line-height: 20px }
      .d { font-size: 0.9em; line-height: 1.6 } .e { --note-size: 14px; font-size: var(--note-size) } .f { --th: 1.4em }
      .g { font-size: var(--read-size, 17px) } .h { font-size: 11px !important }`;
    expect(scaleFontSizes(css)).toBe(`.a { font-size: calc(13px * var(--type, 1)); } .b { font: 600 calc(13px * var(--type, 1))/calc(18px * var(--type, 1)) var(--font); } .c { line-height: calc(20px * var(--type, 1)) }
      .d { font-size: 0.9em; line-height: 1.6 } .e { --note-size: calc(14px * var(--type, 1)); font-size: var(--note-size) } .f { --th: 1.4em }
      .g { font-size: calc(var(--read-size, 17px) * var(--type, 1)) } .h { font-size: calc(11px * var(--type, 1)) !important }`);
  });

  test("the app's own CSS has no fixed font size left over", () => {
    for (const f of ["styles.css", "retro.css", "skill/skill.css", "skill/skill-home.css"]) {
      const out = scaleFontSizes(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"));
      const fixed = [...out.matchAll(/(?:font-size|line-height)\s*:\s*([^;}]*\d(?:px|pt)\b[^;}]*)/g)].map((m) => m[1]!).filter((v) => !v.includes("var(--type"));
      expect({ f, fixed }).toEqual({ f, fixed: [] });
      expect(scaleFontSizes(out)).toBe(out); // twice changes nothing
    }
  });

  // home.css sizes its phone text by hand.
  test("the iPhone build scales every stylesheet of the app but Home's", () => {
    const scaled = new RegExp(readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8").match(/if \(!\/(.+)\/\.test\(id\)\) return;\n\s+return \{ code: scaleFontSizes/)![1]!);
    const all = [...new Bun.Glob("**/*.css").scanSync(new URL("../src", import.meta.url).pathname)].filter((f) => f !== "home.css");
    expect(all.length).toBeGreaterThan(3);
    expect(all.filter((f) => !scaled.test(`/ore/apps/desktop/src/${f}`))).toEqual([]);
  });

  test("a title grows less than body text, as iOS's Large Title does", () => {
    expect(scaleFontSizes(".m { font-size: max(30px, 2em) }")).toContain("* 0.47");
    expect(scaleFontSizes(".i { --icon-size: 20px }")).toBe(".i { --icon-size: 20px }");
    expect(scaleFontSizes(".t { font-size: 34px }")).toBe(".t { font-size: calc(34px * (1 + (var(--type, 1) - 1) * 0.47)) }");
    const at = (type: number) => 34 * (1 + (type - 1) * 0.47);
    expect(Math.round(at(23 / 17))).toBe(40);
    expect(Math.round(at(28 / 17))).toBe(44);
  });

  test("the scale is iOS's body size over 17pt, up to the first accessibility size", () => {
    expect(typeScale(17)).toBe(1);
    expect(typeScale(14)).toBe(0.824);
    expect(typeScale(23)).toBe(1.353);
    expect(typeScale(53)).toBe(Math.round(MAX_TYPE * 1000) / 1000);
    expect(typeScale(undefined)).toBe(1);
  });
  // F325: the phone read a source in the Mac's 17px, about 43 letters a line, smaller and longer than Books.
  test("a source on the iPhone reads at 20px on 24px margins, and at every iOS text size no smaller than iOS's own body", () => {
    const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
    const [, base, share] = css.match(/\.phone \.doc \{ font-size: calc\(var\(--read-size, (\d+)px\) \* \(1 \+ \(var\(--type, 1\) - 1\) \* ([\d.]+)\)\)/) ?? [];
    const [, gutter, floor, give] = css.match(/\.phone \{ --gutter: (\d+)px; --gutter-min: (\d+)px; --read-gutter: max\(var\(--gutter-min\), calc\(var\(--gutter\) - \(var\(--type, 1\) - 1\) \* (\d+)px\)\)/) ?? [];
    expect({ base, gutter }).toEqual({ base: "20", gutter: "24" });
    const size = (type: number) => Number(base) * (1 + (type - 1) * Number(share));
    const column = (type: number, phone: number) => phone - 2 * Math.max(Number(floor), Number(gutter) - (type - 1) * Number(give));
    for (const body of [14, 15, 16, 17, 19, 21, 23, 28]) expect(size(typeScale(body))).toBeGreaterThanOrEqual(body);
    // Charter sets about 0.455 of its size a letter on iOS: 30 to 40 letters fill a line at the default size, and
    // the largest size still fits 25 (Dyson & Haselgrove 2001: lines of 25 read slowest).
    const letters = (type: number, phone: number) => column(type, phone) / (size(type) * 0.455);
    for (const phone of [390, 402]) {
      expect(letters(1, phone)).toBeGreaterThan(30);
      expect(letters(1, phone)).toBeLessThan(40);
      expect(letters(MAX_TYPE, phone)).toBeGreaterThan(25);
    }
  });
});

// F409: Bold Text in iOS Settings made the clock bolder and none of Ore's text. The CSS now steps each weight up.
describe("the iPhone's Bold Text", () => {
  test("each weight goes one step heavier under --bold, as iOS's text does: regular to semibold, semibold to bold", () => {
    expect(boldFontWeights(".a { font-weight: 400 } .b { font-weight: 600 } .c { font-weight: bold } .d { font-weight: 800 }")).toBe(
      ".a { font-weight: calc(400 + var(--bold, 0) * 200) } .b { font-weight: calc(600 + var(--bold, 0) * 100) } .c { font-weight: calc(700 + var(--bold, 0) * 100) } .d { font-weight: calc(800 + var(--bold, 0) * 100) }",
    );
    // A shorthand with no weight sets the regular one, so it steps up too; `inherit` follows its parent.
    expect(boldFontWeights(".b { font: 13px/1.45 var(--font) } .c { font: 600 17px var(--font) } .i { font: inherit }")).toBe(
      ".b { font: calc(400 + var(--bold, 0) * 200) 13px/1.45 var(--font) } .c { font: calc(600 + var(--bold, 0) * 100) 17px var(--font) } .i { font: inherit }",
    );
  });

  // F1268: a weight in an @font-face is which file a weight loads, and var() is not allowed
  // there. Rewritten, every Geist face lost its weight, so the last one (Black) drew all the iPhone's text.
  test("a font's own faces keep their weights; only the rules that use them step up", () => {
    const face = `@font-face { font-family: "Geist"; src: url(a.woff2); font-weight: 400; } @font-face { font-family: "Geist"; src: url(b.woff2); font-weight: 800 900; }`;
    expect(boldFontWeights(`${face} .a { font-weight: 400 }`)).toBe(`${face} .a { font-weight: calc(400 + var(--bold, 0) * 200) }`);
    const retro = readFileSync(new URL("../src/retro.css", import.meta.url), "utf8");
    const faces = (css: string) => css.match(/@font-face\s*\{[^}]*\}/g) ?? [];
    expect(faces(boldFontWeights(retro))).toEqual(faces(retro));
  });

  test("the app's own CSS has no fixed weight left over, and the size step still reads it", () => {
    for (const f of ["styles.css", "retro.css"]) {
      const out = boldFontWeights(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"));
      const rules = out.replace(/@font-face\s*\{[^}]*\}/g, ""); // a face's weight names its file (above)
      const fixed = [...rules.matchAll(/font-weight\s*:\s*([^;}]*)/g)].map((m) => m[1]!.trim()).filter((v) => !v.includes("var(--bold") && !/^(inherit|bolder|lighter|var\()/.test(v));
      const shorthand = [...rules.matchAll(/\bfont\s*:\s*([^;}]*\dpx[^;}]*)/g)].map((m) => m[1]!).filter((v) => !v.includes("var(--bold"));
      expect({ f, fixed, shorthand }).toEqual({ f, fixed: [], shorthand: [] });
      expect(boldFontWeights(out)).toBe(out);
      expect(scaleFontSizes(out)).toContain("var(--type, 1)");
    }
  });
});

// At 320 pt the longest action is wider than half the space around a one-line title.
test("Add gives Follow its full width at large text and lets the heading wrap between the buttons", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const header = css.match(/\.add-link header \{([^}]+)\}/)?.[1] ?? "";
  expect(header).toContain("minmax(max-content, 1fr) minmax(0, max-content) minmax(max-content, 1fr)");
  expect(header).toMatch(/column-gap: [1-9]\d*px/);
});
