import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// D410 (Tyler 2026-12-11, the "tighten" half of option B): sizes, corners and shadows come from DESIGN.md's
// steps, so screens built months apart still match. Before this the stylesheets held 31 corner sizes, raw shadows on
// a dozen floating layers and text at 9, 10, 12.5 and 22px. A value off its steps is either moved onto one or named
// here with why it must differ.
const css = ["styles.css", "retro.css", "home.css"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim().split("\n").pop()!.trim(), body: m[2]! }));

// The group names in the command menu and Collected have the same job as the section names on Today.
test("command and passage groups use the quiet section label", () => {
  for (const selector of [".palette-tasks [cmdk-group-heading]", ".cp-section h3", ".in-context .qp-group"]) {
    const body = rules.filter(({ sel }) => sel.split(", ").includes(selector)).map((r) => r.body).join(" ");
    expect(body).toContain("var(--muted)");
    expect(body).toMatch(/font: 600 13px(?:\/[^ ]+)? var\(--label\)/);
  }
});

const RADII = new Set(["0", "2px", "4px", "6px", "8px", "10px", "12px", "14px", "999px", "50%", "inherit", "var(--radius)"]);
const OWN_RADII: Record<string, string> = {
  "38px": "an iPhone sheet's corners, which follow the screen's own as iOS 26 draws them (D439)",
};
test("every corner is one of the steps: 2 4 6 8 10 12 14, a pill or a circle", () => {
  const off = rules.flatMap(({ sel, body }) =>
    [...body.matchAll(/border-radius:\s*([^;]+)/g)].flatMap((m) => m[1]!.trim().split(/\s+/).filter((v) => !RADII.has(v) && !OWN_RADII[v]).map((v) => `${sel}: ${v}`)),
  );
  expect(off).toEqual([]);
});

// The type ramp (DESIGN.md frontmatter), the reading sizes, and the few sizes that are someone else's.
const RAMP = new Set([11, 12, 13, 14, 15, 16, 17, 20, 24, 28, 30, 40]);
const OWN: Record<string, string> = {
  "9px": "a diagram tool's key letter, tucked in the corner of a 30px tool",
  "19px": "Sign in with Apple's label, at Apple's own size for a 44pt button",
  "22px": "a skill's initial and icon, drawn to fill their badge",
  "26px": "the iPhone's source title while he edits it, the size it reads at",
  "34px": "iOS's large title: a skill's name at the top of its iPhone page (D438)",
};
test("every text size is on the ramp, or named with why it differs", () => {
  const off = rules.flatMap(({ sel, body }) =>
    [...body.matchAll(/font(?:-size)?:[^;]*?(?<![\w.-])(\d+(?:\.\d+)?)px/g)]
      .filter((m) => !RAMP.has(Number(m[1])) && !OWN[`${m[1]}px`])
      .map((m) => `${sel}: ${m[1]}px`),
  );
  expect(off).toEqual([]);
});

// Rule 7: a floating layer says it floats once, by --float. A deep shadow written out by hand drifted per layer.
test("a deep shadow is --float; written out only where a thing is held or pushed, not floating", () => {
  const HELD = /drop-tile|side-lifted|row-ghost|\.dragging|phone-full|--float:/; // dragged, or a page pushed in
  const off = rules
    .filter(({ sel, body }) => /box-shadow:[^;]*\b\d+px (?:1[6-9]|[2-9]\d)px\b/.test(body) && !HELD.test(sel) && !HELD.test(body))
    .map(({ sel }) => sel);
  expect(off).toEqual([]);
});

// Month 5, ecologist M14: Geist 1.5.1 draws ω with Ω's shape (its two are one glyph), so ω comes from the next font.
test("every Geist face leaves out the small omega, which it draws as a capital one", () => {
  const exported = readFileSync(new URL("../src/draw/export.ts", import.meta.url), "utf8");
  const faces = (css + exported).match(/@font-face ?\{ ?font-family: ?"?Geist"?;(?:\$\{\w+\}|[^}])*\}/g)!;
  expect(faces).not.toBeEmpty();
  expect(faces.filter((f) => !/unicode-range: ?U\+0-3C8, ?U\+3CA-10FFFF/.test(f))).toEqual([]);
});
